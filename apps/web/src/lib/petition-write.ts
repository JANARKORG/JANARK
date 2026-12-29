import { petitions } from "./petition-policy";
import { petitionVersionId, signatureReceipt } from "./public-demand";
import { enqueue } from "./outbox";
import type { PrismaClient, Prisma } from "@/generated/prisma/client";

export const unsignedDemand = (id: string) => ({
  id,
  status: { in: petitions.unsignedChanges },
  supportCount: 0,
  supports: { none: {} },
});

export async function recordSupport(
  db: PrismaClient,
  data: Omit<Prisma.DemandSupportUncheckedCreateInput, "revision">,
  versionId: string,
) {
  const { demandId: id, voterKey } = data;
  return db.$transaction(async (tx) => {
    const demand = await tx.publicDemand.findUnique({ where: { id } });
    if (!demand) return { kind: "missing" } as const;
    if (versionId !== petitionVersionId(id, demand.revision)) return { kind: "stale" } as const;
    // Fail closed even on a database built without the migration triggers.
    const version = await tx.petitionVersion.findUnique({
      where: { demandId_revision: { demandId: id, revision: demand.revision } },
      select: { snapshot: true },
    });
    if (!version?.snapshot) throw new Error("Petition version unavailable");
    const snapshot = JSON.parse(version.snapshot);
    if (!snapshot.ask || Object.entries(snapshot).some(([key, value]) =>
      demand[key as keyof typeof demand] !== value)) {
      throw new Error("Unversioned petition change");
    }
    const existing = await tx.demandSupport.findUnique({
      where: { demandId_voterKey: { demandId: id, voterKey } },
      select: { demandId: true, revision: true, createdAt: true },
    });
    if (existing) {
      return { kind: "existing", demand, receipt: signatureReceipt(existing) } as const;
    }
    if (!petitions.signature.from.includes(demand.status)) {
      return { kind: "closed" } as const;
    }
    const support = await tx.demandSupport.create({
      data: { ...data, revision: demand.revision },
      select: { demandId: true, revision: true, createdAt: true },
    });
    const updated = await tx.publicDemand.update({
      where: { id },
      data: { supportCount: { increment: 1 }, status: petitions.signature.to },
    });
    await enqueue(tx, "petition", id, "support");
    return { kind: "created", demand: updated, receipt: signatureReceipt(support) } as const;
  });
}

export async function editPetition(
  db: PrismaClient,
  id: string,
  revision: number,
  fields: { title: string; body: string; ask: string },
) {
  return db.$transaction(async (tx) => {
    const [updated] = await tx.publicDemand.updateManyAndReturn({
      where: { ...unsignedDemand(id), revision },
      data: { ...fields, revision: { increment: 1 } },
    });
    if (!updated) return null;
    await enqueue(tx, "petition", id, "refresh");
    return updated;
  });
}

// The route verifies ownership first. Bind the write to the same owner and wording.
export async function closePetition(
  db: PrismaClient,
  expected: { id: string; revision: number; authorHash: string | null; authorAnonId: string | null },
) {
  const { id, revision, authorHash, authorAnonId } = expected;
  if (!authorHash && !authorAnonId) return null;
  return db.$transaction(async tx => {
    const [closed] = await tx.publicDemand.updateManyAndReturn({
      where: { id, revision, authorHash, authorAnonId, status: { in: petitions.ownerClose.from } },
      data: { status: petitions.ownerClose.to },
    });
    if (closed) await enqueue(tx, "petition", id, "refresh");
    return closed ?? null;
  });
}
