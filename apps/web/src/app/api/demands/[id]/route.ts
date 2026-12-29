import { hasLinkedAuthor } from "@/lib/identity";
import { requireCapability } from "@/lib/capabilities";
import { petitionFields, petitionVersionsAvailable } from "@/lib/petition-read";
import { publicDemand, signatureReceipt, petitionVersionId } from "@/lib/public-demand";
import { closePetition, editPetition, recordSupport, unsignedDemand } from "@/lib/petition-write";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { scheduleProjections } from "@/lib/schedule-projections";
import { validatePetitionSign } from "@/lib/petition";
import { guardAnonymousWrite } from "@/lib/anti-bot";
import { guardFail } from "@/lib/http";
import { resolveSessionFromRequest } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function locationLabel(d: {
  village: string | null;
  town: string | null;
  city: string | null;
  block: string | null;
  district: string | null;
  state: string | null;
  country: string;
}) {
  return [d.village, d.town, d.city, d.block, d.district, d.state, d.country]
    .filter(Boolean)
    .join(", ");
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const versioned = await petitionVersionsAvailable();
  const demand = await prisma.publicDemand.findUnique({ where: { id }, select: petitionFields(versioned) });
  if (!demand || !await hasLinkedAuthor(demand)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const session = await resolveSessionFromRequest(req);
  let receipt = null;
  if (session?.phoneHash) {
    const row = await prisma.demandSupport.findUnique({
      where: {
        demandId_voterKey: { demandId: id, voterKey: session.phoneHash },
      },
      select: { demandId: true, createdAt: true, ...(versioned ? { revision: true as const } : {}) },
    });
    receipt = row ? signatureReceipt({ ...row, revision: row.revision ?? 0 }) : null;
  }
  const isMine = session
    ? await (async () => {
        const { assertContentOwner } = await import("@/lib/own-content");
        return assertContentOwner({
          phoneHash: session.phoneHash,
          authorHash: demand.authorHash,
          authorAnonId: demand.authorAnonId,
        });
      })()
    : false;
  return NextResponse.json({
    demand: { ...publicDemand(demand), locationLabel: locationLabel(demand) },
    supportedByMe: receipt !== null,
    receipt,
    isMine,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

/**
 * Sign a petition — requires verified session + full name, ZIP/postal, phone
 * (geographic relevance). Phone is hashed; never returned to clients.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const paused = requireCapability("petitions");
  if (paused) return paused;
  if (!await petitionVersionsAvailable()) {
    return NextResponse.json({ error: "Petition changes are paused pending migration" }, { status: 503 });
  }
  const { id } = await params;
  const body = (await req.json()) as Record<string, unknown>;
  const gate = await guardAnonymousWrite({
    action: "demand-support",
    body,
    req,
    phoneRequired: true,
    limit: 60,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const voterKey = String(body.voterKey ?? "").trim();
  if (!voterKey || voterKey.length < 32) {
    return NextResponse.json(
      { error: "Verify your phone to sign this petition" },
      { status: 401 },
    );
  }

  if (typeof body.versionId !== "string" || !body.versionId) {
    return NextResponse.json({
      code: "PETITION_VERSION_REQUIRED", error: "Update your client and review this petition before signing.",
    }, { status: 428 });
  }
  const validated = validatePetitionSign({
    fullName: String(body.fullName ?? ""),
    postalCode: String(body.postalCode ?? ""),
    phone: String(body.phone ?? ""),
  });
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  // Petition phone must match the verified session number
  if (validated.phoneHash !== voterKey) {
    return NextResponse.json(
      {
        error:
          "Phone number must match the number you verified with OTP (proves you)",
      },
      { status: 400 },
    );
  }

  let receipt;
  try {
    receipt = await recordSupport(prisma, {
      demandId: id,
      voterKey,
      fullName: validated.fullName,
      postalCode: validated.postalCode,
      phoneHash: validated.phoneHash,
      phoneHint: validated.phoneHint,
    }, body.versionId);
  } catch {
    return NextResponse.json(
      { error: "Could not confirm your signature. Check the petition before retrying." },
      { status: 503 },
    );
  }
  if (receipt.kind === "missing") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (receipt.kind === "stale") {
    return NextResponse.json({
      code: "PETITION_CHANGED", error: "The petition changed. Review the new wording before signing.",
    }, { status: 409 });
  }
  if (receipt.kind === "closed") {
    return NextResponse.json({ error: "Petition is closed" }, { status: 409 });
  }

  const demand = receipt.demand;
  scheduleProjections();
  return NextResponse.json({
    ok: true,
    alreadySupported: receipt.kind === "existing",
    receipt: receipt.receipt,
    demand: { ...publicDemand(demand), locationLabel: locationLabel(demand) },
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const paused = requireCapability("petitions");
  if (paused) return paused;
  if (!await petitionVersionsAvailable()) {
    return NextResponse.json({ error: "Petition changes are paused pending migration" }, { status: 503 });
  }
  const { id } = await params;
  const body = (await req.json()) as Record<string, unknown>;
  const gate = await guardAnonymousWrite({
    action: "demand-edit",
    body,
    req,
    phoneRequired: true,
    limit: 40,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const voterKey = String(body.voterKey ?? "").trim();
  const demand = await prisma.publicDemand.findUnique({ where: { id } });
  if (!demand) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { assertContentOwner } = await import(
    "@/lib/own-content"
  );
  const ok = await assertContentOwner({
    phoneHash: voterKey,
    authorHash: demand.authorHash,
    authorAnonId: demand.authorAnonId,
  });
  if (!ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (body.versionId !== petitionVersionId(id, demand.revision)) {
    return NextResponse.json({ error: "Reload the petition before changing it.", code: "PETITION_CHANGED" },
      { status: body.versionId ? 409 : 428 });
  }
  if ("status" in body || "action" in body) {
    if (body.action !== "close" || ["title", "ask", "body", "status"].some(key => key in body)) {
      return NextResponse.json({ error: "Unsupported petition transition" }, { status: 400 });
    }
    const closed = await closePetition(prisma, demand);
    if (!closed) return NextResponse.json({ error: "Petition changed or already closed." }, { status: 409 });
    scheduleProjections();
    return NextResponse.json({ demand: { ...publicDemand(closed), locationLabel: locationLabel(closed) }, isMine: true });
  }

  const title = String(body.title ?? "").trim();
  const text = String(body.body ?? "").trim();
  const ask = String(body.ask ?? demand.ask).trim();
  if (!title || !text || !ask) {
    return NextResponse.json(
      { error: "title, ask, and body required" },
      { status: 400 },
    );
  }

  const updated = await editPetition(prisma, id, demand.revision, { title, body: text, ask });
  if (!updated) {
    return NextResponse.json({ error: "Petition was signed or changed. Reload to review it." }, { status: 409 });
  }
  scheduleProjections();

  return NextResponse.json({
    demand: { ...publicDemand(updated), locationLabel: locationLabel(updated) },
    isMine: true,
  });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const paused = requireCapability("petitions");
  if (paused) return paused;
  if (!await petitionVersionsAvailable()) {
    return NextResponse.json({ error: "Petition changes are paused pending migration" }, { status: 503 });
  }
  const { id } = await params;
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const gate = await guardAnonymousWrite({
    action: "demand-delete",
    body,
    req,
    phoneRequired: true,
    limit: 30,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const voterKey = String(body.voterKey ?? "").trim();
  const demand = await prisma.publicDemand.findUnique({ where: { id } });
  if (!demand) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const {
    assertContentOwner,
    deleteEngageForTarget,
    deleteFeedMirrors,
  } = await import("@/lib/own-content");
  const ok = await assertContentOwner({
    phoneHash: voterKey,
    authorHash: demand.authorHash,
    authorAnonId: demand.authorAnonId,
  });
  if (!ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const deleted = await prisma.publicDemand.deleteMany({ where: unsignedDemand(id) });
  if (!deleted.count) {
    return NextResponse.json({ error: "Only open unsigned petitions can be deleted" }, { status: 409 });
  }
  await deleteEngageForTarget("demand", id);
  await deleteFeedMirrors({ refId: id });

  return NextResponse.json({ ok: true });
}
