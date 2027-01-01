export const sandboxEnd = Date.parse("2027-01-26T00:00:00+05:30");

export function sandboxConfigured() {
  return process.env.JANARK_PUBLIC_SANDBOX === "jan-2027" &&
    process.env.JANARK_READ_ONLY_PREVIEW !== "1" &&
    process.env.NEXT_PUBLIC_SITE_URL === "https://janark.org" &&
    process.env.DATABASE_URL === "file:/data/sandbox.db" &&
    process.env.JANARK_PROJECTION_WORKER === "1" &&
    process.env.JANARK_SMS_LIMIT_24H === "0";
}

export function sandboxActive() {
  return sandboxConfigured() && Date.now()<sandboxEnd;
}
