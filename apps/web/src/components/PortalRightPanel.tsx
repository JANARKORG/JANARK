"use client";

import { AdSlot } from "@/components/ads/AdSlot";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { fill, rules, sys, templates } from "@/lib/config";
import { portalHref } from "@/lib/paths";

type Topic = { tag: string; count: number };

function activityLabel(count: number) {
  const copy = templates.portal();
  const feed = rules.feed();
  if (count >= feed.activityPostsLabelMinCount) {
    return fill(copy.activityPosts, { count });
  }
  if (count >= feed.activityActiveLabelMinCount) {
    return fill(copy.activityActive, { count });
  }
  if (count === 1) return copy.activityOnePost;
  return fill(copy.activityPosts, { count });
}

function SidebarAds() {
  return (
    <>
      <AdSlot placement="sidebar" className="shrink-0" />
      <AdSlot placement="sidebar-below-trending" className="shrink-0" />
    </>
  );
}

export function AdRail() {
  return (
    <aside aria-label="Advertisements" className="hidden w-52 shrink-0 flex-col overflow-y-auto border-l border-line px-3 py-4 lg:flex empty:lg:hidden">
      <SidebarAds />
    </aside>
  );
}

export function PortalRightPanel({ discoveryRef, detailRails, showDonation }: {
  showDonation: boolean;
  discoveryRef: (node: HTMLDivElement | null) => void; detailRails: boolean;
}) {
  const pathname = usePathname();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [ready, setReady] = useState(false);
  const feed = rules.feed();
  const copy = templates.portal();
  const layout = sys.portal();
  const peak = Math.max(1, ...topics.map(topic => topic.count));
  const listMaxHeightPx =
    feed.trendingVisibleTopics * layout.trendingTopicRowHeightPx +
    Math.max(0, feed.trendingVisibleTopics - 1) * layout.trendingTopicGapPx;

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/hashtags", { cache: "no-store" });
      const text = await res.text();
      const data = text
        ? (JSON.parse(text) as { hashtags?: Topic[] })
        : { hashtags: [] };
      const all = ((data.hashtags ?? []) as Topic[]).filter(
        (t) =>
          t.tag &&
          t.tag.length >= feed.hashtagMinTagLength &&
          (t.count ?? 0) >= feed.hashtagMinCount,
      );
      const strong = all.filter((t) => t.count >= feed.trendingStrongMinCount);
      setTopics(
        (strong.length > 0 ? strong : all).slice(0, feed.trendingMaxTopics),
      );
    } catch {
      setTopics([]);
    } finally {
      setReady(true);
    }
  }, [
    feed.hashtagMinTagLength,
    feed.hashtagMinCount,
    feed.trendingStrongMinCount,
    feed.trendingMaxTopics,
  ]);

  useEffect(() => {
    if (pathname.includes("/dashboard")) return;
    void load();
    const t = setInterval(load, feed.hashtagPollIntervalMs);
    return () => clearInterval(t);
  }, [load, pathname, feed.hashtagPollIntervalMs]);

  if (pathname.includes("/dashboard")) {
    return null;
  }

  return (
    <aside
      data-detail-rail={detailRails ? "true" : undefined}
      className="hidden h-full min-h-0 shrink-0 flex-col overflow-y-auto overscroll-contain border-l border-line px-4 py-5 lg:flex"
      style={{ width: layout.rightRailWidthPx }}
      aria-label={copy.trendingAriaLabel}
    >

      <p className="shrink-0 font-display text-xl font-semibold tracking-tight text-navy">
        {copy.trendingTitle}
      </p>
      <p className="mt-1 shrink-0 text-xs text-muted">{copy.trendingSubtitle}</p>

      {!ready && topics.length === 0 ? (
        <p className="mt-6 shrink-0 text-sm text-muted">{copy.trendingLoading}</p>
      ) : topics.length === 0 ? (
        <p className="mt-6 shrink-0 text-sm leading-relaxed text-muted">
          {copy.trendingEmpty}
        </p>
      ) : (
        <div
          className="mt-3 shrink-0 overflow-y-auto overscroll-contain"
          style={
            topics.length > feed.trendingVisibleTopics
              ? { height: listMaxHeightPx, maxHeight: listMaxHeightPx }
              : { maxHeight: listMaxHeightPx }
          }
        >
          <ul
            className="flex flex-col"
            style={{ gap: layout.trendingTopicGapPx }}
          >
            {topics.map((t) => (
              <li key={t.tag}>
                <Link
                  href={portalHref(`/?tag=${encodeURIComponent(t.tag)}`)}
                  className="group flex items-center rounded px-1 transition hover:bg-navy/5"
                  style={{ minHeight: layout.trendingTopicRowHeightPx }}
                >
                  {detailRails && (
                    <span aria-hidden className="mr-2 h-1.5 w-6 shrink-0 overflow-hidden rounded-full bg-navy/10">
                      <span className="block h-full rounded-full bg-amber" style={{ width: (t.count / peak * 100) + "%" }} />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium text-navy group-hover:text-navy-mid">
                      #{t.tag}
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums text-muted">
                      {detailRails ? (t.count === 1 ? "1 post" : t.count + " posts") : activityLabel(t.count)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="shrink-0" ref={discoveryRef} />
      <SidebarAds />
      {showDonation && (
        <section aria-label="Support Janark" className="mt-5 shrink-0 border-t border-line py-4 text-navy">
          <h2 className="font-display text-xl">Support Janark</h2>
          <p className="mt-1 text-sm leading-5 text-muted">
            Contribute code, volunteer or share feedback. Financial contributions are not yet open.
          </p>
          <Link href="/donate" className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-amber px-4 text-sm font-semibold transition-colors hover:bg-amber/15 focus-visible:outline-2 focus-visible:outline-offset-2">
            Ways to help →
          </Link>
        </section>
      )}

      <Link
        href={portalHref("/dashboard")}
        className={`${detailRails ? "mt-4 border-t border-line pt-4" : "mt-auto pt-8"} text-sm text-muted transition hover:text-link`}
      >
        {copy.seeActivity}
      </Link>
    </aside>
  );
}
