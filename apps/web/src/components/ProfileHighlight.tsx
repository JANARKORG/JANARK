"use client";

import { useState } from "react";
import { highlights } from "@/lib/profile-highlight";

export function ProfileHighlight({ anonId, initial = "", editable }: {
  anonId: string; initial?: string; editable: boolean;
}) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save() {
    if (draft === null) return;
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ anonId, highlight: draft }),
      });
      if (!response.ok || ((await response.json()).settings.highlight ?? "") !== draft) throw new Error();
      setSaved(draft);
      setDraft(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (editable && draft !== null) return (
    <fieldset disabled={busy} className="mt-2 min-w-0 space-y-2 text-sm text-navy">
      <legend>Public civic interest</legend>
      <select aria-label="Public civic interest" className="w-full max-w-64 rounded border border-line bg-white p-2"
        value={draft} onChange={event => setDraft(event.target.value)}>
        <option value="">No highlight</option>
        {highlights.map(topic => <option key={topic}>{topic}</option>)}
      </select>
      <div className="flex gap-4">
        <button type="button" className="font-semibold text-link disabled:opacity-50"
          disabled={draft === saved} onClick={save}>{busy ? "Saving…" : draft ? "Save" : "Remove"}</button>
        <button type="button" onClick={() => setDraft(null)}>Cancel</button>
      </div>
      {failed && <p role="alert">Couldn’t save. Try again.</p>}
    </fieldset>
  );

  if (!saved && !editable) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {saved && <span className="rounded bg-sand px-2 py-1 text-sm text-navy">{saved}</span>}
      {editable && <button type="button" className="py-1 text-xs text-link hover:underline"
        onClick={() => { setFailed(false); setDraft(saved); }}>
        {saved ? "Edit highlight" : "+ Add highlight"}
      </button>}
    </div>
  );
}
