"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthModal";
import { ownsByAnonId } from "@/lib/ownership";
import { useState } from "react";
import { OwnContentMenu } from "@/components/OwnContentMenu";
import { portalHref } from "@/lib/paths";

type Props = {
  id: string;
  versionId: string;
  editable: boolean;
  authorAnonId?: string | null;
  title: string;
  ask: string;
  body: string;
};

export function PetitionOwnControls({
  id,
  versionId,
  editable,
  authorAnonId,
  title,
  ask,
  body,
}: Props) {
  const router = useRouter();
  const [fields, setFields] = useState({ title, ask, body });

  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!ownsByAnonId(authorAnonId, session?.anonId)) return null;

  async function close() {
    if (!window.confirm("Close this petition permanently? Existing signatures will be preserved.")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/demands/${id}`, {
        method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close", versionId, website: "" }),
      });
      if (!res.ok) setError((await res.json()).error || "Could not close petition.");
      router.refresh();
    } catch {
      setError("Could not confirm closure. Reload to check the petition.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4">
      <button type="button" disabled={busy} onClick={close} className="text-sm text-danger underline">
        {busy ? "Closing…" : "Close petition"}
      </button>
      {error && <p role="alert">{error}</p>}
      {editable && <OwnContentMenu
        versionId={versionId}
        className="mt-4"
        endpoint={`/api/demands/${id}`}
        authorAnonId={authorAnonId}
        fields={fields}
        labels={{ title: "Title", ask: "Ask", body: "Details" }}
        onUpdated={(data) => {
          const d = data as {
            demand?: { title?: string; ask?: string; body?: string };
          };
          if (d.demand) {
            setFields({
              title: d.demand.title ?? fields.title,
              ask: d.demand.ask ?? fields.ask,
              body: d.demand.body ?? fields.body,
            });
          }
          router.refresh();
        }}
        onDeleted={() => router.push(portalHref("/petitions"))}
      />}
    </div>
  );
}
