import { createHash } from "node:crypto";
import { Types } from "mongoose";
import type { ProjectionJob } from "@/generated/prisma/client";
import { prisma } from "./db";
import { loadFeedFromSqlite } from "./feed-from-sqlite";
import { normalizeHashtag, isNoiseTrendTerm, storedTopicTags, topicTagsOnly } from "./hashtags";
import { connectMongo } from "./mongo";
import { Activity, FeedPost, Trend } from "./mongo-models";
import { syncIssueLiveMetrics } from "./services";

// Atomic watermark per term. The dispatcher delivers jobs in SQL sequence order.
async function trend(raw: string, by: number, category: string | undefined, seq: number) {
  const clean = normalizeHashtag(raw);
  if (!clean || isNoiseTrendTerm(raw)) return;
  const term = "#" + clean;
  await Trend.collection.updateOne({ term }, [{ $set: {
    score: { $cond: [
      { $gte: [{ $ifNull: ["$civicSeq", 0] }, seq] }, "$score",
      { $add: [{ $ifNull: ["$score", 0] }, by] },
    ] },
    civicSeq: { $max: [{ $ifNull: ["$civicSeq", 0] }, seq] },
    ...(category ? { category: { $ifNull: ["$category", category] } } : {}),
    createdAt: { $ifNull: ["$createdAt", "$$NOW"] }, updatedAt: "$$NOW",
  } }], { upsert: true });
}

export async function projectCivic(job: ProjectionJob) {
  await connectMongo();
  const { kind, entityId, effect } = job;
  const [card] = await loadFeedFromSqlite({ limit: 1, typeRaw: kind, entityId });
  const prefix = kind === "report" ? "reports" : kind === "petition" ? "petitions" : "vote";
  const href = "/" + prefix + "/" + entityId;
  const filter = { refId: entityId, href };
  if (!card || effect === "remove") {
    await FeedPost.deleteMany(filter);
    await Activity.deleteMany({ href });
    return;
  }
  const { _id: synthetic, publicId, ...rest } = card;
  if (!synthetic || card.href !== href) throw new Error("Unexpected projection source");
  const seed = { ...rest, ...(publicId ? { publicId } : {}), updatedAt: new Date() };
  // Preserve fields only available in older Mongo mirrors (creator and custom tags).
  // Dollar-prefixed user text must remain literal in the update pipeline.
  const refresh = kind === "report" || kind === "petition"
    ? { title: card.title, body: card.body, excerpt: card.excerpt, votes: card.votes, hot: true }
    : { votes: card.votes, hot: true };
  await FeedPost.collection.updateOne(filter, [{ $replaceWith: {
    $cond: [
      { $gt: [{ $ifNull: ["$civicSeq", 0] }, job.id] }, "$$ROOT",
      { $mergeObjects: [{ $literal: seed }, "$$ROOT", { $literal: refresh }, { civicSeq: job.id }] },
    ],
  } }], { upsert: true });

  if (kind === "proposal") {
    const proposal = await prisma.proposal.findUnique({ where: { id: entityId } });
    if (proposal?.issueSlug) await syncIssueLiveMetrics(proposal.issueSlug);
    if (effect === "vote") await trend(card.title?.split(" ")[0] || "Vote", 1, undefined, job.id);
  }
  if (effect === "publish") {
    const source = await prisma.citizenReport.findUnique({ where: { id: entityId } });
    if (source) {
      for (const tag of topicTagsOnly(storedTopicTags(source.topicTagsJson))) {
        await trend(tag, 2, "report", job.id);
      }
    }
  }
  if (effect === "refresh") return;
  const summary = effect === "publish" ? "Report: " + card.title
    : effect === "reaction" ? "Reaction on: " + card.title
    : effect === "endorsement" ? "Report feedback: " + card.title
    : effect === "support" ? "Signed petition: " + card.title : "Vote cast on " + card.title;
  const _id = new Types.ObjectId(createHash("sha256")
    .update(["janark", kind, entityId, job.id].join(":")).digest("hex").slice(0, 24));
  await Activity.collection.updateOne({ _id }, { $setOnInsert: {
    kind: effect === "publish" ? "issue" : effect === "reaction" ? "discussion" : "vote", summary, href,
    createdAt: job.createdAt, updatedAt: job.createdAt,
  } }, { upsert: true });
}
