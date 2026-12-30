"use client";
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useState,useEffect,useRef,useCallback,useSyncExternalStore} from 'react';
import {useAuth} from '../AuthModal';
import {IconChat,IconBell} from '../Icons';
import {Avatar} from '../ProfileAvatar';
import {portalHref} from '@/lib/paths';
import {Editor,Inline,request,preview} from './Editor';

const path=(thread='')=>portalHref('/messages'+(thread?'/'+thread:''));
const stamp=ms=>new Date(ms).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
const labels={accepted:'accepted your message request',mention:'mentioned you',reference:'referenced your work',message:'sent you a message',request:'requested a conversation',comment:'commented on your post',reply:'replied to you',follow:'followed you'};
function useData(op,thread='',before=0,poll=true){
  const {session}=useAuth();
  const expected=session?.anonId;
  const [state,set]=useState({});
  const version=useRef(0);
  const load=useCallback(async()=>{
    const n=++version.current;
    try{
      const data=await request({op,thread,before,expected});
      if(n===version.current)set({data});
    }catch(e){if(n===version.current)set({error:e.message})}
  },[op,thread,before,expected]);
  const auto=poll&&state.data?.polling!==false;
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden)void load()};
    const start=setTimeout(load,0);
    const timer=auto?setInterval(refresh,15000):null;
    window.addEventListener('focus',refresh);
    window.addEventListener('janark-refresh',refresh);
    return ()=>{clearTimeout(start);clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('janark-refresh',refresh)};
  },[auto,load]);
  const [error,fail]=useState('');
  async function act(input){
    fail('');
    try{
      const result=await request({...input,expected});
      window.dispatchEvent(new Event('janark-refresh'));
      return result;
    }catch(e){fail(e.message);return null}
  }
  const status=state.error?<button className="chip" onClick={load}>Retry · {state.error}</button>:!state.data?<p role="status">Loading…</p>:error?<p role="alert">Could not complete action · {error}</p>:null;
  return {data:state.data,act,status,load};
}
function Alerts({items,act,compact=false}){
  return <div className="divide-y divide-line">
    {!items.length&&<p className="py-6 text-sm text-muted">You’re all caught up.</p>}
    {items.slice(0,compact?5:30).map(i=><div key={i.seq} className="flex items-center gap-2 py-3">
      <Avatar person={{anonId:i.actor}} size={32}/>
      <Link className="min-w-0 flex-1 rounded-md p-1 text-sm hover:bg-navy/5" href={portalHref(i.href)} onClick={()=>{if(!i.seen)void act({op:'read',seq:i.seq})}}>
        <strong>{i.actor}</strong> {labels[i.kind]}<span className="block text-xs text-muted">{stamp(i.created)}</span></Link>
      {!i.seen&&<button className="min-h-10 px-2 text-xs font-semibold" aria-label="Mark as read" onClick={()=>act({op:'read',seq:i.seq})}>●</button>}
    </div>)}
  </div>
}
export function HeaderComms(){
  if(!preview)return null;
  return <Indicators/>
}
function Indicators(){
  const {data,act}=useData('summary');
  const badge=n=>n>0?<span className="absolute right-0 top-0 rounded-full bg-amber px-1.5 text-xs text-on-amber">{n}</span>:null;
  const style="relative flex h-10 w-10 items-center justify-center rounded-lg text-on-chrome hover:bg-white/10";
  if(!data)return null;
  return <>
    {data.inbox&&<Link className={style} href={path()} title="Messages" aria-label={'Messages, '+data.messages+' unread conversations'}><IconChat className="h-5 w-5"/>{badge(data.messages)}</Link>}
    {data.notifications&&<details className="relative" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary').focus()}}}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}>
      <summary title="Notifications" className={style+' cursor-pointer list-none'} aria-label={'Notifications, '+data.unread+' unread'}><IconBell className="h-5 w-5"/>{badge(data.unread)}</summary>
      <section className="absolute -right-12 top-12 z-50 max-h-[70dvh] w-[min(22rem,92vw)] overflow-y-auto rounded-xl border border-line bg-background p-4 text-navy shadow-lg"
        onClick={e=>{if(e.target.closest('a'))e.currentTarget.closest('details').open=false}}>
        <h2 className="font-semibold">Notifications</h2><Alerts compact items={data.items} act={act}/>
        <Link className="text-sm font-semibold underline" href={portalHref('/notifications')}>View all notifications →</Link>
      </section>
    </details>}
  </>
}
function Settings({data,act}){
  const p=data.preferences;
  return <details className="rounded-xl border border-line px-4">
    <summary className="py-3 font-semibold">Communication preferences</summary>
    <form className="grid gap-3 pb-4 text-sm" onSubmit={async e=>{
      e.preventDefault();const form=e.currentTarget;
      const v=new FormData(form);
      if(await act({op:'preferences',requests:v.get('requests'),alerts:v.has('alerts'),citations:v.has('citations')}))form.closest('details').open=false;
    }}>
      <label className="grid gap-1">Who can contact me?
        <select name="requests" defaultValue={p.requests}><option value="eligible">Eligible citizens can request</option><option value="following">Only people I follow can request</option><option value="approved">Existing conversations only</option><option value="nobody">Nobody</option></select>
      </label>
      <label><input type="checkbox" name="alerts" defaultChecked={!!p.alerts}/> Message and request alerts</label>
      <label><input type="checkbox" name="citations" defaultChecked={!!p.citations}/> References to my posts</label>
      <Link className="underline" href={portalHref('/settings')}>Mentions, replies and follows →</Link>
      <button className="action">Save preferences</button>
    </form>
  </details>
}
function Notifications(){
  const [before,setBefore]=useState(0);
  const {data,status,act}=useData('alerts','',before);
  const [only,setOnly]=useState(false);
  return <>{status}{data&&<>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button className="chip" aria-pressed={only} onClick={()=>setOnly(!only)}>Unread · {data.unread}</button>
      <button disabled={!data.unread} className="chip disabled:opacity-50" onClick={()=>act({op:'read',all:true})}>Mark all as read</button>
    </div>
    <Alerts items={data.items.filter(x=>!only||!x.seen)} act={act}/>
    {before>0&&<button className="chip" onClick={()=>setBefore(0)}>Latest</button>}
    {data.items.length===30&&<button className="chip" onClick={()=>setBefore(data.items.at(-1).seq)}>Older notifications</button>}
    <Settings data={data} act={act}/>
  </>}</>
}
function Inbox(){
  const [tab,setTab]=useState('Inbox');
  const [before,setBefore]=useState(0);
  const [q,setQ]=useState('');
  const {data,status,act}=useData('inbox','',before);
  const rows=data?.items.filter(t=>(t.archived?'Archived':t.state==='pending'?'Requests':'Inbox')===tab&&t.peer.includes(q.toLowerCase()));
  return <>{status}
    {data&&<>
      <div className="flex flex-wrap gap-3">
        <input type="search" className="chip flex-1" value={q} onChange={e=>setQ(e.target.value)} placeholder="Search conversations" aria-label="Search conversations"/>
        {data.requests&&<Link href={path('new')} className="action">New message</Link>}
      </div>
      <nav className="civic-tabs">{['Inbox','Requests','Archived','Blocked'].map(name=><button key={name} aria-current={tab===name?'page':undefined} onClick={()=>{setTab(name);setBefore(0)}}>{name}</button>)}</nav>
      {tab==='Blocked'?data.blocks.length?data.blocks.map(peer=><p key={peer}>{peer} <button className="chip" onClick={()=>act({op:'unblock',peer})}>Unblock</button></p>):<p>No blocked contacts.</p>:
        rows.length?rows.map(t=><Link key={t.id} href={path(t.id)} className="flex items-center gap-3 border-b border-line py-4 hover:bg-navy/5">
          <Avatar person={{anonId:t.peer}}/><strong>{t.peer}</strong>
          {t.state==='pending'&&(t.incoming?'Incoming':'Sent')}{t.muted&&' · Muted'}
          {!!t.unread&&<span className="ml-auto rounded-full bg-amber px-2 text-on-amber">{t.unread}</span>}
        </Link>):<p className="civic-cover">{q?'No matching conversations.':tab==='Inbox'?'Start a private conversation. Your first message goes to Requests until the other person accepts.':'No conversations here.'}</p>}
      {before>0&&<button className="chip" onClick={()=>setBefore(0)}>Latest</button>}
      {data.next&&<button className="chip" onClick={()=>setBefore(data.next)}>Older conversations</button>}
      {data.notifications&&<Link className="text-sm underline" href={portalHref('/notifications')}>Communication preferences</Link>}
      {data.reviewer&&<Link className="chip" href={path('reports')}>Review reported messages</Link>}
    </>}
  </>
}
function Write({peer,thread,done}){
  const {session}=useAuth();
  const [text,setText]=useState('');
  const [status,setStatus]=useState('');
  const retry=useRef('');
  const busy=useRef(false);
  return <form className="grid gap-2 rounded-xl border border-line p-3" onSubmit={async e=>{
    e.preventDefault();
    if(busy.current||!text.trim())return;
    busy.current=true;setStatus('Sending…');
    retry.current ||= crypto.randomUUID();
    try{
      const result=await request({op:'send',peer,text,retry:retry.current,thread,expected:session?.anonId});
      setText('');retry.current='';setStatus('Sent');done(result.thread);
      window.dispatchEvent(new Event('janark-refresh'));
    }catch(err){setStatus('Failed · '+err.message)}finally{busy.current=false}
  }}>
    <Editor aria-label="Message" autoComplete="off" className="w-full resize-y p-2" rows={3} maxLength={3000} placeholder="Write a message…" value={text} disabled={status==='Sending…'}
      onChange={e=>{setText(e.target.value);setStatus('');retry.current=''}}/>
    <div className="flex flex-wrap items-center justify-between gap-2"><span role="status" className="text-sm">{status||'@ Mention · ./ Reference · # Topic'}</span>
      <button className="action disabled:opacity-50" disabled={!text.trim()||status==='Sending…'}>{status.startsWith('Failed')?'Retry':'Send'}</button></div>
  </form>
}
function Start({contact}){
  const router=useRouter();
  const [peer,setPeer]=useState(contact||'');
  const [q,setQ]=useState('');
  const [hits,setHits]=useState([]);
  const [hint,setHint]=useState('');
  useEffect(()=>{
    if(q.length<2)return;
    const c=new AbortController();
    const timer=setTimeout(()=>request({op:'search',trigger:'@',q},c.signal).then(r=>{
      const users=r.items.filter(t=>t.kind==='user');setHits(users);setHint(users.length?'':'No eligible contacts');
    }).catch(e=>{if(!c.signal.aborted)setHint(e.message)}),250);
    return ()=>{clearTimeout(timer);c.abort()};
  },[q]);
  return <>
    {peer?<><h2 className="font-semibold">To @{peer}</h2>
      <p className="text-sm text-muted">Only the recipient can see this conversation unless a message is reported. References here do not alert anyone else. Preview messages are encrypted on the server, not end-to-end.</p>
      <Write key={peer} peer={peer} done={id=>router.replace(path(id))}/></>:
    <><input aria-label="Find a contact" className="chip w-full" value={q} placeholder="Search by Janark ID" onChange={e=>{setQ(e.target.value.replace(/^@/,''));setHits([]);setHint('')}}/>
    <p role="status">{hint}</p>{hits.map(h=><button className="chip" key={h.id} onClick={()=>setPeer(h.id)}>{h.label}</button>)}</>}
  </>
}
function Thread({id}){
  const router=useRouter();
  const [before,setBefore]=useState(0);
  const {data:t,act,status,load}=useData('thread',id,before);
  const latest=t?.items.at(-1)?.seq;
  const [reported,setReported]=useState('');
  useEffect(()=>{
    if(!before&&latest&&t.unread&&!document.hidden)request({op:'seen',thread:id,seq:latest}).then(()=>window.dispatchEvent(new Event('janark-refresh'))).catch(()=>{});
  },[id,before,latest,t?.unread]);
  const action=async(op,extra={},leave=false)=>{if(await act({op,thread:id,...extra})&&leave)router.replace(path())};
  return <>{status}{t&&<>
    <div className="flex flex-wrap items-center gap-3"><Avatar person={{anonId:t.peer}}/><Link className="font-semibold" href={portalHref('/u/'+t.peer)}>{t.peer}</Link>
      <button className="chip" onClick={()=>action('mute',{enabled:!t.muted})}>{t.muted?'Unmute':'Mute'}</button>
      <button className="chip" onClick={()=>action('archive',{enabled:!t.archived},true)}>{t.archived?'Unarchive':'Archive'}</button>
      <button className="chip" onClick={()=>{if(window.confirm('Block contact?'))void action('block',{peer:t.peer},true)}}>Block</button>
    </div>
    {t.older&&<button className="chip" onClick={()=>setBefore(t.items[0].seq)}>Earlier messages</button>}
    {before>0&&<button className="chip" onClick={()=>setBefore(0)}>Latest</button>}
    {t.items.map(m=><article key={m.id} className={'w-fit max-w-[92%] rounded-xl p-4 '+(m.mine?'ml-auto bg-navy/8':'bg-cream')}>
      <p className="whitespace-pre-wrap"><Inline text={m.text} links={m.links}/></p>
      <small className="text-muted">{stamp(m.sent)}</small>
      {!m.mine&&(reported===m.id?<p role="status">Reported</p>:<details><summary className="text-xs">Report</summary>
        <form className="grid gap-2" onSubmit={async e=>{e.preventDefault();if(await act({op:'report',thread:id,id:m.id,reason:new FormData(e.currentTarget).get('reason')}))setReported(m.id)}}>
          <select aria-label="Reason" name="reason">{['harassment','threat','spam','impersonation','fraud','unwanted contact'].map(v=><option key={v}>{v}</option>)}</select>
          <button className="chip">Share only this message with reviewers</button></form></details>)}
    </article>)}
    {t.state==='active'?<Write thread={id} peer={t.peer} done={load}/>:t.incoming?<section className="civic-cover space-y-3"><h2 className="font-semibold">Message request</h2>
      <button className="action" onClick={()=>action('accept')}>Accept</button> <button className="chip" onClick={()=>action('decline',{},true)}>Decline</button></section>:<p>Waiting for acceptance.</p>}
  </>}</>
}
function Reports(){
  const {data,status,act}=useData('reports');
  const [message,setMessage]=useState(null);
  return <>{status}{data?.items.length===0&&<p>No reports.</p>}{data?.items.map(i=><button className="chip" key={i.id} onClick={async()=>setMessage(await act({op:'review',id:i.id}))}>{stamp(i.created)} · {i.reason} · View with audit</button>)}
    {message&&<p className="civic-cover whitespace-pre-wrap">{message.text}</p>}</>
}
const subscribeHydration=()=>()=>{};
const hydrated=()=>true;
const initial=()=>false;
export default function Hub({notifications=false,segments=[]}){
  const mounted=useSyncExternalStore(subscribeHydration,hydrated,initial);
  const {session,sessionReady,openLogin}=useAuth();
  const [id,contact]=segments;
  return <section className="civic space-y-5" style={{maxWidth:800}}>
    <h1 className="text-3xl font-semibold">{notifications?'Notifications':'Messages'}</h1>
    {id&&<Link href={path()} className="chip">← Inbox</Link>}
    {!mounted||!sessionReady?<p>Loading…</p>:!session?.anonId?<button className="action" onClick={()=>openLogin({reason:'view private communications'})}>Log in to continue</button>:
    <div className="grid min-w-0 grid-cols-1 gap-4" key={session.anonId+segments.join('/')}>
      {notifications?<Notifications/>:!id?<Inbox/>:id==='new'?<Start contact={contact}/>:id==='reports'?<Reports/>:<Thread id={id}/>}
    </div>}
  </section>
}
