"use client";

import Link from "next/link";
import {useState,useEffect,useRef} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {portalHref} from "@/lib/paths";
import {useAuth} from "../AuthModal";
import {IconCalendar,IconGrid} from "../Icons";
import communities from "@/lib/participation/communities.json";
import events from "@/lib/participation/events.json";
import Wizard from "./Wizard";
import Details from "./Details";

const button="inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-3 py-2 text-sm font-semibold transition hover:bg-navy/5";
export const primary=button+" bg-navy text-white hover:bg-navy-mid";
export const field="w-full min-w-0 rounded-md border border-line bg-white px-3 py-2 text-base text-navy";
export const heading="font-display text-2xl text-navy";
export const when=value=>new Date(value).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"})+" IST";
export function Button({children,...props}){
  return <button type="button" className={button} {...props}>{children}</button>
}
async function json(url,options={}){
  const response=await fetch(url,{cache:'no-store',...options});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error((data.code??'Unavailable').replaceAll('_',' ').toLowerCase());
  return data;
}
export default function Participation({kind,path}){
  const {session,sessionReady,openLogin}=useAuth();
  const search=useSearchParams();
  const router=useRouter();
  const [intent,setIntent]=useState(null);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0);
  const [snapshot,setSnapshot]=useState(null);
  const [error,setError]=useState('');
  const base='/api/'+kind;
  const home=portalHref('/'+kind);
  const group=kind==='communities';
  const [part,tab]=path;
  const mine=part==='mine';
  const privacy=part==='privacy';
  const creating=part===(group?'request':'new');
  const details=part&&!mine&&!creating&&!privacy;
  const account=session?.anonId;
  const identity=JSON.stringify([kind,path,search.toString(),account]);
  const current=useRef(identity);
  const key=identity+':'+retry;
  const data=snapshot?.key===key?snapshot.data:null;
  useEffect(()=>{
    if(!sessionReady)return;
    current.current=identity;
    const controller=new AbortController();
    const get=url=>json(url,{signal:controller.signal});
    async function load(){
      setError('');
      const params=new URLSearchParams(search);
      params.delete('view');params.delete('draft');
      if(privacy)return account?get(base+'/privacy'):{items:[]};
      if(details){
        const item=await get(base+(group?'/by-slug/':'/')+encodeURIComponent(part));
        if(group&&item.slug!==part){router.replace(home+'/'+item.slug+(tab?'/'+tab:''));return}
        const extra=await get(base+'/workspace/'+item.publicId);
        const requests=extra.mod&&tab==='manage'?await get(base+'/'+item.publicId+'/manage/requests?'+params.toString()):null;
        return {item,extra,requests};
      }
      if(mine||creating){
        const workspace=await get(base+'/workspace');
        const own=account&&mine?await get(base+'/mine?'+params.toString()):null;
        return {workspace,own};
      }
      return await get(base+'?'+params.toString());
    }
    load().then(value=>{if(!controller.signal.aborted)setSnapshot({key,data:value})})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[key,sessionReady,account,base,creating,details,group,home,identity,mine,part,privacy,router,search,tab]);
  function requestConfirmation(label,input,route='/workspace',method='POST'){
    const next={label,input,route,method,key:crypto.randomUUID(),page:JSON.stringify([kind,path])};
    if(!account){
      openLogin({reason:label.toLowerCase(),onSuccess:s=>{
        setIntent({...next,account:s.anonId});
        setRetry(x=>x+1);
      }});
    }else setIntent({...next,account});
  }
  async function commit(){
    if(busy||!intent||intent.account!==account||!data)return;

    setBusy(true);
    try{
      const result=await json(base+intent.route,{method:intent.method,headers:{'content-type':'application/json','idempotency-key':intent.key},body:JSON.stringify(intent.input)});
      if(current.current!==identity)return;
      setIntent(null);
      setMessage(result.replayed?'Previous request confirmed.':result.state==='pending'?'Pending review.':'Changes saved.');
      if(creating||['archive','transfer'].includes(intent.input.action))router.push(home+'/mine');
      setRetry(x=>x+1);
    }catch(e){setMessage('Could not complete this action — '+e.message+'.');}
    finally{setBusy(false)}
  }
  const pending=intent&&intent.account===account&&intent.page===JSON.stringify([kind,path]);
  const title=group?'Communities':'Events';
  const Icon=group?IconGrid:IconCalendar;
  return <section className="mx-auto max-w-3xl space-y-5 px-4 py-6 text-navy [overflow-wrap:anywhere] sm:px-7 [&_a:focus-visible]:outline-2 [&_button:focus-visible]:outline-2">
    <header className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="flex items-center gap-2 font-display text-3xl" href={home}><Icon className="h-6 w-6"/>{title}</Link>
        <Link className={primary} href={home+(group?'/request':'/new')}>{group?'Request community':'Create event'}</Link>
      </div>
      <nav aria-label={title} className="flex flex-wrap gap-x-5 gap-y-2 border-b border-line pb-3 text-sm font-semibold">
        <Link href={home} aria-current={!part?'page':undefined}>Discover</Link>
        <Link href={home+'/mine'} aria-current={mine?'page':undefined}>My {kind}</Link>
        <Link href={home+'/privacy'}>Privacy controls</Link>
        <Link href={portalHref('/explore?view='+kind)} className="text-link">{group?'Browse topics':'Community notices'} →</Link>
      </nav>
    </header>
    {message&&<p role="status" className="rounded-lg bg-cream p-3">{message}</p>}
    {error?<div role="alert">Unavailable — {error}. <Button onClick={()=>setRetry(x=>x+1)}>Retry</Button></div>:
    !data?<p role="status">Loading {kind}…</p>:
    (mine||creating||privacy)&&!account?<Button onClick={()=>openLogin({reason:'manage your '+kind})}>Verify your phone to continue</Button>:
    privacy?<><h1 className={heading}>Private participation controls</h1>
      {!data.items.length&&<p>No actions to withdraw.</p>}
      {data.items.map(({publicId,name,action,requestId})=><div key={publicId+action} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
        <span>{name||"Unavailable listing"}</span>
        <Button onClick={()=>{
          const label={leave:"Leave",cancel:"Cancel request",unfollow:"Unfollow",withdraw:"Withdraw registration",saved:"Remove saved event",interested:"Remove interest"}[action];
          if(["saved","interested"].includes(action))requestConfirmation(label,{action:'removePreference',id:publicId,text:action});
          else requestConfirmation(label,requestId?{requestId}:{},'/'+publicId+'/'+({withdraw:'registration',unfollow:'follow'}[action]||action),['withdraw','unfollow'].includes(action)?'DELETE':'POST');
        }}>{action==='saved'||action==='interested'?'Remove '+action:action}</Button>
      </div>)}</>:
    creating?<Wizard key={identity} group={group} confirm={requestConfirmation} draft={data.workspace.drafts.find(d=>d.own&&d.id===search.get('draft'))} places={data.workspace.places}/>:
    mine?<Mine {...{data,group,home,confirm:requestConfirmation}}/>:
    details?<Details key={identity} {...{...data,group,home,tab,confirm:requestConfirmation,account}}/>:
    <Directory {...{data,group,home,search,router}}/>}
    {pending&&data&&<Confirmation {...{intent,busy,commit,message}} close={()=>{setIntent(null);setMessage('')}}/>}
  </section>;
}

function Confirmation({intent,busy,commit,message,close}){
  const ref=useRef(null);
  useEffect(()=>{
    const timer=setTimeout(()=>ref.current?.dispatchEvent(new Event('cancel')),600000);
    return ()=>clearTimeout(timer);
  },[]);
  useEffect(()=>{const el=ref.current;el.showModal();return()=>el.close()},[]);
  return <dialog ref={ref} onCancel={close} className="m-auto w-[min(92vw,26rem)] space-y-4 rounded-xl bg-cream p-5 text-navy backdrop:bg-navy/40" aria-labelledby="confirm-action">
    <h2 id="confirm-action" className={heading}>{intent.label}</h2>
    {intent.route.endsWith('/join')&&<p>Membership is private. Your public posts show your Janark ID and may reveal your location or interests.</p>}
    {intent.route.endsWith('/registration')&&intent.method==='PUT'&&<p>Registration is private. It does not imply political affiliation, endorsement, attendance or agreement with every demand.</p>}
    {message&&<p role="status">{message}</p>}
    <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={close}>Cancel</Button><button className={primary} disabled={busy} onClick={commit}>{busy?'Saving…':'Confirm'}</button></div>
  </dialog>;
}

function Directory({data,group,home,search,router}){
  const options=group?communities.categories:events.formats;
  const calendar=!group&&search.get('view')==='calendar';
  function url(change){
    const p=new URLSearchParams(search);
    p.delete('cursor');
    for(const [k,v] of Object.entries(change))if(v)p.set(k,v);else p.delete(k);
    return home+'?'+p;
  }
  return <>
    <h1 className={heading}>{group?'Find a community':calendar?'Calendar':'Upcoming and recent events'}</h1>
    <form key={search.toString()} onSubmit={e=>{e.preventDefault();router.push(url(Object.fromEntries(new FormData(e.currentTarget))))}} className="grid gap-2 sm:grid-cols-2">
      <input className={field} aria-label="Search" name="q" defaultValue={search.get('q')||''} placeholder={group?'Search name, place or topic':'Search events or purpose'}/>
      <select className={field} name="category" aria-label="Category" defaultValue={search.get('category')||''}><option value="">All categories</option>{Object.entries(options).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      {group?<select name="membership" aria-label="Membership" className={field} defaultValue={search.get('membership')||''}><option value="">Any membership</option><option value="open">Open</option><option value="approval">Approval required</option></select>:
        <input type="date" name="date" aria-label="Event date" className={field} defaultValue={search.get('date')||''}/>}
      <button className={primary}>Search</button>
    </form>
    {!group&&<nav className="flex gap-4 text-link"><Link href={url({view:''})}>Agenda</Link><Link href={url({view:'calendar'})}>Calendar</Link><Link href={url({category:'volunteer'})}>Volunteer</Link></nav>}
    {calendar&&<Calendar search={search} url={url}/>}
    {!data.items.length&&<div className="border-y border-line py-7"><p>No matching {group?'communities':'events'} yet.</p><Link className="text-link underline" href={home}>Reset filters</Link></div>}
    <div className="divide-y divide-line">{data.items.map(item=><Link key={item.publicId} href={home+'/'+(item.slug||item.publicId)} className="block space-y-1 py-5 hover:bg-navy/5">
      <p className="text-xs font-semibold uppercase tracking-wide text-link">{options[item.category||item.format]} · {group?item.membership:item.schedule}</p>
      <h2 className={heading}>{item.name||item.title}</h2>
      {!group&&<p className="text-sm font-semibold">{when(item.startsAt)}</p>}
      <p className="line-clamp-3">{item.description||item.purpose}</p>
    </Link>)}</div>
    {data.nextCursor&&<Link className={button} href={url({cursor:data.nextCursor})}>Next page →</Link>}
  </>;
}

function Calendar({search,url}){
  const [month,setMonth]=useState((search.get('date')||new Date().toISOString()).slice(0,7));
  const start=new Date(month+'-01T00:00:00Z');
  const days=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
  return <div><input aria-label="Month" className={field} type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/>
    <div className="mt-2 grid grid-cols-7 text-center text-sm">{['Su','Mo','Tu','We','Th','Fr','Sa'].map(x=><span key={x}>{x}</span>)}
      {Array.from({length:days},(_,i)=>{const date=month+'-'+String(i+1).padStart(2,'0');return <Link key={date} aria-label={date} style={i===0?{gridColumnStart:start.getUTCDay()+1}:undefined} className={'py-3 hover:bg-amber/20 '+(search.get('date')===date?'bg-navy text-white':'')} href={url({date})}>{i+1}</Link>})}
    </div></div>;
}

function Mine({data,group,home,confirm}){
  const {drafts,managed,preferences,cases}=data.workspace;
  return <>
    <h1 className={heading}>My {group?'communities':'events'}</h1>
    {!data.own.items.length&&!managed.length&&!drafts.length&&!preferences.length&&<p>No activity yet. Browse the directory to get started.</p>}
    {[['Manage',managed],['Participation',data.own.items],['Saved and interested',preferences]].map(([label,rows])=>rows.length>0&&<section key={label}>
      <h2 className={heading}>{label}</h2>{rows.map(r=><Link className="block border-b border-line py-3 text-link" href={home+'/'+(r.slug||r.publicId)+(label==='Manage'?'/manage':'')} key={r.publicId+(r.kind||'')}>
        {r.name||r.title} · {r.kind||r.schedule||(r.joined?'Joined':r.requestId?'Pending':r.following?'Following':'Manage')}</Link>)}</section>)}
    {data.own.nextCursor&&<Link className={button} href={home+"/mine?cursor="+data.own.nextCursor}>More participation →</Link>}
    {drafts.map(d=><article key={d.id} className="space-y-2 border-t border-line py-4">
      <p className="text-xs uppercase tracking-wide">{d.own?'Your submission':'Review'} · {d.state}</p>
      <h2 className={heading}>{d.data.name||d.data.title}</h2><p>{d.reason}</p>
      {d.own&&['draft','changes'].includes(d.state)&&<Link className={button} href={home+(group?'/request':'/new')+'?draft='+d.id}>Resume draft</Link>}
      {!d.own&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);const action=e.nativeEvent.submitter.value;confirm('Record review decision',{id:d.id,version:d.version,action,reason:f.get('reason'),slug:f.get('slug'),sensitive:f.has('sensitive')})}}>
        {Object.entries(d.data).map(([k,v])=>v&&<p key={k}><strong>{k}</strong> · {v}</p>)}
        <p className="text-sm">Apply the same standard to support and criticism. Reject electoral promotion, threats, impersonation and private participant information.</p>
        {group?<input className={field} aria-label="Public slug" name="slug" placeholder="Public slug for approval"/>:<label><input name="sensitive" type="checkbox"/> Sensitive gathering</label>}
        <input className={field} name="reason" aria-label="Review reason" placeholder="Review reason" required/>
        <div className="flex flex-wrap gap-2"><button className={primary} value="approveDraft">Approve</button><button className={button} value="changes">Request changes</button><button className={button} value="rejectDraft">Reject</button></div>
      </form>}
    </article>)}
    {cases.map(c=><form key={c.id} className="space-y-2" onSubmit={e=>{e.preventDefault();confirm('Record case decision',{id:c.scope,action:e.nativeEvent.submitter.value,caseId:c.id,reason:new FormData(e.currentTarget).get('reason')})}}>
      <p>Report · {c.scope} · {c.state} · {c.reason||c.category}</p><p>{c.complaint}</p>
      <input className={field} name="reason" aria-label="Decision reason" required/>
      {(c.own?(c.state==='dismiss'?['appeal']:[]):c.reviewed?[]:c.state==='restrict'?['restore']:['restrict','dismiss']).map(a=><button key={a} className={button} value={a}>{a}</button>)}
    </form>)}
  </>;
}
