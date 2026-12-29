import { storedChoice } from "@/lib/ballot";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveSessionFromRequest } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const proposalId = searchParams.get("proposalId");
  const session = await resolveSessionFromRequest(req);
  if (!proposalId) {
    return NextResponse.json(
      { error: "proposalId required" },
      { status: 400 },
    );
  }
  if (!session) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const vote = await prisma.vote.findUnique({
    select: { choice: true, proposal: { select: { voteType: true, options: true } } },
    where: {
      proposalId_voterKey: {
        proposalId,
        voterKey: session.phoneHash,
      },
    },
  });
  if (!vote) return NextResponse.json({ vote: null });
  const choice = storedChoice(vote.proposal, vote.choice);
  return NextResponse.json(choice === null ? { vote: null, excluded: true } : { vote: { choice } });
}
