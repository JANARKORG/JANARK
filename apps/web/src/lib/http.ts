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
