"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { HomeTrending } from "@/components/HomeTrending";
import { usePublicList } from "@/components/usePublicList";
import { portalHref } from "@/lib/paths";

const heading = "font-display text-3xl text-navy";
const row = "block break-words border-b border-line py-4 text-navy hover:text-link hover:underline";
const intro = "my-3 text-sm leading-6 text-muted";

function Tabs({ options, active }: { options: string[][]; active: number }) {
  return (
    <nav aria-label="Browse views" className="my-4 flex flex-wrap gap-4 border-b border-line">
      {options.map(([label, query], i) => (
        <Link key={label} href={portalHref("/explore" + query)} aria-current={active === i ? "page" : undefined}
          className="border-b-2 border-transparent py-3 text-sm font-semibold text-muted hover:text-link aria-[current=page]:border-amber aria-[current=page]:text-navy">
          {label}
        </Link>
      ))}
    </nav>
  );
}

function Communities() {
  const { items, failure, loading } = usePublicList<{ tag: string; count: number }>("/api/hashtags", "hashtags");
  return <>
    <h1 className={heading}>Communities</h1>
    <p className={intro}>Explore public conversations by topic.</p>
    <Link href={portalHref("/voices")} className="text-sm text-link underline">Meet contributors →</Link>
    {failure}
    {loading ? <p role="status">Loading topics…</p> : !failure && !items.length && <p>No public topics yet.</p>}
    {items.map(t => (
      <Link key={t.tag} className={row} href={portalHref("/?tag=" + encodeURIComponent(t.tag))}>
        #{t.tag} <span className="text-sm text-muted">· {t.count} {t.count === 1 ? "post" : "posts"}</span>
      </Link>
    ))}
  </>;
}

function Notices({ news, volunteer }: { news: boolean; volunteer: boolean }) {
  const { items, failure, loading } = usePublicList<{ id: string; title: string; description?: string }>("/api/notices", "notices");
  const pattern = volunteer ? /\bvolunteer(s|ing)?\b/i : /\b(events?|meetings?|meetups?|workshops?|rall(y|ies)|drives?|hearings?|webinars?)\b/i;
  const matches = items.filter(n => news || pattern.test(n.title + " " + (n.description ?? "")));
  return <>
    <h1 className={heading}>{news ? "Civic News" : "Events"}</h1>
    {!news && <Tabs active={volunteer ? 1 : 0} options={[["Events", "?view=events"], ["Volunteer", "?view=events&tab=volunteer"]]} />}
    <p className={intro}>{news ? "Latest community notices. These are citizen posts, not official announcements." :
      `Recent notices mentioning ${volunteer ? "volunteering" : "events or meetings"}. Check dates and details with organisers.`}</p>
    <Link className="text-sm text-link underline" href={portalHref("/notice/new")}>Raise a notice →</Link>
    {failure}
    {loading ? <p role="status">Loading notices…</p> : !failure && !matches.length && <p className="mt-6">No matching notices yet.</p>}
    {matches.map(n => (
      <Link className={row} key={n.id} href={portalHref("/notice/" + n.id)}>
        <span className="font-display text-xl">{n.title}</span>
        <span className="mt-1 line-clamp-2 text-sm text-muted">{n.description}</span>
      </Link>
    ))}
  </>;
}

type Petition = { id: string; title: string; target: string; targetDetail?: string; status: string; supportCount: number };

function PetitionDirectory({ impact }: { impact: boolean }) {
  const { items, failure, loading } = usePublicList<Petition>("/api/demands", "demands");
  const rows = items.filter(p => impact || p.targetDetail || p.target);
  return <>
    <p className={intro}>{impact ? "Current support and status for public petitions. Signature counts alone do not establish a civic outcome." :
      "Recipients named by petition authors. These entries may include general categories and are not verified government contacts."}</p>
    {failure}
    {loading ? <p role="status">Loading petitions…</p> : !failure && !rows.length && <p>No public entries yet.</p>}
    {rows.map(p => (
      <Link key={p.id} className={row} href={portalHref("/petitions/" + p.id)}>
        <span className="font-display text-xl">{impact ? p.title : p.targetDetail || p.target}</span>
        <span className="block text-sm text-muted">{impact ? `${p.status} · ${p.supportCount.toLocaleString("en-IN")} current signatures` : p.title}</span>
      </Link>
    ))}
  </>;
}

function Explore() {
  const params = useSearchParams();
  const view = params.get("view");
  const tab = params.get("tab");
  const browsing = !["communities", "events", "news", "institutions", "impact"].includes(view ?? "");
  return <>
    <div className="mx-auto max-w-[860px] px-4 pt-6 text-navy sm:px-7">
      {browsing && <>
        <h1 className={heading}>Explore</h1>
        <Tabs active={tab === "near" ? 0 : 1} options={[["Near you", "?tab=near"], ["Trending", ""]]} />
      </>}
      {view === "communities" && <Communities />}
      {(view === "events" || view === "news") && <Notices news={view === "news"} volunteer={tab === "volunteer"} />}
      {view === "impact" && <>
        <Link className="text-sm text-link" href={portalHref("/dashboard")}>← Janark Pulse</Link>
        <h1 className={heading}>Impact Tracker</h1>
        <PetitionDirectory impact />
      </>}
      {view === "institutions" && <>
        <h1 className={heading}>Public Institutions</h1>
        <Tabs active={tab === "resources" ? 1 : 0} options={[["Institutions", "?view=institutions"], ["Citizen Resources", "?view=institutions&tab=resources"]]} />
        {tab === "resources" ? <>
          <Link className={row} href={portalHref("/issues")}>Find an existing issue</Link>
          <Link className={row} href={portalHref("/reports")}>Browse and file civic reports</Link>
          <Link className={row} href={portalHref("/petitions")}>Find or start a petition</Link>
          <Link className={row} href={portalHref("/terms")}>Read the participation terms</Link>
        </> : <PetitionDirectory impact={false} />}
      </>}
    </div>
    {browsing && <HomeTrending />}
  </>;
}

export default function ExplorePage() {
  return <Suspense fallback={<p role="status">Loading…</p>}><Explore /></Suspense>;
}
