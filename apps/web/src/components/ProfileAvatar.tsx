"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { avatarFor, avatars, isAvatar } from "@/lib/avatars";

type Person = { anonId: string; avatarId?: string };

// Reuse only public catalog IDs already received in this tab. No profile requests
// per comment, no persistent storage, and no caching of picker previews.
const publicAvatars = new Map<string, string>();
const subscribers = new Set<() => void>();

export function rememberAvatar(anonId: string, avatarId?: string) {
  if (!anonId || !isAvatar(avatarId) || publicAvatars.get(anonId) === avatarId) return;
  publicAvatars.set(anonId, avatarId);
  if (publicAvatars.size > 256) publicAvatars.delete(publicAvatars.keys().next().value!);
  subscribers.forEach(update => update());
}

function subscribe(update: () => void) {
  subscribers.add(update);
  return () => { subscribers.delete(update); };
}

type AvatarProps = { person: Person; size?: number; className?: string };

export function Avatar({ person, ...props }: AvatarProps) {
  const { anonId, avatarId } = person;
  useEffect(() => rememberAvatar(anonId, avatarId), [anonId, avatarId]);
  const known = useSyncExternalStore(subscribe, () => publicAvatars.get(anonId), () => undefined);
  return <AvatarImage person={{ anonId, avatarId: avatarId ?? known }} {...props} />;
}

function AvatarImage({ person, size = 36, className = "" }: AvatarProps) {
  // Small local PNGs, already compressed and shared across profiles.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/cartoonset/${avatarFor(person.anonId, person.avatarId)}.png`}
    alt="" width={size} height={size} className={`shrink-0 ${className}`} />;
}

export function ProfileAvatar({ profile, editable, children }: { profile: Person; editable: boolean; children: ReactNode }) {
  const [saved, setSaved] = useState(avatarFor(profile.anonId, profile.avatarId));
  const [choice, setChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => rememberAvatar(profile.anonId, saved), [profile.anonId, saved]);

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ anonId: profile.anonId, avatarId: choice }),
      });
      if (!choice || !response.ok || (await response.json()).settings?.avatarId !== choice) {
        throw new Error();
      }
      setSaved(choice);
      setChoice(null);
      setMessage("Avatar updated.");
    } catch {
      setMessage("Couldn’t save your avatar. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
        <AvatarImage person={{ ...profile, avatarId: choice ?? saved }} size={104} className="w-20 sm:w-[104px]" />
        {children}
        {editable && <button type="button" aria-expanded={choice !== null} disabled={busy}
          className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-navy hover:border-navy"
          onClick={() => { setMessage(""); setChoice(choice ? null : saved); }}>
          {choice ? "Cancel" : "Change avatar"}
        </button>}
      </div>
      {editable && choice && (
        <fieldset disabled={busy} className="max-w-md rounded-xl border border-line bg-white p-4">
          <legend className="px-2 text-sm font-bold text-navy">Choose your public avatar</legend>
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">
            {avatars.map((id, index) => (
              <button type="button" key={id} aria-pressed={id === choice} aria-label={`Avatar ${index + 1}`}
                className="mx-auto border-b-2 border-transparent hover:border-navy focus-visible:outline-2 focus-visible:outline-offset-4 aria-pressed:border-amber"
                onClick={() => { setChoice(id); setMessage(""); }}>
                <AvatarImage person={{ ...profile, avatarId: id }} size={52} />
              </button>
            ))}
          </div>
          <p className="my-4 text-xs text-muted">
            <a className="underline" href="https://google.github.io/cartoonset/">CartoonSet by Google LLC</a>
            {" · "}<a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
          </p>
          <button type="button" disabled={choice === saved} onClick={save}
            className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "Saving…" : "Save avatar"}
          </button>
        </fieldset>
      )}
      {message && <p role="status" className="text-sm text-navy">{message}</p>}
    </div>
  );
}
