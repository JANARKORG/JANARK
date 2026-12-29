import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { displayAnonLabel } from "@/lib/identity";

// Filter stale edges before counting, sorting or paging, even before migrations.
const edges = Prisma.sql`
  FROM AnonFollow e
  JOIN PhoneIdentity a ON a.anonId = e.followerId
  JOIN PhoneIdentity b ON b.anonId = e.followingId
  WHERE a.anonId <> b.anonId
    AND length(a.anonId)=11 AND a.anonId GLOB 'jn-*' AND substr(a.anonId,4) NOT GLOB '*[^a-z0-9]*'
    AND length(b.anonId)=11 AND b.anonId GLOB 'jn-*' AND substr(b.anonId,4) NOT GLOB '*[^a-z0-9]*'
`;

export async function followCounts(id: string) {
  const [row] = await prisma.$queryRaw<{ followers: bigint; following: bigint }[]>`
    SELECT count(*) FILTER (WHERE e.followingId = ${id}) AS followers,
           count(*) FILTER (WHERE e.followerId = ${id}) AS following
    ${edges} AND (e.followingId = ${id} OR e.followerId = ${id})
  `;
  return { followers: Number(row.followers), following: Number(row.following) };
}

export async function followPeople(id: string, list: "followers" | "following") {
  const incoming = list === "followers";
  const rows = await prisma.$queryRaw<{ anonId: string }[]>`
    SELECT ${incoming ? Prisma.sql`a.anonId` : Prisma.sql`b.anonId`} AS anonId
    ${edges} AND ${incoming ? Prisma.sql`e.followingId` : Prisma.sql`e.followerId`} = ${id}
    ORDER BY e.createdAt DESC, e.id LIMIT 100
  `;
  return rows.map(({ anonId }) => ({ anonId, label: displayAnonLabel(anonId) }));
}

export async function rankedProfiles(limit: number) {
  const rows = await prisma.$queryRaw<{ anonId: string; followers: bigint }[]>`
    WITH totals AS (
      SELECT e.followingId, count(*) AS n ${edges} GROUP BY e.followingId
    )
    SELECT p.anonId, coalesce(t.n, 0) AS followers FROM PhoneIdentity p
    LEFT JOIN totals t ON t.followingId = p.anonId
    WHERE length(p.anonId)=11 AND p.anonId GLOB 'jn-*' AND substr(p.anonId,4) NOT GLOB '*[^a-z0-9]*'
    ORDER BY followers DESC, p.lastSeenAt DESC, p.anonId LIMIT ${limit}
  `;
  return rows.map(row => ({ anonId: row.anonId, followers: Number(row.followers) }));
}
