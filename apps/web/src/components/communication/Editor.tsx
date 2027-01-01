"use client";
import {PostText} from "./PostText";
import Link from "next/link";
import {useImperativeHandle,useState,useRef,useId,useEffect,Fragment,type ComponentProps} from "react";
import {active,tokens} from "@/lib/communication/tokens.mjs";
import {portalHref} from "@/lib/paths";
import {useHydratedSession} from "../AuthModal";

export const preview=process.env.NEXT_PUBLIC_JANARK_TRIAL_MODULES==="1" || process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_JANARK_COMMUNICATION_PREVIEW==="1";
export async function request(data:Record<string,unknown>,signal?:AbortSignal){
  const r=await fetch("/api/communication",{method:"POST",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify(data),signal});
  const json=await r.json();
  if(!r.ok)throw Error(String(json.code||"unavailable").toLowerCase().replaceAll("_"," "));
  return json;
}
type Hit={kind:string;id:string;label:string;insert:string;href:string;start:number;raw:string};
export function Inline({text,links,formatted}:{text:string;links:Hit[];formatted?:boolean}){
  const list=tokens(text);
  const last=list.at(-1);
  const parts=list.map((t,i)=>{
    const previous=list[i-1];
    const prefix=text.slice(previous?previous.start+previous.raw.length:0,t.start);
    const hit=links.find(l=>l.start===t.start&&l.raw===t.raw);
    return <Fragment key={t.start}>{formatted?<PostText text={prefix}/>:prefix}{hit?
      <Link href={portalHref(hit.href)} className="font-semibold text-link underline decoration-current/40 underline-offset-2">
        {hit.kind==="community"?"@":hit.kind==="user"||hit.kind==="tag"?"":hit.kind+" · "}{hit.label}
      </Link>:t.kind==="handle"||t.kind==="tag"?t.raw:"[Reference unavailable]"}</Fragment>
  });
  const tail=text.slice(last?last.start+last.raw.length:0);
  return <>{parts}{formatted?<PostText text={tail}/>:tail}</>
}
export function PetitionText({text}:{text:string}){
  const [original,setOriginal]=useState(true);
  return <>
    {original?<span className="whitespace-pre-wrap">{text}</span>:<RichText formatted text={text}/>}
    <button className="block py-2 text-sm text-link underline" type="button" onClick={()=>setOriginal(!original)}>
      {original?"View formatted text":"View original wording"}
    </button>
  </>;
}
export function RichText({text,formatted=false}:{text:string;formatted?:boolean}){
  const {session}=useHydratedSession();
  const [result,setResult]=useState<{key:string;links:Hit[];previews:boolean}>();
  const key=JSON.stringify([session?.anonId,text]);
  useEffect(()=>{
    if(!preview||!tokens(text).length)return;
    const c=new AbortController();
    // Preserve UTF-16 offsets without transmitting surrounding draft text.
    let masked="";
    for(const token of tokens(text))masked=masked.padEnd(token.start)+token.raw;
    const load=()=>request({op:"resolve",text:masked},c.signal).then(d=>setResult({key,links:d.links,previews:d.previews})).catch(()=>{if(!c.signal.aborted)setResult(undefined)});
    void load();
    window.addEventListener("focus",load);
    return ()=>{c.abort();window.removeEventListener("focus",load)};
  },[key,text]);
  if(!preview||result?.key!==key)return formatted?<PostText text={text}/>:<>{text}</>;
  return <><Inline formatted={formatted} text={text} links={result.links}/>
    {result.previews&&result.links.filter(h=>!["user","tag","community"].includes(h.kind)).slice(0,1).map(h=>
      <Link key={h.id} href={portalHref(h.href)} className="my-2 block rounded-lg border border-line bg-cream p-3 text-sm hover:border-navy">
        <span className="block text-xs uppercase text-muted">{h.kind} · Referenced record</span><strong>{h.label} →</strong>
      </Link>)}</>;
}
export function Backlinks({kind,id}:{kind:string;id:string}){
  const {session}=useHydratedSession();
  const key=JSON.stringify([kind,id,session?.anonId]);
  const [data,setData]=useState<{key:string;items:Hit[]}>();
  useEffect(()=>{
    if(!preview)return;
    const c=new AbortController();
    request({op:"backlinks",kind,id},c.signal).then(d=>setData({key,items:d.items})).catch(()=>{});
    return ()=>c.abort();
  },[key,kind,id]);
  if(data?.key!==key||!data.items.length)return null;
  return <section className="my-5 grid gap-2 border-t border-line pt-4"><h2 className="text-lg font-semibold">Referenced in</h2>
    {data.items.map((r,i)=><Link className="rounded-xl border border-line p-3 text-sm hover:bg-navy/5" key={i} href={portalHref(r.href)}>{r.kind} · {r.label} →</Link>)}
  </section>
}
export function Editor({composer,...props}:ComponentProps<"textarea">&{composer?:boolean}){
  const {session}=useHydratedSession();
  const id=useId();
  const [query,setQuery]=useState<ReturnType<typeof active>>(null);
  const [hits,setHits]=useState<Hit[]>([]);
  const [index,setIndex]=useState(0);
  const [hint,setHint]=useState("");
  const field=useRef<HTMLTextAreaElement|null>(null);
  useImperativeHandle(props.ref,()=>field.current!);
  const composing=useRef(false);
  const account=session?.anonId;
  useEffect(()=>{
    if(!query||!account||!preview)return;
    const c=new AbortController();
    if(!query.q&&!query.type)return;
    const timer=setTimeout(()=>{
      request({op:"search",...query},c.signal).then(r=>{
        if(c.signal.aborted)return;
        setHits(r.items);setHint(r.items.length?"":"No matches");
      }).catch(e=>{if(!c.signal.aborted)setHint(e.message)});
    },240);
    return ()=>{clearTimeout(timer);c.abort()};
  },[query,account]);
  if(!composer&&(!preview||!account))return <textarea {...props} ref={field}/>;
  function detect(el:HTMLTextAreaElement){
    if(!preview||!account||composing.current)return;
    const q=el.selectionStart===el.selectionEnd?active(el.value,el.selectionStart):null;
    if(JSON.stringify(q)===JSON.stringify(query))return;
    setHits([]);setIndex(0);
    setHint(q&&!q.q&&!q.type?"Start typing a name, topic or title":"Searching…");
    setQuery(q);
  }
  function choose(hit:Hit){
    const el=field.current;
    if(!el||!query||JSON.stringify(active(el.value,el.selectionEnd))!==JSON.stringify(query))return;
    const replacement=hit.insert+" ";
    if(el.maxLength>0&&el.value.length+replacement.length-query.end+query.start>el.maxLength){setHint("Not enough space");return}
    el.focus();el.setSelectionRange(query.start,query.end);
    if(!document.execCommand?.("insertText",false,replacement)){
      el.setRangeText(replacement,query.start,query.end,"end");
      el.dispatchEvent(new Event("input",{bubbles:true}));
    }
    setQuery(null);
  }
  const selected=typeof props.value==="string"?props.value:"";
  return <div className="relative min-w-0 flex-1">
    {composer && <div className="mb-1 flex flex-wrap gap-1" role="group" aria-label="Text formatting">
      {[
        ["Bold","**","**"],["Italic","_","_"],["List","• "],["Numbered","1. "],["Quote","> "],["Link","[","](https://)"],["Paragraph","\n\n"],
        ...(preview&&account?[["Mention","@"],["Reference","./"],["Topic","#"]]:[]),
        ["Undo","undo"],["Redo","redo"]
      ].map(([label,start,end])=><button key={label} type="button"
        className="min-h-10 rounded-md bg-slate-50 px-2 text-sm font-medium text-navy hover:bg-slate-200"
        onMouseDown={e=>e.preventDefault()} onClick={()=>{
          const el=field.current;if(!el)return;
          el.focus();
          if(start==="undo"||start==="redo"){document.execCommand(start);return}
          const a=el.selectionStart,b=el.selectionEnd;
          const selection=el.value.slice(a,b);
          const insert=label==="List"||label==="Numbered"||label==="Quote"
            ?selection.split("\n").map((line,i)=>(label==="Numbered"?(i+1)+". ":start)+line).join("\n")
            :start+selection+(end||"");
          if(!document.execCommand?.("insertText",false,insert)){
            el.setRangeText(insert,a,b,"end");el.dispatchEvent(new Event("input",{bubbles:true}));
          }
          if(end)el.setSelectionRange(a+start.length,b+start.length);
          detect(el);
        }}>{label}</button>)}
      <small className="w-full text-muted">Preview formatting before publishing. Links require https://.{preview&&account?" Use @ for people, ./ for civic posts and # for topics.":""}</small>
    </div>}
    <textarea {...props} ref={field}
      aria-autocomplete="list" aria-controls={query?id:undefined} aria-activedescendant={query&&hits[index]?id+index:undefined}
      onCompositionStart={()=>{composing.current=true;setQuery(null)}}
      onCompositionEnd={e=>{composing.current=false;detect(e.currentTarget)}}
      onSelect={e=>{props.onSelect?.(e);detect(e.currentTarget)}}
      onChange={e=>{props.onChange?.(e);detect(e.currentTarget)}}
      onBlur={e=>{props.onBlur?.(e);setQuery(null)}}
      onKeyDown={e=>{
        if(query&&!e.nativeEvent.isComposing){
          if(e.key==="Escape"){e.preventDefault();e.stopPropagation();setQuery(null);return}
          if(hits.length&&["ArrowDown","ArrowUp"].includes(e.key)){
            e.preventDefault();const i=(index+(e.key==="ArrowDown"?1:-1)+hits.length)%hits.length;
            setIndex(i);document.getElementById(id+i)?.scrollIntoView({block:"nearest"});return
          }
          if(hits[index]&&["Enter","Tab"].includes(e.key)&&!e.shiftKey){e.preventDefault();choose(hits[index]);return}
        }
        props.onKeyDown?.(e)
      }}/>
    {preview&&account&&!query&&tokens(selected).some(t=>t.kind!=="tag")&&<details className="my-1 text-sm">
      <summary className="cursor-pointer py-1 font-semibold">Preview references</summary>
      <div className="whitespace-pre-wrap rounded-lg bg-cream p-3 [overflow-wrap:anywhere]"><RichText text={selected}/></div>
    </details>}
    {query&&<div id={id} role="listbox" aria-label="Writing suggestions" className="relative z-10 my-1 max-h-52 overflow-auto rounded-xl border border-line bg-background p-1 text-sm text-navy shadow-md">
      {hint&&<p className="p-2" role="status">{hint}</p>}
      {hits.map((h,i)=><button key={h.insert} id={id+i} role="option" type="button" tabIndex={-1} aria-selected={index===i}
        onMouseDown={e=>e.preventDefault()} onClick={()=>choose(h)}
        className="block min-h-11 w-full rounded-lg px-3 py-2 text-left hover:bg-navy/5 aria-selected:bg-amber/20"><span className="mr-2 text-xs uppercase text-muted">{h.kind}</span>{h.label}</button>)}
    </div>}
  </div>
}
