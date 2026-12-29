import manifest from "../../../../config/policy/features.v1.json";

const keys = [
  "publicWrites", "auth", "reports", "reportChanges", "flags", "moderation", "petitions", "voting",
  "proposals", "reactions", "comments", "publishing", "follows", "preferences",
  "forms", "telemetry", "media", "uploads", "mediaDelivery",
] as const;
type Capability = typeof keys[number];
type Flags = Record<Capability, boolean>;

export function resolveCapabilities(profile: unknown, disabled = ""): Flags {
  const off = Object.fromEntries(keys.map(key => [key, false])) as Flags;
  if (manifest.schemaVersion !== 1 || !manifest.policyVersion || !profile ||
      typeof profile !== "object" || Object.keys(profile).length !== keys.length ||
      !keys.every(key => Object.hasOwn(profile, key) && typeof (profile as Flags)[key] === "boolean")) return off;

  const effective = { ...profile as Flags };
  for (const name of disabled.split(",").map(s => s.trim()).filter(Boolean)) {
    if (!keys.some(key => key === name)) return off;
    effective[name as Capability] = false;
  }
  // Complaint intake, session access and delivery have separate stop controls.
  for (const key of keys) {
    if (!effective.publicWrites && !["auth", "flags", "moderation", "media", "mediaDelivery"].includes(key)) {
      effective[key] = false;
    }
  }
  if (!effective.media) effective.uploads = effective.mediaDelivery = false;
  if (!effective.reports) effective.reportChanges = false;
  return effective;
}

export function capabilities() {
  const profile = process.env.NODE_ENV === "development" ? manifest.development : manifest.production;
  return {
    schemaVersion: manifest.schemaVersion,
    policyVersion: manifest.policyVersion,
    features: resolveCapabilities(profile, process.env.JANARK_DISABLE_FEATURES),
  };
}

export function requireCapability(key: Capability) {
  if (capabilities().features[key]) return null;
  return Response.json({ error: "This action is paused.", code: "FEATURE_DISABLED", capability: key },
    { status: 503, headers: { "Cache-Control": "private, no-store" } });
}

export function checkMediaFields(body: Record<string, unknown>) {
  if (!body || !["mediaUrl", "imageUrl"].some(key => {
    const value = body[key];
    return value != null && (typeof value !== "string" || value.trim() !== "");
  })) return null;
  return requireCapability("media");
}
