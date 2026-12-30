"use client";
import {useState,useEffect} from "react";
import {useSearchParams} from "next/navigation";
import Link from "next/link";
import {portalHref} from "@/lib/paths";
import {FeedbackModal} from "../LandingContributeActions";
import {IconFileText,IconHome} from "../Icons";
import {Search,Select,Empty} from "./Discovery";

const problems={
  "Roads and infrastructure":"road pothole pavement footpath bridge",
  "Water and sanitation":"water supply leak sewer drain",
  Electricity:"power cut outage billing",
  "Police and safety":"crime police safety",
  "Public health":"hospital clinic health",
  Education:"school college",
  "Waste management":"garbage waste rubbish collection",
  "Public transport":"bus metro train",
  Housing:"building planning housing development",
  "Consumer protection":"product seller refund",
  "Revenue and land":"land records property",
  "Social welfare":"benefits pension",
  Environment:"pollution trees",
  Labour:"wages employment",
  "Government documents":"documents certificates",
  "Public grievances":"service complaint",
  "Access to information":"RTI"
};
const choices=arr=>Object.fromEntries(arr.map(x=>[x,x]));
const sections=["Find an authority","Institution directory","Government services","Citizen resources"];
const href=(tab="",id="")=>portalHref("/explore?view=institutions"+(tab?"&tab="+tab:"")+(id?"&id="+encodeURIComponent(id):""));
function Source({record}){
  return <div className="mt-auto space-y-2 pt-4">
    <a className="font-semibold text-link underline" href={record.url} target="_blank" rel="noopener noreferrer">{record.channel||"Read original source"} ↗</a>
    {record.reviewed&&<p className="text-xs text-muted">Official service checked {record.reviewed}</p>}
  </div>
}

function Authorities({items,tab,id,feedback}){
  const [q,setQ]=useState("");
  const [location,setLocation]=useState("");
  const [service,setService]=useState("");
  const detail=items.find(i=>i.id===id);
  const query=q.trim().toLowerCase();
  const selected=tab==="find";
  const matches=items.filter(i=>(!service||service===i.service)&&(!location.trim()||location.trim().toLowerCase()===i.jurisdiction.toLowerCase())&&
    [i.name,i.type,i.service,i.channel,i.overview,...i.aliases].join(" ").toLowerCase().includes(query));
  if(id)return detail?<article className="civic-cover space-y-4">
    <Link href={href("directory")} className="text-sm underline">← Institution directory</Link>
    <p className="eyebrow">{detail.type} · {detail.jurisdiction}</p>
    <h2 className="text-2xl font-semibold">{detail.name}</h2>
    <h3 className="font-semibold">{detail.service}</h3><p>{detail.overview}</p><p>{detail.steps}</p>
    <Source record={detail}/><button onClick={feedback} className="chip">Suggest a correction</button>
  </article>:<Empty>This profile is unavailable. <Link href={href()}>Find an authority →</Link></Empty>;
  return <>
    <nav className="civic-tabs">{["find","directory","services","resources"].map((key,i)=>
      <Link key={key} href={href(key)} aria-current={tab===key?"page":undefined}>{sections[i]}</Link>)}</nav>
    <Search placeholder="Search by problem, service or department" value={q} onChange={e=>setQ(e.target.value)}/>
    {selected&&<form className="space-y-4" onSubmit={e=>e.preventDefault()}>
      <h2 className="text-xl font-semibold">Where do you need help?</h2>
      <div className="filters">
        <input className="chip" value={location} onChange={e=>setLocation(e.target.value)} aria-label="Location in India" placeholder="India · State, district, city, ward or village"/>
        <Select label="All services" value={service} onChange={e=>setService(e.target.value)} options={choices(Object.keys(problems))}/>
      </div>
      <div className="flex flex-wrap gap-2">{Object.entries(problems).filter(([name,words])=>(name+" "+words).toLowerCase().includes(query)).slice(0,6).map(([name])=>
        <button className="chip" type="button" key={name} aria-pressed={service===name} onClick={()=>{setService(service===name?"":name);setQ("")}}>{name}</button>)}</div>
    </form>}
    <p className="text-sm text-muted">Current coverage includes national services in India. Confirm local jurisdiction with the authority. Posting on Janark does not file a government complaint.</p>
    {!matches.length?<Empty>We haven’t verified an authority for this selection. <Link className="underline" href={href("resources")}>Explore national resources</Link></Empty>:
      <div className="civic-grid">{matches.map(i=><article key={i.id} className="civic-card gap-3 p-5 text-sm leading-6">
        <IconHome className="h-6 w-6 text-link"/><p className="eyebrow">{i.type} · {i.jurisdiction}</p>
        <h2>{tab==="directory"?i.name:i.service}</h2><strong>{tab==="directory"?i.service:i.name}</strong>
        <p>{i.overview}</p>{tab==="resources"&&<p>{i.steps}</p>}
        <Source record={i}/><Link className="font-semibold" href={href("directory",i.id)}>View institution →</Link>
      </article>)}</div>}
    <div className="flex flex-wrap gap-3"><button className="chip" onClick={feedback}>Suggest an institution</button>
      <Link className="chip" href={portalHref("/issues")}>Find a civic issue →</Link></div>
  </>
}

function News({items,feedback}){
  const [q,setQ]=useState("");
  const [category,setCategory]=useState("");
  const [region,setRegion]=useState("");
  const [official,setOfficial]=useState(false);
  const [status,setStatus]=useState("");
  const filtered=items.filter(i=>(!official||i.kind==="official")&&(!region||region===i.region)&&(!category||category===i.category)&&
    [i.title,i.summary,i.publisher,i.region,i.category].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  return <>
    {items.length>0&&<Search placeholder="Search civic news" value={q} onChange={e=>setQ(e.target.value)}/>}
    {items.length>0&&<form className="filters" onSubmit={e=>e.preventDefault()}>
      <Select label="All topics" options={choices(items.map(i=>i.category))} onChange={e=>setCategory(e.target.value)}/>
      <Select label="All regions" options={choices(items.map(i=>i.region))} onChange={e=>setRegion(e.target.value)}/>
      <button type="button" className="chip" aria-pressed={official} onClick={()=>setOfficial(!official)}>Official updates</button>
    </form>}
    {!filtered.length?<Empty><IconFileText className="mb-4 h-8 w-8 text-link"/>
      <h2 className="mb-2 text-xl font-semibold">No sourced news is available for this selection.</h2>
      <p>Stories need a reviewed source, publication date and link to the original. Citizen notices stay separate.</p>
      <Link className="action mt-5" href={href("resources")}>Explore official resources →</Link>
    </Empty>:filtered.map(i=><article key={i.url} className="civic-card gap-2 p-5">
      <p className="eyebrow">{i.category} · {i.region} · {i.kind}</p><h2>{i.title}</h2><p>{i.summary}</p>
      <p>{i.publisher} · {i.published}</p><Source record={i}/>
      {i.corrections.map(c=><p key={c.date}>Correction · {c.date} · {c.note}</p>)}
      <div className="flex gap-3"><button className="chip" onClick={async()=>{try{await navigator.clipboard.writeText(i.url);setStatus("Source link copied")}catch{setStatus("Copy the original source link manually.")}}}>Copy link</button>
      <button className="chip" onClick={feedback}>Report an inaccuracy</button></div>
    </article>)}
    <p role="status">{status}</p>
  </>
}

export default function PublicDirectory({news}){
  const params=useSearchParams();
  const [data,setData]=useState(null);
  const [retry,setRetry]=useState(0);
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/civic-directory",{signal:controller.signal}).then(r=>r.json()).then(v=>{if(!controller.signal.aborted)setData(v)})
      .catch(()=>{if(!controller.signal.aborted)setData({error:true})});
    return ()=>controller.abort();
  },[retry]);
  const feedback=()=>setOpen(true);
  const tab=params.get("tab")||"find";
  return <section className="civic space-y-5">
    <header><h1 className="text-3xl font-semibold">{news?"Civic News":"Public Institutions"}</h1>
      <p className="mt-1 text-sm text-muted">{news?"Stay informed about public affairs and developments that affect citizens.":"Find the right public authority, government service or grievance channel."}</p></header>
    {!data?<p role="status">Loading sources…</p>:data.error?<button className="chip" onClick={()=>setRetry(retry+1)}>Sources unavailable · Retry</button>:
      news?<News items={data.stories} feedback={feedback}/>:<Authorities items={data.authorities} id={params.get("id")} key={tab} tab={tab} feedback={feedback}/>}
    {open&&<FeedbackModal onClose={()=>setOpen(false)}/>}
  </section>
}
