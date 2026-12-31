import { requireCapability } from "@/lib/capabilities";
import { publicBallot, definitionsAvailable } from "@/lib/ballot-definition";
import { ballotChoice } from "@/lib/ballot";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { castBallot, requestKey } from "@/lib/civic-writes";
import { scheduleProjections } from "@/lib/schedule-projections";
import { guardAnonymousWrite } from "@/lib/anti-bot";
import { guardFail } from "@/lib/http";
import { getLiveVoteTallies, mapProposal } from "@/lib/services";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const proposal = await prisma.proposal.findUnique({ where: { id } });
  if (!proposal) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const tallies = await getLiveVoteTallies(proposal);
  return NextResponse.json({
    ...mapProposal(proposal),
    ballot: publicBallot(proposal, await definitionsAvailable(prisma)
      ? await prisma.ballotDefinition.findUnique({ where: { proposalId: id } }) : null),
    ...tallies,
    totalVotes: tallies.liveVotes,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const paused = requireCapability("voting");
  if (paused) return paused;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid ballot request" }, { status: 400 });
  }
  if (typeof body.definitionId !== "string" || !body.definitionId) {
    return NextResponse.json({ error: "Reload the ballot before voting." }, { status: 428 });
  }
  const gate = await guardAnonymousWrite({
    action: "proposal-vote",
    body,
    req,
    phoneRequired: true,
    limit: 80,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const voterKey = gate.voterKey;
  if (!voterKey) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const proposal = await prisma.proposal.findUnique({ where: { id } });
  if (!proposal) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const choice = ballotChoice(proposal, body.choice);
  if (choice === null) {
    return NextResponse.json({ error: "Invalid choice for this ballot" }, { status: 400 });
  }
  const key = requestKey(req, body);
  if (!key) return NextResponse.json({ error: "A request ID is required. Update your client." }, { status: 400 });
  const outcome = await castBallot(prisma, id, voterKey, choice, key, body.definitionId);
  if (outcome === "review" || outcome === "scheduled" || outcome === "closed") {
    return NextResponse.json({ error: "Voting is unavailable", state: outcome }, { status: 409 });
  }
  if (outcome === "invalid") return NextResponse.json({ error: "Ballot changed" }, { status: 409 });
  if (outcome === "conflict") {
    return NextResponse.json({ error: "Request ID already used for another vote" }, { status: 409 });
  }
  scheduleProjections();
  const tallies = await getLiveVoteTallies(proposal);
  return NextResponse.json({
    ok: true,
    replayed: outcome === "existing",
    ...tallies,
  });
}
