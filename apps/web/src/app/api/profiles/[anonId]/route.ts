import { capabilities } from "@/lib/capabilities";
import { avatarFor } from "@/lib/avatars";
import { parseSettingsJson } from "@/lib/user-preferences";
import { followCounts } from "@/lib/profile-graph";
import { liveJson } from "@/lib/http";
import { confirmedVotes } from "@/lib/feed-from-sqlite";
import { petitionVersionsAvailable } from "@/lib/petition-read";
import { prisma } from "@/lib/db";
import { connectMongo } from "@/lib/mongo";
import { Discussion, FeedPost } from "@/lib/mongo-models";
import {
  authoredBy,
  civicAuthorsReady,
  displayAnonLabel,
  identityByAnonId,
  isValidAnonId,
} from "@/lib/identity";
import { publicMeme, score } from "@/lib/memes";
import { resolveSessionFromRequest } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type Ctx = { params: Promise<{ anonId: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    return await loadProfile(req, ctx);
  } catch {
    console.error("[profiles] Could not load profile data");
    return liveJson({ error: "Profile temporarily unavailable" }, { status: 503 });
  }
}

async function loadProfile(req: Request, ctx: Ctx) {
  const { anonId: raw } = await ctx.params;
  const anonId = raw.toLowerCase();
  if (!isValidAnonId(anonId)) {
    return liveJson({ error: "Invalid anonymity ID" }, { status: 400 });
  }

  const identity = await identityByAnonId(anonId);
  if (!identity) {
    return liveJson({ error: "Profile not found" }, { status: 404 });
  }

  const phoneHash = identity.phoneHash;
  const owner = authoredBy(anonId, phoneHash);
  const label = displayAnonLabel(anonId);

  const session = await resolveSessionFromRequest(req);
  let viewerAnonId: string | null = null;
  if (session?.phoneHash) {
    const viewer = await prisma.phoneIdentity.findUnique({
      where: { phoneHash: session.phoneHash },
      select: { anonId: true },
    });
    viewerAnonId = viewer?.anonId ?? null;
  }

  const [versioned, hasAuthors] = await Promise.all([petitionVersionsAvailable(), civicAuthorsReady()]);
  const isSelf = viewerAnonId === anonId;
  const authorFields = { id: true, title: true, authorLabel: true, authorAnonId: true, createdAt: true } as const;
  const [
    memes,
    reports,
    demands,
    notices,
    memeVotes,
    reportReactions,
    reportVotes,
    demandSupports,
    proposalVotes,
    noticeSignatures,
    graph,
    issues,
    proposals,
    shares,
    viewerFollowsRow,
  ] = await Promise.all([
    prisma.meme.findMany({
      where: owner,
      include: { tags: { include: { hashtag: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.citizenReport.findMany({
      select: { ...authorFields, type: true, upvotes: true },
      where: owner,
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.publicDemand.findMany({
      select: { ...authorFields, ask: true, supportCount: true,
        ...(versioned ? { historicalSupportCount: true } as const : {}) },
      where: owner,
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.notice.findMany({
      where: { authorAnonId: anonId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.memeVote.findMany({
      where: { voterKey: phoneHash },
      include: { meme: { select: { id: true, title: true, imageUrl: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.reportReaction.findMany({
      where: { voterKey: phoneHash },
      include: {
        report: { select: { id: true, title: true, type: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.reportVote.findMany({
      where: { voterKey: phoneHash },
      include: {
        report: { select: { id: true, title: true, type: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    isSelf && versioned ? prisma.demandSupport.findMany({
      where: { voterKey: phoneHash, revision: { gt: 0 } },
      select: {
        id: true, demandId: true, createdAt: true,
        demand: { select: { id: true, title: true, ask: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }) : [],
    isSelf ? prisma.vote.findMany({
      where: { voterKey: phoneHash },
      include: {
        proposal: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }) : [],
    isSelf ? prisma.signature.findMany({
      where: { signerKey: phoneHash },
      include: {
        notice: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }) : [],
    followCounts(anonId),
    hasAuthors ? prisma.issue.findMany({
      where: { attribution: { anonId } }, select: { id: true, slug: true, title: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 50,
    }) : [],
    hasAuthors ? prisma.proposal.findMany({
      where: { attribution: { anonId } }, select: { id: true, title: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 50,
    }) : [],
    prisma.communityShare.findMany({
      where: owner, select: { id: true, caption: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 50,
    }),
    viewerAnonId
      ? prisma.anonFollow.findUnique({
          where: {
            followerId_followingId: {
              followerId: viewerAnonId,
              followingId: anonId,
            },
          },
        })
      : Promise.resolve(null),
  ]);

  const mongo = await connectMongo().then(() => Promise.all([
    Discussion.find({ $or: owner.OR }).sort({ createdAt: -1 }).limit(50)
      .select("body kind author authorAnonId issueSlug feedPostId createdAt").lean(),
    FeedPost.find({ $or: owner.OR, href: /^\/p\// }).sort({ createdAt: -1 }).limit(50)
      .select("title publicId createdAt").lean(),
  ])).catch(() => null);
  // Issue discussions also have a durable SQL copy. Read just one source
  // to avoid counting the same contribution twice.
  const discussions = mongo?.[0] ?? (await prisma.comment.findMany({
    where: { authorAnonId: anonId },
    orderBy: { createdAt: "desc" }, take: 50,
    select: { id: true, body: true, author: true, authorAnonId: true,
      issueSlug: true, kind: true, createdAt: true },
  })).map(row => ({ ...row, _id: row.id, feedPostId: null }));
  const represented = new Set(discussions.map(d => String(d.feedPostId)));
  const standalone = (mongo?.[1] ?? []).filter(d => !represented.has(String(d._id)));

  const posts = {
    standalone: standalone.map(d => ({
      id: String(d._id), title: d.title, href: "/p/" + (d.publicId || d._id), createdAt: d.createdAt,
    })),
    issues: issues.map(i => ({ ...i, href: "/issues/" + i.slug })),
    proposals: proposals.map(p => ({ ...p, href: "/vote/" + p.id })),
    shares: shares.map(s => ({
      id: s.id, title: s.caption, href: "/share/" + s.id, createdAt: s.createdAt,
    })),
    memes: memes.map((m) => {
      const pub = publicMeme(m);
      return {
        id: pub.id,
        title: pub.title,
        caption: pub.caption,
        imageUrl: pub.imageUrl,
        authorLabel: pub.authorLabel,
        authorAnonId: pub.authorAnonId ?? anonId,
        upvotes: pub.upvotes,
        downvotes: pub.downvotes,
        score: score(pub.upvotes, pub.downvotes),
        tags: m.tags.map((t) => t.hashtag.tag),
        href: `/memes/${pub.id}`,
        createdAt: pub.createdAt,
      };
    }),
    reports: reports.map((pub) => {
      return {
        id: pub.id,
        type: pub.type,
        title: pub.title,
        authorLabel: pub.authorLabel,
        authorAnonId: pub.authorAnonId ?? anonId,
        upvotes: pub.upvotes,
        href: `/reports/${pub.id}`,
        createdAt: pub.createdAt,
      };
    }),
    demands: demands.map((rest) => {
      return {
        id: rest.id,
        title: rest.title,
        ask: rest.ask,
        supportCount: confirmedVotes(rest),
        authorLabel: rest.authorLabel,
        authorAnonId: rest.authorAnonId ?? anonId,
        href: `/petitions/${rest.id}`,
        createdAt: rest.createdAt,
      };
    }),
    notices: notices.map((n) => ({
      id: n.id,
      title: n.title,
      target: n.target,
      signatures: n.signatures,
      author: n.author,
      authorAnonId: n.authorAnonId ?? anonId,
      href: `/notice/${n.id}`,
      createdAt: n.createdAt,
    })),
    discussions: discussions.map((d) => ({
      id: String(d._id),
      body: d.body,
      kind: d.kind,
      author: d.author,
      authorAnonId: d.authorAnonId ?? anonId,
      issueSlug: d.issueSlug,
      feedPostId: d.feedPostId,
      href: d.issueSlug
        ? `/issues/${d.issueSlug}`
        : d.feedPostId
          ? "/p/" + d.feedPostId
          : "/feed",
      createdAt: d.createdAt,
    })),
  };

  const reactions = {
    memeVotes: memeVotes.map((v) => ({
      id: v.id,
      choice: v.value === 1 ? "upvote" : "downvote",
      title: v.meme.title,
      href: `/memes/${v.memeId}`,
      createdAt: v.createdAt,
    })),
    reportReactions: reportReactions.map((r) => ({
      id: r.id,
      reaction: r.reaction,
      title: r.report.title,
      type: r.report.type,
      href: `/reports/${r.reportId}`,
      createdAt: r.createdAt,
    })),
    reportVotes: reportVotes.map((v) => ({
      id: v.id,
      choice: v.choice,
      title: v.report.title,
      href: `/reports/${v.reportId}`,
      createdAt: v.createdAt,
    })),
    demandSupports: demandSupports.map((s) => ({
      id: s.id,
      title: s.demand.title,
      ask: s.demand.ask,
      href: `/petitions/${s.demandId}`,
      createdAt: s.createdAt,
    })),
    proposalVotes: proposalVotes.map((v) => ({
      id: v.id,
      choice: v.choice,
      title: v.proposal.title,
      href: `/vote/${v.proposalId}`,
      createdAt: v.createdAt,
    })),
    noticeSignatures: noticeSignatures.map((s) => ({
      id: s.id,
      title: s.notice.title,
      href: `/notice/${s.noticeId}`,
      createdAt: s.createdAt,
    })),
  };

  const counts = {
    posts:
      posts.standalone.length + posts.issues.length + posts.proposals.length + posts.shares.length +
      posts.memes.length +
      posts.reports.length +
      posts.demands.length +
      posts.notices.length +
      posts.discussions.length,
    reactions:
      reactions.memeVotes.length +
      reactions.reportReactions.length +
      reactions.reportVotes.length +
      reactions.demandSupports.length +
      reactions.proposalVotes.length +
      reactions.noticeSignatures.length,
    ...graph,
    memberSince: identity.createdAt,
  };

  const settings = await prisma.phoneSettings.findUnique({ where: { phoneHash }, select: { prefsJson: true } });
  const { avatarId, highlight } = parseSettingsJson(settings?.prefsJson);
  return liveJson({
    discussionsUnavailable: mongo === null,
    profile: {
      anonId,
      avatarId: avatarFor(anonId, avatarId),
      highlight,
      canEditAvatar: Boolean(isSelf && capabilities().features.preferences),
      label,
      memberSince: identity.createdAt,
      // never expose phoneHash / phoneHint publicly
    },
    counts,
    follow: {
      viewerFollows: Boolean(viewerFollowsRow),
      isSelf: Boolean(viewerAnonId && viewerAnonId === anonId),
    },
    posts,
    reactions,
  });
}
