import { commentVisibilityReady } from "@/lib/comment-visibility";
import { requireCapability } from "@/lib/capabilities";
import { assertSameOrigin } from "@/lib/origin";
import { prisma } from "@/lib/db";
import { liveJson } from "@/lib/http";
import { resolveSessionFromRequest } from "@/lib/session";
import policy from "../../../../../../../config/policy/moderation.v1.json";

export const dynamic = "force-dynamic";

function respond(data: unknown, status = 200) {
  return liveJson(data, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
}

async function withReviewer(req: Request, handle: (id: string) => Promise<Response>) {
  try {
    const session = await resolveSessionFromRequest(req);
    if (!session) return respond({ error: "Sign in required" }, 401);
    const reviewer = await prisma.phoneIdentity.findUnique({
      where: { phoneHash: session.phoneHash }, select: { id: true },
    });
    const allowed = process.env.JANARK_REVIEWER_IDS?.split(",").map((id) => id.trim());
    if (!reviewer || !allowed?.includes(reviewer.id)) return respond({ error: "Forbidden" }, 403);

    return await handle(reviewer.id);
  } catch {
    return respond({ error: "Review unavailable" }, 503);
  }
}

export async function GET(req: Request) {
  return withReviewer(req, async (reviewerId) => {
    const params = new URL(req.url).searchParams;
    const id = params.get("id");
    const select = { id: true, targetId: true, targetType: true, reason: true, createdAt: true };
    if (id !== null) {
      const item = await prisma.contentFlag.findUnique({ where: { id }, select: {
        ...select, detail: true,
        reviews: { orderBy: { revision: "desc" }, select: {
          revision: true, action: true, reviewerId: true, reason: true, createdAt: true,
        } },
      } });
      if (item) await prisma.reviewAccess.create({ data: { flagId: item.id, reviewerId } });
      return item ? respond({ item }) : respond({ error: "Unknown report" }, 404);
    }

    const priority = params.get("priority") ?? "urgent";
    if (priority !== "urgent" && priority !== "routine") return respond({ error: "Invalid priority" }, 400);
    const after = params.get("after");
    const rows = await prisma.contentFlag.findMany({
      select: { ...select, reviews: {
        orderBy: { revision: "desc" }, take: 1,
        select: { revision: true, action: true, reviewerId: true },
      } },
      where: { reason: priority === "urgent" ? { in: policy.urgentReasons } : { notIn: policy.urgentReasons } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      take: policy.pageSize + 1,
    });
    const items = rows.slice(0, policy.pageSize).map(({ reviews, ...row }) => ({
      revision: reviews[0]?.revision ?? 0,
      state: reviews[0]?.action ?? "pending",
      assignedToMe: reviews[0]?.action === "claim" && reviews[0].reviewerId === reviewerId,
      ...row, priority,
      triageDueAt: new Date(row.createdAt.getTime() + policy.triageMinutes[priority] * 60000),
    }));
    return respond({ items, next: rows.length > items.length ? items.at(-1)?.id : null });
  });
}

export async function PATCH(req: Request) {
  const paused = requireCapability("moderation");
  if (paused) return paused;
  if (!assertSameOrigin(req).ok) return respond({ error: "Forbidden" }, 403);
  return withReviewer(req, async (reviewerId) => {
    const body = await req.json().catch(() => null);
    const { id, revision, action } = body ?? {};
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (typeof id !== "string" || !id || !Number.isSafeInteger(revision) || revision < 0 ||
        typeof action !== "string" || (action !== "claim" && !reason) ||
        reason.length > policy.maxReasonLength) return respond({ error: "Invalid review" }, 400);

    const flag = await prisma.contentFlag.findUnique({
      where: { id }, select: {
        targetType: true, targetId: true,
        reviews: { take: 1, orderBy: { revision: "desc" },
          select: { revision: true, action: true, reviewerId: true } },
      },
    });
    if (!flag) return respond({ error: "Unknown report" }, 404);
    const last = flag.reviews[0];
    const conflict = () => respond({ error: "Refresh the case before continuing" }, 409);
    if ((last?.revision ?? 0) !== revision) return conflict();
    const state = last?.action ?? "pending";
    const transitions: Record<string, string[]> = policy.transitions;
    if (!Object.hasOwn(transitions, state) || !transitions[state].includes(action)) return conflict();
    if (state === "claim" && last.reviewerId !== reviewerId) {
      const active = process.env.JANARK_REVIEWER_IDS?.split(",").map((s) => s.trim());
      if (action !== "release" || active?.includes(last.reviewerId)) {
        return respond({ error: "Assigned to another reviewer" }, 403);
      }
    }
    if (action === "restrict" || action === "restore") {
      if (flag.targetType !== "comment") return conflict();
      if (!await commentVisibilityReady()) return respond({ error: "Review unavailable" }, 503);
      const target = await prisma.engagementComment.findUnique({
        where: { id: flag.targetId }, select: { id: true },
      });
      if (!target) return respond({ error: "Comment unavailable" }, 404);
    }
    // Concurrent transitions compete for the same unique (flagId, revision).
    try {
      const event = await prisma.$transaction(async (tx) => {
        const result = await tx.reviewEvent.create({
          data: { flagId: id, revision: revision + 1, reviewerId, action, reason: reason || null },
          select: { revision: true, action: true, createdAt: true },
        });
        if (action === "restrict" || action === "restore") {
          const held = await tx.commentHold.findUnique({
            where: { flagId_commentId: { flagId: id, commentId: flag.targetId } },
          });
          if (Boolean(held) !== (action === "restrict")) throw new Error("Hold not applied");
        }
        return result;
      });
      return respond({ event });
    } catch (error) {
      if ((error as { code?: string })?.code === "P2002") return conflict();
      throw error;
    }
  });
}
