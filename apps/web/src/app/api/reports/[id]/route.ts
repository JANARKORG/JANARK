import { hasLinkedAuthor } from "@/lib/identity";
import { requireCapability } from "@/lib/capabilities";
import { enqueue } from "@/lib/outbox";
import { scheduleProjections } from "@/lib/schedule-projections";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publicReport } from "@/lib/phone";
import { guardAnonymousWrite } from "@/lib/anti-bot";
import { guardFail } from "@/lib/http";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const REACTIONS = new Set([
  "support",
  "concerned",
  "angry",
  "sad",
  "important",
]);

function locationLabel(r: {
  village: string | null;
  block: string | null;
  district: string | null;
  state: string | null;
  country: string;
  locationLevel: string;
}) {
  const parts = [r.village, r.block, r.district, r.state, r.country].filter(
    Boolean,
  );
  return parts.join(", ");
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const report = await prisma.citizenReport.findUnique({
    omit: { topicTagsJson: true },
    where: { id },
    include: {
      reactions: true,
      _count: { select: { reportVotes: true, reactions: true } },
    },
  });
  if (!report || !await hasLinkedAuthor(report)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { reactions, ...rest } = report;
  const reactionCounts: Record<string, number> = {};
  for (const react of reactions) {
    reactionCounts[react.reaction] = (reactionCounts[react.reaction] ?? 0) + 1;
  }

  return NextResponse.json({
    report: {
      ...publicReport(rest),
      locationLabel: locationLabel(report),
      reactionCounts,
      voteCount: report._count.reportVotes,
      reactionTotal: report._count.reactions,
    },
  });
}

/** Upvote / endorse / dispute — requires anonymous phone voterKey */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const paused = requireCapability("reactions");
  if (paused) return paused;
  const { id } = await params;
  const body = (await req.json()) as Record<string, unknown>;
  const gate = await guardAnonymousWrite({
    action: "report-engage",
    body,
    req,
    phoneRequired: true,
    limit: 100,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const voterKey = String(body.voterKey ?? "").trim();
  const choice = String(body.choice ?? "upvote");
  const action = String(body.action ?? "vote"); // vote | react

  if (!voterKey || voterKey.length < 32) {
    return NextResponse.json(
      { error: "Verify your phone to vote anonymously" },
      { status: 401 },
    );
  }

  const report = await prisma.citizenReport.findUnique({ where: { id } });
  if (!report) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (action === "react") {
    const reaction = String(body.reaction ?? "support");
    if (!REACTIONS.has(reaction)) {
      return NextResponse.json({ error: "Invalid reaction" }, { status: 400 });
    }
    const toggledOff = await prisma.$transaction(async (tx) => {
      const removed = await tx.reportReaction.deleteMany({ where: { reportId: id, voterKey, reaction } });
      if (removed.count) return true;
      await tx.reportReaction.create({ data: { reportId: id, voterKey, reaction } });
      await enqueue(tx, "report", id, "reaction");
      return false;
    });
    scheduleProjections();
    return NextResponse.json({ ok: true, reaction, toggledOff });
  }

  if (!["upvote", "endorse", "dispute"].includes(choice)) {
    return NextResponse.json({ error: "Invalid choice" }, { status: 400 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const where = { reportId_voterKey: { reportId: id, voterKey } };
    const existing = await tx.reportVote.findUnique({ where });
    if (existing?.choice === choice) return report;
    await tx.reportVote.upsert({
      where, update: { choice }, create: { reportId: id, voterKey, choice },
    });
    const delta = Number(choice === "upvote") - Number(existing?.choice === "upvote");
    const row = await tx.citizenReport.update({
      where: { id }, data: { upvotes: { increment: delta } },
    });
    await enqueue(tx, "report", id, "endorsement");
    return row;
  });
  scheduleProjections();
  return NextResponse.json({
    ok: true,
    report: updated ? publicReport(updated) : null,
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const paused = requireCapability("reportChanges");
  if (paused) return paused;
  const { id } = await params;
  const body = (await req.json()) as Record<string, unknown>;
  const gate = await guardAnonymousWrite({
    action: "report-edit",
    body,
    req,
    phoneRequired: true,
    limit: 60,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const voterKey = String(body.voterKey ?? "").trim();
  const report = await prisma.citizenReport.findUnique({ where: { id } });
  if (!report) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { assertContentOwner } = await import(
    "@/lib/own-content"
  );
  const ok = await assertContentOwner({
    phoneHash: voterKey,
    authorHash: report.authorHash,
    authorAnonId: report.authorAnonId,
  });
  if (!ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const title = String(body.title ?? "").trim();
  const text = String(body.body ?? "").trim();
  if (!title || !text) {
    return NextResponse.json(
      { error: "title and body required" },
      { status: 400 },
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.citizenReport.update({ where: { id }, data: { title, body: text } });
    await enqueue(tx, "report", id, "refresh");
    return row;
  });
  scheduleProjections();

  return NextResponse.json({ report: publicReport(updated), isMine: true });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const paused = requireCapability("reportChanges");
  if (paused) return paused;
  const { id } = await params;
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const gate = await guardAnonymousWrite({
    action: "report-delete",
    body,
    req,
    phoneRequired: true,
    limit: 40,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const voterKey = String(body.voterKey ?? "").trim();
  const report = await prisma.citizenReport.findUnique({ where: { id } });
  if (!report) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const {
    assertContentOwner,
    deleteEngageForTarget,
  } = await import("@/lib/own-content");
  const ok = await assertContentOwner({
    phoneHash: voterKey,
    authorHash: report.authorHash,
    authorAnonId: report.authorAnonId,
  });
  if (!ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.$transaction(async (tx) => {
    await deleteEngageForTarget("report", id, tx);
    await tx.citizenReport.delete({ where: { id } });
    await enqueue(tx, "report", id, "remove");
  });
  scheduleProjections();

  return NextResponse.json({ ok: true });
}
