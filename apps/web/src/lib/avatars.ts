// Keep this order stable. Existing profiles without a selection use the first 16.
export const avatars = [
  "cs100214067654451312",
  "cs100279640926771550",
  "cs100367196602765414",
  "cs100444304289930325",
  "cs100630750052269087",
  "cs101172805621739638",
  "cs101724504648038815",
  "cs101767157496046490",
  "cs10188651804540743",
  "cs101957715605808227",
  "cs102400950696764945",
  "cs102422236815498498",
  "cs102861240281778234",
  "cs102996970073821635",
  "cs103078152548071803",
  "cs10445905019035139",
  "cs1048486361028912",
  "cs10562124521050923",
  "cs10600216310918313110",
  "cs10600435067026865684"
];

export function isAvatar(id: unknown): id is string {
  return typeof id === "string" && avatars.includes(id);
}

export function avatarFor(anonId: string, selected?: unknown) {
  if (isAvatar(selected)) return selected;
  let hash = 0;
  for (const char of anonId) hash = Math.imul(hash, 31) + char.charCodeAt(0);
  return avatars[(hash >>> 0) % 16];
}
