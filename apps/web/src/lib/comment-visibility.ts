import { prisma } from "@/lib/db";

// Legacy SQLite installations must not return unfiltered threads or accept
// a comment write that cannot subsequently be read through the safety filter.
export async function commentVisibilityReady(): Promise<boolean> {
  try {
    const [row] = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM sqlite_master
      WHERE (type = 'table' AND name = 'CommentHold')
         OR (type = 'trigger' AND name IN (
           'restrict_comment', 'restore_comment', 'held_comment_no_reply', 'held_comment_no_edit'
         ))
    `;
    return Number(row.n) === 5;
  } catch {
    return false;
  }
}
