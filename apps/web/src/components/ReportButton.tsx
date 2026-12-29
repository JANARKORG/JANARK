"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/components/AuthModal";
import { IconFlag, IconX } from "@/components/Icons";

import policy from "../../../../config/policy/moderation.v1.json";

const REASONS = policy.reasons;

type Props = {
  targetType: string;
  targetId: string;
  /** Optional label for the popup title */
  label?: string;
  showLabel?: boolean;
  className?: string;
};

/**
 * Small report/flag control. Opens a modal to submit an account-linked content report.
 */
export function ReportButton(props: Props) {
  const { session } = useAuth();
  return <ReportDialog key={JSON.stringify([session?.anonId, props.targetType, props.targetId])} {...props} />;
}

function ReportDialog({
  targetType,
  targetId,
  label = "this content",
  showLabel,
  className = "",
}: Props) {
  const { ensureAuth } = useAuth();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("spam");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function openModal() {
    setError(null);
    setDone(null);
    setReason("spam");
    setDetail("");
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const voterKey = ensureAuth("report this content");
    if (!voterKey) return;
    setBusy(true);
    try {
      const res = await fetch("/api/flags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          detail: detail.trim() || undefined,
          website: "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not submit report");
        return;
      }
      const status = data.alreadyReported
        ? "Earlier report kept. New details were not saved."
        : "Report received.";
      setDone(data.receipt?.id ? status + " Reference: " + data.receipt.id : status);
      setDetail("");
    } catch {
      setError("Could not confirm receipt. Retry the same report to check.");
    } finally {
      setBusy(false);
    }
  }

  const modal =
    open
      ? createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-end justify-center bg-chrome/40 p-0 sm:items-center sm:p-4"
            role="presentation"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto border border-line bg-white p-5 shadow-lg sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted">
                    Report
                  </p>
                  <h2
                    id={titleId}
                    className="font-display mt-1 text-xl text-navy"
                  >
                    Flag {label}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center text-muted transition hover:text-navy"
                  aria-label="Close"
                >
                  <IconX />
                </button>
              </div>
              <p className="mt-2 text-sm text-muted">
                We store an account identifier to prevent duplicates. Reviewers can
                read your explanation. Avoid including contact information.
              </p>

              {done ? (
                <div className="mt-6 space-y-4">
                  <p className="text-sm text-success">
                    {done}
                  </p>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="bg-chrome px-4 py-2 text-sm text-on-chrome hover:bg-chrome-mid"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={submit} className="mt-5 space-y-4">
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Reason
                    </legend>
                    {REASONS.map((r) => (
                      <label
                        key={r.id}
                        className="flex cursor-pointer items-center gap-2 text-sm text-navy"
                      >
                        <input
                          type="radio"
                          name="reason"
                          value={r.id}
                          checked={reason === r.id}
                          onChange={() => setReason(r.id)}
                          className="accent-amber"
                        />
                        {r.label}
                      </label>
                    ))}
                  </fieldset>
                  <label className="block">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Details (optional)
                    </span>
                    <textarea
                      value={detail}
                      onChange={(e) => setDetail(e.target.value)}
                      rows={3}
                      maxLength={policy.maxDetailLength}
                      placeholder="Anything moderators should know…"
                      className="mt-1.5 w-full border border-line bg-white px-3 py-2 text-sm text-navy outline-none focus:border-amber"
                    />
                  </label>
                  {error && <p className="text-sm text-danger">{error}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={busy}
                      className="bg-chrome px-4 py-2 text-sm text-on-chrome hover:bg-chrome-mid disabled:opacity-60"
                    >
                      {busy ? "Sending…" : "Submit report"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="px-2 py-2 text-sm text-muted hover:text-navy"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        title="Report"
        aria-label={`Report ${label}`}
        className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-sm text-muted transition hover:text-danger ${className}`}
      >
        <IconFlag />
        {showLabel && <span className="hidden text-xs font-medium sm:inline">Report</span>}
      </button>
      {modal}
    </>
  );
}
