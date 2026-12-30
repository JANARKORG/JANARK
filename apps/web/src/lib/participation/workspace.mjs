import { randomUUID,createHash } from 'node:crypto';
import { capabilities } from './access.mjs';
import { resolveAccount } from './participation.mjs';
import { check,clean,link,draftAction } from './workflow.mjs';

const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const active="julianday(c.approvedAt)<=julianday('now') AND c.state='active' AND julianday(c.coverageUntil)>julianday('now') AND c.visibility='public'";
const visible="e.enforcement='visible' AND r.review='approved' AND EXISTS (SELECT 1 FROM PhoneIdentity a WHERE a.id=e.organiserId AND (a.anonId=r.organiserLabel OR r.provenance='verified-organisation'))";
const eventFrom=' FROM CivicEvent e JOIN EventRevision r ON r.eventId=e.id AND r.version=e.approvedVersion ';
const groupFrom=' FROM Community c JOIN CommunitySlug s ON s.communityId=c.id AND s.current=1 ';
const eventFields='e.publicId,r.title,r.startsAt,r.endsAt,r.format,e.schedule';
const groupFields='c.publicId,s.slug,c.name,c.category';
function scopeOf(tx,id){
  const {group,get,actor}=tx;
  const row=group?get('SELECT c.*'+groupFrom+'WHERE c.publicId=? AND '+active,id):
    get('SELECT e.*,r.startsAt,r.endsAt,r.capacity,r.registration'+eventFrom+'WHERE e.publicId=? AND '+visible,id);
  check(row,'NOT_FOUND',404);
  const role=group&&get('SELECT owner,moderator FROM CommunityMembership WHERE communityId=? AND accountId=?',row.id,actor);
  return {row,owner:group?!!role?.owner:row.organiserId===actor,mod:!!role?.moderator,member:!!role};
}
function read(tx,id,preview=false){
  const {get,all,actor,reviewer,kind,group,grants}=tx;
  if(!id){
    const drafts=actor?all(`SELECT id,state,version,data,reason,actor=? AS own FROM ParticipationDraft
      WHERE kind=? AND (actor=? OR (? AND state='pending')) ORDER BY updatedAt DESC LIMIT 100`,actor,kind,actor,+reviewer)
      .map(d=>({...d,data:JSON.parse(d.data)})):[];
    const cases=actor?all(`SELECT x.id,x.scope,x.state,x.reason,x.applicant=? AS own,
      x.reviewer=? AS reviewed,f.reason AS category,f.detail AS complaint FROM ParticipationCase x JOIN ContentFlag f ON f.id=x.flagId
      WHERE f.targetType=? AND (x.applicant=? OR ?) ORDER BY x.rowid DESC LIMIT 50`,actor,actor,kind,actor,+reviewer):[];
    const managed=!actor?[]:group?all('SELECT '+groupFields+groupFrom+
      ' JOIN CommunityMembership m ON m.communityId=c.id WHERE m.accountId=? AND (m.owner=1 OR m.moderator=1) AND '+active,actor):
      all('SELECT '+eventFields+eventFrom+'WHERE e.organiserId=? AND '+visible,actor);
    const preferences=!group&&actor?all('SELECT '+eventFields+',p.kind'+eventFrom+' JOIN EventPreference p ON p.eventId=e.id WHERE p.accountId=? AND '+visible,actor):[];
    return {reviewer,drafts,cases,managed,preferences,places:group?all("SELECT id,name,level FROM CivicPlace ORDER BY name"):[]};
  }
  const {row,owner,mod,member}=scopeOf(tx,id);
  const out={privatePreferences:!!grants.events.privatePreferences,owner,mod,member,revision:row.revision,reviewer,bridge:grants.bridge};
  if(group){
    out.transfer=!!get('SELECT 1 FROM CommunityTransfer WHERE communityId=? AND toAccount=? AND expiresAt>CURRENT_TIMESTAMP',row.id,actor);
    out.rules=get('SELECT version,body FROM CommunityRule WHERE communityId=? ORDER BY version DESC LIMIT 1',row.id);
    out.following=!!get('SELECT 1 FROM CommunityFollow WHERE communityId=? AND accountId=?',row.id,actor);
    out.request=get('SELECT id,state,reason FROM CommunityJoinRequest WHERE communityId=? AND accountId=? ORDER BY rowid DESC LIMIT 1',row.id,actor);
    out.places=all('SELECT name,level FROM CivicPlace JOIN CommunityLocation ON placeId=id WHERE communityId=?',row.id);
    if(grants.bridge)out.links=all('SELECT '+eventFields+',b.state'+eventFrom+
      " JOIN EventCommunity b ON e.id=b.eventId WHERE b.communityId=? AND (b.state='approved' OR (b.state='pending' AND ?)) AND "+visible+' ORDER BY r.startsAt',row.id,+owner);
  }else{
    out.info=get(`SELECT r.demands,r.authorities,r.publicArea,r.guidelines,r.safety,r.accessibility,r.version,
      e.advisory,e.externalSource,e.claimStatus,e.approvalRequired,
      (r.registration AND NOT e.sensitive AND e.schedule='scheduled' AND julianday(r.startsAt)>julianday('now')) AS canRegister`+eventFrom+'WHERE e.id=?',row.id);
    out.registration=get('SELECT confirmedVersion FROM EventRegistration WHERE eventId=? AND accountId=? AND (holdUntil IS NULL OR holdUntil>CURRENT_TIMESTAMP)',row.id,actor);
    out.pending=!!get('SELECT 1 FROM RegistrationDecision WHERE eventId=? AND accountId=?',row.id,actor);
    out.preferences=all('SELECT kind FROM EventPreference WHERE eventId=? AND accountId=?',row.id,actor).map(x=>x.kind);
    if(owner&&grants.events.registration){
      out.queue=out.info.canRegister&&row.approvalRequired
        ? all('SELECT id FROM RegistrationDecision WHERE eventId=? AND version=? ORDER BY id',row.id,row.approvedVersion)
        : [];
    }
    if(grants.bridge)out.links=all('SELECT '+groupFields+',b.state'+groupFrom+
      " JOIN EventCommunity b ON b.communityId=c.id WHERE b.eventId=? AND (b.state='approved' OR (b.state='pending' AND ?)) AND "+active,row.id,+owner);
  }
  if(preview){
    const links=out.links?.filter(l=>l.state==='approved')??[];
    if(group)return {links,member,places:out.places,following:out.following,
      request:out.request?.state==='pending'?{state:'pending'}:null,rules:{version:out.rules?.version}};
    const {publicArea,canRegister,approvalRequired}=out.info;
    return {links,info:{publicArea,canRegister,approvalRequired},revision:out.revision,
      registered:Boolean(out.registration),pending:out.pending,preferences:out.preferences,privatePreferences:out.privatePreferences};
  }
  out.entries=all("SELECT id,kind,body,url,createdAt FROM ParticipationEntry WHERE scope=? AND state='visible' ORDER BY rowid DESC LIMIT 100",id)
    .filter(x=>x.kind==='resource'?grants.communities.resources:x.kind==='record'?(group?grants.communities.associations:grants.events.records):true);
  if(owner||mod||reviewer)out.history=all("SELECT action,createdAt FROM ParticipationHistory WHERE scope=? ORDER BY id DESC LIMIT 50",id);
  return out;
}

function execute(tx,b){
  const {get,run,group,actor,kind,grants,reviewer}=tx;
  const {id,action}=b;
  if(['save','submit','approveDraft','rejectDraft','changes'].includes(action)) return draftAction(tx,b);
  if(['appeal','dismiss','restrict','restore'].includes(action)){
    const c=get('SELECT x.* FROM ParticipationCase x JOIN ContentFlag f ON f.id=x.flagId WHERE x.id=? AND f.targetType=?',b.caseId,kind);
    check(c&&c.scope===id);
    if(action==='appeal') {
      check(c.applicant===actor&&c.state==='dismiss');
    } else {
      check(reviewer&&c.applicant!==actor&&c.reviewer!==actor);
      check(group?grants.communities.moderation:grants.events.review);
      check(action==='restore'?c.state==='restrict':['open','appeal'].includes(c.state),'CASE_CHANGED',409);
      const conflict=group?get('SELECT 1 FROM CommunityMembership m JOIN Community c ON c.id=m.communityId WHERE c.publicId=? AND m.accountId=? AND (owner OR moderator)',id,actor):
        get('SELECT 1 FROM CivicEvent WHERE publicId=? AND organiserId=?',id,actor);
      check(!conflict);
      if(action==='restore')check(!get("SELECT 1 FROM ParticipationCase WHERE scope=? AND state='restrict' AND id<>?",id,b.caseId),'OTHER_HOLDS',409);
      if(action!=='dismiss') {
        if(group)run('UPDATE Community SET state=?,revision=revision+1 WHERE publicId=? AND state<>?',action==='restrict'?'suspended':'active',id,'archived');
        else run('UPDATE CivicEvent SET enforcement=?,revision=revision+1 WHERE publicId=?',action==='restrict'?'suspended':'visible',id);
      }
    }
    run('UPDATE ParticipationCase SET state=?,reviewer=?,reason=? WHERE id=?',action,action==='appeal'?c.reviewer:actor,clean(b.reason),c.id);
    return {id,state:action};
  }
  if(action==='removePreference'){
    check(!group&&grants.exits&&['saved','interested'].includes(b.text));
    run('DELETE FROM EventPreference WHERE accountId=? AND kind=? AND eventId=(SELECT id FROM CivicEvent WHERE publicId=?)',actor,b.text,id);
    return {id,state:'removed'};
  }
  const {row,owner,mod,member}=scopeOf(tx,id);
  check(row.revision===b.version,'STALE_REVISION',409);
  const target=row.id;
  if(action==='report'){
    check(!owner&&!mod&&tx.grants[kind].browse);
    const flag=randomUUID();
    run('INSERT INTO ContentFlag(id,targetType,targetId,reason,detail,reporterKey) VALUES(?,?,?,?,?,?)',flag,kind,id,'other',clean(b.reason),actor);
    run("INSERT INTO ParticipationCase(id,scope,flagId,applicant,state) VALUES(?,?,?,?,'open')",randomUUID(),id,flag,actor);
    return {id,state:'reported'};
  }
  if(['propose','accept','unlink'].includes(action)){
    check(grants.bridge&&owner&&(group?grants.communities.management:grants.events.updates));
    const c=group?target:get('SELECT c.id'+groupFrom+'WHERE (s.slug=? OR c.publicId=?) AND '+active,b.other,b.other)?.id;
    const e=group?get('SELECT e.id'+eventFrom+'WHERE e.publicId=? AND '+visible,b.other)?.id:target;
    check(c&&e,'NOT_FOUND',404);
    if(action==='propose'){
      check(!group);
      check(run("INSERT INTO EventCommunity VALUES(?,?,'pending') ON CONFLICT DO UPDATE SET state='pending' WHERE state='removed'",e,c).changes,'ALREADY_LINKED',409);
    }else{
      check(group||action==='unlink');
      check(run("UPDATE EventCommunity SET state=? WHERE eventId=? AND communityId=? AND state IN ('pending',?)",
        action==='accept'?'approved':'removed',e,c,action==='accept'?'pending':'approved').changes,'LINK_CHANGED',409);
    }
    run('UPDATE Community SET revision=revision+1 WHERE id=?',c);
    run('UPDATE CivicEvent SET revision=revision+1 WHERE id=?',e);
    return {id,state:action};
  }
  if(['announcement','resource','record','summary','hide'].includes(action)){
    check(group?(grants.communities.management&&(owner||mod||member&&action==='record')):owner&&grants.events.updates);
    if(action==='hide'){
      check(run("UPDATE ParticipationEntry SET state='hidden' WHERE scope=? AND id=? AND state='visible'",id,b.entryId).changes,'NOT_FOUND',404);
    }else{
      if(action==='record')check(group?grants.communities.posting:grants.events.records);
      if(action==='resource')check(group&&owner&&grants.communities.resources);
      if(action==='announcement'&&group)check(grants.communities.announcements);
      if(action==='summary')check(!group&&grants.events.outcomes&&row.schedule==='completed');
      run('INSERT INTO ParticipationEntry(id,scope,kind,author,body,url) VALUES(?,?,?,?,?,?)',randomUUID(),id,action,actor,
        action==='record'?'':clean(b.text,1000),action==='record'?b.url:action==='resource'?link(b.url):null);
    }
  }else if(group){
    check(grants.communities.management&&(owner||action==='acceptTransfer'&&member));
    if(action==='acceptTransfer'){
      check(grants.communities.ownership);
      const offer=get('SELECT * FROM CommunityTransfer WHERE communityId=? AND toAccount=? AND expiresAt>CURRENT_TIMESTAMP',target,actor);
      check(offer,'TRANSFER_EXPIRED',409);
      run('UPDATE CommunityMembership SET owner=1,moderator=1 WHERE communityId=? AND accountId=?',target,actor);
      check(run('UPDATE CommunityMembership SET owner=0,moderator=0 WHERE communityId=? AND accountId=? AND owner=1',target,offer.fromAccount).changes);
      run('DELETE FROM CommunityTransfer WHERE communityId=?',target);
    } else     if(action==='rules')run('INSERT INTO CommunityRule SELECT ?,max(version)+1,?,CURRENT_TIMESTAMP FROM CommunityRule WHERE communityId=?',target,clean(b.text,2000),target);
    else if(action==='archive')run("UPDATE Community SET state='archived' WHERE id=?",target);
    else {
      check(['moderator','revoke','transfer'].includes(action)&&grants.communities.ownership);
      const next=get('SELECT id FROM PhoneIdentity WHERE anonId=?',clean(b.handle));
      check(next&&next.id!==actor);
      if(action==='transfer'){
        check(get('SELECT 1 FROM CommunityMembership WHERE communityId=? AND accountId=?',target,next.id),'MEMBER_REQUIRED',409);
        run("INSERT OR REPLACE INTO CommunityTransfer VALUES (?,?,?,datetime('now','+1 day'))",target,actor,next.id);
      }else check(run('UPDATE CommunityMembership SET moderator=? WHERE communityId=? AND accountId=?',+(action==='moderator'),target,next.id).changes,'MEMBER_REQUIRED',409);
    }
  }else if(['saved','interested'].includes(action)){
    check(grants.exits&&typeof b.enabled==='boolean'&&(!b.enabled||grants.events.privatePreferences),'CAPABILITY_OFF',503);
    if(b.enabled)run('INSERT OR IGNORE INTO EventPreference VALUES(?,?,?)',target,actor,action);
    else run('DELETE FROM EventPreference WHERE eventId=? AND accountId=? AND kind=?',target,actor,action);
    return {id,state:action};
  }else{
    check(owner&&grants.events.updates);
    if(['admit','decline'].includes(action)){
      check(grants.events.registration&&row.registration&&row.approvalRequired&&row.schedule==='scheduled'&&!row.sensitive&&Date.parse(row.startsAt)>Date.now());
      const entry=get('SELECT * FROM RegistrationDecision WHERE eventId=? AND id=? AND version=?',target,b.requestId,row.approvedVersion);
      check(entry,'NOT_FOUND',404);
      if(action==='admit'){
        run('DELETE FROM EventRegistration WHERE eventId=? AND holdUntil<=CURRENT_TIMESTAMP',target);
        check(!row.capacity||get('SELECT count(*) n FROM EventRegistration WHERE eventId=?',target).n<row.capacity,'CAPACITY_REACHED',409);
        run('INSERT INTO EventRegistration(eventId,accountId,confirmedVersion) VALUES(?,?,?)',target,entry.accountId,row.approvedVersion);
      }
      run('DELETE FROM RegistrationDecision WHERE id=?',entry.id);
    }else{
      check(['scheduled','postponed'].includes(row.schedule),'TERMINAL',409);
      if(action==='reschedule'){
        const start=Date.parse(b.start+'+05:30'),end=Date.parse(b.end+'+05:30');
        check(end>start&&start>Date.now(),'INVALID_DATE',400);
        run(`INSERT INTO EventRevision SELECT eventId,version+1,review,title,format,purpose,demands,authorities,organiserLabel,provenance,?,?,timeZone,publicArea,publicUrl,capacity,registration,guidelines,accessibility,safety FROM EventRevision WHERE eventId=? AND version=?`,
          new Date(start).toISOString(),new Date(end).toISOString(),target,row.approvedVersion);
        run("UPDATE CivicEvent SET schedule='scheduled',approvedVersion=approvedVersion+1 WHERE id=?",target);
      }else{
        check(['postponed','cancelled','completed'].includes(action));
        if(action==='completed')check(Date.parse(row.endsAt)<=Date.now(),'NOT_ENDED',409);
        run('UPDATE CivicEvent SET schedule=? WHERE id=?',action,target);
      }
    }
  }
  run(group?'UPDATE Community SET revision=revision+1 WHERE id=?':'UPDATE CivicEvent SET revision=revision+1 WHERE id=?',target);
  return {id,state:action};
}

export async function workspaceRoute(req,host){
  const {db,context,reviewers}=host;
  let started=false;
  try{
    const url=new URL(req.url);
    const privacy=url.pathname.endsWith('/privacy');
    const match=url.pathname.replace(/\/privacy$/,'/workspace').match(/^\/api\/(communities|events)\/workspace(?:\/([\w-]{1,100}))?$/);
    const cards=url.searchParams.get('cards');
    const batch=cards && req.method==='GET' && !privacy && !match?.[2] &&
      [...url.searchParams.keys()].length===1 && /^[\w-]{1,100}(,[\w-]{1,100}){0,11}$/.test(cards);
    check(match&&(!url.search||batch),'NOT_FOUND',404);
    const [,kind,id]=match;
    const group=kind==='communities';
    const grants=capabilities(context);
    check(privacy?grants.exits&&req.method==='GET':grants[kind].browse||grants.exits&&req.method==='POST','CAPABILITY_OFF',503);
    const session=await host.resolveSessionFromRequest(req);
    const write=req.method==='POST';
    const key=req.headers.get('idempotency-key');
    let body;
    if(write){
      check(session,'VERIFY_REQUIRED',401);
      check(context.platform.publicWrites&&context.platform.auth,'CAPABILITY_OFF',503);
      check(!id&&key&&/^[\w-]{16,100}$/.test(key)&&req.headers.get('content-type')?.startsWith('application/json'),'INVALID_INPUT',400);
      body=await req.json().catch(()=>null);
      check(body&&typeof body.action==='string'&&Object.keys(body).every(k=>['id','version','action','text','url','requestId','reason','confirmed','sensitive','other','enabled','caseId','entryId','slug','start','end','handle','data'].includes(k)),'INVALID_INPUT',400);
      const gate=await host.guardAnonymousWrite({req,body:{...body},action:'participation-'+kind,phoneRequired:true,requireTurnstile:true,limit:100,windowMs:3600000});
      check(gate.ok&&gate.voterKey===session.phoneHash,'WRITE_DENIED',gate.status??403);
      check(grants[kind].browse||body.action==='removePreference','CAPABILITY_OFF',503);
      if(body.action==='record'){
        const source=await host.publicSource(clean(body.url,100));
        check(source&&/^\/(issues|petitions|vote|notice|reports)\//.test(source.href),'RECORD_UNAVAILABLE',404);
      }
    }else check(req.method==='GET','NOT_ALLOWED',405);
    db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
    started=true;
    const get=(sql,...args)=>db.prepare(sql).get(...args);
    const run=(sql,...args)=>db.prepare(sql).run(...args);
    const all=(sql,...args)=>db.prepare(sql).all(...args);
    const actor=session?resolveAccount(get,session,new Date().toISOString()):null;
    const tx={kind,group,get,run,all,actor,grants,reviewers,reviewer:reviewers.includes(actor)&&!!(group?grants.communities.moderation:grants.events.review),organisations:host.organisations};
    let result;
    if(write){
      const fingerprint=createHash('sha256').update(kind+JSON.stringify(body)).digest('hex');
      const previous=get('SELECT * FROM ParticipationCommand WHERE actor=? AND requestKey=?',actor,key);
      if(previous){
        check(previous.fingerprint===fingerprint,'KEY_REUSED',409);
        result=JSON.parse(previous.result);
      }else{
        result=execute(tx,body);
        if(!['saved','interested','removePreference'].includes(body.action))run('INSERT INTO ParticipationHistory(scope,action,actor) VALUES(?,?,?)',result.id,body.action,actor);
        run('INSERT INTO ParticipationCommand(actor,requestKey,fingerprint,result) VALUES(?,?,?,?)',actor,key,fingerprint,JSON.stringify(result));
      }
    }else if(privacy){
      check(actor,'VERIFY_REQUIRED',401);
      const items=group?all(`SELECT c.publicId,CASE WHEN ${active} THEN c.name END name,x.action,x.requestId FROM (
        SELECT communityId,'leave' action,NULL requestId FROM CommunityMembership WHERE accountId=?
        UNION ALL SELECT communityId,'unfollow',NULL FROM CommunityFollow WHERE accountId=?
        UNION ALL SELECT communityId,'cancel',id FROM CommunityJoinRequest WHERE state='pending' AND accountId=?
      ) x JOIN Community c ON c.id=x.communityId`,actor,actor,actor):
      all(`SELECT e.publicId,CASE WHEN ${visible} THEN r.title END name,x.action FROM (
        SELECT eventId,'withdraw' action FROM EventRegistration WHERE accountId=?
        UNION SELECT eventId,'withdraw' FROM RegistrationDecision WHERE accountId=?
        UNION SELECT eventId,kind FROM EventPreference WHERE accountId=?
      ) x JOIN CivicEvent e ON x.eventId=e.id LEFT JOIN EventRevision r ON r.eventId=e.id AND r.version=e.approvedVersion`,actor,actor,actor);
      result={items};
    }else if(batch){
      result={items:cards.split(',').map(publicId=>({publicId,extra:read(tx,publicId,true)}))};
    }else result=read(tx,id);
    db.exec('COMMIT');started=false;
    if(result.entries){
      const safe=await Promise.all(result.entries.map(async entry=>{
        if(entry.kind!=='record')return entry;
        const source=await host.publicSource(entry.url);
        if(!source)return null;
        return {...entry,body:source.title,url:source.href};
      }));
      result.entries=safe.filter(Boolean);
    }
    return send(result);
  }catch(e){
    if(started)db.exec('ROLLBACK');
    if(e.status)return send({code:e.code??e.message},e.status);
    if(e.code?.startsWith('SQLITE_CONSTRAINT'))return send({code:'CONFLICT'},409);
    console.error('[participation]',e.name,e.code);
    return send({code:'UNAVAILABLE'},503);
  }
}
