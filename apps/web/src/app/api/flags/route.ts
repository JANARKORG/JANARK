import { requireCapability } from "@/lib/capabilities";
import { prisma } from "@/lib/db";
import { guardAnonymousWrite } from "@/lib/anti-bot";
import { guardFail, liveJson } from "@/lib/http";
import { isEngageTarget } from "@/lib/engage";
import policy from "../../../../../../config/policy/moderation.v1.json";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const receipt = { id: true, createdAt: true } as const;

/** POST — anonymously flag a post, comment, or reply */
export async function POST(req: Request) {
  const paused = requireCapability("flags");
  if (paused) return paused;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return liveJson({ error: "Invalid request" }, { status: 400 });
  }
  try {
    return await submit(req, body);
  } catch {
    return liveJson({ error: "Receipt unavailable. Retry the same report." }, { status: 503 });
  }
}

async function submit(req: Request, body: Record<string, unknown>) {
  const gate = await guardAnonymousWrite({
    action: "content-flag",
    body,
    req,
    phoneRequired: true,
    limit: 30,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const reporterKey = gate.voterKey;
  if (!reporterKey) return liveJson({ error: "Authentication required" }, { status: 401 });
  const targetType = typeof body.targetType === "string" ? body.targetType.trim() : "";
  const targetId = typeof body.targetId === "string" ? body.targetId.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const detail = typeof body.detail === "string" ? body.detail.trim() : "";
  const fundingConcern = targetType === "donation" && targetId === "policy";
  if ((!fundingConcern && !isEngageTarget(targetType)) || !targetId || targetId.length > policy.maxTargetLength ||
      !policy.reasons.some((r) => r.id === reason) ||
      (body.detail != null && typeof body.detail !== "string") || detail.length > policy.maxDetailLength) {
    return liveJson({ error: "Invalid target, reason or explanation" }, { status: 400 });
  }

  const key = { targetType, targetId, reporterKey };
  try {
    const row = await prisma.contentFlag.create({
      data: { ...key, reason, detail: detail || null },
      select: receipt,
    });
    return liveJson({ ok: true, alreadyReported: false, receipt: row }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string })?.code !== "P2002") throw error;
    const row = await prisma.contentFlag.findUnique({
      where: { targetType_targetId_reporterKey: key },
      select: receipt,
    });
    if (!row) throw error;
    return liveJson({ ok: true, alreadyReported: true, receipt: row,
      message: "Earlier report kept. New details were not saved." });
  }
}
