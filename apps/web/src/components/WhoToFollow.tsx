"use client";

import { Avatar } from "./ProfileAvatar";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthModal";
import { fill, rules, sys, templates } from "@/lib/config";
import { resolveFeedKind } from "@/lib/feed-kind";
import { portalHref } from "@/lib/paths";
import type { AuthorCarouselPost } from "@/lib/follow-posts";

type Person = {
  anonId: string;
  avatarId?: string;
  followers?: number;
  viewerFollows: boolean;
  posts: AuthorCarouselPost[];
};

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy";
function category(post: AuthorCarouselPost) {
  const kind = resolveFeedKind(post.type, post);
  if (post.type === "meme" || post.href.startsWith("/memes/")) {
    return { label: "Meme", bar: "bg-purple-600", pillText: "text-navy" };
  }
  switch (kind.kind) {
    case "report": return { ...kind, bar: "bg-red-600", pillText: "text-danger" };
    case "petition": return { ...kind, bar: "bg-amber", pillText: "text-link" };
    case "vote": return { label: "Vote", bar: "bg-teal-600", pillText: "text-success" };
    case "discussion": return { ...kind, bar: "bg-blue-600", pillText: "text-navy" };
    default: return kind;
  }
}

function FeaturedPost({ post, onNavigate }: { post: AuthorCarouselPost; onNavigate?: () => void }) {
  const [failed, setFailed] = useState(false);
  const { label, bar, pillText } = category(post);
  const title = post.title.replace(/^\[(demand|petition|issue|crime|problem|other|notice)\]\s*/i, "") || post.title;
  return (
    <Link
      href={portalHref(post.href)}
      onClick={onNavigate}
      className={`group flex h-[5rem] w-full overflow-hidden rounded-lg bg-navy/[0.045] transition-colors hover:bg-navy/[0.085] ${focus}`}
    >
      {post.mediaUrl && post.mediaType !== "video" && !failed && (
        <span className="relative w-1/4 max-w-16 shrink-0">
          {/* Same public upload URLs as feed images. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.mediaUrl} alt="" loading="lazy"
            className="absolute inset-0 w-full object-cover" style={{ height: "100%" }}
            onError={() => setFailed(true)}
            onLoad={({currentTarget: img}) => {
              if (img.naturalWidth === 1 && img.naturalHeight === 1) setFailed(true);
            }}
          />
        </span>
      )}
      <span className="min-w-0 flex-1 px-2.5">
        <span className={`flex h-6 items-center gap-1.5 font-bold uppercase ${label.length > 10 ? "text-[0.5625rem] tracking-normal" : "text-[0.625rem] tracking-[0.09em]"} ${pillText}`}>
          <span aria-hidden className={`h-2.5 w-[3px] shrink-0 rounded-full ${bar}`} />
          {label}
        </span>
        <span className="line-clamp-3 font-display text-sm font-semibold leading-[1.0625rem] text-navy [overflow-wrap:anywhere] group-hover:underline group-hover:underline-offset-2">
          {title}
        </span>
      </span>
    </Link>
  );
}

function PopularPosts({ person, onNavigate }: { person: Person; onNavigate?: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const posts = person.posts;
  const count = posts.length;
  const copy = templates.portal();

  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    track.current?.children[active]?.querySelector("a")?.focus({ preventScroll: true });
  }, [active]);

  function show(index: number) {
    const row = track.current;
    if (!row) return;
    const next = (index + count) % count;
    row.scrollTo({ left: next * row.clientWidth });
  }

  return (
    <div
      className="relative min-w-0"
      role="group"
      aria-roledescription={count > 1 ? "carousel" : undefined}
      aria-label={fill(copy.whoToFollowPostsAria, { anonId: person.anonId })}
      onKeyDown={event => {
        if (count < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const next = (active + (event.key === "ArrowRight" ? 1 : -1) + count) % count;
        if (track.current?.contains(event.target as Node)) {
          moveFocus.current = true;
          track.current.scrollTo({ left: next * track.current.clientWidth, behavior: "instant" });
          setActive(next);
          return;
        }
        show(next);
      }}
    >
      <div
        ref={track}
        className="flex min-w-0 w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={event => {
          const row = event.currentTarget;
          if (row.clientWidth) setActive(Math.max(0, Math.min(count - 1, Math.round(row.scrollLeft / row.clientWidth))));
        }}
      >
        {posts.map((post, index) => (
          <div key={post.id} className="flex w-full shrink-0 snap-start snap-always [&>a:focus-visible]:outline-offset-[-3px]"
            inert={index !== active}>
            <FeaturedPost key={post.mediaUrl} post={post} onNavigate={onNavigate} />
          </div>
        ))}
      </div>
      {count > 1 && (
        <>
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {active + 1} of {count}. {posts[active].title}
          </span>
          <div className="absolute right-1 top-0 flex">
            {posts.map((post, index) => (
              <button key={post.id} type="button"
                aria-label={`Show post ${index + 1} of ${count}: ${post.title}`}
                aria-current={active === index ? "true" : undefined}
                onClick={() => show(index)}
                className="group grid size-6 place-items-center rounded focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-navy">
                <span aria-hidden className={`h-1.5 rounded-full motion-safe:transition-all ${
                  index === active ? "w-3.5 bg-amber ring-1 ring-inset ring-link/30" : "w-1.5 bg-navy/45 group-hover:bg-navy"
                }`} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Contributor({ person, onNavigate, compact }: { person: Person; onNavigate?: () => void; compact?: boolean }) {
  const copy = templates.portal();
  const { ensureAuth } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [update, setUpdate] = useState<{ following: boolean; followers?: number }>();
  const following = update?.following ?? person.viewerFollows;
  const followers = update?.followers ?? person.followers;
  const id = person.anonId;

  async function toggle() {
    if (busy) return;
    if (!ensureAuth(copy.whoToFollowAuthReason)) {
      // The mobile drawer sits above the shared login dialog.
      onNavigate?.();
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/follow", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ anonId: id, action: following ? "unfollow" : "follow", website: "" }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (typeof data.viewerFollows !== "boolean") throw new Error();
      setUpdate({ following: data.viewerFollows, followers: data.followers });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="min-w-0 space-y-1.5">
      <div className="flex min-w-0 items-center gap-2">
        <Link href={portalHref("/u/" + id)} onClick={onNavigate}
          title={id} className={`flex min-w-0 flex-1 items-center gap-2 rounded-md text-navy hover:underline ${focus}`}>
          <Avatar person={person} size={compact ? 48 : 50} />
          <span className="min-w-0">
            <span className={`block truncate font-bold leading-[18px] ${compact ? "text-[13px] tracking-tight" : "text-sm"}`}>{id}</span>
            {typeof followers === "number" && Number.isSafeInteger(followers) && followers >= 0 && (
              <span className="block text-[11px] leading-[15px] text-muted [overflow-wrap:anywhere]">
                {followers === 1 ? "1 follower" : fill(copy.voicesFollowersLabel, { count: followers })}
              </span>
            )}
            <span className="block text-[11px] leading-[15px] text-muted [overflow-wrap:anywhere]">
              {person.posts.length} featured {person.posts.length === 1 ? "post" : "posts"}
            </span>
          </span>
        </Link>
        <button type="button" aria-pressed={following} disabled={busy}
          aria-label={(following ? copy.whoToFollowUnfollow : copy.whoToFollowFollow) + " " + id}
          title={following ? copy.whoToFollowUnfollow : undefined}
          onClick={toggle}
          className={`${compact ? "w-[4.125rem]" : "w-[4.5rem]"} shrink-0 rounded-full border border-amber bg-amber py-1.5 text-[11px] font-semibold leading-4 text-on-amber transition-colors hover:bg-amber-bright aria-pressed:bg-transparent aria-pressed:text-link disabled:opacity-60 ${focus}`}>
          {busy ? copy.whoToFollowBusy : following ? copy.whoToFollowFollowing : copy.whoToFollowFollow + " +"}
        </button>
      </div>
      {failed && <p role="alert" className="text-xs text-danger">Could not update follow status. Try again.</p>}
      <PopularPosts key={person.posts.map(post => post.id).join(",")} person={person} onNavigate={onNavigate} />
    </li>
  );
}

export function WhoToFollow({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  const { session } = useAuth();
  const copy = templates.portal();
  const cfg = rules.portal().followSuggestions;
  const [people, setPeople] = useState<Person[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const res = await fetch("/api/follow/suggestions", {
          cache: "no-store", credentials: "same-origin", signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const data: { people: Person[] } = await res.json();
        // The API already orders each contributor's posts by votes, hot status and date.
        const ranked = data.people
          .map(person => ({
            ...person,
            posts: (person.posts ?? []).filter(post => post.href && post.title).slice(0, 3),
          }))
          .filter(person => person.anonId && person.posts.length);
        if (!controller.signal.aborted) setPeople(ranked.slice(0, Math.min(3, Number(cfg.maxPeople))));
      } catch {
        if (!controller.signal.aborted) setPeople([]);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, Number(cfg.pollIntervalMs));
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [cfg.maxPeople, cfg.pollIntervalMs, session?.anonId]);

  return (
    <section aria-label={copy.whoToFollowAriaLabel}
      className="mx-auto mt-3 w-full max-w-[280px] border-t border-line px-1 pt-3 text-navy">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold leading-5">{copy.whoToFollowTitle}</h2>
        <Link href={portalHref(sys.paths().voices)} onClick={onNavigate}
          className={`shrink-0 rounded-sm text-xs font-semibold text-link hover:underline ${focus}`}>
          {copy.whoToFollowSeeMore} <span aria-hidden>→</span>
        </Link>
      </div>
      {!people || !people.length ? (
        <p className="py-3 text-sm text-muted">{people ? copy.whoToFollowEmpty : copy.whoToFollowLoading}</p>
      ) : (
        <ul className={compact ? "mt-2 space-y-2 pb-2" : "mt-2 space-y-3.5 pb-3"}>
          {people.map(person => (
            <Contributor compact={compact} key={(session?.anonId ?? "guest") + ":" + person.anonId} person={person} onNavigate={onNavigate} />
          ))}
        </ul>
      )}
    </section>
  );
}
