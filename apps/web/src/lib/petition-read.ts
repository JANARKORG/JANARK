import { prisma } from "./db";

// Old deployments have no reliable link between a signature and published wording.
export async function petitionVersionsAvailable() {
  if (!prisma.petitionVersion) return false;
  const [row] = await prisma.$queryRaw<{ ready: bigint }[]>`
    SELECT (
      EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='PetitionVersion')
      AND (SELECT count(*) FROM pragma_table_info('PublicDemand')
           WHERE name IN ('revision', 'historicalSupportCount')) = 2
      AND EXISTS(SELECT 1 FROM pragma_table_info('DemandSupport') WHERE name='revision')
    ) AS ready`;
  return Boolean(row.ready);
}

export function petitionFields(versioned: boolean) {
  return {
    id: true, publicId: true, title: true, body: true, ask: true, target: true,
    targetDetail: true, category: true, status: true, locationLevel: true,
    village: true, town: true, city: true, block: true, district: true, state: true,
    country: true, authorLabel: true, authorAnonId: true, authorHash: true,
    mediaUrl: true, mediaType: true, supportCount: true, upvotes: true,
    downvotes: true, commentCount: true, createdAt: true, updatedAt: true,
    ...(versioned ? { revision: true, historicalSupportCount: true } as const : {}),
  } as const;
}
