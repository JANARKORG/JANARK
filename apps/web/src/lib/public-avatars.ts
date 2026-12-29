import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { avatarFor } from "./avatars";

// Only project a validated catalog ID. Settings and phone hashes stay private.
export async function withAvatars<T extends { anonId: string }>(people: T[]) {
  const rows = people.length ? await prisma.$queryRaw<{ anonId: string; avatarId: unknown }[]>`
    SELECT p.anonId, CASE WHEN json_valid(s.prefsJson)
      THEN json_extract(s.prefsJson, '$.avatarId') END AS avatarId
    FROM PhoneIdentity p JOIN PhoneSettings s ON s.phoneHash = p.phoneHash
    WHERE p.anonId IN (${Prisma.join(people.map(p => p.anonId))})
  ` : [];
  const selected = new Map(rows.map(row => [row.anonId, row.avatarId]));
  return people.map(p => ({ ...p, avatarId: avatarFor(p.anonId, selected.get(p.anonId)) }));
}
