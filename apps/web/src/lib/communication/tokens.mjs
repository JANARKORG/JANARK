const types=['issue','report','petition','vote','discussion','notice','event','institution','resource','share','meme'];
export const kinds=Object.fromEntries(types.flatMap(t=>[[t,t],[t+'s',t]]));
const boundary=/(?:^|[\s([{“])(@|#|\.\/)([\p{L}\p{M}\p{N}_\-/]*(?: [\p{L}\p{M}\p{N}_-]+){0,5})$/u;
function literal(text){
  if(text.split('```').length%2===0)return true;
  return text.slice(text.lastIndexOf('\n')+1).split('`').length%2===0;
}
export function active(text,end){
  const before=text.slice(0,end);
  const match=before.match(boundary);
  if(!match||literal(before))return null;
  const [,trigger,input]=match;
  if(input.length>80)return null;
  let q=input,type='';
  if(trigger==='./'&&input.includes('/')){
    const parts=input.split('/');
    if(parts.length!==2||!Object.hasOwn(kinds,parts[0]))return null;
    type=kinds[parts[0]];q=parts[1];
  }
  if(trigger==='#'&&q.includes(' '))return null;
  if(!/^[\p{L}\p{M}\p{N} _-]*$/u.test(q))return null;
  return {trigger,type,q,start:end-trigger.length-input.length,end};
}
export function tokens(text){
  const found=[];
  const pattern=/(?:^|[\s([{“])(@[\w-]+|#[\p{L}\p{N}\p{M}_-]+|\[([a-z]+):([\w-]+)\])(?=$|[\s.,!?;:)}\]”।])/gu;
  for(const m of text.matchAll(pattern)){
    const raw=m[1],start=m.index+m[0].length-raw.length;
    if(raw.length>128||literal(text.slice(0,start)))continue;
    if(m[2]&&!Object.hasOwn(kinds,m[2]))continue;
    found.push({start,raw,kind:m[2]?kinds[m[2]]:raw[0]==='#'?'tag':'handle',id:(m[3]||raw.slice(1)).normalize('NFC').toLowerCase()});
    if(found.length>40)break;
  }
  return found;
}
