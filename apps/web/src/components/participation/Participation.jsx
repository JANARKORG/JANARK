"use client";

import Link from "next/link";
import {useState,useEffect,useRef} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {portalHref} from "@/lib/paths";
import {useAuth} from "../AuthModal";
import Directory,{parameters} from "./Directory";
import Wizard from "./Wizard";
import Details from "./Details";

const button="inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-3 py-2 text-sm font-semibold transition hover:bg-navy/5";
export const primary="action";
export const field="w-full min-w-0 rounded-md border border-line bg-white px-3 py-2 text-base text-navy";
export const heading="text-xl font-semibold text-navy";
export const when=value=>new Date(value).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"})+" IST";
export function Button({children,className=button,...props}){
  return <button type="button" className={className} {...props}>{children}</button>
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
      if(!group&&params.get('view')==='calendar'&&!params.has('month')&&!params.has('date')){
        params.set('month',new Date(Date.now()+19800000).toISOString().slice(0,7));
      }
      params.delete('view');
      params.delete('draft');
      const flags=(await get('/api/communities/availability')).actions?.[kind]||{};
      if(privacy)return account?get(base+'/privacy'):{items:[]};
      if(details){
        const item=await get(base+(group?'/by-slug/':'/')+encodeURIComponent(part));
        if(group&&item.slug!==part){router.replace(home+'/'+item.slug+(tab?'/'+tab:''));return}
        const extra=await get(base+'/workspace/'+item.publicId);
        const requests=extra.mod&&tab==='manage'?await get(base+'/'+item.publicId+'/manage/requests?'+params.toString()):null;
        return {item,extra,requests,flags};
      }
      if(mine||creating){
        const workspace=await get(base+'/workspace');
        if(group && params.get('tab')==='following')params.set('following','1');
        params.delete('tab');
        const own=account&&mine?await get(base+'/mine?'+params.toString()):null;
        return {workspace,own,flags};
      }
      const listing=await get(base+'?'+parameters(params,group));
      const ids=listing.items.map(item=>item.publicId);
      const items=ids.length?(await get(base+'/workspace?cards='+ids.join(','))).items.map((state,i)=>({...listing.items[i],extra:state.extra})):[];
      return {...listing,items,flags,now:Date.now()};
    }
    load().then(value=>{if(!controller.signal.aborted)setSnapshot({key,data:value})})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[kind,key,sessionReady,account,base,creating,details,group,home,identity,mine,part,privacy,router,search,tab]);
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
  const personal=mine&&search.get("tab")===(group?"following":"saved");
  const calendar=!group&&!part&&search.get("view")==="calendar";
  const tabs=[["Discover",home,!part&&!calendar],["My "+kind,home+"/mine",mine&&!personal],
    [group?"Following":"Saved",home+"/mine?tab="+(group?"following":"saved"),personal]];
  if(!group)tabs.push(["Calendar",home+"?view=calendar",calendar]);
  return <section className="civic space-y-5" style={part?{maxWidth:880}:undefined}>
    {part&&!mine?<Link className="inline-flex py-2 text-sm font-semibold" href={home}>← {title}</Link>:<>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-muted">{group?"Connect with citizens. Build stronger communities.":"Discover civic action, public gatherings and community initiatives."}</p></div>
        {data?.flags?.[group?'requests':'submissions']&&<Link className={primary} href={home+(group?'/request':'/new')}><span aria-hidden>＋</span>{group?'Create community':'Create event'}</Link>}
      </header>
      <nav aria-label={title} className="civic-tabs">{tabs.map(([label,href,active])=><Link key={label} href={href} aria-current={active?'page':undefined}>{label}</Link>)}</nav>
    </>}
    {process.env.NODE_ENV==="development"&&!part&&<p className="text-xs text-muted">Development preview · Synthetic community and event data</p>}
    {message&&<p role="status" className="rounded-lg bg-cream p-3">{message}</p>}
    {error?<div role="alert">Unavailable — {error}. <Button onClick={()=>setRetry(x=>x+1)}>Retry</Button></div>:
    !data?<p role="status" className="civic-cover motion-safe:animate-pulse">Loading {kind}…</p>:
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
    personal?<Personal {...{group,data,home}}/>:
    mine?<Mine {...{data,group,home,confirm:requestConfirmation}}/>:
    details?<Details key={identity} {...{...data,group,home,tab,confirm:requestConfirmation,account}}/>:
    <Directory {...{data,group,home,search,router,confirm:requestConfirmation}}/>}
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
    {intent.input.action==='interested'&&<p>Interest is private. It does not register you for this event.</p>}
    {intent.route.endsWith('/join')&&<p>Membership is private. Your public posts show your Janark ID and may reveal your location or interests.</p>}
    {intent.route.endsWith('/registration')&&intent.method==='PUT'&&<p>Registration is private. It does not imply political affiliation, endorsement, attendance or agreement with every demand.</p>}
    {message&&<p role="status">{message}</p>}
    <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={close}>Cancel</Button><button className={primary} disabled={busy} onClick={commit}>{busy?'Saving…':'Confirm'}</button></div>
  </dialog>;
}

function Personal({group,data,home}){
  const rows=group?data.own.items.filter(i=>i.following):data.workspace.preferences.filter(i=>i.kind==='saved');
  return <>
    {rows.map(i=><Link key={i.publicId} className="civic-cover block font-semibold" href={home+'/'+(i.slug||i.publicId)}>{i.name||i.title} →</Link>)}
    {!rows.length&&<p className="civic-cover">{group?"Follow a community to see it here.":"Save an event to revisit it here."} <Link href={home} className="underline">Explore</Link></p>}
    {group&&data.own.nextCursor&&<Link href={home+'/mine?tab=following&cursor='+data.own.nextCursor}>Next page →</Link>}
  </>
}

function Mine({data,group,home,confirm}){
  const {drafts,managed,preferences,cases}=data.workspace;
  return <>
    <Link href={home+"/privacy"} className="text-sm underline">Manage private participation</Link>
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
