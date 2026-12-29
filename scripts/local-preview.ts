import { spawn, execFileSync } from "node:child_process";
import { readdirSync, existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import mongoose from "mongoose";

const topics = [
  {
    slug: "shade-at-bus-stops", tag: "publictransport", city: "Pune", state: "Maharashtra",
    issue: "Who gets shade at the bus stop?",
    context: "At noon, the shadow of a narrow shelter falls behind the bench. Riders wait under a nearby tree and step into the road to see the bus.",
    report: "The bench is in the sun by lunchtime",
    request: "Add a west-facing screen to the library bus shelter",
    plan: "Test a removable shade panel for six weeks. Keep the timetable and the approach to the bus visible from a seated position.",
    poll: "Should shade be a requirement for new bus shelters?",
    cost: "A wider roof needs space and regular cleaning.",
    notice: "Bus stop shade walk", invite: "Meet outside the library at noon. Bring a pencil and sketch where the shadow falls at each stop.",
    question: "Would you move a bus stop 50 metres to get shade?",
    detail: "There is room for a shelter farther down the street, but it adds a crossing for anyone coming from the clinic.",
    comment: "Could we mark the shaded waiting area and leave a clear path for wheelchairs?",
    reply: "Good point. I will include the width of the footpath in the sketch.",
    share: "A shelter should shade the seat at the hottest hour. Here is the idea in one picture.",
    poster: ["Shade the seat", "Check the shadow at noon."],
    joke: ["The roof has one job.", "The bench is still getting a tan."],
    ink: "#ffca68", bg: "#132d50",
    art: '<circle cx="964" cy="120" r="68"/><path d="M740 234h382v30H740zm23 30h20v245h-20zm295 0h20v245h-20zM811 410h200v22H811zm16 22h15v76h-15zm152 0h15v76h-15z"/>',
  },
  {
    slug: "rain-ready-lanes", tag: "monsoon", city: "Kochi", state: "Kerala",
    issue: "Where does the first heavy rain collect?",
    context: "Water gathers across the market entrance before the side streets flood. A route that looks open on a map can be impassable on foot.",
    report: "Rainwater covers the market ramp",
    request: "Publish a drain cleaning calendar before the monsoon",
    plan: "List each street, planned service date and the last completed visit. Put a printed copy at the market office for people without smartphones.",
    poll: "Would a public maintenance calendar help your street?",
    cost: "A schedule can become misleading if missed visits are never updated.",
    notice: "Help mark the dry routes to the market", invite: "Bring a hand-drawn map to the community room on Saturday morning. Mark only public paths and leave home addresses out.",
    question: "How do you describe a flooded road without a photo?",
    detail: "I find a landmark, the time and whether a wheelchair can pass more useful than an estimate in centimetres. What would you add?",
    comment: "The side gate stays clear longer. Can we include that entrance?",
    reply: "Yes. I will mark both routes and add the time each was checked.",
    share: "A small reminder for our neighbourhood rain map. Include the time as well as the place.",
    poster: ["Map the rain", "Street. Time. Passable route."],
    joke: ["Local swimming pool", "Free entry. Formerly a footpath."],
    ink: "#85e0d4", bg: "#0c4147",
    art: '<path d="M921 70Q700 345 921 373Q1142 345 921 70Z"/><g fill="none" stroke="currentColor" stroke-width="18"><path d="M730 430q50-45 100 0t100 0t100 0t100 0M730 494q50-45 100 0t100 0t100 0t100 0"/></g>',
  },
  {
    slug: "evening-reading-room", tag: "libraries", city: "Kolkata", state: "West Bengal",
    issue: "Library hours and the evening commute",
    context: "Students arriving after the evening bus have little time to use the reading room. Some need a quiet desk more than a book loan.",
    report: "The reading room closes before the evening bus arrives",
    request: "Keep one reading room open until 8 pm twice a week",
    plan: "Try Tuesday and Thursday evenings for one month. Count occupied seats each hour and publish the staffing cost before expanding the trial.",
    poll: "Should the library pilot evening hours on weekdays?",
    cost: "Evening staffing may reduce the hours available on weekend mornings.",
    notice: "Bring a book to the courtyard exchange", invite: "Drop in on Sunday between 10 and 12. Label books by language. You can take a book even if you have none to bring.",
    question: "What makes a good shared study space?",
    detail: "I would choose a quiet table and a working light over a charging point. Which small change would let you stay longer?",
    comment: "Please include a few seats near the entrance for readers who use walking aids.",
    reply: "I have added a step-free route to the seating plan.",
    share: "A simple invitation for the neighbourhood book exchange. Feel free to bring a friend.",
    poster: ["Pass a book on", "Sunday morning in the courtyard."],
    joke: ["One last chapter.", "Famous last words at closing time."],
    ink: "#ffb5a2", bg: "#492650",
    art: '<path d="M730 126Q827 100 910 170V474Q820 411 730 437ZM938 170Q1021 100 1118 126V437Q1028 411 938 474Z"/><path d="M774 73h42v171l-21-22-21 22z" fill="#e8704a"/>',
  },
];

const home = resolve("data/preview");
const file = join(home, "preview.db");
const media = join(home, "uploads");
const mongoDir = join(home, "mongo");
const marker = join(home, "ready");
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000);

async function poster(t: typeof topics[number], meme: boolean) {
  const [headline, sub] = meme ? t.joke : t.poster;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600">
    <rect width="1200" height="600" fill="${t.bg}"/>
    <g fill="${t.ink}" color="${t.ink}">${t.art}</g>
    <g font-family="Arial,sans-serif" fill="${t.ink}">
      <text x="64" y="86" font-size="22" letter-spacing="4">JANARK  /  ${t.city.toUpperCase()}</text>
      <text x="60" y="282" font-size="61" font-weight="bold">${headline}</text>
      <text x="64" y="350" font-size="35" fill="#fff">${sub}</text>
      <text x="64" y="535" font-size="24">#${t.tag}   ·   Fictional community preview</text>
    </g></svg>`;
  const key = randomBytes(16).toString("hex") + ".png";
  await sharp(Buffer.from(svg)).png().toFile(join(media, key));
  return "/uploads/" + key;
}

async function populate() {
  const { prisma } = await import("../apps/web/src/lib/db");
  const { allocatePublicPostId } = await import("../apps/web/src/lib/public-id");
  const { publication } = await import("../apps/web/src/lib/ballot-definition");
  const { loadFeedFromSqlite } = await import("../apps/web/src/lib/feed-from-sqlite");
  const { connectMongo } = await import("../apps/web/src/lib/mongo");
  const { FeedPost, Discussion } = await import("../apps/web/src/lib/mongo-models");
  await connectMongo();
  try {
    if (await prisma.phoneIdentity.count() || await FeedPost.exists({}) || await Discussion.exists({})) {
      throw new Error("Preview already contains data. No changes made.");
    }
    const profiles = Array.from({ length: 12 }, (_, i) => ({
      anonId: "jn-demo" + String(i + 1).padStart(4, "0"),
      phoneHash: randomBytes(32).toString("hex"), phoneHint: "--",
      createdAt: minutesAgo(14400 + i * 1440), lastSeenAt: minutesAgo(i + 1),
    }));
    const by = (i: number) => {
      const u = profiles[i % profiles.length];
      return { authorAnonId: u.anonId, authorLabel: "Anon " + u.anonId, authorHash: u.phoneHash };
    };
    const images = await Promise.all(topics.map(async t => [await poster(t,false), await poster(t,true)]));
    const standalone = await prisma.$transaction(async tx => {
      await tx.phoneIdentity.createMany({ data: profiles });
      for (const [i, u] of profiles.entries()) {
        for (const offset of [1, 4, ...(i % 3 === 0 ? [6] : [])]) {
          await tx.anonFollow.create({ data: { followerId: u.anonId, followingId: by(i + offset).authorAnonId } });
        }
      }
      const extra = [];
      for (const [i, t] of topics.entries()) {
        const base = i * 8;
        const geo = { city: t.city, state: t.state, locationLevel: "city" };
        const stamp = async (kind: number) => {
          const createdAt = minutesAgo(22 + i * 19 + (7 - kind) * 92);
          return { createdAt, publicId: await allocatePublicPostId(createdAt, tx) };
        };
        const issue = await tx.issue.create({ data: {
          ...await stamp(0), slug: t.slug, title: t.issue, summary: t.context, category: t.tag,
          whyItMatters: t.plan, currentSituation: t.context, pros: JSON.stringify([t.request]),
          cons: JSON.stringify([t.cost]), sources: "[]", relatedSlugs: "[]",
          attribution: { create: { anonId: by(base).authorAnonId } },
        } });
        const report = await tx.citizenReport.create({ data: {
          ...await stamp(1), ...geo, ...by(base + 1), type: "problem", title: t.report,
          body: t.context, topicTagsJson: JSON.stringify([t.tag]), commentCount: 1,
        } });
        const petition = await tx.publicDemand.create({ data: {
          ...await stamp(2), ...geo, ...by(base + 2), title: t.request, body: t.context, ask: t.plan,
          target: "institution", targetDetail: "Local ward office", category: t.tag,
        } });
        await tx.proposal.create({ data: {
          ...await stamp(3), ...geo, id: "pilot-" + t.slug, issueSlug: issue.slug,
          title: t.poll, description: t.plan, benefits: JSON.stringify([t.request]),
          argumentsFor: JSON.stringify([t.context]), argumentsAgainst: JSON.stringify([t.cost]),
          voteType: "likert", ballotDefinition: { create: publication({})! },
          attribution: { create: { anonId: by(base + 3).authorAnonId } },
        } });
        const writer = by(base + 4);
        await tx.notice.create({ data: {
          ...await stamp(4), title: t.notice, description: t.invite, author: writer.authorLabel,
          authorAnonId: writer.authorAnonId, target: "Community", signatures: 0, category: t.tag,
        } });
        await tx.communityShare.create({ data: {
          ...await stamp(5), ...by(base + 5), city: t.city, state: t.state, caption: t.share,
          issueSlug: issue.slug, petitionId: petition.id, mediaUrl: images[i][0], mediaType: "image",
        } });
        await tx.meme.create({ data: {
          ...await stamp(6), ...by(base + 6), title: t.joke[0], caption: t.joke[1],
          imageUrl: images[i][1], mediaType: "image",
          tags: { create: { hashtag: { create: { tag: t.tag } } } },
        } });
        const target = { targetType: "report", targetId: report.id };
        const original = await tx.engagementComment.create({ data: {
          ...target, ...by(base + 6), body: t.comment, createdAt: minutesAgo(95 + i),
        } });
        await tx.engagementComment.create({ data: {
          ...target, ...by(base + 1), parentId: original.id, body: t.reply, createdAt: minutesAgo(70 + i),
        } });
        const date = await stamp(7);
        const person = by(base + 7);
        extra.push({ ...date, ...geo, type: "discussion", title: t.question, body: t.detail,
          excerpt: t.detail, href: "/p/" + date.publicId, tags: [t.tag], author: person.authorLabel,
          authorAnonId: person.authorAnonId, authorHash: person.authorHash });
      }
      return extra;
    }, { timeout: 30000 });

    const cards = await loadFeedFromSqlite({ limit: 50 });
    if (cards.length !== 21) throw new Error("Unexpected SQL preview size");
    for (const card of cards) {
      const { _id, ...post } = card;
      await FeedPost.create({ ...post, votes: 0, hot: false, meta: "Community preview" });
    }
    for (const post of standalone) {
      const doc = await FeedPost.create(post);
      await Discussion.create({ author: post.author, authorAnonId: post.authorAnonId,
        authorHash: post.authorHash, feedPostId: String(doc._id), body: post.body,
        kind: "opinion", createdAt: post.createdAt });
    }
    if (await FeedPost.countDocuments() !== 24) throw new Error("Incomplete feed");
    writeFileSync(marker, "Local fictional preview v1\n", { flag: "wx" });
  } finally {
    await prisma.$disconnect();
    await mongoose.disconnect();
  }
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Development only");
  for (const dir of [home, media, mongoDir]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (realpathSync(dir) !== dir) throw new Error("Use a private preview directory");
  }
  if (existsSync(file) !== existsSync(marker)) throw new Error("Incomplete preview. Refusing to overwrite.");
  if (existsSync(file) && realpathSync(file) !== file) throw new Error("Preview database must be local");
  const cached = resolve("node_modules/.cache/mongodb-memory-server/mongod-arm64-darwin-8.2.6");
  if (process.platform === "darwin" && process.arch === "arm64" && existsSync(cached)) process.env.MONGOMS_SYSTEM_BINARY ??= cached;
  const fresh = !existsSync(marker);
  if (fresh && readdirSync(mongoDir).length) throw new Error("Mongo preview directory is occupied");
  Object.assign(process.env, { NODE_ENV: "development", DATABASE_URL: "file:" + file,
    STORAGE_PROVIDER: "local", UPLOAD_DIR: media, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" });
  if (fresh) writeFileSync(file, "", { flag: "wx", mode: 0o600 });
  execFileSync("node_modules/.bin/prisma", ["migrate","deploy"], { stdio: "inherit" });
  const server = await MongoMemoryServer.create({ instance: {
    ip: "127.0.0.1", dbPath: mongoDir, dbName: "janark_preview", storageEngine: "wiredTiger",
  } });
  try {
    process.env.MONGODB_URI = server.getUri("janark_preview");
    if (fresh) await populate();
    console.log("Fictional Janark preview ready at http://localhost:3000/unreleased");
    const child = spawn("npm", ["run", "dev", "--", "--hostname", "localhost", "--port", "3000"],
      { cwd: resolve("apps/web"), stdio: "inherit" });
    await new Promise<void>((done, fail) => { child.once("exit", () => done()); child.once("error", fail); });
  } finally {
    await server.stop({ doCleanup: false });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
