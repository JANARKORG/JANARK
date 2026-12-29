import { isHighlight } from "@/lib/profile-highlight";
import { isAvatar } from "@/lib/avatars";
import { requireCapability } from "@/lib/capabilities";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveSessionFromRequest } from "@/lib/session";
import {
  DEFAULT_SETTINGS,
  normalizeSettingsBlob,
  parseSettingsJson,
  type UserSettingsBlob,
} from "@/lib/user-preferences";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

async function loadBlob(phoneHash: string): Promise<UserSettingsBlob> {
  const row = await prisma.phoneSettings.findUnique({
    where: { phoneHash },
  });
  if (!row) {
    return {
      preferences: { ...DEFAULT_SETTINGS.preferences },
      themeId: DEFAULT_SETTINGS.themeId,
    };
  }
  return parseSettingsJson(row.prefsJson);
}

/** GET — current user’s settings (requires login). */
export async function GET(req: Request) {
  const session = await resolveSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Log in to manage settings" }, { status: 401 });
  }

  const settings = await loadBlob(session.phoneHash);
  return NextResponse.json({ settings });
}

/**
 * PATCH — merge preferences and/or themeId for the logged-in user.
 * Body: { preferences?: Partial<UserPreferences>, themeId?: ThemeId }
 */
export async function PATCH(req: Request) {
  const paused = requireCapability("preferences");
  if (paused) return paused;
  const session = await resolveSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Log in to manage settings" }, { status: 401 });
  }

  let body: {
    preferences?: Record<string, unknown>;
    highlight?: unknown;
    avatarId?: unknown;
    anonId?: string;
    themeId?: string;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
  }
  if ("avatarId" in body || "highlight" in body) {
    if ("highlight" in body && body.highlight !== "" && !isHighlight(body.highlight)) {
      return NextResponse.json({ error: "Unknown highlight" }, { status: 400 });
    }
    if ("avatarId" in body && !isAvatar(body.avatarId)) {
      return NextResponse.json({ error: "Unknown avatar" }, { status: 400 });
    }
    const owner = await prisma.phoneIdentity.findUnique({
      where: { phoneHash: session.phoneHash }, select: { anonId: true },
    });
    if (!owner || owner.anonId !== body.anonId) {
      return NextResponse.json({ error: "Profile changed" }, { status: 403 });
    }
  }
  const next = await prisma.$transaction(async (tx) => {
    const row = await tx.phoneSettings.findUnique({ where: { phoneHash: session.phoneHash } });
    const current = parseSettingsJson(row?.prefsJson);
    const updated = normalizeSettingsBlob({
      highlight: body.highlight ?? current.highlight,
      avatarId: body.avatarId ?? current.avatarId,
      preferences: {
        ...current.preferences,
        ...(body.preferences ?? {}),
      },
      themeId: (body.themeId as UserSettingsBlob["themeId"]) ?? current.themeId,
    });

    await tx.phoneSettings.upsert({
      where: { phoneHash: session.phoneHash },
      create: {
        phoneHash: session.phoneHash,
        prefsJson: JSON.stringify(updated),
      },
      update: {
        prefsJson: JSON.stringify(updated),
      },
    });

    return updated;
  });

  const { trackInteraction } = await import("@/lib/interactions");
  trackInteraction({
    name: "prefs.update",
    req,
    props: { keys: Object.keys(next) },
  });

  return NextResponse.json({ settings: next });
}
