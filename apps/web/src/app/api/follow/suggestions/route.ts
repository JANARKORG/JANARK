import { withAvatars } from "@/lib/public-avatars";
import { rankedProfiles } from "@/lib/profile-graph";
import { prisma } from "@/lib/db";
import { liveJson } from "@/lib/http";
import { displayAnonLabel } from "@/lib/identity";
import { resolveSessionFromRequest } from "@/lib/session";
import { popularPostsByAuthor } from "@/lib/follow-posts";
import { rules } from "@/lib/config";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

async function viewerAnonId(req: Request): Promise<string | null> {
  const session = await resolveSessionFromRequest(req);
  if (!session?.phoneHash) return null;
  const identity = await prisma.phoneIdentity.findUnique({
    where: { phoneHash: session.phoneHash },
    select: { anonId: true },
  });
  return identity?.anonId ?? null;
}

/**
 * GET — recommended people to follow for the left-rail section.
 * Ranks by follower count, then fills with recently active identities.
 * Excludes the viewer and accounts they already follow.
 * Each person includes up to `postsMax` popular FeedPosts for a carousel.
 */
export async function GET(req: Request) {
  const cfg = rules.portal().followSuggestions;
  const maxPeople = Number(cfg.maxPeople);
  const pool = Number(cfg.candidatePool);
  const postsMax = Number(cfg.postsMax);
  const viewer = await viewerAnonId(req);

  const alreadyFollowing = viewer
    ? (
        await prisma.anonFollow.findMany({
          where: { followerId: viewer },
          select: { followingId: true },
        })
      ).map((r) => r.followingId)
    : [];
  const exclude = new Set<string>([
    ...(viewer ? [viewer] : []),
    ...alreadyFollowing,
  ]);

  const ranked = (await rankedProfiles(pool + exclude.size))
    .filter(row => !exclude.has(row.anonId)).slice(0, maxPeople);

  const postsByAuthor = await popularPostsByAuthor(
    ranked.map((r) => r.anonId),
    postsMax,
  );

  const people = ranked.map((r) => ({
    anonId: r.anonId,
    label: displayAnonLabel(r.anonId),
    followers: r.followers,
    viewerFollows: false,
    posts: postsByAuthor.get(r.anonId) ?? [],
  }));

  return liveJson({
    people: await withAvatars(people),
    viewerAnonId: viewer,
  });
}
