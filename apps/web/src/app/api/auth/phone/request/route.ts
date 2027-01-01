import { issueOtp, otpLifetimeSeconds } from "@/lib/otp";
import { requireCapability } from "@/lib/capabilities";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  assertRateLimit,
  guardAnonymousWrite,
  hashClientFingerprint,
  turnstileConfigured,
} from "@/lib/anti-bot";
import { guardFail } from "@/lib/http";
import {
  generateOtp,
  hashPhone,
  normalizePhone,
  phoneHint,
} from "@/lib/phone";
import { allowDevOtpInResponse } from "@/lib/security-env";
import { sendOtpSms, smsConfigured } from "@/lib/sms";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/**
 * Request OTP — phone number is the verification channel.
 * Only a hash of the number is retained. Rate-limited against bots.
 */
export async function POST(req: Request) {
  if(process.env.JANARK_PUBLIC_SANDBOX)return new Response(null,{status:404});
  const paused = requireCapability("auth");
  if (paused) return paused;
  const body = (await req.json()) as Record<string, unknown>;
  const gate = await guardAnonymousWrite({
    action: "otp-request",
    body,
    req,
    phoneRequired: false,
    requireTurnstile: turnstileConfigured(),
    limit: 8,
    windowMs: 60 * 60 * 1000,
  });
  if (!gate.ok) return guardFail(gate);

  const normalized = normalizePhone(String(body.phone ?? ""));
  if (!normalized) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit mobile number" },
      { status: 400 },
    );
  }

  const phoneHash = hashPhone(normalized);
  const phoneRl = await assertRateLimit(
    `otp-phone:${phoneHash}`,
    5,
    60 * 60 * 1000,
  );
  if (!phoneRl.ok) return guardFail(phoneRl);

  const fpRl = await assertRateLimit(
    `otp-fp:${hashClientFingerprint(req)}`,
    12,
    60 * 60 * 1000,
  );
  if (!fpRl.ok) return guardFail(fpRl);

  if (
    process.env.NODE_ENV === "production" &&
    !smsConfigured()
  ) {
    return NextResponse.json(
      { error: "OTP delivery is temporarily unavailable" },
      { status: 503 },
    );
  }

  if (process.env.NODE_ENV === "production") {
    const budget = Number(process.env.JANARK_SMS_LIMIT_24H);
    const reserved = await assertRateLimit("otp:provider:24h", budget, 86_400_000);
    if (!reserved.ok) return guardFail(reserved);
  }

  const code = generateOtp();
  const sent = await issueOtp(prisma, phoneHash, code, () => sendOtpSms(normalized, code))
    .catch(() => false);
  if (!sent) {
    return NextResponse.json(
      { error: "Could not send OTP — try again shortly" },
      { status: 503 },
    );
  }

  const { trackInteraction } = await import("@/lib/interactions");
  trackInteraction({
    name: "auth.otp_request",
    req,
    props: { smsOk: true },
  });

  return NextResponse.json({
    ok: true,
    hint: phoneHint(normalized),
    expiresInSec: otpLifetimeSeconds,
    message:
      "OTP sent. Verification is by phone only — we store a one-way hash, never show your number.",
    ...(allowDevOtpInResponse() ? { devCode: code } : {}),
  });
}
