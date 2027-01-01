import {sandboxConfigured} from "./public-sandbox";
import manifest from "../../../../config/policy/features.v1.json";
import { smsConfigured } from "./sms";

/**
 * Fail closed in production when secrets / infra are misconfigured.
 * Call once from middleware (and optionally at process start).
 */

const DEV_SALT_DEFAULTS = new Set([
  "janark-dev-salt-change-me",
  "janark-dev-human-secret",
  "janark-dev-ip-salt",
]);

export function isProductionRuntime() {
  return process.env.NODE_ENV === "production";
}

export function assertProductionSecurity(): void {
  if (!isProductionRuntime()) return;
  // next build sets NODE_ENV=production — do not fail the compile step
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const errors: string[] = [];

  const used = new Set<string>();
  for (const [key, raw] of [
    ["PHONE_HASH_SALT", process.env.PHONE_HASH_SALT],
    ["HUMAN_TOKEN_SECRET", process.env.HUMAN_TOKEN_SECRET],
    ["IP_HASH_SALT", process.env.IP_HASH_SALT],
  ] as const) {
    const value = raw?.trim() ?? "";
    if (value.length < 24 || value !== raw || DEV_SALT_DEFAULTS.has(value) ||
        /^(replace-with-|docker-local-)/i.test(value) || used.has(value)) {
      errors.push(key + " requires an independent non-example secret of at least 24 characters");
    }
    used.add(value);
  }

  if (process.env.EXPOSE_DEV_OTP === "1" || process.env.ALLOW_OTP_WITHOUT_SMS === "1") {
    errors.push("Development OTP overrides are forbidden in production");
  }

  if (!process.env.MONGODB_URI?.trim()) {
    errors.push("MONGODB_URI is required in production (no in-memory fallback)");
  }

  try {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const url = new URL(site);
    const localDemo = process.env.ALLOW_HTTP_SITE_URL === "1" && url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((site !== url.origin && site !== url.origin + "/") ||
        (!localDemo && url.protocol !== "https:")) throw new Error();
  } catch {
    errors.push("NEXT_PUBLIC_SITE_URL must be a canonical HTTPS origin or explicit loopback demo");
  }

  if (process.env.JANARK_PUBLIC_SANDBOX) {
    if (!sandboxConfigured() || smsConfigured() || process.env.JANARK_REVIEWER_IDS)
      errors.push("Invalid public sandbox isolation settings");
  } else if (process.env.JANARK_READ_ONLY_PREVIEW === "1") {
    if (!manifest.production || manifest.production.auth !== false ||
        Object.values(manifest.production).some(value => value !== false) ||
        process.env.JANARK_PROJECTION_WORKER !== "0" ||
        process.env.JANARK_SMS_LIMIT_24H !== "0" || smsConfigured()) {
      errors.push("Read-only preview requires all capabilities, SMS and workers disabled");
    }
  } else if (!smsConfigured()) {
    errors.push("Configure an OTP SMS provider (Twilio or MSG91)");
  }

  if (errors.length) {
    throw new Error(
      `[Janark security] Refusing to start in production:\n- ${errors.join("\n- ")}`,
    );
  }
}

export function allowDevOtpInResponse(): boolean {
  return !isProductionRuntime() && process.env.EXPOSE_DEV_OTP === "1";
}
