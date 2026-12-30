"use client";
import Link from "next/link";
import {useState} from "react";
import {portalHref} from "@/lib/paths";
import {IconGrid,IconMapPin,IconFileText,IconHome,IconMegaphone} from "../Icons";
import communities from "@/lib/participation/communities.json";
import events from "@/lib/participation/events.json";
import {Search,Empty,Select} from "./Discovery";
import {when} from "./Participation";

const ist=value=>new Date(new Date(value).getTime()+19800000).toISOString().slice(0,10);

const day=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
function monthEnd(month){
  const d=new Date(month+"-01");
  d.setUTCMonth(d.getUTCMonth()+1,0);
  return d.toISOString().slice(0,10);
}
export function parameters(query,group){
  const p=new URLSearchParams(query);
  p.set("limit","12");
  const month=p.get("month");
  if(month&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error("Choose a valid calendar month");
  if(p.has("date")&&!/^\d{4}-\d{2}-\d{2}$/.test(p.get("date")))throw Error("Choose a valid date");
  if(!group&&!p.has("date")){
    if(p.has("month")){
      const m=p.get("month");
      p.set("from",m+"-01");p.set("until",monthEnd(m));
    }else if(!p.has("from")&&!p.has("until"))p.set("from",ist(Date.now()));
  }
  p.delete("month");p.delete("mode");
  return p;
}

function Calendar({month,items,url}){
  const start=new Date(month+"-01");
  const total=Number(monthEnd(month).slice(-2));
  return <section className="civic-card p-3">
    <div className="mb-4 flex items-center justify-between">
      {[-1,0,1].map(delta=>{
        const d=new Date(start);d.setUTCMonth(d.getUTCMonth()+delta);
        return delta?<Link className="chip" key={delta} aria-label={delta<0?"Previous month":"Next month"} href={url({month:d.toISOString().slice(0,7),date:""})}>{delta<0?"←":"→"}</Link>:
          <h2 key={0}>{d.toLocaleDateString("en-IN",{month:"long",year:"numeric",timeZone:"UTC"})}</h2>
      })}
    </div>
    <div className="grid grid-cols-7 text-center text-sm">
      {["Su","Mo","Tu","We","Th","Fr","Sa"].map(w=><span key={w} className="py-2 text-muted">{w}</span>)}
      {Array.from({length:total},(_,i)=>{
        const date=day(month+"-01",i);
        const matching=items.filter(item=>ist(item.startsAt)===date);
        return <Link key={date} href={url({date})} style={!i?{gridColumnStart:start.getUTCDay()+1}:undefined}
          className={"rounded-lg border-t border-line py-3 hover:bg-navy/5 "+(matching.length?"bg-amber/20 font-semibold":"")}
          aria-label={date+" · Show events"}>{i+1}
          {matching.length>0&&<span className="mx-auto block h-1.5 w-1.5 rounded-full bg-current"/>}</Link>
      })}
    </div>
    <p className="mt-2 text-xs text-muted">India time · Dots mark events on this page. Select any date to see its agenda.</p>
  </section>
}

const symbols={transport:IconMapPin,education:IconFileText,environment:IconHome,"public-services":IconMegaphone};
function Cover({item,group}){
  const Symbol=symbols[item.category]||IconGrid;
  const accent=({transport:"#496da1",environment:"#338375",education:"#956636"})[item.category]||"#508a83";
  const date=group?null:new Date(item.startsAt);
  return <div className="flex items-center gap-3 px-5 py-4" style={{background:"linear-gradient(115deg,color-mix(in srgb,"+accent+" 16%,var(--background)),var(--cream))"}}>
    <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-background">
      {group?<Symbol className="h-7 w-7"/>:<><b className="text-xl leading-5">{ist(date).slice(-2)}</b>
      <span className="text-xs font-semibold uppercase">{date.toLocaleString("en-IN",{month:"short",timeZone:"Asia/Kolkata"})}</span></>}
    </div>
    <div><p className="eyebrow">{group?communities.categories[item.category]:events.formats[item.format]}</p>
      <p className="mt-1 text-xs">{group?(item.membership==="open"?"Open community":"Approval required"):item.schedule}</p></div>
  </div>
}

function Card({item,home,group,confirm,flags,now}){
  const {publicId:id,extra:x}=item;
  const href=home+"/"+(item.slug||id);
  const links=x?.links?.filter(l=>l.state==="approved")||[];
  const next=group&&links.find(l=>l.schedule==="scheduled"&&Date.parse(l.startsAt)>now);
  const place=group?x?.places?.map(p=>p.name).join(", ")||(item.scope==="none"?"Location independent":item.scope):x?.info?.publicArea;
  const join=item.membership==="open"?"Join community":"Request to join";
  return <article className="civic-card">
    <Cover item={item} group={group}/>
    <div className="flex flex-1 flex-col gap-3 p-5 text-sm">
      <h2><Link href={href}>{item.name||item.title}</Link></h2>
      {!group&&<p className="font-semibold">{when(item.startsAt)}</p>}
      {place&&<p className="flex items-center gap-1.5 text-muted"><IconMapPin className="h-4 w-4 shrink-0"/>{place}</p>}
      <p className="line-clamp-3 leading-6">{item.description||item.purpose}</p>
      {next&&<Link className="text-link" href={portalHref("/events/"+next.publicId)}>Next event · {next.title} →</Link>}
      {!group&&<div className="space-y-1 text-xs leading-5 text-muted">
        <p>{item.provenance==="external"?"Listed":"Organised"} by {item.organiserLabel} · {item.provenance}</p>
        {links.map(l=><Link className="block text-link" key={l.slug} href={portalHref("/communities/"+l.slug)}>{l.name} →</Link>)}
        {x?.info?.canRegister===1&&flags.registration&&<p>{x.registered?"Registered":x.pending?"Registration pending":x.info.approvalRequired?"Registration by approval":"Registration available"}</p>}
      </div>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
        {group&&x&&flags.membership&&!x.member&&x.request?.state!=="pending"&&(item.membership==="open"||flags.approvals)?
          <button className="action" onClick={()=>confirm(join,{confirmed:true,ruleVersion:x.rules.version},"/"+id+"/join")}>{join}</button>:
          <Link className="action" href={href}>{group?(x?.member?"Joined":x?.request?.state==="pending"?"Request pending":"View community"):"View event"} →</Link>}
        {group&&x&&flags.follow&&<button className="chip" aria-pressed={x.following} onClick={()=>confirm(x.following?"Unfollow":"Follow",x.following?{}:{confirmed:true},"/"+id+"/follow",x.following?"DELETE":"PUT")}>{x.following?"Following":"Follow"}</button>}
        {!group&&x?.privatePreferences&&["saved","interested"].map(action=>{
          const enabled=x.preferences.includes(action);
          const label=action==="saved"?"Save":"Interested";
          return <button className="chip" key={action} aria-pressed={enabled} onClick={()=>confirm(enabled?"Remove "+action:label,{id,action,version:x.revision,enabled:!enabled})}>{enabled?"✓ "+(action==="saved"?"Saved":label):label}</button>
        })}
      </div>
    </div>
  </article>
}

export default function Directory({data,group,home,search,router,confirm}){
  const {flags,items,nextCursor}=data;
  const choices=group?communities.categories:events.formats;
  const calendar=!group&&search.get("view")==="calendar";
  const [list,setList]=useState(false);
  const now=ist(data.now);
  const month=search.get("month")||search.get("date")?.slice(0,7)||now.slice(0,7);
  const weekday=(new Date(now).getUTCDay()+6)%7;
  const ranges={"Upcoming":[now,""],"Today":[now,now],"This weekend":[day(now,Math.max(0,5-weekday)),day(now,6-weekday)],"This week":[now,day(now,6-weekday)],"This month":[now,monthEnd(now.slice(0,7))],"Past events":["",day(now,-1)]};
  function url(change){
    const p=new URLSearchParams(search);
    p.delete("cursor");
    for(const [k,v] of Object.entries(change))if(v)p.set(k,v);else p.delete(k);
    return home+"?"+p;
  }
  const searchable=group?flags.discoverySearch:flags.search;
  const control=name=>({name,defaultValue:search.get(name)||""});
  const categories=["transport","environment","education","health","public-services"];
  return <>
    <form key={search.toString()} className="space-y-3" onSubmit={e=>{
      e.preventDefault();
      const values=Object.fromEntries(new FormData(e.currentTarget));
      if(values.from&&values.until&&values.from>values.until){e.currentTarget.until.setCustomValidity("Choose an end date on or after the start.");e.currentTarget.reportValidity();return}
      router.push(url({...values,date:""}));
    }}>
      {searchable&&<div className="flex items-center gap-2">
        <Search {...control("q")} maxLength={120} placeholder={group?"Search communities":"Search events"}/>
        <button className="action">Search</button>
      </div>}
      <details className="rounded-lg border border-line px-3">
        <summary className="py-3 text-sm font-semibold">Filters · Location, category and {group?"membership":"dates"}</summary>
        <div className="filters pb-3">
          {searchable&&<input className="chip" {...control("place")} placeholder="Location" aria-label="Location" maxLength={100}/>}
          <Select {...control("category")} label={group?"All categories":"All event formats"} options={choices}/>
          {group?<><Select {...control("membership")} label="Any membership" options={{open:"Open",approval:"Approval required"}}/>
          <Select {...control("sort")} label="Name A–Z" options={{recent:"Recently created"}}/></>:<>
            {!calendar&&["from","until"].map(k=><label key={k} className="text-xs capitalize">{k} <input {...control(k)} onChange={e=>e.target.form.elements.namedItem("until").setCustomValidity("")} type="date"/></label>)}
            <Select {...control("organiser")} label="All organisers" options={{citizen:"Citizen",external:"External","verified-organisation":"Verified organisation"}}/>
            {searchable&&flags.communityLinks&&<input className="chip" {...control("community")} aria-label="Community" placeholder="Community"/>}
            {flags.registration&&<Select {...control("registration")} label="Any registration" options={{open:"Accepts registration"}}/>}
          </>}
          <button className="action">Apply filters</button>
        </div>
      </details>
    </form>
    <div className="flex flex-wrap gap-2">
      {!group&&!calendar&&<select className="chip sm:hidden!" aria-label="Date range" value={Object.keys(ranges).find(k=>ranges[k][0]===(search.get("from")??(search.has("until")?"":now))&&ranges[k][1]===(search.get("until")||""))||""} onChange={e=>{
        const [from,until]=ranges[e.target.value];router.push(url({from,until,date:""}));
      }}><option value="" disabled>Custom dates</option>{Object.keys(ranges).map(k=><option key={k}>{k}</option>)}</select>}
      {group?categories.map(k=><Link key={k} className="chip" aria-current={search.get("category")===k?"page":undefined} href={url({category:search.get("category")===k?"":k})}>{choices[k]}</Link>):
      calendar?<><Link className="chip" aria-current={search.get("mode")!=="agenda"?"page":undefined} href={url({mode:"",date:"",month})}>Month</Link><Link className="chip" aria-current={search.get("mode")==="agenda"?"page":undefined} href={url({mode:"agenda",date:"",month})}>Agenda</Link></>:
      Object.entries(ranges).map(([label,[from,until]])=><Link key={label} className="chip hidden! sm:inline-flex!" aria-current={(search.get("from")??(search.has("until")?"":now))===from&&(search.get("until")||"")===until?"page":undefined} href={url({from,until,date:""})}>{label}</Link>)}
      {search.size>0&&<Link className="chip" href={home}>Clear all ×</Link>}
    </div>
    {!group&&!calendar&&<div className="hidden flex-wrap gap-2 md:flex">
      {Object.entries({demonstration:"Demonstrations",consultation:"Public hearings",volunteer:"Volunteering",environment:"Environment","local-assembly":"Ward meetings"}).map(([k,label])=>
        <Link key={k} className="chip" aria-current={search.get("category")===k?"page":undefined} href={url({category:search.get("category")===k?"":k})}>{label}</Link>)}
    </div>}
    {calendar&&search.get("mode")!=="agenda"&&<Calendar {...{month,items,url}}/>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-semibold">{group?"Explore communities":calendar?search.get("date")||month:search.get("until")||search.get("date")?"Event results":"Upcoming events"}</h2>
      <button className="chip" onClick={()=>setList(!list)}>{list?<IconGrid className="h-4 w-4"/>:null}{list?"Grid view":"List view"}</button>
    </div>
    {!items.length?<Empty>{group?"No communities match this selection. Explore another area or create a community.":"No events match these filters. Try another date or location."} <Link href={home} className="underline">Reset filters</Link></Empty>:
      <div className={list?"grid gap-4":"civic-grid"}>{items.map(item=><Card key={item.publicId} {...{item,home,group,flags,confirm,now:data.now}}/>)}</div>}
    {nextCursor&&<Link className="chip" href={url({cursor:nextCursor})}>Next page →</Link>}
  </>
}
