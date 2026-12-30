import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {request} from 'playwright';

const topics = [
  ['transport','Bus stop access','Which stops need a sheltered waiting area?', 'Map missing shelters and safe crossings along the market route.'],
  ['environment','Neighbourhood trees','Where should we plant shade trees?', 'Compare shaded walking routes and identify spaces for native trees.'],
  ['education','Open libraries','Would weekend library hours help students?', 'Collect suggestions for weekend study hours and accessible reading rooms.'],
];

export async function seedPreview(port,marker,child) {
  assert.ok(Number.isInteger(port) && /^[a-f0-9]{40}$/.test(marker));
  const origin='http://localhost:'+port;
  const clients=[];
  async function client() {
    const c=await request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin}});
    clients.push(c);
    return async (path,data,method=data?'POST':'GET')=>{
      assert.equal(child.exitCode,null);
      const res=await c.fetch('/api/'+path,{method,data,maxRedirects:0,headers:{'Idempotency-Key':randomUUID()}});
      const body=await res.json();
      assert.ok(res.ok(),path+' '+res.status()+' '+(body.code||body.error||''));
      return body;
    };
  }
  async function login(phone) {
    const api=await client();
    const {devCode}=await api('auth/phone/request',{phone});
    assert.ok(devCode);
    const {session}=await api('auth/phone/verify',{phone,code:devCode});
    assert.ok(session.anonId);
    return {api,anonId:session.anonId};
  }
  try {
    // Only write to this launcher's fresh snapshot, even if the port is occupied.
    let ready=false;
    for(let n=0;n<60 && child.exitCode===null;n++){
      const res=await fetch(origin+'/'+marker+'.txt',{redirect:'error',signal:AbortSignal.timeout(2000)}).catch(()=>null);
      if(res?.ok && await res.text()===marker){ready=true;break}
      await delay(500);
    }
    assert.ok(ready,'Could not verify fresh preview');
    const {api:review}=await login('0000000000');
    const guest=await client();
    const authors=[];
    for(const phone of ['0000000001','0000000002','0000000004']) authors.push(await login(phone));
    assert.equal(new Set(authors.map(a=>a.anonId)).size,topics.length);
    const terms={acceptedTerms:true,termsVersion:'2026-07-21.3'};
    for(const [i,[category,name,title,description]] of topics.entries()){
      const {api,anonId}=authors[i];
      const member=authors[(i+1)%authors.length];
      const slug='preview-'+category;
      async function publish(kind,data) {
        const path=kind+'/workspace';
        const {id}=await api(path,{action:'save',data});
        await api(path,{action:'submit',id,version:1,confirmed:true,data});
        await review(path,{action:'approveDraft',id,version:2,reason:'Local test fixture',...(kind==='communities'?{slug}:{})});
        return id;
      }
      async function act(kind,id,action,fields) {
        const path=kind+'/workspace';
        const {revision}=await api(path+'/'+id);
        await api(path,{id,version:revision,action,...fields});
      }
      const scope=['ward','city','none'][i];
      const group=await publish('communities',{name,description,category,scope,place:i===2?'':'test-'+scope,
        membership:i===1?'approval':'open',purpose:i===2?'interest':'geographic',rules:'Stay on topic and avoid sharing personal information.'});
      const day=new Date(Date.now()+(7+i*3)*86400000).toISOString().slice(0,10);
      const eventTitle=['Bus stop accessibility walk','Tree mapping volunteer day','Open libraries reading circle'][i];
      const event=await publish('events',{title:eventTitle,purpose:description,format:['consultation','volunteer','education'][i],
        startsAt:day+'T10:00',endsAt:day+'T11:30',publicArea:['Test Ward market gate','Test City park entrance','Test City public library'][i],
        guidelines:'Bring suggestions for the group.',accessibility:'Step-free entrance',safety:'Keep entrances clear.',
        claimStatus:'unknown',registration:'open',capacity:'20',provenance:i===2?'verified-organisation':'citizen'});
      await act('events',event,'propose',{other:group});
      await act('communities',group,'accept',{other:event});
      await member.api('communities/'+group+'/join',{confirmed:true,ruleVersion:1});
      if(i===1){
        const {items}=await api('communities/'+group+'/manage/requests',undefined,'GET');
        const pending=items.find(r=>r.anonId===member.anonId);
        assert.ok(pending);
        await api('communities/'+group+'/requests/'+pending.requestId+'/decision',{decision:'approve'});
      }
      await member.api('events/'+event+'/registration',{confirmed:true,version:1},'PUT');
      const {notice}=await api('notices',{title:eventTitle+' agenda',description,...terms});
      await act('communities',group,'record',{url:notice.publicId});
      const {discussion}=await api('discussions',{title,body:description,hashtags:[category],...terms});
      assert.equal(discussion.authorAnonId,anonId);
      assert.ok(discussion.publicId);
      const view=await guest('communities/workspace/'+group);
      assert.ok(view.links.some(l=>l.publicId===event));
      assert.ok(view.entries.some(x=>x.url==='/notice/'+notice.id));
      assert.ok((await member.api('events/workspace/'+event)).registration);
      await guest('profiles/'+anonId);
      console.log('Verified',anonId,slug,event,discussion.publicId);
    }
    console.log('Preview fixtures ready');
  } finally {
    await Promise.all(clients.map(c=>c.dispose()));
  }
}
