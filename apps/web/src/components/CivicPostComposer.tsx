"use client";
import {detectMediaType} from "@/lib/media";
import {MediaViewer} from "./MediaViewer";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { portalHref } from "@/lib/paths";
import { draftKey } from "@/lib/draft-storage";
import { civicPostTypes } from "./civic-post-types";
import { useAuth } from "./AuthModal";
import { Avatar } from "./ProfileAvatar";
import { PostTermsAccept } from "./PostTermsAccept";
import { RichText, preview, request } from "./communication/Editor";
import type { Props } from "./CivicCreateShell";

import { PostTypePicker } from "./PostTypePicker";
const bodies = ["summary","body","why","description","body","description"];
type Related = {label:string; href:string; insert:string; kind:string};
function Guidance({index,title,body,update}:{index:number;title:string;body:string;update:(text:string)=>void}) {
  const {session}=useAuth();
  const [matches,setMatches]=useState<Related[]|null>(null);
  const root=useRef<HTMLDivElement>(null);
  const [failed,setFailed]=useState(false);
  const query=title.trim().replace(/[^\p{L}\p{N}\p{M}_ -]/gu," ").slice(0,80).trim();
  const enabled=preview && !!session?.anonId && query.length>=4;
  useEffect(()=>{
    if(!enabled||!root.current?.getClientRects().length)return;
    const abort=new AbortController();
    const timer=setTimeout(()=>{
      request({op:"search", trigger:"./", q:query},abort.signal).then(data=>{
        if(!abort.signal.aborted)setMatches(data.items.filter((m:Related)=>m.href && m.insert && ["report","issue","discussion","vote","petition","notice"].includes(m.kind)).slice(0,4));
      }).catch(()=>{if(!abort.signal.aborted)setFailed(true)});
    },400);
    return ()=>{clearTimeout(timer);abort.abort()};
  },[query,enabled,session?.anonId]);
  return <div ref={root} className="space-y-6 text-sm leading-relaxed text-muted">
    <div><h3>Writing guidance</h3>{civicPostTypes[index].guidance}</div>
    {enabled && <div><h3>Related posts</h3>
      {failed ? "Suggestions are unavailable." : !matches?"Looking for related posts…":matches.length===0?"No matches yet.":matches.map(m=><div key={m.insert} className="mb-3">
        <small className="block uppercase">{m.kind}</small>
        <Link className="block text-navy hover:underline" href={portalHref(m.href)} target="_blank" rel="noopener noreferrer">{m.label} ↗</Link>
        {!body.includes(m.insert) && <button type="button" className="py-2 font-semibold text-link" onClick={()=>update([body.trimEnd(),m.insert].filter(Boolean).join("\n"))}>+ Add reference</button>}
      </div>)}
    </div>}
    <div><h3>Privacy &amp; safety</h3>Your public ID and selected area may appear with this post. Keep phone numbers, home addresses and private documents out of text and photos.
    <Link className="mt-2 block font-medium text-link underline" href={portalHref("/terms")} target="_blank">Civic Posting Terms ↗</Link></div>
  </div>;
}

export type ComposerData = {
  type: typeof civicPostTypes[number]["label"];
  title:string; body:string; hashtags:string[]; mediaUrl:string;
  update:(text:string)=>void; discard:()=>void;
  pending?:boolean; uploading:boolean;
};

export function CivicPostComposer(p:Props & {data:ComposerData}) {
  const {session,previewUntil}=useAuth();
  const {type,title,body,hashtags,mediaUrl,update,discard}=p.data;
  const index=civicPostTypes.findIndex(t=>t.label===type);
  const current=civicPostTypes[index];
  const [help,setHelp]=useState(false);
  const [show,setShow]=useState(false);
  const [allowed,setAllowed]=useState<boolean|null>(null);
  const submitting=useRef(false);
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const tab=document.querySelector<HTMLElement>(".post-types a[aria-current]");
    if(tab?.parentElement)tab.parentElement.scrollLeft=Math.max(0,tab.offsetLeft-tab.parentElement.offsetLeft-12);
  },[index]);
  const capability=["publishing","reports","petitions","proposals","publishing","publishing"][index];
  useEffect(()=>{
    const c=new AbortController();
    fetch("/api/capabilities",{cache:"no-store",signal:c.signal}).then(async r=>{
      if(!r.ok)throw Error();
      const flags=(await r.json()).features;
      if(!c.signal.aborted)setAllowed(flags[capability]===true && flags.publicWrites===true);
    }).catch(()=>{if(!c.signal.aborted)setAllowed(false)});
    return ()=>c.abort();
  },[capability]);
  const reason=p.data.uploading?"Uploading attachment…":previewUntil || allowed===false ? "Publishing is paused. You can still draft and preview." :
    allowed===null ? "Checking publishing access…" : !title.trim() ? "Add a title to continue." :
    !p.acceptedTerms ? "Accept the posting terms to publish." : !p.canPublish ? "Complete the required fields." : "";
  const guide=<Guidance key={JSON.stringify([session?.anonId,title])} index={index} title={title} body={body} update={update}/>;
  return <div className="post-workspace">
    <div className="post-grid">
      <form className="post-sheet" onSubmit={async e=>{
        e.preventDefault();
        if(reason||submitting.current||p.publishing)return;
        submitting.current=true;
        try{await p.onSubmit(e)}finally{submitting.current=false}
      }}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Link href={portalHref("/")} className="font-medium text-link hover:underline">← Back to feed</Link>
          <span role="status" className="text-xs text-muted">{p.draftNote || "Private draft · This tab"}</span>
        </div>
        <h1 className="mt-4 text-[28px] font-semibold tracking-tight">Create a post</h1>
        <p className="mt-1 text-sm text-muted">{current.purpose}</p>
        <PostTypePicker current={type} busy={p.publishing || p.data.uploading} draftNote={p.draftNote}
          onSwitch={i=>{
            const target=civicPostTypes[i];
            // Share and Meme have independent media drafts.
            if(!target)return true;
            try{
              const key=draftKey("janark-"+target.label.toLowerCase()+"-draft-v1",session?.anonId??null);
              const saved=JSON.parse(sessionStorage.getItem(key)||"null");
              if(!saved?.title && !saved?.[bodies[i]] && !saved?.mediaUrl && !saved?.hashtags?.length && (title||body||hashtags.length||mediaUrl)){
                sessionStorage.setItem(key,JSON.stringify({...saved,title,[bodies[i]]:body,hashtags,mediaUrl}));
              }
              return true;
            }catch{return confirm("Could not transfer this draft. Switch anyway?")}
          }}/>
        <div className="mb-5 flex items-center gap-3 text-sm">
          {session?.anonId && <Avatar person={{anonId:session.anonId}}/>}
          <div><strong>{session?.anonId || "Guest draft"}</strong>
          <p className="text-xs text-muted">{previewUntil?"Read-only preview":session?.anonId?"Public after publication · Anonymous ID":"Sign in before publishing"}</p></div>
        </div>
        <details onToggle={e=>setHelp(e.currentTarget.open)} className="post-help mb-4 text-sm"><summary className="cursor-pointer py-2 font-semibold">Writing guidance &amp; privacy</summary>{help&&guide}</details>
        <div className="post-fields">{p.children}</div>
        <div className="mt-6"><PostTermsAccept concise accepted={p.acceptedTerms} onAcceptedChange={p.onAcceptedChange}/></div>
        {p.error && <p role="alert" className="mt-3 text-danger">{p.error}</p>}
        {show && <div tabIndex={-1} ref={panel} className="my-5 scroll-mb-44 break-words rounded-lg border border-line p-4">
          <h3>Preview · {type}</h3>{p.preview}
          {hashtags.length>0&&<p className="my-2 text-sm text-link">{hashtags.map(t=>"#"+t.replace(/^#/,"")).join(" ")}</p>}
          {mediaUrl && <MediaViewer url={mediaUrl} mediaType={detectMediaType(mediaUrl)??"image"} alt="Post attachment" className="max-h-64"/>}
          {p.insights?.filter(i=>i.label!=="Topics").map(item=><p key={item.label} className="mt-1 text-sm">{item.label} · {item.value}</p>)}
          {body && <div className="mt-3 whitespace-pre-wrap"><RichText formatted text={body}/></div>}
        </div>}
        <footer className="post-actions">
          {reason && <p className="w-full text-xs text-muted" role="status">{reason}</p>}
          <button type="button" disabled={p.publishing} onClick={p.onSaveDraft}>Save draft</button>
          <button type="button" disabled={p.publishing||p.data.pending||p.data.uploading} onClick={()=>{if(confirm("Delete this tab’s "+type.toLowerCase()+" draft?"))discard()}}>Delete</button>
          <button type="button" className="ml-auto" aria-expanded={show} disabled={!title&&!body&&!mediaUrl} onClick={()=>{
            setShow(!show); if(!show)requestAnimationFrame(()=>panel.current?.focus())
          }}>{show?"Close preview":"Preview"}</button>
          <button type="submit" disabled={!!reason||p.publishing}>{p.publishing?"Publishing…":p.publishLabel}</button>
        </footer>
      </form>
      <aside className="post-context" aria-label="Composer assistance">{guide}</aside>
    </div>
  </div>
}
