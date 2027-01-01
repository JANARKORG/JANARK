"use client";

import PublicDirectory from "@/components/participation/PublicDirectory";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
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

function LegacyModule({kind,volunteer}:{kind:string;volunteer:boolean}){
  const router=useRouter();
  const [off,setOff]=useState(false);
  useEffect(()=>{
    const c=new AbortController();
    fetch("/api/communities/availability",{signal:c.signal}).then(r=>r.json()).then(data=>{
      if(c.signal.aborted)return;
      if(data[kind])router.replace(portalHref("/"+kind+(volunteer?"?category=volunteer":"")));
      else setOff(true);
    }).catch(()=>{if(!c.signal.aborted)setOff(true)});
    return ()=>c.abort();
  },[router,kind,volunteer]);
  return <p className="p-6" role="status">{off?"This directory is unavailable.":"Opening directory…"}</p>
}

function Explore() {
  const params = useSearchParams();
  const view = params.get("view");
  const tab = params.get("tab");
  if (view === "news" || view === "institutions") return process.env.NEXT_PUBLIC_JANARK_TRIAL_MODULES==="1" || process.env.NODE_ENV==="development"
    ? <PublicDirectory news={view==="news"}/> : <p className="p-6">This directory is not available yet.</p>;
  if(view==="communities"||view==="events")return <LegacyModule kind={view} volunteer={tab==="volunteer"}/>;
  const browsing = !["communities", "events", "news", "institutions", "impact"].includes(view ?? "");
  return <>
    <div className="mx-auto max-w-[860px] px-4 pt-6 text-navy sm:px-7">
      {browsing && <>
        <h1 className={heading}>Explore</h1>
        <Tabs active={tab === "near" ? 0 : 1} options={[["Near you", "?tab=near"], ["Trending", ""]]} />
      </>}
      {view === "impact" && <>
        <Link className="text-sm text-link" href={portalHref("/dashboard")}>← Janark Pulse</Link>
        <h1 className={heading}>Impact Tracker</h1>
        <PetitionDirectory impact />
      </>}
    </div>
    {browsing && <HomeTrending />}
  </>;
}

export default function ExplorePage() {
  return <Suspense fallback={<p role="status">Loading…</p>}><Explore /></Suspense>;
}
