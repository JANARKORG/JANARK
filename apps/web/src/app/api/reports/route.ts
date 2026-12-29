import { reportLevels } from "@/lib/report-levels";
import { linkedAuthors } from "@/lib/identity";
import { resolveSessionFromRequest } from "@/lib/session";
import { requireCapability, checkMediaFields } from "@/lib/capabilities";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publishReport, requestKey } from "@/lib/civic-writes";
import { scheduleProjections } from "@/lib/schedule-projections";
import { guardAnonymousWrite } from "@/lib/anti-bot";
import { guardFail } from "@/lib/http";
import { publicReport } from "@/lib/phone";
import { publicAuthorFromVoterKey } from "@/lib/identity";
import { parseOptionalMedia } from "@/lib/media";
import { requireCivicPostTerms } from "@/lib/civic-post-terms";
import { collectTopicHashtags } from "@/lib/hashtags";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const LEVELS = new Set<string>(reportLevels);
const TYPES = new Set(["issue", "crime", "problem", "other"]);

function locationLabel(r: {
  locationLevel: string;
  village: string | null;
  town: string | null;
  city: string | null;
  block: string | null;
  district: string | null;
  state: string | null;
  country: string;
}) {
  const parts = [
    r.village,
    r.town,
    r.city,
    r.block,
    r.district,
    r.state,
    r.country,
  ].filter(Boolean);
  return parts.join(", ") || r.country;
}

export async function GET(req: Request) {
  // Keep request keys out of URLs and access logs. Recovery remains available
  // while publication is paused and never returns mutable report content.
  if (req.headers.has("Idempotency-Key")) {
    const reply = (body: object, status: number) => NextResponse.json(body, {
      status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie, Idempotency-Key" },
    });
    const session = await resolveSessionFromRequest(req);
    if (!session) return reply({ error: "Authentication required" }, 401);
    const requestId = requestKey(req, {});
    if (!requestId) return reply({ error: "Invalid request ID" }, 400);
    try {
      const receipt = await prisma.writeReceipt.findUnique({
        where: { actor_operation_requestId: { actor: session.phoneHash, operation: "report.create", requestId } },
        select: { entityId: true, createdAt: true },
      });
      if (!receipt) return reply({ error: "No receipt found" }, 404);
      const report = await prisma.citizenReport.findUnique({
        where: { id: receipt.entityId }, select: { id: true },
      });
      return reply({ reportId: receipt.entityId, acceptedAt: receipt.createdAt, removed: !report }, 200);
    } catch {
      return reply({ error: "Receipt lookup unavailable" }, 503);
    }
  }
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");
  let level = searchParams.get("level");
  if (level === "nation") level = "national";
  const state = searchParams.get("state");
  const district = searchParams.get("district");
  const city = searchParams.get("city");
  const town = searchParams.get("town");
  const village = searchParams.get("village");
  const q = searchParams.get("q");

  const reports = await prisma.citizenReport.findMany({
    omit: { topicTagsJson: true },
    where: {
      ...(type && TYPES.has(type) ? { type } : {}),
      ...(level && LEVELS.has(level) ? { locationLevel: level } : {}),
      ...(state ? { state: { contains: state } } : {}),
      ...(district ? { district: { contains: district } } : {}),
      ...(city ? { city: { contains: city } } : {}),
      ...(town ? { town: { contains: town } } : {}),
      ...(village ? { village: { contains: village } } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q } },
              { body: { contains: q } },
              { state: { contains: q } },
              { district: { contains: q } },
              { city: { contains: q } },
              { town: { contains: q } },
              { village: { contains: q } },
            ],
          }
        : {}),
    },
    orderBy: [{ upvotes: "desc" }, { createdAt: "desc" }],
    take: 80,
    include: {
      reactions: true,
      _count: { select: { reportVotes: true, reactions: true } },
    },
  });

  return NextResponse.json({
    reports: reports.filter(await linkedAuthors(reports)).map((r) => {
      const { reactions, ...rest } = r;
      const reactionCounts: Record<string, number> = {};
      for (const react of reactions) {
        reactionCounts[react.reaction] =
          (reactionCounts[react.reaction] ?? 0) + 1;
      }
      return {
        ...publicReport(rest),
        locationLabel: locationLabel(r),
        reactionCounts,
        voteCount: r._count.reportVotes,
        reactionTotal: r._count.reactions,
      };
    }),
  });
}

export async function POST(req: Request) {
  const paused = requireCapability("reports");
  if (paused) return paused;
  const body = (await req.json()) as Record<string, unknown>;
  const blockedMedia = checkMediaFields(body);
  if (blockedMedia) return blockedMedia;
  const gate = await guardAnonymousWrite({
    action: "report-create",
    body,
    req,
    phoneRequired: true,
    limit: 20,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);
  const terms = requireCivicPostTerms(body);
  if (!terms.ok) {
    return NextResponse.json({ error: terms.error }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const text =
    String(body.body ?? "").trim() || title;
  const type = String(body.type ?? "problem");
  const locationLevelRaw = String(body.locationLevel ?? "city");
  const locationLevel =
    locationLevelRaw === "nation" ? "national" : locationLevelRaw;
  const voterKey = body.voterKey ? String(body.voterKey) : null;
  if (!voterKey) {
    return NextResponse.json(
      { error: "Verify your phone to post" },
      { status: 401 },
    );
  }
  const publicAuthor = await publicAuthorFromVoterKey(voterKey);
  if (!publicAuthor) {
    return NextResponse.json(
      { error: "Verify your phone to post" },
      { status: 401 },
    );
  }

  if (body.expectedAnonId !== undefined && body.expectedAnonId !== publicAuthor.authorAnonId) {
    return NextResponse.json({ code: "ACCOUNT_CHANGED", error: "Account changed. Reload before publishing." }, { status: 409 });
  }
  if (!title) {
    return NextResponse.json({ error: "title required" }, { status: 400 });
  }
  if (!TYPES.has(type) || !LEVELS.has(locationLevel)) {
    return NextResponse.json(
      { error: "Invalid type or location level" },
      { status: 400 },
    );
  }

  const media = parseOptionalMedia(body);
  if (media.error) {
    return NextResponse.json({ error: media.error }, { status: 400 });
  }

  const key = requestKey(req, body);
  if (!key) return NextResponse.json({ error: "A request ID is required. Update your client." }, { status: 400 });
  const topics = collectTopicHashtags({ hashtags: body.hashtags ?? body.tags, texts: [title, text] });
  const result = await publishReport(prisma, voterKey, key, {
      type,
      title,
      body: text,
      locationLevel,
      village: body.village ? String(body.village).trim() : null,
      town: body.town ? String(body.town).trim() : null,
      city: body.city ? String(body.city).trim() : null,
      block: body.block ? String(body.block).trim() : null,
      district: body.district ? String(body.district).trim() : null,
      state: body.state ? String(body.state).trim() : null,
      country: String(body.country ?? "India").trim() || "India",
      authorLabel: publicAuthor.authorLabel,
      authorAnonId: publicAuthor.authorAnonId,
      mediaUrl: media.mediaUrl,
      mediaType: media.mediaType,
  }, topics);
  if (result.kind === "conflict") {
    return NextResponse.json({ error: "Request ID already used for different content" }, { status: 409 });
  }
  if (result.kind === "removed") {
    return NextResponse.json({ error: "Previously published report was removed" }, { status: 410 });
  }
  scheduleProjections();
  return NextResponse.json({
    report: { ...publicReport(result.report), locationLabel: locationLabel(result.report) },
    replayed: result.kind === "existing",
  }, { status: result.kind === "created" ? 201 : 200 });
}
