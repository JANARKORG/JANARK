"use client";
import Link from 'next/link';
import {Messages,MessageIcon} from './Messages';
import {useData} from './useData';
import {useState,useSyncExternalStore} from 'react';
import {useAuth} from '../AuthModal';
import {IconBell} from '../Icons';
import {Avatar} from '../ProfileAvatar';
import {portalHref} from '@/lib/paths';
import {preview} from './Editor';

const path=(thread='')=>portalHref('/messages'+(thread?'/'+thread:''));
const stamp=ms=>new Date(ms).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
const labels={accepted:'accepted your message request',mention:'mentioned you',reference:'referenced your work',message:'sent you a message',request:'requested a conversation',comment:'commented on your post',reply:'replied to you',follow:'followed you'};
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
    {data.inbox&&<MessageIcon style={style} count={data.messages}/>}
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
  if(!notifications&&id!=='reports'&&mounted&&sessionReady&&session?.anonId)
    return <Messages key={session.anonId} id={id} contact={contact}/>;
  return <section className="civic space-y-5"  style={{maxWidth:800}}>
    <h1 className="text-3xl font-semibold">{notifications?'Notifications':'Messages'}</h1>
    {id&&<Link href={path()} className="chip">← Inbox</Link>}
    {!mounted||!sessionReady?<p>Loading…</p>:!session?.anonId?<button className="action" onClick={()=>openLogin({reason:'view private communications'})}>Log in to continue</button>:
    <div className="grid min-w-0 grid-cols-1 gap-4" key={session.anonId+segments.join('/')}>
      {notifications?<Notifications/>:<Reports/>}
    </div>}
  </section>
}
