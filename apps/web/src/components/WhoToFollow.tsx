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
    return { label: "Meme", bar: "bg-purple-600", pillText: "text-purple-800" };
  }
  switch (kind.kind) {
    case "report": return { ...kind, bar: "bg-red-600", pillText: "text-danger" };
    case "petition": return { ...kind, bar: "bg-amber", pillText: "text-link" };
    case "vote": return { label: "Vote", bar: "bg-teal-600", pillText: "text-teal-800" };
    case "discussion": return { ...kind, bar: "bg-blue-600", pillText: "text-blue-800" };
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
      className={`group flex w-full overflow-hidden rounded-lg border border-line bg-white transition-colors hover:border-navy/60 ${focus}`}
    >
      {post.mediaUrl && post.mediaType !== "video" && !failed && (
        <span className="relative w-16 shrink-0">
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
      <span aria-hidden className={`w-[3px] shrink-0 ${bar}`} />
      <span className="flex min-h-[68px] min-w-0 flex-1 flex-col justify-center gap-1 px-2.5 py-2">
        <span className={`text-[11px] font-bold uppercase leading-3 tracking-wide ${pillText}`}>{label}</span>
        <span className="line-clamp-3 font-display text-[13.5px] font-semibold leading-[17px] text-navy [overflow-wrap:anywhere] group-hover:underline">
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
  const arrow = `grid h-11 w-6 shrink-0 place-items-center rounded-lg text-2xl leading-none text-navy hover:bg-sand/60 ${focus}`;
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
      className={count > 1 ? "-mx-3 flex items-center" : undefined}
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
      {count > 1 && (
        <button type="button" className={arrow} aria-label="Previous post"
          onClick={() => show(active - 1)}>‹</button>
      )}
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
          <button type="button" className={arrow} aria-label="Next post"
            onClick={() => show(active + 1)}>›</button>
        </>
      )}
    </div>
  );
}

function Contributor({ person, onNavigate }: { person: Person; onNavigate?: () => void }) {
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
    <li className="min-w-0 space-y-2 py-3">
      <div className="flex min-w-0 items-center gap-2">
        <Link href={portalHref("/u/" + id)} onClick={onNavigate}
          title={id} className={`flex min-w-0 flex-1 items-center gap-2 rounded-md text-navy hover:underline ${focus}`}>
          <Avatar person={person} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold leading-[18px]">{id}</span>
            {typeof followers === "number" && Number.isSafeInteger(followers) && followers >= 0 && (
              <span className="block truncate text-xs leading-4 text-muted">
                {followers === 1 ? "1 follower" : fill(copy.voicesFollowersLabel, { count: followers })}
              </span>
            )}
          </span>
        </Link>
        <button type="button" aria-pressed={following} disabled={busy}
          aria-label={copy.whoToFollowFollow + " " + id}
          title={following ? copy.whoToFollowUnfollow : undefined}
          onClick={toggle}
          className={`shrink-0 rounded-full border border-amber px-2.5 py-1 text-xs font-semibold leading-4 text-link transition-colors hover:bg-sand/60 disabled:opacity-60 ${focus}`}>
          {busy ? copy.whoToFollowBusy : following ? copy.whoToFollowFollowing : copy.whoToFollowFollow + " +"}
        </button>
      </div>
      {failed && <p role="alert" className="text-xs text-danger">Could not update follow status. Try again.</p>}
      <PopularPosts key={person.posts.map(post => post.id).join(",")} person={person} onNavigate={onNavigate} />
    </li>
  );
}

export function WhoToFollow({ onNavigate }: { onNavigate?: () => void }) {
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
      className="mx-auto mt-6 w-full max-w-[264px] rounded-xl bg-cream px-3 pt-3 text-navy">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold leading-5">{copy.whoToFollowTitle}</h2>
        <Link href={portalHref(sys.paths().voices)} onClick={onNavigate}
          className={`shrink-0 rounded-sm text-xs font-semibold text-link hover:underline ${focus}`}>
          {copy.whoToFollowSeeMore} <span aria-hidden>→</span>
        </Link>
      </div>
      {!people || !people.length ? (
        <p className="py-3 text-sm text-muted">{people ? copy.whoToFollowEmpty : copy.whoToFollowLoading}</p>
      ) : (
        <ul className="divide-y divide-line">
          {people.map(person => (
            <Contributor key={(session?.anonId ?? "guest") + ":" + person.anonId} person={person} onNavigate={onNavigate} />
          ))}
        </ul>
      )}
    </section>
  );
}
