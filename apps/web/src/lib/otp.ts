import type { PrismaClient } from "@/generated/prisma/client";
import { generateAnonId } from "./identity";
import { hashOtp, hashPhone, phoneHint, safeEqualHash } from "./phone";
import { replaceSession } from "./session";

const attempts = 5;
export const otpLifetimeSeconds = 600;

export async function issueOtp(
  db: PrismaClient, phoneHash: string, code: string,
  deliver: () => Promise<{ ok: boolean }>,
) {
  const otp = await db.$transaction(async tx => {
    await tx.phoneOtp.updateMany({ where: { phoneHash, consumed: false }, data: { consumed: true } });
    return tx.phoneOtp.create({
      // A pending row reserves resend order but cannot be verified.
      data: { phoneHash, codeHash: "",
        expiresAt: new Date(Date.now() + otpLifetimeSeconds * 1000) },
      select: { id: true },
    });
  });

  // An older delivery failure must never cancel a newer resend.
  let sent = false;
  try {
    sent = (await deliver()).ok;
  } catch {
    // Never log provider payloads or destination numbers.
  }
  const activated = await db.phoneOtp.updateMany({
    where: { id: otp.id, consumed: false, expiresAt: { gt: new Date() } },
    data: sent ? { codeHash: hashOtp(code, phoneHash) } : { consumed: true },
  });
  return sent && activated.count === 1;
}

export async function verifyOtp(db: PrismaClient, normalized: string, code: string) {
  const phoneHash = hashPhone(normalized);
  const otp = await db.phoneOtp.findFirst({
    where: { phoneHash, consumed: false }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, codeHash: true },
  });
  if (!otp?.codeHash) return null;
  const matches = safeEqualHash(otp.codeHash, hashOtp(code, phoneHash));
  return db.$transaction(async tx => {
    const eligible = { id: otp.id, phoneHash, codeHash: otp.codeHash, consumed: false, expiresAt: { gt: new Date() },
      failedAttempts: { lt: attempts } };
    if (!matches) {
      await tx.phoneOtp.updateMany({ where: eligible, data: { failedAttempts: { increment: 1 } } });
      await tx.phoneOtp.updateMany({
        where: { id: otp.id, failedAttempts: { gte: attempts } }, data: { consumed: true },
      });
      return null;
    }
    // Recheck eligibility under the write lock. Only the claimant can mint a session.
    const claim = await tx.phoneOtp.updateMany({ where: eligible, data: { consumed: true } });
    if (claim.count !== 1) return null;
    await tx.phoneOtp.updateMany({ where: { phoneHash, consumed: false }, data: { consumed: true } });
    const hint = normalized.startsWith("trial:") ? "Temporary" : phoneHint(normalized);
    const identity = await tx.phoneIdentity.upsert({
      where: { phoneHash },
      create: { phoneHash, phoneHint: hint, anonId: generateAnonId() },
      update: { phoneHint: hint, lastSeenAt: new Date() },
      select: { phoneHint: true, anonId: true },
    });
    if (!identity.anonId) throw new Error("Identity unavailable");
    const token = await replaceSession(tx, phoneHash);
    return { identity, token };
  });
}
