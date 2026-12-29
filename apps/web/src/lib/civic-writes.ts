import { ballotState, definitionsAvailable } from "./ballot-definition";
import { ballotChoice, tallyBallots } from "./ballot";
import { createHmac } from "node:crypto";
import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { allocatePublicPostId } from "./public-id";
import { enqueue } from "./outbox";

export function requestKey(req: Request, body: Record<string, unknown>) {
  const key = req.headers.get("Idempotency-Key") ?? body.requestId;
  return typeof key === "string" && /^[a-zA-Z0-9_-]{16,100}$/.test(key) ? key : null;
}

function fingerprint(actor: string, value: unknown) {
  const secret = process.env.PHONE_HASH_SALT;
  if (!secret && process.env.NODE_ENV === "production") throw new Error("Missing receipt secret");
  return createHmac("sha256", secret || "local-receipts")
    .update(JSON.stringify(["receipt-v1", actor, value])).digest("hex");
}

export async function publishReport(
  db: PrismaClient,
  actor: string,
  requestId: string,
  fields: Prisma.CitizenReportUncheckedCreateInput,
  topics: string[],
) {
  const key = { actor, operation: "report.create", requestId };
  const digest = fingerprint(actor, [fields, topics]);
  return db.$transaction(async (tx) => {
    const prior = await tx.writeReceipt.findUnique({ where: { actor_operation_requestId: key } });
    if (prior) {
      if (prior.fingerprint !== digest) return { kind: "conflict" } as const;
      const report = await tx.citizenReport.findUnique({ where: { id: prior.entityId } });
      return report ? { kind: "existing", report } as const : { kind: "removed" } as const;
    }
    const report = await tx.citizenReport.create({
      data: { ...fields, authorHash: actor, publicId: await allocatePublicPostId(new Date(), tx),
        topicTagsJson: JSON.stringify(topics) },
    });
    for (const tag of topics) {
      await tx.hashtag.upsert({ where: { tag }, create: { tag }, update: {} });
    }
    await tx.writeReceipt.create({ data: { ...key, fingerprint: digest, entityId: report.id } });
    await enqueue(tx, "report", report.id, "publish");
    return { kind: "created", report } as const;
  });
}

export async function castBallot(
  db: PrismaClient, proposalId: string, voterKey: string, choice: string | string[], requestId: string,
  definitionId?: unknown,
) {
  const key = { actor: voterKey, operation: "ballot.cast", requestId };
  const digest = fingerprint(voterKey, [proposalId, choice]);
  return db.$transaction(async (tx) => {
    const prior = await tx.writeReceipt.findUnique({ where: { actor_operation_requestId: key } });
    if (prior) return prior.fingerprint === digest ? "existing" : "conflict";
    if (!await definitionsAvailable(tx)) return "review";
    const definition = await tx.ballotDefinition.findUnique({ where: { proposalId } });
    const state = ballotState(definition);
    if (state !== "open") return state;
    if (definitionId !== undefined && definitionId !== proposalId + ":" + definition?.policyVersion) return "invalid";
    const proposal = await tx.proposal.findUnique({
      where: { id: proposalId }, select: { voteType: true, options: true },
    });
    if (!proposal || ballotChoice(proposal, choice) === null) return "invalid";
    const where = { proposalId_voterKey: { proposalId, voterKey } };
    const previous = await tx.vote.findUnique({ where });
    const value = JSON.stringify(choice);
    await tx.vote.upsert({ where, update: { choice: value }, create: { proposalId, voterKey, choice: value } });
    const rows = await tx.vote.findMany({ where: { proposalId }, select: { choice: true } });
    const { liveVotes: totalVotes } = tallyBallots(proposal, rows);
    await tx.proposal.update({ where: { id: proposalId }, data: { totalVotes } });
    await tx.writeReceipt.create({ data: { ...key, fingerprint: digest, entityId: proposalId } });
    await enqueue(tx, "proposal", proposalId, previous ? "refresh" : "vote");
    return "recorded";
  });
}
