import { strict as assert } from 'node:assert';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import sharp from 'sharp';

const themes = [
  ['transport','Better Bus Stops','bus shelter','The queue spills into the cycle lane when the afternoon buses arrive.','Move the bench back and mark a clear boarding lane','How long do you usually wait in the sun?','Waiting for a bus','Getting a tan instead','consultation'],
  ['environment','Neighbourhood Canopy','park entrance','The path between the playground and the gate has no shade after noon.','Plant native shade trees beside the path','Which paths stay cool in summer?','Shade on the map','Still waiting for the tree','environment'],
  ['education','Libraries After Five','reading room','The doors close before students returning from evening classes can use the reading room.','Trial late library hours on two weekdays','Would you use a weekend reading room?','Book due at six','Library closed at five','education'],
  ['accessibility','Step Free Streets','pedestrian crossing','A high kerb interrupts the route between the crossing and the pharmacy.','Add a flush kerb ramp and tactile paving','Which crossings work well for wheelchair users?','A ramp to nowhere','One last step to go','development'],
  ['health','Water on the Way','drinking fountain','The refill tap is difficult to reach and the nearby drain is blocked.','Repair the fountain and lower one tap','Where would you put the next refill station?','Refill station found','Water sold separately','health'],
  ['public-services','Clean Corners','recycling point','The two sorting bins have identical lids and the labels have faded.','Install colour coded lids and bilingual signs','What makes sorting easier at home?','Two separate bins','One mysterious label','volunteer'],
  ['housing','Safer Shared Spaces','apartment courtyard','The entrance lights switch off before the last shift workers return.','Adjust the timer and replace broken lights','Could motion sensors reduce electricity use here?','Lights out at nine','Night shift starts at ten','community-meeting'],
  ['transport','Cycle to the Station','cycle stand','There is room for bikes but no secure way to lock the frame to a rack.','Install covered bicycle racks near the entrance','Would secure parking change your commute?','Bike parking provided','Bring your own pole','local-assembly'],
  ['environment','Rain Ready Lanes','storm drain','A low section of the road fills with water after a short shower.','Clear the drain and mark a safe walking route','Where does water collect first after rain?','Yesterday a footpath','Today a waterfront','consultation'],
  ['other','Living Heritage Walks','old market arch','The faded sign gives no clear directions to the accessible entrance.','Add a walking map with historic names and accessible routes','What local stories should the next sign include?','Historic shortcut','Now a long detour','heritage'],
];
const places = [
  ['Pune','Maharashtra','Lotus Square'],['Kochi','Kerala','Harbour Lane'],
  ['Jaipur','Rajasthan','Jasmine Road'],['Bengaluru','Karnataka','Lake View Circle'],
  ['Kolkata','West Bengal','Garden Junction'],
];
const comments = [
  'Could we include a before and after photo from the same spot?',
  'I can help count how many people use this route on Saturday.',
  'Please include a version in the local language as well.',
  'Can we check the route with a wheelchair user before finalising it?',
  'A short trial would give us useful feedback before committing funds.',
];
const replies = [
  'Good idea. I will mark a fixed viewpoint on the map.',
  'Thank you. Let’s compare the morning and evening counts.',
  'I will bring a translated draft for review.',
  'Yes, let’s make that the first part of the walk.',
  'Let’s review the results together after two weekends.',
];
const terms = {acceptedTerms:true, termsVersion:'2026-07-21.3'};
const sha = value => createHash('sha256').update(value).digest('hex');
const pad = n => String(n).padStart(10,'0');

// Called only during a fresh local launch, before the web process starts.
export function networkIdentities(db,salt) {
  assert.equal(db.prepare('SELECT count(*) n FROM PhoneIdentity').get().n,3);
  assert.equal(db.prepare('SELECT count(*) n FROM AuthSession').get().n,0);
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='PreviewMigration'").get());
  const users=[];
  for(let i=0;i<50;i++){
    const phone=pad(i<47?100+i:[4,3,0][i-47]);
    const phoneHash=sha(salt+':91'+phone);
    if(i<47)db.prepare('INSERT INTO PhoneIdentity(id,phoneHash,anonId,phoneHint,createdAt) VALUES(?,?,?,?,?)')
      .run(randomUUID(),phoneHash,'jn-demo'+String(i+1).padStart(4,'0'),phone.slice(-2),
        new Date(Date.now()-randomInt(2,360)*86400000).toISOString());
    const {anonId}=db.prepare('SELECT anonId FROM PhoneIdentity WHERE phoneHash=?').get(phoneHash);
    const token=randomBytes(32).toString('hex');
    db.prepare('INSERT INTO AuthSession(id,tokenHash,phoneHash,expiresAt) VALUES(?,?,?,?)')
      .run('fixture-'+i,sha(token),phoneHash,new Date(Date.now()+900000).toISOString());
    users.push({phone,anonId,token});
  }
  // Random links plus one ring ensure nobody is isolated.
  const follow=db.prepare('INSERT INTO AnonFollow(id,followerId,followingId) VALUES(?,?,?)');
  for(const [i,user] of users.entries()){
    const peers=new Set([(i+1)%50]);
    const total=randomInt(4,15);
    while(peers.size<total){
      const j=randomInt(50);
      if(j!==i)peers.add(j);
    }
    for(const j of peers)follow.run(randomUUID(),user.anonId,users[j].anonId);
  }
  return users;
}

async function poster(index,heading,caption,city){
  const palette=['#173b57','#22675a','#804837','#404770','#12596e'];
  const blocks=Array.from({length:12},(_,i)=>{
    const y=275+((i*73+index*19)%85);
    return '<rect x="'+(i*70)+'" y="'+y+'" width="64" height="170"/>';
  }).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="840" height="440">
    <rect width="840" height="440" fill="${palette[index%5]}"/>
    <circle cx="695" cy="252" r="101" fill="#f6c351"/>
    <g fill="#092638">${blocks}</g>
    <g font-family="sans-serif" fill="#fffdf5">
      <text x="42" y="52" font-size="21" letter-spacing="3">JANARK  /  ${city.toUpperCase()}</text>
      <text x="42" y="133" font-size="46" font-weight="bold">${heading}</text>
      <text x="42" y="201" font-size="33">${caption}</text>
      <text x="42" y="409" font-size="17">Fictional community preview</text>
    </g></svg>`;
  const form=new FormData();
  const image=await sharp(Buffer.from(svg)).png().toBuffer();
  form.set('file',new Blob([image],{type:'image/png'}),'community.png');
  return form;
}

export async function seedNetwork(port,marker,child,users){
  assert.match(marker,/^[a-f0-9]{40}$/);
  const origin='http://localhost:'+port;
  let ready=false;
  for(let n=0;n<60 && child.exitCode===null;n++){
    const response=await fetch(origin+'/'+marker+'.txt',{redirect:'error'}).catch(()=>null);
    if(response?.ok && await response.text()===marker){ready=true;break}
    await delay(500);
  }
  assert.ok(ready,'Fresh preview required');
  function api(index){
    return async (path,data,method=data?'POST':'GET')=>{
      assert.equal(child.exitCode,null);
      const multipart=data instanceof FormData;
      const res=await fetch(origin+'/api/'+path,{method,redirect:'error',headers:{
        Origin:origin,'Idempotency-Key':randomUUID(),Cookie:'janark_sid='+users[index].token,
        ...(!multipart&&data?{'Content-Type':'application/json'}:{})
      },body:multipart?data:JSON.stringify(data)});
      const result=await res.json().catch(()=>({}));
      assert.ok(res.ok,path+' '+res.status+' '+(result.code||result.error||''));
      return result;
    };
  }
  async function publish(owner,kind,data,slug){
    const path=kind+'/workspace';
    const {id}=await api(owner)(path,{action:'submit',confirmed:true,data});
    await api(49)(path,{action:'approveDraft',id,version:1,reason:'Approved synthetic fixture',...(slug?{slug}:{})});
    return id;
  }
  async function act(owner,kind,id,action,fields={}){
    const path=kind+'/workspace';
    const {revision}=await api(owner)(path+'/'+id);
    return api(owner)(path,{id,version:revision,action,...fields});
  }
  const groups=[],events=[];
  for(const [i,[category,name,spot,problem,plan,question,,,format]] of themes.entries()){
    const slug='local-'+spot.replaceAll(' ','-');
    const group=await publish(i,'communities',{name,description:problem+' '+plan+'.',category,
      scope:'none',place:'',purpose:'interest',membership:i%3===0?'approval':'open',
      rules:'Stay on topic. Protect private information and label unverified reports.'},slug);
    groups.push(group);
    await act(i,'communities',group,'announcement',{text:question+' Share a local example in your reply.'});
    for(let j=0;j<2;j++){
      const owner=i+10+j*10;
      const day=new Date(Date.now()+(i+2+j*12)*86400000).toISOString().slice(0,10);
      const [city,,venue]=places[(i+j)%5];
      const event=await publish(owner,'events',{title:name+(j?' volunteer day':' open forum')+' in '+city,
        purpose:plan+'. '+question,format:j?'volunteer':format,startsAt:day+(j?'T09:00':'T16:00'),
        endsAt:day+(j?'T10:30':'T17:00'),publicArea:venue+', '+city+' (fictional)',
        guidelines:'Bring suggestions and a notebook.',accessibility:'Step-free meeting area.',
        safety:'Meet in the marked public area. This is a preview event.',claimStatus:'unknown',
        registration:'open',capacity:'30',provenance:'citizen'});
      events.push(event);
      await act(owner,'events',event,'propose',{other:group});
      await act(i,'communities',group,'accept',{other:event});
    }
  }
  console.log('Network: 10 communities and 20 linked events ready');

  const ballots=[],petitions=[],reports=[],notices=[];
  let order=[];
  for(const i of users.keys()){
    if(i%2===0){
      order=[0,1,2,3,4,5,6,7];
      for(let k=7;k>0;k--){
        const j=randomInt(k+1);
        [order[k],order[j]]=[order[j],order[k]];
      }
    }
    const t=i%10;
    const [category,name,spot,problem,plan,question,top,bottom]=themes[t];
    const [city,state,venue]=places[Math.floor(i/10)];
    const call=api(i);
    const tag=spot.replaceAll(' ','');
    const base={...terms,hashtags:[tag,category.replaceAll('-','')],city,state,country:'India',locationLevel:'city'};
    const title=name+' at '+venue;
    const body=problem+' '+venue+', '+city+'. Fictional preview.';
    for(const kind of order.slice(i%2*4,i%2*4+4)){
      if(kind===0) await call('issues',{...terms,title,summary:body,category:'governance'});
      if(kind===1){
        const {report}=await call('reports',{...base,requestId:randomUUID(),title:venue+' — '+spot,body,type:'problem'});
        reports.push({i,...report});
      }
      if(kind===2){
        const {demand}=await call('demands',{...base,title:plan+' at '+venue,body,ask:plan,target:'Municipal Commissioner'});
        petitions.push({i,...demand});
      }
      if(kind===3){
        const {proposal}=await call('proposals',{...base,title:venue+': '+plan+'?',description:body,voteType:'preference',options:['Yes','No','Abstain']});
        ballots.push({i,...proposal});
      }
      if(kind===4){
        const {notice}=await call('notices',{...terms,title:'Walkthrough at '+venue+' — '+spot,description:body+' '+plan+'.'});
        notices.push({i,...notice});
      }
      if(kind===5) await call('discussions',{...base,title:venue+': '+question,body});
      if(kind>=6){
        const meme=kind===7;
        const {url}=await call('upload',await poster(i+kind,meme?top:name,meme?bottom:venue,city));
        if(meme) await call('memes',{...terms,title:top+' · '+venue,caption:bottom+' #'+tag,imageUrl:url,tags:[tag]});
        else await call('shares',{...base,mediaUrl:url,caption:venue+' — '+plan+'. #'+tag});
      }
    }
    if(i%10===9)console.log('Network: posts for',i+1,'profiles');
  }
  for(const [i,user] of users.entries()){
    const call=api(i);
    for(const offset of [1,randomInt(2,10)]){
      const g=(i+offset)%10;
      const path='communities/'+groups[g];
      await call(path+'/join',{confirmed:true,ruleVersion:1});
      if(g%3===0){
        const {items}=await api(g)(path+'/manage/requests');
        const pending=items.find(r=>r.anonId===user.anonId);
        await api(g)(path+'/requests/'+pending.requestId+'/decision',{decision:'approve'});
      }
      await call(path+'/follow',{confirmed:true},'PUT');
    }
    await call('events/'+events[(i*3+3)%20]+'/registration',{confirmed:true,version:1},'PUT');
    const pick=list=>{
      const candidates=list.filter(row=>row.i!==i);
      return candidates[randomInt(candidates.length)];
    };
    const vote=pick(ballots),petition=pick(petitions);
    await call('votes/'+vote.id,{choice:['Yes','No','Abstain'][randomInt(3)],requestId:randomUUID(),definitionId:vote.ballot.definitionId});
    await call('demands/'+petition.id,{versionId:petition.versionId,fullName:'Preview Citizen',postalCode:'560001',phone:user.phone,website:''});
    await call('reports/'+pick(reports).id,{reaction:'endorse',website:''});
    await call('notices/'+pick(notices).id,{website:''});
    const target={targetType:'demand',targetId:petition.id};
    await call('engage',{...target,choice:'upvote'});
    const result=await call('comments',{...terms,...target,body:comments[i%5]+' #'+themes[i%10][0]});
    const parentId=result.comment?.id??result.comments?.[0]?.id;
    assert.ok(parentId);
    await api(petition.i)('comments',{...terms,...target,parentId,body:replies[i%5]+' @'+user.anonId});
    if(i%2===0){
      const {thread}=await call('communication',{op:'send',peer:users[i+1].anonId,text:themes[i%10][5],retry:randomUUID()});
      if(i%4===0)await api(i+1)('communication',{op:'accept',thread});
    }
    if(i%10===9)console.log('Network: interactions for',i+1,'profiles');
  }
  console.log('Network: ready');
}
