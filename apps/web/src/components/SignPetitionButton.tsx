"use client";

import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type FormEvent,
  type MouseEvent,
} from "react";
import { useAuth } from "@/components/AuthModal";

type Review = {
  id: string;
  versionId: string;
  revision: number;
  title: string;
  body: string;
  ask: string;
  locationLabel: string;
  target: string;
  targetDetail: string | null;
  status: string;
  acceptingSignatures: boolean;
  signingPaused: boolean;
  historicalSupportCount: number;
};
type Receipt = { versionId: string | null; signedAt: string; wording: "unknown" | "recorded" };

type Props = {
  demandId: string;
  initialCount?: number;
  compact?: boolean;
  className?: string;
  onSigned?: (supportCount: number) => void;
};

/**
 * Sign a live petition — full name, ZIP/postal, and verified phone
 * for geographic relevance.
 */
export function SignPetitionButton(props: Props) {
  const { session } = useAuth();
  return <PetitionSigner key={props.demandId + ":" + (session?.anonId ?? "guest")} {...props} />;
}

function PetitionSigner({
  demandId,
  initialCount = 0,
  compact,
  className = "",
  onSigned,
}: Props) {
  const { ensureAuth, session } = useAuth();
  const [count, setCount] = useState(initialCount);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [paused, setPaused] = useState("");
  const [historical, setHistorical] = useState(0);
  const request = useRef(0);
  const signed = Boolean(receipt);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [phone, setPhone] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const res = await fetch(`/api/demands/${demandId}`, {
      cache: "no-store", credentials: "same-origin", signal,
    });
    const data = await res.json();
    if (!res.ok || data.demand?.id !== demandId || signal?.aborted) {
      throw new Error("Could not verify the current petition");
    }
    return data as { demand: Review & { supportCount: number }; receipt: Receipt | null };
  }, [demandId]);

  const applyStatus = useCallback((data: Awaited<ReturnType<typeof load>>) => {
    setPaused(data.demand.signingPaused || !data.demand.versionId ? "Signing paused pending review." :
      data.demand.acceptingSignatures ? "" : "Closed to new signatures.");
    setCount(data.demand.supportCount);
    setHistorical(data.demand.historicalSupportCount);
    setReceipt(data.receipt);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const token = ++request.current;
    void load(controller.signal).then((data) => {
      if (token === request.current && !controller.signal.aborted) applyStatus(data);
    }).catch(() => {
      if (token === request.current && !controller.signal.aborted) setError("Could not check signature status. Try again.");
    });
    return () => controller.abort();
  }, [load, applyStatus]);

  async function startSign(e?: MouseEvent) {
    e?.preventDefault();
    e?.stopPropagation();
    setError(null);
    if (!ensureAuth("sign this petition")) return;
    setBusy(true);
    try {
      ++request.current;
      const data = await load();
      applyStatus(data);
      if (data.receipt || !data.demand.versionId) return;
      const current = data.demand;
      if (!current.acceptingSignatures) {
        setError("This petition is closed.");
        return;
      }
      setReview(current);
      setOpen(true);
    } catch {
      setError("Could not verify the current petition. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    setError(null);
    const voterKey = ensureAuth("sign this petition");
    if (!voterKey || !review || review.id !== demandId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/demands/${demandId}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionId: review.versionId,
          website: "",
          fullName,
          postalCode,
          phone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 || res.status === 428) {
          setOpen(false);
          setReview(null);
        }
        setError(data.error ?? "Could not sign");
        return;
      }
      setReceipt(data.receipt);
      setOpen(false);
      const next =
        data.demand?.supportCount ?? count + (data.alreadySupported ? 0 : 1);
      setCount(next);
      onSigned?.(next);
    } catch {
      setOpen(false);
      setError("Could not confirm your signature. Check your status before trying again.");
      try { applyStatus(await load()); } catch { /* Keep the recovery message. */ }
    } finally {
      setBusy(false);
    }
  }

  const note = (
    <div className="mt-1 text-xs text-muted" role="status">
      {historical > 0 && <p>{count - historical} for this wording · {historical} earlier signatures with unknown wording</p>}
      {receipt && <p>{receipt.wording === "unknown" ? "Earlier signature · wording unknown" :
        "Signed version " + receipt.versionId?.split(":").pop()} · {new Date(receipt.signedAt).toLocaleDateString("en-IN")}</p>}
    </div>
  );
  if (paused) return <div role="status">{paused} · {count} signatures{note}</div>;
  const form = open && !signed && review && (
    <form
      onSubmit={submit}
      className="mt-3 space-y-3 border border-line bg-cream/40 p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <section className="space-y-2 text-sm text-navy">
        <strong>Review version {review.revision} · {review.title}</strong>
        <p className="whitespace-pre-wrap">{review.body}</p>
        <p className="whitespace-pre-wrap font-semibold">{review.ask}</p>
        <p>For {review.targetDetail || review.target} · {review.locationLabel}</p>
      </section>
      <p className="text-xs text-muted">
        Your signature applies to the wording above. Your name, postal code and verified phone
        {session?.hint ? ` (${session.hint})` : ""} are not shown publicly.
      </p>
      <label className="block text-xs font-medium text-navy">
        Full name (first and last)
        <input
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. Priya Sharma"
          autoComplete="name"
          className="mt-1 w-full border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-amber"
        />
      </label>
      <label className="block text-xs font-medium text-navy">
        ZIP / Postal / PIN code
        <input
          required
          value={postalCode}
          onChange={(e) => setPostalCode(e.target.value)}
          placeholder="e.g. 110001"
          autoComplete="postal-code"
          className="mt-1 w-full border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-amber"
        />
      </label>
      <label className="block text-xs font-medium text-navy">
        Phone number
        <input
          required
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="10-digit mobile"
          autoComplete="tel"
          className="mt-1 w-full border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-amber"
        />
      </label>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="bg-amber px-4 py-2.5 text-sm font-semibold text-on-amber hover:bg-amber-bright disabled:opacity-60"
        >
          {busy ? "Signing…" : "Confirm signature"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setOpen(false)}
          className="px-3 py-2.5 text-sm text-muted hover:text-navy"
        >
          Cancel
        </button>
      </div>
    </form>
  );

  if (compact) {
    return (
      <div className={className} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          disabled={busy || signed}
          onClick={startSign}
          className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition ${
            signed
              ? "border-line bg-sand/50 text-navy/70"
              : "border-amber bg-amber text-on-amber hover:bg-amber-bright"
          }`}
        >
          {signed ? "Signed" : "Sign the petition"}
          <span className="tabular-nums font-normal opacity-80">
            · {count.toLocaleString("en-IN")}
          </span>
        </button>
        {note}
        {form}
        {!open && error ? (
          <p className="mt-1 text-xs text-danger">{error}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || signed}
          onClick={startSign}
          className={`min-h-11 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
            signed
              ? "border border-line bg-sand/40 text-navy/70"
              : "bg-amber text-on-amber hover:bg-amber-bright"
          }`}
        >
          {signed ? "Signature recorded" : "Review and sign"}
        </button>
        <p className="text-sm text-muted">
          <span className="font-semibold tabular-nums text-navy">
            {count.toLocaleString("en-IN")}
          </span>{" "}
          {count === 1 ? "signature" : "signatures"}
        </p>
      </div>
      {note}
      {form}
      {!open && error ? (
        <p className="mt-2 text-xs text-danger">{error}</p>
      ) : null}
      <p className="mt-2 text-xs text-muted">
        Non-binding · full name, ZIP, and verified phone required for geographic
        relevance · phone never shown publicly
      </p>
    </div>
  );
}
