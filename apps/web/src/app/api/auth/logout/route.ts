import { NextResponse } from "next/server";
import { destroySession } from "@/lib/session";
import { assertSameOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/** Clear httpOnly session cookie and revoke server session */
export async function POST(req: Request) {
  const origin = assertSameOrigin(req);
  if (!origin.ok) {
    return NextResponse.json({ error: origin.error }, { status: 403 });
  }
  const { trackInteraction } = await import("@/lib/interactions");
  trackInteraction({ name: "auth.logout", req });
  const res = NextResponse.json({ ok: true });
  try {
    await destroySession(res);
  } catch {
    // Retain the cookie so the same server session can be revoked on retry.
    return NextResponse.json({ ok: false, error: "Sign out failed. Please retry." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
  return res;
}
