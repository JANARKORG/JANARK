"use client";

import { usePublicList } from "./usePublicList";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FeedDiscovery } from "./FeedDiscovery";
import { FeedCard } from "@/components/Ui";
import {
  FeedAdBreak,
  useFeedAdBreakIndexes,
} from "@/components/ads/FeedAdBreak";
import { FeedEngage } from "@/components/FeedEngage";
import { HashtagFilter, InlineTags } from "@/components/HashtagFilter";
import { IconFilter, IconX } from "@/components/Icons";
import { SearchableSelect } from "@/components/SearchableSelect";
import { usePreferences } from "@/components/PreferencesProvider";
import { resolveFeedKind } from "@/lib/feed-kind";
import { portalHref } from "@/lib/paths";
import {
  portalHrefWithSearch,
  replacePortalHref,
} from "@/lib/portal-href";

type Post = {
  id: string;
  publicId?: string | null;
  type: string;
  title: string;
  excerpt: string;
  href: string;
  meta: string;
  votes?: number;
  hot?: boolean;
  tags?: string[];
  author?: string;
  authorAnonId?: string | null;
  createdAt?: string;
  refId?: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  country?: string | null;
};

type Hashtag = { tag: string; count: number };

type Locations = {
  countries: string[];
  states: string[];
  districts: string[];
  cities: string[];
};

const TABS = [
  { value: "all", label: "All" },
  { value: "petition", label: "Petitions" },
  { value: "report", label: "Reports" },
  { value: "proposal", label: "Votes" },
  { value: "discussion", label: "Discussions" },
] as const;

/** Extra types only inside the Filter sheet */
const FILTER_EXTRA = [
  { value: "share", label: "Community posts" },
  { value: "issue", label: "Issues" },
  { value: "notice", label: "Notices" },
] as const;

const FILTER_TYPES = [...TABS, ...FILTER_EXTRA] as const;

const SORTS = [
  { value: "trending", label: "Trending" },
  { value: "momentum", label: "Momentum" },
  { value: "hot", label: "Hot" },
  { value: "new", label: "Newest" },
] as const;

const EMPTY_LOCATIONS: Locations = {
  countries: ["India"],
  states: [],
  districts: [],
  cities: [],
};

function HomeTrendingInner() {
  // Only mark posts published since this view opened, never infer unread messages.
  const [openedAt] = useState(() => Date.now());
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { prefs } = usePreferences();

  const type = searchParams.get("type") || "all";
  /** Sort from URL only — prefs apply as fallback without counting as a filter. */
  const urlSort = searchParams.get("sort");
  const exploring = pathname === portalHref("/explore");
  const nearby = exploring && searchParams.get("tab") === "near";
  const sort = urlSort || (exploring ? "trending" : prefs.feedSort || "trending");
  const tag = (searchParams.get("tag") || "").replace(/^#/, "");
  const qParam = searchParams.get("q") || "";
  const country = searchParams.get("country") || "";
  const state = searchParams.get("state") || "";
  const district = searchParams.get("district") || "";
  const city = searchParams.get("city") || "";

  const [limit, setLimit] = useState(40);
  const [filterOpen, setFilterOpen] = useState(false);

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (type && type !== "all") p.set("type", type);
    if (sort && sort !== "trending") p.set("sort", sort);
    if (tag) p.set("tag", tag);
    if (qParam.trim()) p.set("q", qParam.trim());
    if (country) p.set("country", country);
    if (state) p.set("state", state);
    if (district) p.set("district", district);
    if (city) p.set("city", city);
    p.set("limit", String(limit));
    return p.toString();
  }, [type, sort, tag, qParam, country, state, district, city, limit]);

  const hasFilters =
    Boolean(tag || qParam || country || state || district || city) ||
    type !== "all" ||
    Boolean(urlSort);

  const setParam = useCallback(
    (key: string, value: string | null) => {
      const p = new URLSearchParams(searchParams.toString());
      if (
        !value ||
        (key === "type" && value === "all") ||
        (key === "sort" && value === "trending")
      ) {
        p.delete(key);
      } else {
        p.set(key, value);
      }

      // Cascade clear when parent location changes
      if (key === "country") {
        p.delete("state");
        p.delete("district");
        p.delete("city");
      } else if (key === "state") {
        p.delete("district");
        p.delete("city");
      } else if (key === "district") {
        p.delete("city");
      }

      const href = portalHrefWithSearch(pathname, p);
      if (key === "type") {
        if (href !== window.location.pathname + window.location.search) {
          window.history.pushState(null, "", href);
        }
      } else {
        replacePortalHref(router, href);
      }
    },
    [pathname, router, searchParams],
  );

  const {items: posts, meta, failure, loading} = usePublicList<Post, {
    degraded?: boolean;
    hashtags?: Hashtag[];
    typeCounts?: Record<string, number>;
    locations?: Locations;
  }>("/api/feed?" + queryString, "posts", 20000);
  const hashtags = meta?.hashtags ?? [];
  // The API returns global totals. Hide them when they cannot describe this subset.
  const scoped = Boolean(tag || qParam.trim() || country || state || district || city);
  const typeCounts: Record<string, number> = scoped ? {} : meta?.typeCounts ?? {};
  const locations = meta?.locations ?? EMPTY_LOCATIONS;
  const degraded = meta?.degraded;

  const visiblePosts = useMemo(() => {
    if (prefs.showSharesInFeed || type !== "all") return posts;
    return posts.filter((p) => p.type !== "share");
  }, [posts, prefs.showSharesInFeed, type]);

  const adBreaks = useFeedAdBreakIndexes(
    visiblePosts.length,
    queryString,
  );

  /** Tab badge for All — exclude shares when that pref hides them. */
  const allTabCount = useMemo(() => {
    const all = typeCounts.all;
    if (typeof all !== "number") return all;
    if (prefs.showSharesInFeed) return all;
    const shares = typeCounts.share ?? 0;
    return Math.max(0, all - shares);
  }, [typeCounts.all, typeCounts.share, prefs.showSharesInFeed]);

  function toggleTag(t: string) {
    setParam("tag", tag === t ? null : t);
  }

  function clearFilters() {
    // Drop every filter query param (type, sort, place, tag, q).
    // Preferred feedSort stays in prefs and is not a chip filter.
    replacePortalHref(
      router,
      portalHrefWithSearch(pathname, new URLSearchParams()),
    );
  }

  const categories = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = categories.current;
    const selected = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !selected) return;
    const reveal = () => {
      const bounds = row.getBoundingClientRect();
      const item = selected.getBoundingClientRect();
      const scale = bounds.width / row.offsetWidth || 1;
      if (item.left < bounds.left) row.scrollLeft += (item.left - bounds.left) / scale;
      else if (item.right > bounds.right) row.scrollLeft += (item.right - bounds.right) / scale;
    };
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(row);
    resize.observe(selected);
    return () => resize.disconnect();
  }, [type, meta]);

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!filterOpen || !node) return;
    const trigger = document.activeElement;
    node.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = prev;
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, [filterOpen]);

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (city) parts.push(city);
    else if (district) parts.push(district);
    else if (state) parts.push(state);
    else if (country) parts.push(country);
    if (type !== "all") {
      parts.push(
        FILTER_TYPES.find((t) => t.value === type)?.label ?? type,
      );
    }
    if (tag) parts.push(`#${tag}`);
    if (qParam.trim()) parts.push(`“${qParam.trim()}”`);
    if (urlSort) {
      parts.push(SORTS.find((s) => s.value === urlSort)?.label ?? urlSort);
    }
    return parts;
  }, [city, district, state, country, type, tag, qParam, urlSort]);

  const empty = !failure && !loading && posts.length === 0;

  const emptyState = useMemo(() => {
    const extraFilters = Boolean(
      tag || qParam || country || state || district || city,
    );
    const byType: Record<
      string,
      { message: string; primary: { href: string; label: string } }
    > = {
      proposal: {
        message: extraFilters
          ? "No votes match these filters yet."
          : "No votes yet. Start one.",
        primary: {
          href: portalHref("/vote/new"),
          label: "Create vote / poll",
        },
      },
      issue: {
        message: extraFilters
          ? "No issues match these filters yet."
          : "No issues yet. Raise one.",
        primary: {
          href: portalHref("/issues/new"),
          label: "Raise an issue",
        },
      },
      report: {
        message: extraFilters
          ? "No reports match these filters yet."
          : "No reports yet. File one.",
        primary: {
          href: portalHref("/reports/new"),
          label: "File a report",
        },
      },
      petition: {
        message: extraFilters
          ? "No petitions match these filters yet."
          : "No petitions yet. Start one.",
        primary: {
          href: portalHref("/petitions/new"),
          label: "Launch petition",
        },
      },
      discussion: {
        message: extraFilters
          ? "No discussions match these filters yet."
          : "No discussions yet. Start one.",
        primary: {
          href: portalHref("/feed/new"),
          label: "Start a discussion",
        },
      },
      notice: {
        message: extraFilters
          ? "No notices match these filters yet."
          : "No notices yet. Post one.",
        primary: {
          href: portalHref("/notice/new"),
          label: "Raise a notice",
        },
      },
      meme: {
        message: extraFilters
          ? "No memes match these filters yet."
          : "No memes yet. Share one.",
        primary: {
          href: portalHref("/memes/new"),
          label: "Post a meme",
        },
      },
      share: {
        message: extraFilters
          ? "No community posts match these filters yet."
          : "No community posts yet. Share something.",
        primary: {
          href: portalHref("/share/new"),
          label: "Share",
        },
      },
    };

    if (type !== "all" && byType[type]) {
      return {
        message: byType[type].message,
        actions: [byType[type].primary],
      };
    }

    return {
      message: hasFilters
        ? "No posts match these filters yet."
        : "Nothing trending yet. Be the first to share.",
      actions: [
        {
          href: portalHref("/share/new"),
          label: "Share",
        },
        {
          href: portalHref("/petitions/new"),
          label: "Start a petition",
        },
      ],
    };
  }, [
    type,
    tag,
    qParam,
    country,
    state,
    district,
    city,
    hasFilters,
  ]);

  const locationFields = (
      <div>
        <p className="mb-2 text-xs font-medium text-navy">Location</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="min-w-0">
            <span className="mb-1 block text-[11px] text-muted">Country</span>
            <SearchableSelect
              value={country}
              onChange={(v) => setParam("country", v || null)}
              options={locations.countries.map((c) => ({
                value: c,
                label: c,
              }))}
              emptyLabel="All"
              searchPlaceholder="Search country…"
              variant="box"
              aria-label="Country"
            />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-[11px] text-muted">State</span>
            <SearchableSelect
              value={state}
              onChange={(v) => setParam("state", v || null)}
              options={locations.states.map((s) => ({ value: s, label: s }))}
              emptyLabel="All"
              searchPlaceholder="Search state…"
              variant="box"
              aria-label="State"
            />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-[11px] text-muted">District</span>
            <SearchableSelect
              value={district}
              onChange={(v) => setParam("district", v || null)}
              options={locations.districts.map((d) => ({
                value: d,
                label: d,
              }))}
              emptyLabel="All"
              searchPlaceholder="Search district…"
              variant="box"
              aria-label="District"
            />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-[11px] text-muted">City / town</span>
            <SearchableSelect
              value={city}
              onChange={(v) => setParam("city", v || null)}
              options={locations.cities.map((c) => ({ value: c, label: c }))}
              emptyLabel="All"
              searchPlaceholder="Search city…"
              variant="box"
              aria-label="City or town"
            />
          </label>
        </div>
      </div>
  );
  const filterPanel = (
    <div className="space-y-5 p-4 sm:p-5">
      {locationFields}

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
          Sort
        </p>
        <select
          value={sort}
          onChange={(e) => setParam("sort", e.target.value)}
          className="min-h-11 w-full border border-line bg-white px-3 py-2 text-sm text-navy sm:max-w-xs"
          aria-label="Sort"
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        {type === "all" ? (
          <>
            <p className="mb-2 text-xs font-medium text-navy">Type</p>
            <div className="flex flex-wrap gap-2">
              {FILTER_TYPES.map((t) => {
                const count =
                  t.value === "all"
                    ? allTabCount
                    : t.value === "proposal"
                      ? (typeCounts.votes ?? typeCounts.proposal)
                      : typeCounts[t.value];
                const active = type === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setParam("type", t.value)}
                    className={`min-h-10 px-1.5 py-2 text-sm transition ${
                      active
                        ? "font-medium text-link"
                        : "text-muted hover:text-navy"
                    }`}
                  >
                    {t.label}
                    {typeof count === "number" && count > 0 ? (
                      <span className="ml-1.5 text-[11px] tabular-nums opacity-50">
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">
            Showing{" "}
            <span className="font-medium text-navy">
              {FILTER_TYPES.find((t) => t.value === type)?.label ?? type}
            </span>{" "}
            — switch tabs above to change type. Place and hashtag filters still
            apply.
          </p>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs font-medium text-navy">Hashtags</p>
        {hashtags.length > 0 ? (
          <HashtagFilter
            tags={hashtags}
            active={tag || undefined}
            onSelect={toggleTag}
            limit={16}
            label=""
          />
        ) : (
          <p className="text-sm text-muted">
            Topics appear as citizens tag posts.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <section className="mx-auto max-w-[860px] px-4 pb-8 sm:px-7">
      {!exploring && <h1 className="sr-only">Community Feed</h1>}
      {nearby && !filterOpen && (
        <div className="mb-4">
          <p className="mb-3 text-sm text-muted">Choose your area to see local posts. Until then, the feed covers all locations.</p>
          {locationFields}
        </div>
      )}
      <FeedDiscovery posts={visiblePosts} />

      {filterSummary.length > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {filterSummary.slice(0, 4).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilterOpen(true)}
              className="rounded-md bg-sand/60 px-2 py-1 text-xs text-navy/80 hover:bg-sand"
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            onClick={() => clearFilters()}
            className="inline-flex text-muted hover:text-navy"
            aria-label="Clear filters"
          >
            <IconX className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {filterOpen && (
        <dialog
          ref={dialog}
          onCancel={() => setFilterOpen(false)}
          onKeyDown={(event) => {
            if (event.key !== "Tab" || event.defaultPrevented) return;
            // Native dialogs make the background inert, but browsers can
            // still move focus to their toolbar at either end of the dialog.
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
              'button, input, select, textarea, a[href], [tabindex]',
            )).filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (first && last && event.target === (event.shiftKey ? first : last)) {
              event.preventDefault();
              (event.shiftKey ? last : first).focus();
            }
          }}
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 text-foreground z-[80] flex items-end justify-center bg-chrome/45 p-0 sm:items-start sm:justify-center sm:p-6 sm:pt-20"
          aria-modal="true"
          aria-labelledby="home-filter-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFilterOpen(false);
          }}
        >
          <div className="flex max-h-[min(92dvh,100%)] w-full max-w-2xl flex-col overflow-hidden border border-line bg-white shadow-xl sm:max-h-[min(85vh,40rem)] pb-[env(safe-area-inset-bottom,0px)]">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line bg-white px-4 py-3 sm:px-5">
              <div>
                <p
                  id="home-filter-title"
                  className="text-xs font-semibold uppercase tracking-wider text-navy"
                >
                  Filter
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  Place, sort, type, and topics
                </p>
              </div>
              <div className="flex items-center gap-2">
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => clearFilters()}
                    className="text-xs text-link hover:underline"
                  >
                    Clear all
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center text-muted hover:text-navy"
                  aria-label="Close filters"
                >
                  <IconX />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{filterPanel}</div>
            <div className="shrink-0 border-t border-line bg-cream px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:px-5">
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="min-h-11 w-full bg-chrome px-4 py-2 text-sm text-on-chrome"
              >
                Show results
              </button>
            </div>
          </div>
        </dialog>
      )}

      {degraded && !failure && (
        <p role="status" className="mt-2 text-sm text-muted">
          Showing recent public records while live ranking is unavailable. Some posts and filters may be missing.
        </p>
      )}
      {failure}
      {scoped && !loading && !failure && (
        <p role="status" className="mb-2 text-xs text-muted">
          {visiblePosts.length} matching {visiblePosts.length === 1 ? "post" : "posts"} shown
        </p>
      )}

      <div className="sticky top-0 z-20 flex items-center gap-1 border-b border-line bg-background py-2 sm:py-3">
      <div
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain max-sm:border-r max-sm:border-line max-sm:pr-2"
        ref={categories}
        role="group"
        aria-label="Community feed"
      >
        {TABS.map((t) => {
          const active = type === t.value;
          const count =
            t.value === "all"
              ? allTabCount
              : t.value === "proposal"
                ? (typeCounts.votes ?? typeCounts.proposal)
                : typeCounts[t.value];
          return (
            <button
              key={t.value}
              type="button"
              aria-pressed={active}
              onClick={() => setParam("type", t.value)}
              className={`shrink-0 rounded-full px-3 py-2 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-chrome text-on-chrome"
                  : "text-muted hover:bg-sand/70 hover:text-navy"
              }`}
            >
              {t.label}
              {typeof count === "number" && count > 0 ? (
                <span className="ml-1.5 text-xs tabular-nums opacity-80">{count}</span>
              ) : null}
            </button>
          );
        })}
      </div>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          className={`ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm transition ${
            hasFilters
              ? "bg-amber/15 font-medium text-link"
              : "text-muted hover:bg-sand/70 hover:text-navy"
          }`}
          aria-haspopup="dialog"
          aria-expanded={filterOpen}
          aria-label="Open filters and sort"
        >
          <IconFilter className="h-4 w-4" />
          Filter
          {hasFilters ? (
            <span className="tabular-nums text-xs opacity-80">
              {filterSummary.length}
            </span>
          ) : null}
        </button>
      </div>

      <p className="mt-2 text-xs text-muted sm:hidden">Swipe for more categories</p>
      <div className="divide-y divide-line">
        {loading && posts.length === 0 && (
          <div role="status" className="divide-y divide-line motion-safe:animate-pulse">
            <span className="sr-only">Loading feed…</span>
            {[1, 2, 3].map(n => (
              <div key={n} className="space-y-4 py-7" aria-hidden>
                <div className="h-4 w-1/3 rounded bg-navy/10" />
                <div className="h-7 w-4/5 rounded bg-navy/10" />
                <div className="h-4 w-full rounded bg-navy/5" />
                <div className="h-4 w-2/3 rounded bg-navy/5" />
              </div>
            ))}
          </div>
        )}
        {empty && (
          <div className="py-14">
            <h2 className="mb-2 font-display text-2xl font-semibold text-navy">No posts to show</h2>
            <p className="text-base text-muted">{emptyState.message}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {emptyState.actions.map((action, i) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className={
                    i === 0
                      ? "rounded-full bg-chrome px-5 py-2.5 text-sm text-on-chrome"
                      : "px-2 py-2.5 text-sm text-muted hover:text-navy"
                  }
                >
                  {action.label}
                </Link>
              ))}
            </div>
          </div>
        )}
        {visiblePosts.map((item, index) => (
          <div key={item.id}>
            <FeedAdBreak index={index} breakIndexes={adBreaks} />
            <div className="min-w-0 py-4 sm:py-5">
            <FeedCard
              {...item}
              fresh={!!item.createdAt && Date.parse(item.createdAt) > openedAt}
              blurMedia={
                prefs.blurSensitiveMedia &&
                resolveFeedKind(item.type, {
                  title: item.title,
                  href: item.href,
                  tags: item.tags,
                }).kind === "report"
              }
            />
            {item.tags && item.tags.length > 0 ? (
              <InlineTags
                className="mt-3"
                tags={item.tags}
                onSelect={toggleTag}
                limit={4}
              />
            ) : null}
            <div className="mt-2 [&_button]:transition motion-safe:[&_button:active]:scale-95 [&_button]:min-h-9 [&_button]:min-w-9">
              <FeedEngage post={item} compact />
            </div>
            </div>
          </div>
        ))}
        {posts.length === limit && limit < 80 && (
          <button type="button" disabled={loading} onClick={() => setLimit(80)}
            className="rounded-lg border border-line px-4 py-2 text-sm text-navy">
            Show more posts
          </button>
        )}
      </div>
    </section>
  );
}

export function HomeTrending() {
  return (
    <Suspense
      fallback={
        <section className="px-4 py-8 sm:px-6">
          <p className="text-sm text-muted">Loading trending…</p>
        </section>
      }
    >
      <HomeTrendingInner />
    </Suspense>
  );
}
