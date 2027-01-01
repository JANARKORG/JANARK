import { requireCapability } from "@/lib/capabilities";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guardAnonymousWrite, turnstileConfigured } from "@/lib/anti-bot";
import { guardFail } from "@/lib/http";
import { verifyOtp } from "@/lib/otp";
import { hashPhone, normalizePhone } from "@/lib/phone";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/** Confirm OTP → httpOnly session cookie + public anon profile fields */
export async function POST(req: Request) {
  if(process.env.JANARK_PUBLIC_SANDBOX)return new Response(null,{status:404});
  const paused = requireCapability("auth");
  if (paused) return paused;
  const body = (await req.json()) as Record<string, unknown>;
  const gate = await guardAnonymousWrite({
    action: "otp-verify",
    body,
    req,
    phoneRequired: false,
    requireTurnstile: turnstileConfigured(),
    limit: 20,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const normalized = normalizePhone(String(body.phone ?? ""));
  const code = String(body.code ?? "").trim();

  if (!normalized || !/^[0-9]{6}$/.test(code)) {
    return NextResponse.json(
      { error: "Phone and 6-digit OTP required" },
      { status: 400 },
    );
  }

  const phoneHash = hashPhone(normalized);
  const { assertRateLimit } = await import("@/lib/anti-bot");

  let verified;
  try {
    verified = await verifyOtp(prisma, normalized, code);
  } catch {
    return NextResponse.json({ error: "Verification temporarily unavailable" }, { status: 503 });
  }
  if (!verified) {
    const limit = await assertRateLimit(`otp-verify-fail:${phoneHash}`, 15, 60 * 60 * 1000);
    if (!limit.ok) return guardFail(limit);
    return NextResponse.json({ error: "Invalid or expired OTP" }, { status: 401 });
  }
  const { identity, token } = verified;
  const res = NextResponse.json({
    ok: true,
    session: {
      // Never return phoneHash to the browser
      hint: identity.phoneHint,
      anonId: identity.anonId,
      anonymous: true,
      authenticated: true,
    },
    message:
      "Phone verified anonymously. Your anonymity ID is public; your number is never shown.",
  });

  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
