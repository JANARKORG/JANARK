"use client";

import { usePublicList } from "@/components/usePublicList";
import { useBrowseFilter } from "@/components/useBrowseFilter";
import Link from "next/link";
import { Suspense } from "react";
import { NonBindingLabel } from "@/components/Ui";
import {
  FeedAdBreak,
  useFeedAdBreakIndexes,
} from "@/components/ads/FeedAdBreak";
import { portalHref } from "@/lib/paths";

type Proposal = {
  id: string;
  title: string;
  description: string;
  voteType: string;
  totalVotes: number;
  issueSlug?: string;
  mediaUrl?: string | null;
};

const VOTE_TYPE_LABEL: Record<string, string> = {
  likert: "Rating",
  checklist: "Select all",
  preference: "Choice",
};

export default function VotesPage() {
  return <Suspense fallback={<p role="status">Loading…</p>}><Browse /></Suspense>;
}

function Browse() {
  const [q, setQ] = useBrowseFilter("q");
  const [voteType, setVoteType] = useBrowseFilter("voteType", ["preference", "checklist", "likert"]);
  const { items, load, loading, failure } = usePublicList<Proposal>("/api/proposals", "proposals");
  const needle = q.trim().toLowerCase();
  const proposals = items.filter(p => (!voteType || p.voteType === voteType) &&
    (!needle || p.title.toLowerCase().includes(needle) || p.description.toLowerCase().includes(needle)));

  const adBreaks = useFeedAdBreakIndexes(
    proposals.length,
    `${voteType}|${q}`,
  );

  return (
    <div className="px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="sr-only">Votes</h1>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <NonBindingLabel />
        <Link
          href={portalHref("/vote/new")}
          className="bg-amber px-4 py-2.5 text-sm font-semibold text-on-amber"
        >
          Create a vote
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Vote format
          <select aria-label="Vote format"
            value={voteType}
            onChange={(e) => setVoteType(e.target.value)}
            className="border border-line bg-white px-3 py-2 text-sm"
          >
            <option value="">All formats</option>
            <option value="preference">Choice</option>
            <option value="checklist">Select all</option>
            <option value="likert">Rating</option>
          </select>
        </label>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search votes…"
          className="w-full min-w-0 flex-1 border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-amber sm:min-w-[200px]"
        />
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-11 bg-chrome px-4 py-2 text-sm text-on-chrome"
        >
          Search
        </button>
      </div>

      <div className="mt-10 divide-y divide-line border-y border-line">
        {failure}
        {loading && <p className="py-8 text-sm text-muted">Loading votes…</p>}
        {!failure && !loading && proposals.length === 0 && (
          (q.trim() || voteType) ? (
            <p className="py-8 text-sm text-muted">
              No matches for these filters.{" "}
              <button type="button" className="underline" onClick={() => { setQ(""); setVoteType(""); }}>Clear search</button>
            </p>
          ) : (
            <p className="py-8 text-sm text-muted">
              No open votes yet.{" "}
              <Link
                href={portalHref("/vote/new")}
                className="text-link hover:underline"
              >
                Create the first one
              </Link>
              .
            </p>
          )
        )}
        {proposals.map((p, index) => (
          <div key={p.id}>
            <FeedAdBreak index={index} breakIndexes={adBreaks} />
          <article className="py-5">
            <Link
              href={portalHref(`/vote/${p.id}`)}
              className="block transition hover:opacity-90"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-muted">
                <span className="text-saffron">vote</span>
                <span>{VOTE_TYPE_LABEL[p.voteType] ?? p.voteType}</span>
                {p.issueSlug ? <span>linked issue</span> : null}
              </div>
              <h2 className="font-display mt-1 text-xl text-navy">{p.title}</h2>
              <p className="mt-2 line-clamp-2 text-sm text-muted">
                {p.description}
              </p>
              <p className="mt-3 text-sm text-navy">
                {p.totalVotes.toLocaleString("en-IN")}{" "}
                {p.totalVotes === 1 ? "vote" : "votes"} · cast yours →
              </p>
            </Link>
          </article>
          </div>
        ))}
      </div>
    </div>
  );
}
