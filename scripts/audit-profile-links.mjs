import { DatabaseSync } from "node:sqlite";

const file = process.argv[2];
if (!file) throw new Error("Supply the SQLite file to audit");
const db = new DatabaseSync(file, { readOnly: true });
const count = (sql) => db.prepare(sql).get().n;
const totals = {};
let failures = 0;
function check(name, sql) {
  const n = count("SELECT count(*) n FROM " + sql);
  totals[name] = n;
  failures += n;
}
try {
  db.exec("PRAGMA query_only=ON; BEGIN");
  totals.profiles = count("SELECT count(*) n FROM PhoneIdentity");
  check("invalidProfiles", `PhoneIdentity WHERE anonId IS NULL OR length(anonId) <> 11
    OR anonId NOT GLOB 'jn-*' OR substr(anonId,4) GLOB '*[^a-z0-9]*'`);
  const authored = ["CitizenReport", "PublicDemand", "CommunityShare", "Meme", "EngagementComment"];
  for (const table of [...authored, "Notice", "Comment"]) {
    const paired = authored.includes(table);
    const present = paired ? "(r.authorAnonId IS NOT NULL OR r.authorHash IS NOT NULL)" : "r.authorAnonId IS NOT NULL";
    const hash = paired ? "AND (r.authorHash IS NULL OR r.authorHash=i.phoneHash)" : "";
    check(table + "Invalid", table + " r WHERE " + present + ` AND NOT EXISTS (
      SELECT 1 FROM PhoneIdentity i WHERE (r.authorAnonId IS NULL OR r.authorAnonId=i.anonId) ` + hash + ")");
    totals[table + "Unattributed"] = count("SELECT count(*) n FROM " + table + " r WHERE NOT " + present);
  }
  for (const kind of ["Issue","Proposal"]) {
    const relation = kind + "Author";
    const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(relation);
    const key = kind.toLowerCase() + "Id";
    if (exists) check(relation + "Invalid", relation + " r LEFT JOIN PhoneIdentity p ON r.anonId=p.anonId LEFT JOIN " +
      kind + " k ON k.id=r." + key + " WHERE k.id IS NULL OR p.id IS NULL");
    totals[kind + "Unattributed"] = count("SELECT count(*) n FROM " + kind + " k" +
      (exists ? " WHERE NOT EXISTS(SELECT 1 FROM " + relation + " r WHERE r." + key + "=k.id)" : ""));
  }
  check("invalidFollows", `AnonFollow e LEFT JOIN PhoneIdentity a ON e.followerId=a.anonId
    LEFT JOIN PhoneIdentity b ON e.followingId=b.anonId WHERE a.id IS NULL OR b.id IS NULL OR a.id=b.id`);
  check("invalidReplies", `EngagementComment c LEFT JOIN EngagementComment p ON c.parentId=p.id
    WHERE c.parentId IS NOT NULL AND (p.id IS NULL OR p.id=c.id OR p.targetType<>c.targetType OR p.targetId<>c.targetId)`);
  for (const [kind, table] of Object.entries({report:"CitizenReport",demand:"PublicDemand",
    meme:"Meme",notice:"Notice",proposal:"Proposal",issue:"Issue"})) {
    check(kind + "MissingTargets", "EngagementComment c LEFT JOIN " + table + " t ON t." +
      (kind === "issue" ? "slug" : "id") + "=c.targetId WHERE c.targetType='" + kind + "' AND t.id IS NULL");
  }
  totals.mongoCommentTargetsToVerify = count("SELECT count(*) n FROM EngagementComment WHERE targetType='feed'");
  const union = ["CitizenReport","CommunityShare","Meme","PublicDemand","Issue","Proposal","Notice"]
    .map(t => "SELECT publicId FROM " + t + " WHERE publicId IS NOT NULL").join(" UNION ALL ");
  check("ambiguousPublicIds", "(SELECT publicId FROM (" + union + ") GROUP BY publicId HAVING count(*)>1)");
  db.exec("COMMIT");
  console.log(JSON.stringify({ ...totals, failures }, null, 2));
  if (failures) process.exitCode = 1;
} finally {
  db.close();
}
