import { withAvatars } from "@/lib/public-avatars";
import { followCounts, followPeople } from "@/lib/profile-graph";
import { requireCapability } from "@/lib/capabilities";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardAnonymousWrite } from "@/lib/anti-bot";
import { guardFail, liveJson } from "@/lib/http";
import {
  identityByAnonId,
  isValidAnonId,
} from "@/lib/identity";
import { resolveSessionFromRequest } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

async function followerAnonFromRequest(req: Request): Promise<string | null> {
  const session = await resolveSessionFromRequest(req);
  if (!session?.phoneHash) return null;
  const identity = await prisma.phoneIdentity.findUnique({
    where: { phoneHash: session.phoneHash },
    select: { anonId: true },
  });
  return identity?.anonId ?? null;
}

/** GET ?anonId=jn-… → counts + whether the viewer follows them */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const anonId = (url.searchParams.get("anonId") ?? "").toLowerCase();
  const list = url.searchParams.get("list"); // followers | following

  if (!isValidAnonId(anonId)) {
    return NextResponse.json({ error: "Invalid anonymity ID" }, { status: 400 });
  }

  const identity = await identityByAnonId(anonId);
  if (!identity) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const viewerAnonId = await followerAnonFromRequest(req);
  const counts = await followCounts(anonId);
  const viewerFollows = viewerAnonId
    ? Boolean(
        await prisma.anonFollow.findUnique({
          where: {
            followerId_followingId: {
              followerId: viewerAnonId,
              followingId: anonId,
            },
          },
        }),
      )
    : false;

  const people = list === "followers" || list === "following"
    ? await followPeople(anonId, list) : undefined;

  return liveJson({
    anonId,
    followers: counts.followers,
    followingCount: counts.following,
    viewerFollows,
    isSelf: Boolean(viewerAnonId && viewerAnonId === anonId),
    viewerAnonId: viewerAnonId ?? null,
    ...(people ? { people: await withAvatars(people), list } : {}),
  });
}

/**
 * POST { anonId } — toggle follow.
 * Optional action: "follow" | "unfollow" to force a state.
 */
export async function POST(req: Request) {
  const paused = requireCapability("follows");
  if (paused) return paused;
  const body = (await req.json()) as Record<string, unknown>;
  const gate = await guardAnonymousWrite({
    action: "anon-follow",
    body,
    req,
    phoneRequired: true,
    limit: 120,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const targetId = String(body.anonId ?? "")
    .trim()
    .toLowerCase();
  if (!isValidAnonId(targetId)) {
    return NextResponse.json({ error: "Invalid anonymity ID" }, { status: 400 });
  }

  const target = await identityByAnonId(targetId);
  if (!target) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const followerId = await followerAnonFromRequest(req);
  if (!followerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (followerId === targetId) {
    return NextResponse.json(
      { error: "You cannot follow yourself" },
      { status: 400 },
    );
  }

  const actionRaw = String(body.action ?? "toggle").toLowerCase();
  const existing = await prisma.anonFollow.findUnique({
    where: {
      followerId_followingId: { followerId, followingId: targetId },
    },
  });

  let following = Boolean(existing);
  if (actionRaw === "follow") {
    if (!existing) {
      await prisma.anonFollow.create({
        data: { followerId, followingId: targetId },
      });
    }
    following = true;
  } else if (actionRaw === "unfollow") {
    if (existing) {
      await prisma.anonFollow.delete({
        where: { id: existing.id },
      });
    }
    following = false;
  } else {
    // toggle
    if (existing) {
      await prisma.anonFollow.delete({ where: { id: existing.id } });
      following = false;
    } else {
      await prisma.anonFollow.create({
        data: { followerId, followingId: targetId },
      });
      following = true;
    }
  }

  const counts = await followCounts(targetId);

  const { trackInteraction } = await import("@/lib/interactions");
  trackInteraction({
    name: "follow.toggle",
    req,
    anonId: followerId,
    targetType: "profile",
    targetId,
    props: { following, action: actionRaw },
  });

  return liveJson({
    ok: true,
    anonId: targetId,
    viewerFollows: following,
    followers: counts.followers,
    followingCount: counts.following,
  });
}
