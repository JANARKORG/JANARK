import { requireCapability, checkMediaFields } from "@/lib/capabilities";
import { publication, publicBallot, definitionsAvailable } from "@/lib/ballot-definition";
import { validOptions } from "@/lib/ballot";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { connectMongo } from "@/lib/mongo";
import {
  bumpMongoStats,
  bumpTopicTrends,
  mapProposal,
  recordActivity,
  mirrorFeedCard,
} from "@/lib/services";
import { guardAnonymousWrite } from "@/lib/anti-bot";
import { guardFail } from "@/lib/http";
import { requireCivicPostTerms } from "@/lib/civic-post-terms";
import { parseOptionalMedia } from "@/lib/media";
import { civicAuthorsReady, publicAuthorFromVoterKey } from "@/lib/identity";
import { allocatePublicPostId } from "@/lib/public-id";
import {
  buildFeedTags,
  collectTopicHashtags,
} from "@/lib/hashtags";
import { ensureHashtagCatalog } from "@/lib/ensure-hashtags";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function slugify(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export async function GET() {
  const available = await definitionsAvailable(prisma);
  const orderBy = { totalVotes: "desc" } as const;
  const proposals = available
    ? await prisma.proposal.findMany({ orderBy, include: { ballotDefinition: true } })
    : (await prisma.proposal.findMany({ orderBy })).map(p => ({ ...p, ballotDefinition: null }));
  return NextResponse.json({
    proposals: proposals.map(p => ({ ...mapProposal(p), ballot: publicBallot(p, p.ballotDefinition) })),
  });
}

export async function POST(req: Request) {
  const paused = requireCapability("proposals");
  if (paused) return paused;
  const body = (await req.json()) as Record<string, unknown>;
  const blockedMedia = checkMediaFields(body);
  if (blockedMedia) return blockedMedia;
  const gate = await guardAnonymousWrite({
    action: "proposal-create",
    body,
    req,
    phoneRequired: true,
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);
  const terms = requireCivicPostTerms(body);
  if (!terms.ok) {
    return NextResponse.json({ error: terms.error }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const description =
    String(body.description ?? "").trim() ||
    "Open civic vote for public signal.";
  if (!title) {
    return NextResponse.json({ error: "title required" }, { status: 400 });
  }

  let id = slugify(title) || `proposal-${Date.now()}`;
  if (await prisma.proposal.findUnique({ where: { id } })) {
    id = `${id}-${Date.now().toString(36)}`;
  }

  const voteType = body.voteType ?? "likert";
  if (voteType !== "likert" && voteType !== "checklist" && voteType !== "preference") {
    return NextResponse.json({ error: "Unknown ballot type" }, { status: 400 });
  }
  if (voteType !== "likert" && !validOptions(body.options)) {
    return NextResponse.json({ error: "Invalid ballot options" }, { status: 400 });
  }

  const definition = publication(body);
  if (!definition) return NextResponse.json({ error: "Invalid UTC ballot window or eligibility" }, { status: 400 });
  if (!await definitionsAvailable(prisma)) {
    return NextResponse.json({ error: "Poll publication is paused" }, { status: 503 });
  }
  const media = parseOptionalMedia(body);
  if (media.error) {
    return NextResponse.json({ error: media.error }, { status: 400 });
  }

  if (!await civicAuthorsReady()) {
    return NextResponse.json({ error: "Publishing temporarily unavailable" }, { status: 503 });
  }
  const author = await publicAuthorFromVoterKey(String(body.voterKey ?? ""));
  if (!author) return NextResponse.json({ error: "Profile required" }, { status: 401 });
  const publicId = await allocatePublicPostId();

  const proposal = await prisma.proposal.create({
    data: {
      attribution: { create: { anonId: author.authorAnonId } },
      id,
      publicId,
      title,
      description,
      benefits: JSON.stringify(
        Array.isArray(body.benefits) ? body.benefits : ["Public mandate"],
      ),
      argumentsFor: JSON.stringify(
        Array.isArray(body.argumentsFor)
          ? body.argumentsFor
          : ["Citizen-led reform"],
      ),
      argumentsAgainst: JSON.stringify(
        Array.isArray(body.argumentsAgainst)
          ? body.argumentsAgainst
          : ["Needs careful design"],
      ),
      ballotDefinition: { create: definition },
      voteType,
      options: voteType === "likert" ? null : JSON.stringify(body.options),
      results: null,
      totalVotes: 0,
      issueSlug:
        typeof body.issueSlug === "string" && body.issueSlug.trim()
          ? body.issueSlug.trim()
          : null,
      locationLevel: body.locationLevel
        ? String(body.locationLevel)
        : "national",
      town: body.town ? String(body.town).trim() : null,
      city: body.city ? String(body.city).trim() : null,
      district: body.district ? String(body.district).trim() : null,
      state: body.state ? String(body.state).trim() : null,
      country: String(body.country ?? "India").trim() || "India",
      mediaUrl: media.mediaUrl,
      mediaType: media.mediaType,
    },
  });

  const topics = collectTopicHashtags({
    hashtags: body.hashtags ?? body.tags,
    texts: [title, description],
  });
  await ensureHashtagCatalog(topics);
  await connectMongo();
  await mirrorFeedCard({
    type: "proposal",
    title,
    excerpt: description.slice(0, 200),
    publicId,
    href: `/vote/${id}`,
    meta: "Open vote · new",
    votes: 0,
    hot: true,
    tags: buildFeedTags(["vote"], topics),
    refId: id,
    author: author.authorLabel,
    authorAnonId: author.authorAnonId,
    mediaUrl: media.mediaUrl ?? undefined,
    mediaType: media.mediaType ?? undefined,
  });
  await bumpTopicTrends(topics, 2, "vote");
  await recordActivity({
    kind: "proposal",
    summary: `New proposal: ${title}`,
    href: `/vote/${id}`,
  });
  await bumpMongoStats({ activeProposals: 1, citizens: 1 });

  return NextResponse.json({ proposal: { ...mapProposal(proposal), ballot: publicBallot(proposal, definition) } }, { status: 201 });
}
