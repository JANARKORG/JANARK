import { prisma } from "@/lib/db";
import { civicAuthorsReady, linkedAuthors } from "@/lib/identity";

type Card = {
  href?: string | null;
  refId?: string | null;
  authorAnonId?: string | null;
  authorHash?: string | null;
};
type Source = Pick<Card, "authorAnonId" | "authorHash">;

// An existing Mongo author alone cannot establish ownership of an SQL post.
export async function linkedCards(cards: readonly Card[]) {
  const groups = new Map<string, string[]>();
  const keys = new Map<Card, string>();
  const sources = new Map<string, Source>();
  for (const card of cards) {
    const match = /^\/(?:unreleased\/)?(reports|petitions|memes|share|notice|issues|vote)\/([^/?#]+)/.exec(card.href ?? "");
    if (!match) continue;
    const [, kind, id] = match;
    keys.set(card, kind + "/" + id);
    if (card.refId && card.refId !== id) continue;
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind)!.push(id);
  }

  const owner = { id: true, authorAnonId: true, authorHash: true } as const;
  const civic = (groups.has("issues") || groups.has("vote")) && await civicAuthorsReady();
  await Promise.all([...groups].map(async ([kind, ids]) => {
    const where = { id: { in: ids } };
    if (kind === "issues" || kind === "vote") {
      const rows = kind === "issues"
        ? await prisma.issue.findMany({ where: { slug: { in: ids } },
            select: { slug: true, ...(civic ? { attribution: true as const } : {}) } })
        : await prisma.proposal.findMany({ where,
            select: { id: true, ...(civic ? { attribution: true as const } : {}) } });
      for (const r of rows) {
        sources.set(kind + "/" + ("slug" in r ? r.slug : r.id), { authorAnonId: r.attribution?.anonId });
      }
      return;
    }
    const rows = kind === "reports" ? await prisma.citizenReport.findMany({ where, select: owner })
      : kind === "petitions" ? await prisma.publicDemand.findMany({ where, select: owner })
      : kind === "memes" ? await prisma.meme.findMany({ where, select: owner })
      : kind === "share" ? await prisma.communityShare.findMany({ where, select: owner })
      : await prisma.notice.findMany({ where, select: { id: true, authorAnonId: true } });
    for (const row of rows) sources.set(kind + "/" + row.id, row);
  }));

  const linked = await linkedAuthors([...cards, ...sources.values()]);
  return (card: Card) => {
    if (!linked(card)) return false;
    const key = keys.get(card);
    if (!key) return true;
    const source = sources.get(key);
    if (!source || (card.refId && key !== key.split("/")[0] + "/" + card.refId)) return false;
    if (source.authorAnonId && card.authorAnonId && source.authorAnonId !== card.authorAnonId) return false;
    if (source.authorHash && card.authorHash && source.authorHash !== card.authorHash) return false;
    return linked({
      authorAnonId: source.authorAnonId ?? card.authorAnonId,
      authorHash: source.authorHash ?? card.authorHash,
    });
  };
}

/** undefined means no SQL source. null means ambiguous or invalid, so never fall through. */
export async function publicSource(publicId: string) {
  const rows = await prisma.$queryRaw<{ href: string; title: string }[]>`
    SELECT '/reports/' || id AS href, title FROM CitizenReport WHERE publicId = ${publicId}
    UNION ALL SELECT '/petitions/' || id, title FROM PublicDemand WHERE publicId = ${publicId}
    UNION ALL SELECT '/memes/' || id, title FROM Meme WHERE publicId = ${publicId}
    UNION ALL SELECT '/notice/' || id, title FROM Notice WHERE publicId = ${publicId}
    UNION ALL SELECT '/share/' || id, caption FROM CommunityShare WHERE publicId = ${publicId}
    UNION ALL SELECT '/issues/' || slug, title FROM Issue WHERE publicId = ${publicId}
    UNION ALL SELECT '/vote/' || id, title FROM Proposal WHERE publicId = ${publicId}
  `;
  if (!rows.length) return undefined;
  if (rows.length !== 1 || !(await linkedCards(rows))(rows[0])) return null;
  return rows[0];
}
