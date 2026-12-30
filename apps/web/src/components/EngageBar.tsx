"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthModal";
import type { EngageTarget } from "@/lib/engage";
import { CommentThread } from "@/components/CommentThread";
import { ShareMenuButton } from "@/components/SocialShare";
import { ReportButton } from "@/components/ReportButton";
import {
  IconComment,
  IconDown,
  IconUp,
  iconBtnClass,
} from "@/components/Icons";

export type EngageCounts = {
  upvotes: number;
  downvotes: number;
  commentCount: number;
  score: number;
  myVote: number | null;
};

type Props = {
  targetType: Exclude<EngageTarget, "comment">;
  targetId: string;
  /** Path to share (e.g. /demands/abc). Defaults to current page if omitted. */
  sharePath?: string;
  shareTitle?: string;
  shareText?: string;
  /** Start with comments collapsed (still shows comment button) */
  barOnly?: boolean;
  detail?: boolean;
  className?: string;
  onChange?: (c: EngageCounts) => void;
};

export function EngageBar({
  targetType,
  targetId,
  sharePath,
  shareTitle,
  shareText,
  barOnly,
  detail = false,
  className = "",
  onChange,
}: Props) {
  const { ensureAuth } = useAuth();
  const readOnly = targetType === "feed" && targetId.startsWith("sqlite:");
  const [counts, setCounts] = useState<EngageCounts>({
    upvotes: 0,
    downvotes: 0,
    commentCount: 0,
    score: 0,
    myVote: null,
  });
  const latestCounts = useRef(counts);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showComments, setShowComments] = useState(!barOnly);
  const [resolvedSharePath, setResolvedSharePath] = useState(sharePath ?? "");

  useEffect(() => {
    if (sharePath) {
      setResolvedSharePath(sharePath);
      return;
    }
    if (typeof window !== "undefined") {
      setResolvedSharePath(
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }, [sharePath]);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ targetType, targetId });
      const res = await fetch(`/api/engage?${qs}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const text = await res.text();
      if (!res.ok || !text) return;
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return;
      }
      const next: EngageCounts = {
        upvotes: Number(data.upvotes ?? 0),
        downvotes: Number(data.downvotes ?? 0),
        commentCount: Number(data.commentCount ?? 0),
        score: Number(data.score ?? 0),
        myVote:
          data.myVote === null || data.myVote === undefined
            ? null
            : Number(data.myVote),
      };
      latestCounts.current = next;
      setCounts(next);
      onChange?.(next);
    } catch {
      // Network / parse errors — keep default counts
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid reloading when parent recreates onChange
  }, [targetType, targetId]);

  useEffect(() => {
    load();
  }, [load]);

  async function vote(choice: "upvote" | "downvote") {
    setError(null);
    const voterKey = ensureAuth(
      choice === "upvote" ? "upvote this post" : "downvote this post",
    );
    if (!voterKey) return;
    setBusy(true);
    try {
      const res = await fetch("/api/engage", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetId,
          choice,
          website: "",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        upvotes?: number;
        downvotes?: number;
        commentCount?: number;
        score?: number;
        myVote?: number | null;
      };
      if (!res.ok) {
        setError(data.error ?? "Vote failed");
        return;
      }
      const next: EngageCounts = {
        upvotes: data.upvotes ?? 0,
        downvotes: data.downvotes ?? 0,
        commentCount: data.commentCount ?? counts.commentCount,
        score: data.score ?? 0,
        myVote: data.myVote ?? null,
      };
      latestCounts.current = next;
      setCounts(next);
      onChange?.(next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <div className={detail
        ? "flex flex-wrap items-center gap-1 border-b border-line pb-2 sm:gap-2 [&>button]:min-h-10 [&>button]:min-w-10 [&>button]:rounded-full [&>button]:gap-1.5 [&>button:hover]:bg-navy/5 [&>button[aria-pressed=true]]:bg-amber/15 sm:[&>button]:px-3"
        : "flex flex-wrap items-center gap-0.5"}>
        <button
          type="button"
          disabled={busy || readOnly}
          onClick={() => vote("upvote")}
          aria-label={`Upvote, ${counts.upvotes}`}
          aria-pressed={counts.myVote === 1}
          title="Upvote"
          className={iconBtnClass(counts.myVote === 1)}
        >
          <IconUp />
          {detail && <span className="hidden text-xs font-medium sm:inline">Upvote</span>}
          {counts.upvotes > 0 ? (
            <span className="min-w-[1ch] text-xs tabular-nums">{counts.upvotes}</span>
          ) : null}
        </button>
        <button
          type="button"
          disabled={busy || readOnly}
          onClick={() => vote("downvote")}
          aria-label={`Downvote, ${counts.downvotes}`}
          aria-pressed={counts.myVote === -1}
          title="Downvote"
          className={iconBtnClass(counts.myVote === -1, true)}
        >
          <IconDown />
          {detail && <span className="hidden text-xs font-medium sm:inline">Downvote</span>}
          {counts.downvotes > 0 ? (
            <span className="min-w-[1ch] text-xs tabular-nums">
              {counts.downvotes}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => setShowComments((v) => !v)}
          aria-label={`Comments, ${counts.commentCount}`}
          aria-expanded={showComments}
          title="Comments"
          className={iconBtnClass(showComments)}
        >
          <IconComment />
          {detail && <span className="hidden text-xs font-medium sm:inline">Comments</span>}
          {counts.commentCount > 0 ? (
            <span className="min-w-[1ch] text-xs tabular-nums">
              {counts.commentCount}
            </span>
          ) : null}
        </button>
        {resolvedSharePath ? (
          <ShareMenuButton
            showLabel={detail}
            path={resolvedSharePath}
            title={shareTitle}
            text={shareText}
          />
        ) : null}
        <ReportButton
          targetType={targetType}
          targetId={targetId}
          label="this post"
          showLabel={detail}
          className={detail ? "ml-auto" : "ml-auto sm:ml-0.5"}
        />
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}

      {readOnly && <p className="text-xs text-muted">Feed reactions and comments are paused.</p>}
      {!readOnly && showComments && (
        <CommentThread
          detail={detail}
          targetType={targetType}
          targetId={targetId}
          onCountChange={(n) => {
            const next = { ...latestCounts.current, commentCount: n };
            latestCounts.current = next;
            setCounts(next);
            onChange?.(next);
          }}
        />
      )}
    </div>
  );
}
