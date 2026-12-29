import type { Prisma, PrismaClient, ProjectionJob } from "@/generated/prisma/client";

export function enqueue(
  tx: Prisma.TransactionClient,
  kind: "report" | "petition" | "proposal",
  entityId: string,
  effect: "publish" | "refresh" | "remove" | "support" | "vote" | "reaction" | "endorsement",
) {
  return tx.projectionJob.create({ data: { kind, entityId, effect } });
}

// Process the oldest event first. Attempts fence an expired worker's acknowledgement.
// Never hold SQLite's write lock while making a network call.
export async function drain(
  db: PrismaClient,
  deliver: (job: ProjectionJob) => Promise<void>,
  limit = 25,
) {
  let delivered = 0;
  while (delivered < limit) {
    const next = await db.projectionJob.findFirst({
      where: { deliveredAt: null }, orderBy: { id: "asc" },
    });
    if (!next || next.availableAt.getTime() > Date.now()) break;
    const claim = await db.projectionJob.updateMany({
      where: { id: next.id, deliveredAt: null, attempts: next.attempts, availableAt: { lte: new Date() } },
      data: { attempts: { increment: 1 }, availableAt: new Date(Date.now() + 60_000) },
    });
    if (!claim.count) break;
    const where = { id: next.id, deliveredAt: null, attempts: next.attempts + 1 };
    try {
      await deliver(next);
    } catch {
      const delay = Math.min(60, 2 ** Math.min(next.attempts, 6));
      await db.projectionJob.updateMany({
        where, data: { availableAt: new Date(Date.now() + delay * 1000) },
      });
      return { delivered, failed: next.id };
    }
    const ack = await db.projectionJob.updateMany({ where, data: { deliveredAt: new Date() } });
    if (!ack.count) break;
    delivered++;
  }
  return { delivered, failed: null };
}

// Repair one known source without repeating trends or publishing a new activity.
export async function requestRefresh(db: PrismaClient, kind: string, entityId: string) {
  return db.$transaction(async (tx) => {
    const lookup = { where: { id: entityId }, select: { id: true } } as const;
    const row = kind === "report" ? await tx.citizenReport.findUnique(lookup)
      : kind === "petition" ? await tx.publicDemand.findUnique(lookup)
      : kind === "proposal" ? await tx.proposal.findUnique(lookup) : null;
    if (!row || (kind !== "report" && kind !== "petition" && kind !== "proposal")) {
      throw new Error("Unknown projection source");
    }
    return enqueue(tx, kind, row.id, "refresh");
  });
}
