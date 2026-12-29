import { commentVisibilityReady } from "@/lib/comment-visibility";
import { prisma } from "@/lib/db";
import { isValidUploadKey } from "@/lib/object-storage/types";

// Match the stored attachment, including absolute links and historic portal URLs.
// Never fetch a URL supplied by a commenter.
function attachmentKey(value: string): string | null {
  try {
    const path = decodeURIComponent(new URL(value, "https://janark.invalid").pathname);
    const match = /^\/(?:unreleased\/)?(?:api\/)?uploads\/([^/]+)\/?$/i.exec(path);
    return match && isValidUploadKey(match[1]) ? match[1].trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

async function legacyPreviewAllowed() {
  if (process.env.NODE_ENV !== "development") return false;
  const objects = await prisma.$queryRaw<{ name: string }[]>`
    SELECT name FROM sqlite_master WHERE name IN (
      'EngagementComment', '_prisma_migrations', 'ReviewEvent', 'ReviewAccess',
      'CommentHold', 'restrict_comment', 'restore_comment'
    )
  `;
  const names = new Set(objects.map((row) => row.name));
  if (!names.delete("EngagementComment")) return false;
  if (names.delete("_prisma_migrations")) {
    const recorded = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM _prisma_migrations
      WHERE migration_name >= '20261229130000_moderation_history'
    `;
    if (Number(recorded[0]?.n) !== 0) return false;
  }
  return names.size === 0;
}

export async function canDeliverUpload(key: string): Promise<boolean> {
  if (!await commentVisibilityReady()) return legacyPreviewAllowed();
  // Holds overlap. A shared object stays unavailable until the last hold clears.
  const held = await prisma.$queryRaw<{ mediaUrl: string }[]>`
    SELECT DISTINCT c.mediaUrl FROM CommentHold h
    JOIN EngagementComment c ON c.id = h.commentId
    WHERE c.mediaUrl IS NOT NULL
  `;
  return !held.some(({ mediaUrl }) => attachmentKey(mediaUrl) === key.toLowerCase());
}
