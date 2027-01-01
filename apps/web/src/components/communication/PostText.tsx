import { Fragment } from "react";

// Parse only toolbar syntax. Keep destinations visible and never accept HTML.
function inline(line: string) {
  return line.split(/(\*\*[^*\n]{1,1500}\*\*|(?<!\w)_[^_\n]{1,1500}_(?!\w)|\[[^\]\n]{1,200}\]\(https:\/\/[^\s()]{1,1500}\))/gu).map((part,i)=>{
    if(i%2===0)return part;
    if(part.startsWith("**"))return <strong key={i}>{part.slice(2,-2)}</strong>;
    if(part.startsWith("_"))return <em key={i}>{part.slice(1,-1)}</em>;
    const split=part.indexOf("](");
    const url=part.slice(split+2,-1);
    try {
      const dest=new URL(url);
      if(dest.protocol!=="https:"||dest.username||dest.password)return part;
      return <a key={i} href={dest.href} rel="ugc noopener noreferrer" target="_blank" className="break-all text-link underline">{part.slice(1,split)} ({dest.hostname})</a>;
    } catch { return part }
  });
}

export function PostText({text}:{text:string}){
  return <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{text.split("\n").map((line,i)=>
    <Fragment key={i}>{i>0?"\n":null}{line.startsWith("> ")
      ? <span className="border-l-2 border-amber pl-2 italic">{inline(line.slice(2))}</span>
      : inline(line)}</Fragment>
  )}</span>;
}
