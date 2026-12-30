"use client";

import { createPortal } from "react-dom";
import { DiscoveryTarget } from "./FeedDiscovery";
import { ProfileHighlight } from "./ProfileHighlight";
import { Avatar, ProfileAvatar } from "./ProfileAvatar";

import { useAuth } from "@/components/AuthModal";
import { AuthorLink } from "./AuthorLink";
import { FollowButton } from "@/components/FollowButton";
import { usePreferences } from "@/components/PreferencesProvider";
import { portalHref } from "@/lib/paths";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";

type LinkedPost = { id: string; title: string; href: string; createdAt: string };

type ProfilePayload = {
  discussionsUnavailable?: boolean;
  profile: { highlight?: string; canEditAvatar?: boolean; anonId: string; avatarId?: string; label: string; memberSince: string };
  counts: {
    posts: number;
    reactions: number;
    followers?: number;
    following?: number;
    memberSince: string;
  };
  follow?: { viewerFollows: boolean; isSelf: boolean };
  posts: {
    shares: LinkedPost[];
    standalone: LinkedPost[];
    issues: LinkedPost[];
    proposals: LinkedPost[];
    memes: Array<{
      id: string;
      title: string;
      caption?: string | null;
      imageUrl: string;
      href: string;
      tags: string[];
      upvotes: number;
      downvotes: number;
      createdAt: string;
    }>;
    reports: Array<{
      id: string;
      type: string;
      title: string;
      href: string;
      upvotes: number;
      createdAt: string;
    }>;
    demands: Array<{
      id: string;
      title: string;
      ask: string;
      href: string;
      supportCount: number;
      createdAt: string;
    }>;
    notices: Array<{
      id: string;
      title: string;
      target: string;
      href: string;
      signatures: number;
      createdAt: string;
    }>;
    discussions: Array<{
      id: string;
      body: string;
      kind: string;
      href: string;
      createdAt: string;
    }>;
  };
  reactions: {
    memeVotes: Array<{
      id: string;
      choice: string;
      title: string;
      href: string;
      createdAt: string;
    }>;
    reportReactions: Array<{
      id: string;
      reaction: string;
      title: string;
      href: string;
      createdAt: string;
    }>;
    reportVotes: Array<{
      id: string;
      choice: string;
      title: string;
      href: string;
      createdAt: string;
    }>;
    demandSupports: Array<{
      id: string;
      title: string;
      href: string;
      createdAt: string;
    }>;
    proposalVotes: Array<{
      id: string;
      choice: string;
      title: string;
      href: string;
      createdAt: string;
    }>;
    noticeSignatures: Array<{
      id: string;
      title: string;
      href: string;
      createdAt: string;
    }>;
  };
};

type Tab = "posts" | "reactions";
type PeopleList = "followers" | "following" | null;

function fmt(d: string) {
  try {
    return new Date(d).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return d.slice(0, 10);
  }
}

export function ProfileView({ anonId }: { anonId: string }) {
  const { session } = useAuth();
  const [attempt, retry] = useState(0);
  return <ProfileContent key={JSON.stringify([anonId, session?.anonId, attempt])}
    anonId={anonId} retry={() => retry((n) => n + 1)} />;
}

function ProfileContent({ anonId, retry }: { anonId: string; retry: () => void }) {
  const { prefs } = usePreferences();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("posts");
  const [peopleList, setPeopleList] = useState<PeopleList>(null);
  const [people, setPeople] = useState<Array<{ anonId: string; avatarId?: string; label: string }>>(
    [],
  );
  const peopleRequest = useRef<AbortController | null>(null);
  useEffect(() => () => peopleRequest.current?.abort(), []);
  const [peopleFailed, setPeopleFailed] = useState(false);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [viewerFollows, setViewerFollows] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/profiles/${encodeURIComponent(anonId)}`, {
      signal: controller.signal,
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (r) => {
        if (controller.signal.aborted) return;
        if (r.status === 404) {
          setError("Profile not found.");
          return;
        }
        if (!r.ok) throw new Error();
        const json = await r.json();
        if (controller.signal.aborted) return;
        if (json?.profile?.anonId !== anonId || !json.posts || !json.counts || !json.reactions) {
          throw new Error();
        }
        setData(json);
        setFollowers(Number(json.counts?.followers ?? 0));
        setFollowingCount(Number(json.counts?.following ?? 0));
        setViewerFollows(Boolean(json.follow?.viewerFollows));
        setError(null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Profile temporarily unavailable.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [anonId]);

  const openPeople = useCallback(
    async (list: "followers" | "following") => {
      peopleRequest.current?.abort();
      const controller = new AbortController();
      peopleRequest.current = controller;
      setPeopleFailed(false);
      setPeopleList(list);
      setPeopleLoading(true);
      try {
        const res = await fetch(
          `/api/follow?anonId=${encodeURIComponent(anonId)}&list=${list}`,
          { cache: "no-store", credentials: "same-origin", signal: controller.signal },
        );
        const json = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(json?.people)) throw new Error();
        if (!controller.signal.aborted) {
          setPeople(json.people);
          if (typeof json.followers === "number") setFollowers(json.followers);
          if (typeof json.followingCount === "number") setFollowingCount(json.followingCount);
        }
      } catch {
        if (!controller.signal.aborted) setPeopleFailed(true);
      } finally {
        if (!controller.signal.aborted) setPeopleLoading(false);
      }
    },
    [anonId],
  );

  if (loading) {
    return <p className="text-sm text-muted">Loading profile…</p>;
  }
  if (error || !data) {
    return (
      <div className="space-y-3">
        <p className="text-muted" role="alert">{error ?? "Profile temporarily unavailable."}</p>
        {error !== "Profile not found." && (
          <button type="button" onClick={retry} className="mr-4 text-sm text-link hover:underline">Try again</button>
        )}
        <Link href={portalHref("/")} className="text-sm text-link hover:underline">
          Back home
        </Link>
      </div>
    );
  }

  const { profile, counts, follow } = data;
  const isSelf = Boolean(follow?.isSelf);

  return (
    <div className="text-navy">
      <TakePart posts={data.posts} />
      <header>
        <ProfileAvatar profile={profile} editable={isSelf && !!profile.canEditAvatar}>
          <div className="min-w-0 flex-[1_0_min(100%,160px)]">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-link">
              <span aria-hidden className="h-px w-5 bg-amber" />Anonymous profile
            </p>
            <h1 className="mt-1 font-display text-xl font-bold leading-tight tracking-tight sm:text-3xl [overflow-wrap:anywhere]">
              <AuthorLink anonId={profile.anonId} label={profile.anonId} className="hover:underline" />
            </h1>
            <p className="mt-1 text-xs text-muted">Member since <time dateTime={profile.memberSince}>{fmt(profile.memberSince)}</time></p>
            <ProfileHighlight anonId={profile.anonId} initial={profile.highlight}
              editable={isSelf && !!profile.canEditAvatar} />
            {prefs.showOnlineHint && isSelf ? (
              <p className="mt-1 text-xs text-muted" title="From Settings → Privacy">
                Online status hint on (visible only to you for now)
              </p>
            ) : null}
          </div>
          {process.env.NEXT_PUBLIC_JANARK_COMMUNICATION_PREVIEW==="1" && !isSelf && <Link className="rounded-lg border border-line px-3 py-2 text-sm font-semibold" href={portalHref("/messages/new/"+profile.anonId)}>Message</Link>}
          <FollowButton
            key={`${anonId}-${viewerFollows}`}
            targetAnonId={profile.anonId}
            initialFollowing={viewerFollows}
            isSelf={isSelf}
            onChange={(s) => {
              setViewerFollows(s.viewerFollows);
              setFollowers(s.followers);
              setFollowingCount(s.followingCount);
            }}
          />
        </ProfileAvatar>
        <p className="mb-4 mt-2 text-xs leading-relaxed text-muted">
          Phone numbers stay private. Profile IDs and highlights are public.
        </p>
        <div className="grid grid-cols-4 divide-x divide-line border-y border-line bg-cream py-2">
          {([
            ["posts", "Posts", counts.posts],
            ["followers", "Followers", followers],
            ["following", "Following", followingCount],
            ["reactions", "Reactions", counts.reactions],
          ] as const).map(([id, label, value]) => (
            <button key={id} type="button"
              aria-expanded={id === "followers" || id === "following" ? peopleList === id : undefined}
              onClick={() => {
                if (id === "posts" || id === "reactions") {
                  setPeopleList(null);
                  setTab(id);
                } else if (peopleList === id) setPeopleList(null);
                else void openPeople(id);
              }}
              className="min-w-0 py-1 text-center transition-colors hover:bg-amber/10 focus-visible:outline-2 aria-expanded:bg-amber/15">
              <span className="block font-display text-xl font-semibold tabular-nums sm:text-2xl [overflow-wrap:anywhere]">{value.toLocaleString("en-IN")}</span>
              <span className="block text-[11px] font-medium text-muted sm:text-xs [overflow-wrap:anywhere]">{label}</span>
            </button>
          ))}
        </div>

        {peopleList ? (
          <div className="border-b border-line px-2 py-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-navy">
                {peopleList === "followers" ? "Followers" : "Following"}
              </h2>
              <button
                type="button"
                onClick={() => setPeopleList(null)}
                className="text-xs text-muted hover:text-navy"
              >
                Close
              </button>
            </div>
            {peopleLoading ? (
              <p className="mt-4 text-sm text-muted">Loading…</p>
            ) : peopleFailed ? (
              <p role="alert" className="mt-3 text-sm">Couldn’t load this list. <button type="button" className="text-link underline" onClick={() => void openPeople(peopleList)}>Retry</button></p>
            ) : people.length === 0 ? (
              <p className="mt-4 text-sm text-muted">
                {peopleList === "followers" ? "No followers yet." : "This profile isn’t following anyone yet."}
              </p>
            ) : (
              <ul className="mt-3 max-h-72 divide-y divide-line overflow-y-auto">
                {people.map((p) => (
                  <li key={p.anonId}>
                    <Link
                      href={portalHref(`/u/${p.anonId}`)}
                      className="flex items-center justify-between gap-3 py-3 hover:bg-sand/40"
                      onClick={() => setPeopleList(null)}
                    >
                      <Avatar person={p} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-navy">
                          {p.label}
                        </span>
                        <span className="font-mono text-xs text-link">
                          {p.anonId}
                        </span>
                      </span>
                      <span className="text-xs text-muted">View</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </header>

      <div role="tablist" aria-label="Profile activity" className="mt-3 flex gap-6 border-b border-line">
        {(["posts", "reactions"] as const).map(id => (
          <button type="button" key={id} id={`profile-${id}`} role="tab"
            aria-selected={tab === id} aria-controls="profile-activity" tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? "posts" : event.key === "End" ? "reactions" :
                id === "posts" ? "reactions" : "posts";
              setTab(next);
              document.getElementById("profile-" + next)?.focus();
            }}
            className="border-b-[3px] border-transparent px-1 py-3 text-sm font-semibold text-muted transition-colors hover:text-navy aria-selected:border-amber aria-selected:text-navy">
            {id === "posts" ? "Posts" : "Reactions"}
          </button>
        ))}
      </div>
      {data.discussionsUnavailable && (
        <p className="mt-3 bg-cream p-3 text-sm text-muted" role="status">
          Some discussions and feed posts may be missing from this profile and its totals.{" "}
          <button type="button" onClick={retry} className="text-link underline">Retry</button>
        </p>
      )}
      <section id="profile-activity" role="tabpanel" tabIndex={0} aria-labelledby={`profile-${tab}`}>
        <Timeline data={data} tab={tab} />
      </section>

    </div>
  );
}

type Entry = LinkedPost & {
  category: string;
  detail?: string | null;
  metric?: string;
  imageUrl?: string;
  tags?: string[];
  privateActivity?: boolean;
};

function activity({ posts, reactions, follow }: ProfilePayload, tab: Tab): Entry[] {
  const entries: Entry[] = tab === "posts" ? [
    ...(posts.standalone ?? []).map(p => ({ ...p, category: "Feed post" })),
    ...(posts.shares ?? []).map(p => ({ ...p, category: "Community share" })),
    ...(posts.issues ?? []).map(p => ({ ...p, category: "Issue" })),
    ...(posts.proposals ?? []).map(p => ({ ...p, category: "Proposal" })),
    ...posts.memes.map(p => ({ ...p, category: "Meme", detail: p.caption, metric: `↑ ${p.upvotes} · ↓ ${p.downvotes}` })),
    ...posts.reports.map(p => ({ ...p, category: "Report", detail: p.type, metric: `↑ ${p.upvotes}` })),
    ...posts.demands.map(p => ({ ...p, category: "Petition", detail: p.ask, metric: `${p.supportCount} ${p.supportCount === 1 ? "supporter" : "supporters"}` })),
    ...posts.notices.map(p => ({ ...p, category: "Notice", detail: p.target, metric: `${p.signatures} ${p.signatures === 1 ? "signature" : "signatures"}` })),
    ...posts.discussions.map(p => ({ ...p, category: "Discussion", title: p.body, detail: p.kind })),
  ] : [
    ...reactions.memeVotes.map(p => ({ ...p, category: "Meme vote", metric: p.choice })),
    ...reactions.reportVotes.map(p => ({ ...p, category: "Report vote", metric: p.choice })),
    ...reactions.reportReactions.map(p => ({ ...p, category: "Report reaction", metric: p.reaction })),
    ...(follow?.isSelf ? [
      ...reactions.demandSupports.map(p => ({ ...p, category: "Petition supported", privateActivity: true })),
      ...reactions.proposalVotes.map(p => ({ ...p, category: "Proposal voted on", privateActivity: true })),
      ...reactions.noticeSignatures.map(p => ({ ...p, category: "Notice signed", privateActivity: true })),
    ] : []),
  ];
  return entries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function Timeline({ data, tab }: { data: ProfilePayload; tab: Tab }) {
  const entries = activity(data, tab);
  if (!entries.length) return (
    <div className="py-10 text-center">
      <h2 className="font-display text-xl font-semibold">
        {tab === "posts" ? (data.discussionsUnavailable ? "No posts available right now" : "No posts yet") :
          data.follow?.isSelf ? "No reactions yet" : "No public reactions yet"}
      </h2>
      <p className="mt-2 text-sm text-muted">
        {tab === "posts" ? "Published civic updates will appear here." : "Reactions to reports and memes appear here."}
      </p>
      <Link href={portalHref("/")} className="mt-4 inline-block text-sm font-semibold text-link hover:underline">Explore the feed →</Link>
    </div>
  );
  return (
    <ol className="divide-y divide-line border-b border-line">
      {entries.map(item => (
        <li key={item.category + ":" + item.id}>
          <Link href={portalHref(item.href)} className="group flex items-start gap-3 py-5 sm:gap-5">
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-navy">
                  <span aria-hidden className={`h-3 w-[3px] rounded-full ${
                    item.category.startsWith("Report") ? "bg-danger" :
                    item.category.startsWith("Proposal") ? "bg-success" :
                    item.category === "Discussion" ? "bg-blue-500" : "bg-amber"
                  }`} />
                  {item.category}
                </span>
                <time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString("en-IN")}>{fmt(item.createdAt)}</time>
                {item.privateActivity && <span>Only you</span>}
                {item.metric && <span className="font-medium tabular-nums">{item.metric}</span>}
              </div>
              <h2 className="mt-1.5 line-clamp-3 font-display text-lg font-semibold leading-snug tracking-tight transition-colors group-hover:text-link sm:text-[1.375rem]">
                {item.title || item.category}
              </h2>
              {item.detail && item.detail !== item.title && (
                <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted">{item.detail}</p>
              )}
              {!!item.tags?.length && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.tags.map(tag => <span key={tag} className="rounded bg-navy/5 px-2 py-1 text-xs font-medium">#{tag}</span>)}
                </div>
              )}
            </div>
            {item.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.imageUrl} loading="lazy" alt="" referrerPolicy="no-referrer"
                className="aspect-[4/3] w-20 shrink-0 rounded-lg bg-navy/5 object-contain sm:w-32" />
            )}
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Public contributions only. The destination determines which actions are open. */
function TakePart({ posts }: { posts: ProfilePayload["posts"] }) {
  const target = useContext(DiscoveryTarget);
  if (!target) return null;
  const options = [
    ...posts.demands.map(p => ({ ...p, action: "Read petition", detail: p.ask })),
    ...(posts.proposals ?? []).map(p => ({ ...p, action: "Review proposal", detail: "" })),
    ...posts.notices.map(p => ({ ...p, action: "View notice", detail: p.target })),
    ...posts.discussions.map(p => ({ ...p, title: p.body, action: "View discussion", detail: "" })),
    ...(posts.issues ?? []).map(p => ({ ...p, action: "Explore issue", detail: "" })),
    ...posts.reports.map(p => ({ ...p, action: "Read report", detail: "" })),
  ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const picks = options.filter((item, i) =>
    options.findIndex(other => other.href === item.href) === i
  ).slice(0, 3);
  return createPortal(
    <section className="mt-5 border-t border-line pt-4 text-navy" aria-labelledby="take-part">
      <h2 id="take-part" className="font-display text-xl font-semibold">Take part</h2>
      {picks.length > 0 && (
        <ul className="divide-y divide-line/70">
          {picks.map(item => (
            <li key={item.href}>
              <Link href={portalHref(item.href)} className="group block py-3 [overflow-wrap:anywhere]">
                <span className="line-clamp-3 font-display text-base font-semibold leading-snug group-hover:underline">{item.title}</span>
                {picks.length === 1 && item.detail && item.detail !== item.title && (
                  <span className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted">{item.detail}</span>
                )}
                <span className="mt-2 flex items-center gap-2 text-xs font-semibold text-link">
                  {item.action} <span aria-hidden className="transition-transform motion-safe:group-hover:translate-x-1">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <Link className="rounded-full bg-cream px-3 py-2 text-xs font-medium ring-1 ring-line hover:ring-amber" href={portalHref("/petitions")}>All petitions</Link>
        <Link className="rounded-full bg-cream px-3 py-2 text-xs font-medium ring-1 ring-line hover:ring-amber" href={portalHref("/vote")}>Browse votes</Link>
      </div>
    </section>, target);
}
