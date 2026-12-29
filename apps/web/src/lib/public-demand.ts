import { capabilities } from "./capabilities";
import { petitions } from "./petition-policy";
import type { PublicDemand } from "@/generated/prisma/client";

export function petitionVersionId(id: string, revision: number) {
  return id + ":" + revision;
}

export function signatureReceipt(row: { demandId: string; revision: number; createdAt: Date }) {
  return {
    versionId: row.revision === 0 ? null : petitionVersionId(row.demandId, row.revision),
    wording: row.revision === 0 ? "unknown" : "recorded",
    signedAt: row.createdAt,
  };
}

/** Share one explicit response shape across list, detail, signing and editing. */
type ReadDemand = Omit<PublicDemand, "revision" | "historicalSupportCount"> &
  Partial<Pick<PublicDemand, "revision" | "historicalSupportCount">>;

export function publicDemand(row: ReadDemand) {
  const revision = row.revision ?? null;
  const historical = row.historicalSupportCount ?? row.supportCount;
  return {
    id: row.id,
    versionId: revision ? petitionVersionId(row.id, revision) : null,
    revision,
    policyVersion: petitions.version,
    signingPaused: !capabilities().features.petitions,
    acceptingSignatures: capabilities().features.petitions && Boolean(revision) && petitions.signature.from.includes(row.status),
    historicalSupportCount: historical,
    currentVersionSupportCount: Math.max(0, row.supportCount - historical),
    publicId: row.publicId,
    title: row.title,
    body: row.body,
    ask: row.ask,
    target: row.target,
    targetDetail: row.targetDetail,
    category: row.category,
    status: row.status,
    locationLevel: row.locationLevel,
    village: row.village,
    town: row.town,
    city: row.city,
    block: row.block,
    district: row.district,
    state: row.state,
    country: row.country,
    authorLabel: row.authorLabel,
    authorAnonId: row.authorAnonId,
    mediaUrl: row.mediaUrl,
    mediaType: row.mediaType,
    supportCount: row.supportCount,
    upvotes: row.upvotes,
    downvotes: row.downvotes,
    commentCount: row.commentCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
