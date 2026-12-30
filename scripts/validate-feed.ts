import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";

test("SQLite feed survives legacy columns and malformed report tags", async () => {
  const dir = mkdtempSync(join(tmpdir(), "janark-feed-"));
  const file = join(dir, "fixture.db");
  process.env.DATABASE_URL = "file:" + file;
  process.env.MONGODB_URI = "mongodb://127.0.0.1:1/disabled";
  const sql = new DatabaseSync(file);
  const { prisma } = await import("../apps/web/src/lib/db");
  try {
    process.env.NODE_ENV = "development";
    const { loadFeedFromSqlite, confirmedVotes } = await import("../apps/web/src/lib/feed-from-sqlite");
    const { storedTopicTags } = await import("../apps/web/src/lib/hashtags");
    for (const raw of [undefined, null, "", "undefined", "{", "{}", '"water"']) {
      assert.deepEqual(storedTopicTags(raw), []);
    }
    assert.deepEqual(storedTopicTags('[null,"water",1]'), ["water"]);
    assert.equal(confirmedVotes({ supportCount: 7, historicalSupportCount: 3 }), 4);
    const { GET: profile } = await import("../apps/web/src/app/api/profiles/[anonId]/route");
    const getProfile = (anonId = "jn-abcdefgh") => profile(new Request("http://localhost/api/profiles/" + anonId),
      { params: Promise.resolve({ anonId }) });
    const verifyProfile = async () => {
      const response = await getProfile();
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.profile.anonId, "jn-abcdefgh");
      assert.deepEqual(data.posts.reports.map((r: {id: string}) => r.id), ["r"]);
      assert.equal(data.posts.shares[0].href, "/share/s");
      assert.equal(data.counts.followers, 0);
      assert.equal(data.counts.following, 1);
      assert.equal(data.posts.demands[0].supportCount, 0);
      assert.equal(data.discussionsUnavailable, true);
      assert.equal(data.posts.discussions.length, 1);
      assert.equal(data.posts.discussions[0].href, "/issues/profile-fixture");
      assert.equal(data.posts.discussions[0].body, "Saved comment");
      if (sql.prepare("SELECT 1 FROM sqlite_master WHERE name='ProposalAuthor'").get()) {
        assert.equal(data.posts.proposals[0].href, "/vote/q");
      }
      assert.deepEqual(data.reactions.proposalVotes, []);
      assert.doesNotMatch(JSON.stringify(data), /phoneHash|authorHash|topicTagsJson|fixture-private/);
    };
    const { GET: engagement } = await import("../apps/web/src/app/api/engage/route");
    const { GET: detail, POST: sign } = await import("../apps/web/src/app/api/demands/[id]/route");
    const { castEngageVote } = await import("../apps/web/src/lib/engage");
    const request = new Request("https://example.test/api/demands/p");
    const params = { params: Promise.resolve({ id: "p" }) };
    const counts = (type: string, id: string) => engagement(new Request(
      "https://example.test/api/engage?" + new URLSearchParams({ targetType: type, targetId: id })));
    const root = "prisma/migrations";
    const load = () => loadFeedFromSqlite({ limit: 40 });
    for (const entry of readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory())
      .map(e => e.name).sort()) {
      if (entry === "20261229100000_durable_projections") {
        sql.exec(`
          INSERT INTO CitizenReport(id,type,title,body,locationLevel,updatedAt)
          VALUES ('r','roads','Report','Body','state',CURRENT_TIMESTAMP);
          INSERT INTO PublicDemand(id,title,body,ask,locationLevel,updatedAt,supportCount)
          VALUES ('p','Petition','Body','Ask','state',CURRENT_TIMESTAMP,9);
        `);
        sql.exec(`
          INSERT INTO Proposal(id,title,description,benefits,argumentsFor,argumentsAgainst,voteType,updatedAt)
          VALUES ('q','Poll','Test','[]','[]','[]','likert',CURRENT_TIMESTAMP);
          INSERT INTO CommunityShare(id,caption,mediaUrl,upvotes,updatedAt)
          VALUES ('s','Shared','fixture',3,CURRENT_TIMESTAMP);
        `);
        sql.exec(`
          INSERT INTO PhoneIdentity(id,phoneHash,anonId,phoneHint)
          VALUES ('fixture-id','fixture-private','jn-abcdefgh','00');
          UPDATE CitizenReport SET authorAnonId='jn-abcdefgh' WHERE id='r';
          UPDATE PublicDemand SET authorHash='fixture-private' WHERE id='p';
          INSERT INTO Vote(id,proposalId,choice,voterKey) VALUES ('vote','q','yes','fixture-private');
        `);
        sql.exec(`
          INSERT INTO PhoneIdentity(id,phoneHash,anonId,phoneHint)
          VALUES ('fixture-2','fixture-2-private','jn-ijklmnop','00');
          INSERT INTO AnonFollow(id,followerId,followingId) VALUES
            ('good','jn-abcdefgh','jn-ijklmnop'),
            ('bad','jn-abcdefgh','jn-xxxxxxxx'),
            ('stale','jn-xxxxxxxx','jn-ijklmnop'),
            ('self','jn-abcdefgh','jn-abcdefgh');
          INSERT INTO CitizenReport(id,type,title,body,locationLevel,updatedAt,authorAnonId,authorHash)
          VALUES ('wrong','roads','Conflict','Body','state',CURRENT_TIMESTAMP,'jn-abcdefgh','fixture-2-private'),
                 ('gone','roads','Missing','Body','state',CURRENT_TIMESTAMP,'jn-xxxxxxxx',NULL);
          UPDATE CommunityShare SET authorAnonId='jn-abcdefgh' WHERE id='s';
        `);
        sql.exec(`
          INSERT INTO Issue(id,slug,title,category,summary,whyItMatters,currentSituation,pros,cons,sources,relatedSlugs,updatedAt)
          VALUES ('i','profile-fixture','Fixture','roads','Summary','Reason','Current','[]','[]','[]','[]',CURRENT_TIMESTAMP);
          INSERT INTO Comment(id,issueSlug,author,authorAnonId,body,kind)
          VALUES ('c','profile-fixture','Anon','jn-abcdefgh','Saved comment','opinion');
        `);
        await verifyProfile();
        assert.equal((await getProfile("jn-xxxxxxxx")).status, 404);
        for (const id of ["sqlite:report:r", "sqlite:proposal:q", "sqlite:share:s"]) {
          const response = await counts("feed", id);
          assert.equal(response.status, 200);
          const data = await response.json();
          assert.equal(data.readOnly, true);
          assert.equal(data.upvotes, id === "sqlite:share:s" ? 3 : 0);
        }
        assert.equal((await counts("feed", "sqlite:report:missing")).status, 404);
        assert.equal((await counts("feed", "sqlite:unknown:s")).status, 404);
        assert.equal((await (await counts("demand", "p")).json()).upvotes, 0);
        await castEngageVote({ targetType: "demand", targetId: "p", voterKey: "test", value: 1 });
        const legacy = await (await detail(request, params)).json();
        assert.equal(legacy.demand.upvotes, 1);
        assert.equal(legacy.demand.supportCount, 9);
        assert.equal(legacy.demand.currentVersionSupportCount, 0);
        assert.equal(legacy.demand.versionId, null);
        assert.equal(legacy.demand.authorHash, undefined);
        assert.equal((await sign(request, params)).status, 503);
        const cards = await load();
        assert.equal(cards.find(c => c.href === "/petitions/p")?.votes, 0);
        assert.ok(cards.some(c => c.href === "/reports/r"));
      }
      sql.exec(readFileSync(join(root, entry, "migration.sql"), "utf8"));
    }
    const { followCounts, followPeople, rankedProfiles } = await import("../apps/web/src/lib/profile-graph");
    const { assertContentOwner } = await import("../apps/web/src/lib/own-content");
    const { linkedCards, publicSource } = await import("../apps/web/src/lib/linked-cards");
    const a = "jn-abcdefgh", b = "jn-ijklmnop";
    assert.deepEqual(await rankedProfiles(10), [{anonId: b, followers: 1}, {anonId: a, followers: 0}]);
    assert.deepEqual(await followCounts(b), { followers: 1, following: 0 });
    assert.deepEqual((await followPeople(a, "following")).map(p => p.anonId), [b]);
    assert.deepEqual((await followPeople(b, "followers")).map(p => p.anonId), [a]);
    const mismatch = { authorAnonId: a, authorHash: "fixture-2-private" };
    for (const phoneHash of ["fixture-private", "fixture-2-private"]) {
      assert.equal(await assertContentOwner({ ...mismatch, phoneHash }), false);
    }
    const alias = "jnk-261229-abc-0123";
    sql.prepare("UPDATE CitizenReport SET publicId=? WHERE id='r'").run(alias);
    assert.equal((await publicSource(alias))?.href, "/reports/r");
    sql.prepare("UPDATE CommunityShare SET publicId=? WHERE id='s'").run(alias);
    assert.equal(await publicSource(alias), null);
    assert.equal(await publicSource("jnk-261229-abc-0124"), undefined);
    const dashboard = await import("../apps/web/src/app/api/dashboard/route");
    const discussions = await import("../apps/web/src/app/api/discussions/route");
    const feed = await import("../apps/web/src/app/api/feed/route");
    for (const [path, handler] of [
      ["dashboard", dashboard.GET], ["dashboard?statsOnly=1", dashboard.GET],
      ["discussions", discussions.GET],
    ] as const) {
      const result = await handler(new Request("http://localhost/api/" + path));
      assert.equal(result.status, 503);
      assert.match(result.headers.get("cache-control") ?? "", /no-store/);
      assert.equal((await result.json()).code, "SERVICE_UNAVAILABLE");
    }
    for (const handler of [feed.POST, discussions.POST, feed.PATCH]) {
      const result = await handler(new Request("http://localhost:3000/api/" + (handler === discussions.POST ? "discussions" : "feed"), {
        method: handler === feed.PATCH ? "PATCH" : "POST",
        headers: { Origin: "http://localhost:3000", Host: "localhost:3000", "Content-Type": "application/json" },
        body: JSON.stringify({ voterKey: "forged", title: "Rejected", body: "Guest" }),
      }));
      assert.equal(result.status, 401);
    }
    const mirrors = [
      { href: "/reports/r", authorAnonId: a },
      { href: "/reports/r", authorAnonId: b },
      { href: "/reports/gone" },
      { href: "/reports/wrong" },
      { href: "/reports/not-there", authorAnonId: a },
      { href: "/p/post", authorAnonId: "jn-xxxxxxxx" },
      { href: "/p/post", ...mismatch },
      { href: "/reports/r", refId: "other", authorAnonId: a },
    ];
    assert.deepEqual(mirrors.filter(await linkedCards(mirrors)), [mirrors[0]]);
    const { GET: reportDetail } = await import("../apps/web/src/app/api/reports/[id]/route");
    for (const id of ["gone","wrong"]) {
      assert.equal((await reportDetail(request, { params: Promise.resolve({ id }) })).status, 404);
      assert.ok(!(await load()).some(card => card.refId === id));
    }
    assert.throws(() => sql.exec("UPDATE CitizenReport SET authorHash='fixture-2-private' WHERE id='r'"), /Invalid author/);
    assert.throws(() => sql.exec("DELETE FROM PhoneIdentity WHERE id='fixture-id'"), /linked records/);
    assert.throws(() => sql.exec("UPDATE PhoneIdentity SET anonId='jn-zzzzzzzz' WHERE id='fixture-id'"), /linked records/);
    assert.throws(() => sql.exec("INSERT INTO AnonFollow(id,followerId,followingId) VALUES('x','jn-ijklmnop','jn-xxxxxxxx')"), /Invalid follow/);
    assert.throws(() => sql.exec("INSERT INTO AnonFollow(id,followerId,followingId) VALUES('x','jn-ijklmnop','jn-ijklmnop')"), /Invalid follow/);
    await prisma.proposalAuthor.create({ data: { proposalId: "q", anonId: a } });
    assert.equal((await load()).find(c => c.refId === "q")?.authorAnonId, a);
    const update = sql.prepare("UPDATE CitizenReport SET topicTagsJson = ? WHERE id = 'r'");
    update.run("undefined");
    await verifyProfile();
    assert.equal((await load()).length, 5);
    const current = await (await detail(request, params)).json();
    assert.equal(current.demand.versionId, "p:1");
    assert.equal(current.demand.currentVersionSupportCount, 0);
    update.run('["water",42]');
    assert.ok((await load()).find(c => c.href === "/reports/r")?.tags?.includes("water"));
    // Repeated reads of a timestamp tie must select the same bounded set.
    sql.exec(`
      WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<1000)
      INSERT INTO CitizenReport(id,type,title,body,locationLevel,createdAt,updatedAt,authorAnonId,authorHash)
      SELECT printf('load-%04d',n),'roads','Scale fixture','Body','state',
             '2030-01-01 00:00:00',CURRENT_TIMESTAMP,'jn-abcdefgh','fixture-private' FROM seq
    `);
    const expected = Array.from({ length: 80 }, (_, i) => "load-" + String(1000-i).padStart(4, "0"));
    for (const run of ["first", "repeat"]) {
      const start = performance.now();
      const cards = await loadFeedFromSqlite({typeRaw:"report", limit:80});
      assert.deepEqual(cards.map(c => c.refId), expected);
      console.log("SQLite 1,000 reports", run, Math.round(performance.now() - start), "ms");
    }
  } finally {
    await prisma.$disconnect();
    sql.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
