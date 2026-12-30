"use client";
import { Editor, RichText, Backlinks } from "@/components/communication/Editor";
import Link from "next/link";
import {portalHref} from "@/lib/paths";
import {Button,field,heading,primary,when} from "./Participation";

export default function Details({item,extra:x,requests,group,home,tab,confirm,flags}){
  const id=item.publicId;
  const root=home+'/'+(item.slug||id);
  const action=(label,action,params={})=>confirm(label,{action,id,version:x.revision,...params});
  const button=(label,a,params)=> <Button onClick={()=>action(label,a,params)}>{label}</Button>;
  const command=(label,suffix,data={},method='POST')=><Button className={["Join","Request to join","Register","Request registration","Reconfirm registration"].includes(label)?primary:undefined} onClick={()=>confirm(label,data,'/'+id+'/'+suffix,method)}>{label}</Button>;
  const form=(label,a,fields=['text'])=><form className="space-y-2 border-t border-line py-4" onSubmit={e=>{
    e.preventDefault();action(label,a,Object.fromEntries(new FormData(e.currentTarget)));
  }}><h3 className="font-semibold">{label}</h3>{fields.map(f=><label key={f} className="block text-sm">{({other:'Community slug',reason:'Reason',url:a==='record'?'Canonical public ID':'HTTPS source',handle:'Member Janark ID',start:'New start · IST',end:'New end · IST',text:'Text'})[f]}
    {a==='announcement'?<Editor name={f} required rows={3} className={field}/>:<input name={f} type={['start','end'].includes(f)?'datetime-local':'text'} required className={field}/>}</label>)}<button className={primary}>{label}</button></form>;
  const admin=x.owner||x.mod;
  const manage=tab==='manage';
  const visible=x.entries.filter(e=>tab==='resources'?e.kind==='resource':e.kind!=='resource'||manage);
  const tabs=group?['Feed',...(x.bridge?['Events']:[]),'Resources','About']:['Updates','About'];
  if(admin)tabs.push('Manage');
  const info=x.info;
  return <>
    <header className="civic-cover space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-link">{item.provenance} · {group?item.membership:item.schedule} · {item.category||item.format}</p>
      <h1 className="text-2xl font-semibold sm:text-3xl">{item.name||item.title}</h1>
      <p><RichText text={item.description||item.purpose}/></p>
      {group?<p className="text-sm font-medium">{x.places.map(p=>p.name).join(', ')||'Location independent'}</p>:<>
        <p className="font-semibold">{when(item.startsAt)} — {when(item.endsAt)}</p>
        <p>{info.publicArea} · {item.provenance==='external'?'Listed':'Organised'} by {item.organiserLabel}</p>
        {['cancelled','postponed','completed'].includes(item.schedule)&&<p role="status" className="border-l-4 border-amber bg-cream p-3">This event is {item.schedule}.</p>}
        <p className="text-sm">{info.safety} · {info.accessibility}</p>
      </>}
      <div className="flex flex-wrap gap-2">
        {group?<>
          {x.member?command('Leave','leave'):x.request?.state==='pending'?command('Cancel pending request','cancel',{requestId:x.request.id}):
            flags.membership&&(item.membership==='open'||flags.approvals)&&command(item.membership==='open'?'Join':'Request to join','join',{confirmed:true,ruleVersion:x.rules?.version})}
          {x.following?command('Unfollow','follow',{},'DELETE'):flags.follow&&command('Follow','follow',{confirmed:true},'PUT')}
        </>:<>
          {flags.registration&&info.canRegister===1&&!x.pending&&x.registration?.confirmedVersion!==info.version&&command(x.registration?'Reconfirm registration':info.approvalRequired?'Request registration':'Register','registration',{confirmed:true,version:info.version},'PUT')}
          {(x.pending||x.registration)&&command(x.pending?'Withdraw request':'Withdraw registration','registration',{},'DELETE')}
          {x.privatePreferences&&['saved','interested'].map(a=><Button key={a} onClick={()=>action(a,a,{enabled:!x.preferences.includes(a)})}>{x.preferences.includes(a)?'Remove '+a:a==='saved'?'Save':'Interested'}</Button>)}
        </>}
      </div>
      {x.transfer&&button('Accept ownership','acceptTransfer')}
      {x.request?.state==='rejected'&&!x.member&&<p>Request rejected · {x.request.reason}</p>}
    </header>
    <Backlinks kind={group?'community':'event'} id={item.slug||item.publicId}/>
    <nav className="flex flex-wrap gap-x-4 border-b border-line" aria-label="Section">
      {tabs.map((t,i)=><Link key={t} className="border-b-2 border-transparent py-3 text-sm font-semibold aria-[current=page]:border-amber" aria-current={(!tab&&!i)||tab===t.toLowerCase()?'page':undefined} href={root+(i?'/'+t.toLowerCase():'')}>{t}</Link>)}
    </nav>
    {tab==='about'&&<div className="space-y-3">
      {group?<><h2 className={heading}>Rules · version {x.rules?.version}</h2><p>{x.rules?.body}</p></>:<>
        {['guidelines','accessibility','safety','demands','authorities','advisory'].map(k=>info[k]&&<p key={k}><strong className="capitalize">{k}</strong> · {info[k]}</p>)}
        <p>Permission or notification · {info.claimStatus} · organiser-declared, unverified</p>
        {info.externalSource&&<a className="text-link underline" rel="noreferrer" href={info.externalSource}>Public source</a>}
      </>}
      {!admin&&form('Report','report',['reason'])}
    </div>}
    {(tab==='events'||!group&&!tab||manage)&&x.bridge&&<div className="space-y-3">
      <h2 className={heading}>{group?'Community events':'Linked communities'}</h2>
      {!x.links.length&&<p>No linked {group?'events':'communities'} yet.</p>}
      {x.links.map(l=><div key={l.publicId} className="space-y-2"><Link className="block text-link underline" href={portalHref(group?'/events/'+l.publicId:'/communities/'+l.slug)}>{l.name||l.title} {l.startsAt&&when(l.startsAt)}{l.state==='pending'?' · Pending':''}</Link>
        {x.owner&&group&&l.state==='pending'&&button('Accept event','accept',{other:l.publicId})}
        {x.owner&&button('Remove link','unlink',{other:l.publicId})}</div>)}
      {!group&&x.owner&&manage&&form('Propose community link','propose',['other'])}
    </div>}
    {manage&&admin&&<>
      <h2 className={heading}>Manage {group?'community':'event'}</h2>
      {requests?.items.map(r=><div key={r.requestId} className="flex flex-wrap gap-2">{r.anonId}
        {command('Approve','requests/'+r.requestId+'/decision',{decision:'approve'})}
        {command('Reject · scope','requests/'+r.requestId+'/decision',{decision:'reject',reason:'scope'})}</div>)}
      {requests?.nextCursor&&<Link className="text-link" href={root+"/manage?cursor="+requests.nextCursor}>More requests →</Link>}
      {x.queue?.map((r,i)=><div key={r.id}>Private request {i+1} {button('Approve','admit',{requestId:r.id})} {button('Decline','decline',{requestId:r.id})}</div>)}
      {form('Publish announcement','announcement')}
      {group&&x.owner&&<>
        {form('Add resource','resource',['text','url'])}{form('Update rules','rules')}
        {form('Appoint moderator','moderator',['handle'])}{form('Remove moderator','revoke',['handle'])}
        {form('Offer ownership transfer','transfer',['handle'])}{button('Archive community','archive')}
      </>}
      {!group&&x.owner&&<>
        {['scheduled','postponed'].includes(item.schedule)&&<>
          {form('Reschedule','reschedule',['start','end'])}
          <div className="flex flex-wrap gap-2">{button('Postpone','postponed')}{button('Cancel event','cancelled')}{Date.parse(item.endsAt)<=Date.now()&&button('Complete event','completed')}</div>
        </>}
        {item.schedule==='completed'&&form('Publish outcome and follow-up','summary')}
      </>}
      <details><summary className="cursor-pointer font-semibold">Administrative history</summary>{x.history?.map((h,i)=><p key={i}>{h.action} · {h.createdAt} UTC</p>)}</details>
    </>}
    {manage&&!admin&&<p>Management access is restricted.</p>}
    {(!tab||tab==='resources'||admin&&manage)&&<>
      {!tab&&(x.member||x.owner)&&form('Link civic record','record',['url'])}
      {!visible.length&&<p className="text-muted">{tab==='resources'?'No resources have been shared yet.':group?'No community posts yet.':'No organiser updates yet. See About for participation guidelines.'}</p>}
      {visible.map(e=><article key={e.id} className="space-y-2 border-t border-line py-4">
        <p className="text-xs uppercase text-muted">{e.kind} · {e.createdAt} UTC</p>
        {e.kind==='record'?<Link href={portalHref(e.url)} className="text-lg font-semibold text-link">{e.body}</Link>:<p><RichText text={e.body}/></p>}
        {e.kind==='resource'&&<a href={e.url} className="text-link underline" rel="noreferrer">Community source</a>}
        {admin&&button('Hide locally','hide',{entryId:e.id})}
      </article>)}
    </>}
  </>;
}
