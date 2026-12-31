import { NextResponse } from "next/server";
import type { GuardFail } from "@/lib/anti-bot";

const LIVE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
} as const;

export function guardFail(g: GuardFail) {
  return NextResponse.json(
    { error: g.error },
    { status: g.status, headers: LIVE },
  );
}

/** JSON response that must never be cached (live civic data). */
export function liveJson(
  data: unknown,
  init?: { status?: number; headers?: HeadersInit },
) {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: { ...LIVE, ...(init?.headers ?? {}) },
  });
}

/** Never expose driver errors or mistake a failed read for an empty collection. */
export function temporarilyUnavailable(area: string, cause: unknown) {
  console.warn("[unavailable]", area, cause instanceof Error ? cause.name : "unknown");
  return liveJson(
    { code: "SERVICE_UNAVAILABLE", error: area + " temporarily unavailable. Please try again." },
    { status: 503, headers: { "Retry-After": "15" } },
  );
}

const commentErrors = new Map([
  ["Invalid reply parent", 400],
  ["Anonymous identity required", 403],
  ["Write a comment or attach media", 400],
  ["Comment must be at most 4000 characters", 400],
  ["Not found", 404],
  ["Forbidden", 403],
]);

export function commentFailure(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const status = commentErrors.get(message);
  return status ? liveJson({ error: message }, { status })
    : liveJson({ error: "Could not save the comment change. Check the thread before retrying." }, { status: 503 });
}
