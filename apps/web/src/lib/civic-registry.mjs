// Only explicitly reviewed records are publishable. Never fetch supplied URLs.
function canonical(raw){
  try {
    const url=new URL(raw);
    if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
    url.hash='';
    for(const key of [...url.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(key))url.searchParams.delete(key);
    url.searchParams.sort();
    return url.href;
  } catch {return null}
}
export function directory({sources,stories,institutions},now=Date.now()){
  const current=date=>Date.parse(date)<=now && now-Date.parse(date)<180*86400000;
  const seen=new Set();
  const items=[];
  // The latest review supersedes earlier versions, including withdrawals.
  for(const row of [...stories].sort((a,b)=>Date.parse(b.reviewed)-Date.parse(a.reviewed))){
    const url=canonical(row.url);
    if(!url||seen.has(url))continue;
    seen.add(url);
    const source=sources.find(s=>s.id===row.sourceId);
    if(source?.status!=='approved'||!source.publisher||!source.permission||source.origin!==new URL(url).origin||
       row.status!=='approved'||!current(row.reviewed)||!current(source.reviewed)||
       !(Date.parse(row.published)<=Date.parse(row.retrieved)&&Date.parse(row.retrieved)<=now)||
       !row.title||!row.summary||!row.category||!row.region||!row.kind)continue;
    const {title,summary,category,region,kind,published}=row;
    items.push({title,summary,category,region,kind,published,url,publisher:source.publisher,
      corrections:(row.corrections||[]).map(({date,note})=>({date,note}))});
  }
  const authorities=institutions.filter(i=>i.status==='verified'&&current(i.reviewed)&&canonical(i.url))
    .map(({id,name,type,jurisdiction,aliases,service,overview,steps,channel,url,reviewed})=>
      ({id,name,type,jurisdiction,aliases,service,overview,steps,channel,url,reviewed}));
  return {stories:items.sort((a,b)=>Date.parse(b.published)-Date.parse(a.published)),authorities};
}
