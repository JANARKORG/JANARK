"use client";

import { useEffect, useRef, useState } from "react";
import type { Proposal } from "@/lib/types";
import { DemoBadge, NonBindingLabel } from "@/components/Ui";
import { SocialShare } from "@/components/SocialShare";
import { useAuth, useHydratedSession } from "@/components/AuthModal";

import { LIKERT } from "@/lib/ballot";

export function VoteForm({ proposal }: { proposal: Proposal }) {
  const { sessionReady, session } = useHydratedSession();
  // Discard every personal field, including pending request IDs, on identity changes.
  const owner = sessionReady ? session?.anonId ?? "guest" : "checking";
  return <BallotForm key={proposal.id + ":" + owner} proposal={proposal} />;
}

function BallotForm({ proposal }: { proposal: Proposal }) {
  const { ensureAuth } = useAuth();
  const { session, sessionReady } = useHydratedSession();
  const pending = useRef<{ payload: string; key: string; choice: string | string[] } | null>(null);
  const [choice, setChoice] = useState<string>("");
  const [checks, setChecks] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [prior, setPrior] = useState<string | string[] | null>(null);
  const [ballot, setBallot] = useState<{
    state: string; definitionId?: string; opensAt?: string; closesAt?: string;
  } | null>(null);
  const open = ballot?.state === "open";
  const [excluded, setExcluded] = useState(0);
  const [liveVotes, setLiveVotes] = useState<number | null>(null);
  const [liveResults, setLiveResults] = useState<Record<string, number> | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const phoneReady = Boolean(session);
  const [attempt, setAttempt] = useState(0);
  const [lookup, setLookup] = useState<"loading" | "ready" | "failed">(
    phoneReady ? "loading" : "ready",
  );

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
    if (phoneReady) {
      fetch("/api/votes/me?proposalId=" + encodeURIComponent(proposal.id), {
        cache: "no-store", credentials: "same-origin", signal: requestSignal,
      }).then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (signal.aborted) return;
        if (data.vote !== null) {
          const c = data.vote?.choice;
          if (typeof c !== "string" && !(Array.isArray(c) && c.every((v: unknown) => typeof v === "string"))) {
            throw new Error();
          }
          // A lost update can leave an older choice on file. Never present
          // that choice as confirmation of the pending replacement.
          const attempted = pending.current?.choice;
          if (attempted !== undefined && JSON.stringify(attempted) !== JSON.stringify(c)) {
            setSubmitted(false);
            setPrior(null);
            setError("Your previous vote is still on file. Review your new choice and submit again.");
            setLookup("ready");
            return;
          }
          pending.current = null;
          setPrior(c);
          setSubmitted(true);
          if (Array.isArray(c) && proposal.voteType === "preference") {
            if (c.length === 1) setChoice(c[0]);
          } else if (Array.isArray(c)) setChecks(c);
          else setChoice(c);
        } else {
          setPrior(null);
          setSubmitted(false);
        }
        setLookup("ready");
      }).catch(() => { if (!signal.aborted) setLookup("failed"); });
    }

    fetch("/api/votes/" + encodeURIComponent(proposal.id), { cache: "no-store", signal: requestSignal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (signal.aborted) return;
        const status = data.ballot;
        if (!["open", "scheduled", "closed", "review", "paused"].includes(status?.state) ||
            (status.state === "open" && !status.definitionId)) throw new Error();
        setBallot(status);
        if (typeof data.liveVotes === "number") setLiveVotes(data.liveVotes);
        if ("results" in data) setLiveResults(data.results);
        if (typeof data.excludedVotes === "number") setExcluded(data.excludedVotes);
      })
      .catch(() => { if (!signal.aborted) setBallot({ state: "unavailable" }); });
    return () => controller.abort();
  }, [proposal.id, proposal.voteType, phoneReady, attempt]);

  function retry() {
    setError(null);
    setBallot(null);
    setLookup(phoneReady ? "loading" : "ready");
    setAttempt(n => n + 1);
  }

  function toggleCheck(opt: string) {
    setChecks((prev) =>
      prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt],
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!open || saving || !sessionReady || lookup !== "ready") return;
    setError(null);
    const voterKey = ensureAuth("cast your vote");
    if (!voterKey) return;
    const payload = proposal.voteType === "checklist" ? checks : choice;
    if (
      (proposal.voteType === "checklist" && checks.length === 0) ||
      (proposal.voteType !== "checklist" && !choice)
    ) {
      return;
    }

    setSaving(true);
    try {
      const serialized = JSON.stringify([proposal.id, ballot.definitionId, payload]);
      if (pending.current?.payload !== serialized) pending.current = { payload: serialized, key: crypto.randomUUID(), choice: payload };
      const res = await fetch(`/api/votes/${proposal.id}`, {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ definitionId: ballot?.definitionId, choice: payload, requestId: pending.current.key, website: "" }),
      });
      const data = await res.json();
      if (res.status >= 500 || res.status === 408) throw new Error();
      if (!res.ok) {
        if (data.state) setBallot({ state: data.state });
        setError(data.error ?? "Could not save vote");
        return;
      }
      if (data?.ok !== true || typeof data.replayed !== "boolean") throw new Error();
      setSubmitted(true);
      pending.current = null;
      setPrior(payload);
      if (typeof data.liveVotes === "number") setLiveVotes(data.liveVotes);
      if ("results" in data) setLiveResults(data.results);
      if (typeof data.excludedVotes === "number") setExcluded(data.excludedVotes);
    } catch {
      setError("Your vote could not be confirmed. Check its status before trying again.");
      setLookup("failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="font-display text-xl font-semibold text-navy sm:text-2xl">Cast your vote</h2>
          <DemoBadge />
        </div>
        <NonBindingLabel className="mb-5" />
        {excluded > 0 && (
          <p role="status">{excluded} ballots excluded because their choices could not be verified.</p>
        )}
        {liveVotes != null && (
          <p className="mb-4 text-xs text-muted">
            {liveVotes.toLocaleString("en-IN")} valid ballots
          </p>
        )}

        {error && <p className="mb-3 text-sm text-danger">{error}</p>}
        <p role="status" className="text-sm text-muted">
          {!ballot ? "Checking voting availability…" :
            ballot.state === "scheduled" ? `Voting opens ${ballot.opensAt ? new Date(ballot.opensAt).toLocaleString() : "later"}.` :
            ballot.state === "closed" ? "Voting has closed." :
            ballot.state === "unavailable" ? "Voting availability could not be checked." :
            ballot.state === "paused" ? "Voting is temporarily paused." :
            !open ? "Voting is paused pending review." :
            ballot.closesAt ? `Voting closes ${new Date(ballot.closesAt).toLocaleString()}.` : "Voting is open."}
        </p>
        {lookup === "failed" && !error && <p role="alert">Your previous vote could not be checked.</p>}
        {lookup === "loading" && <p role="status">Checking your vote…</p>}
        {(lookup === "failed" || ballot?.state === "unavailable") && (
          <button type="button" className="underline" onClick={retry}>Retry</button>
        )}
        {!sessionReady && <button type="button" onClick={() => window.dispatchEvent(new Event("janark:refresh-session"))}>Check session again</button>}
        {open && sessionReady && !phoneReady && <p>Verify your phone to vote.</p>}

        {submitted && prior != null ? (
          <div className="space-y-3">
            <p className="text-sm text-success">Your vote is saved.</p>
            <p className="text-sm text-muted">
              You selected:{" "}
              <span className="font-medium text-navy">
                {Array.isArray(prior) ? prior.join(", ") : formatLabel(prior)}
              </span>
            </p>
            <button
              type="button"
              className="text-sm text-link underline-offset-2 hover:underline"
              disabled={!open}
              onClick={() => setSubmitted(false)}
            >
              Change vote
            </button>
          </div>
        ) : (
          open && sessionReady && lookup === "ready" && <form onSubmit={onSubmit} className="space-y-4">
            {proposal.voteType === "likert" && (
              <fieldset disabled={saving} className="space-y-2">
                <legend className="sr-only">Support level</legend>
                {LIKERT.map((opt) => (
                  <label
                    key={opt.value}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5 transition-colors hover:border-amber has-checked:border-amber has-checked:bg-amber/10"
                  >
                    <input
                      type="radio"
                      name="likert"
                      value={opt.value}
                      checked={choice === opt.value}
                      onChange={() => setChoice(opt.value)}
                      className="accent-amber"
                    />
                    <span className="text-sm text-navy">{opt.label}</span>
                  </label>
                ))}
              </fieldset>
            )}

            {proposal.voteType === "checklist" && proposal.options && (
              <fieldset disabled={saving} className="space-y-2">
                <legend className="mb-2 text-sm font-medium text-navy">
                  Should candidates have:
                </legend>
                {proposal.options.map((opt) => (
                  <label
                    key={opt}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 transition-colors hover:border-amber has-checked:border-amber has-checked:bg-amber/10"
                  >
                    <input
                      type="checkbox"
                      checked={checks.includes(opt)}
                      onChange={() => toggleCheck(opt)}
                      className="accent-amber"
                    />
                    <span className="text-sm text-navy">{opt}</span>
                  </label>
                ))}
              </fieldset>
            )}

            {proposal.voteType === "preference" && proposal.options && (
              <fieldset disabled={saving} className="space-y-2">
                <legend className="mb-2 text-sm font-medium text-navy">
                  Choose one option
                </legend>
                {proposal.options.map((opt) => (
                  <label
                    key={opt}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 transition-colors hover:border-amber has-checked:border-amber has-checked:bg-amber/10"
                  >
                    <input
                      type="radio"
                      name="pref"
                      value={opt}
                      checked={choice === opt}
                      onChange={() => setChoice(opt)}
                      className="accent-amber"
                    />
                    <span className="text-sm text-navy">{opt}</span>
                  </label>
                ))}
              </fieldset>
            )}

            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-chrome px-5 py-2.5 text-sm font-medium text-on-chrome transition hover:bg-chrome-mid disabled:opacity-60"
            >
              {saving ? "Saving…" : "Submit vote"}
            </button>
          </form>
        )}

        {liveResults && liveVotes != null && liveVotes > 0 && (
          <div className="mt-8 border-t border-line pt-6">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted">
              Live results
            </h3>
            <ul className="space-y-3">
              {Object.entries(liveResults)
                .sort((a, b) => b[1] - a[1])
                .map(([key, pct], i) => (
                  <li key={key}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="text-navy">{formatLabel(key)}</span>
                      <span className="text-muted">{pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-navy/10">
                      <div
                        className="bar-fill h-full bg-amber"
                        style={{
                          width: `${pct}%`,
                          animationDelay: `${i * 0.08}s`,
                        }}
                      />
                    </div>
                  </li>
                ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
              Percent of {liveVotes.toLocaleString("en-IN")} valid ballots, rounded to whole percentages.
              {proposal.voteType === "checklist" && " Participants can select multiple options, so totals may exceed 100%."}
            </p>
          </div>
        )}
      </div>

      <SocialShare
        path={`/vote/${proposal.id}`}
        title={proposal.title}
        text={`I voted on "${proposal.title}" on Janark — every voice illuminates India.`}
      />
    </div>
  );
}

function formatLabel(key: string) {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
