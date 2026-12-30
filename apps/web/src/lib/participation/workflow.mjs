import { randomUUID } from 'node:crypto';
import catalogue from './communities.json' with {type:'json'};
import events from './events.json' with {type:'json'};

export function check(ok,code='NOT_ALLOWED',status=403){
  if(!ok) throw Object.assign(new Error(code),{code,status});
}
export function clean(value,max=300,required=true){
  check(typeof value==='string' && value.trim().length<=max && (!required||!!value.trim()),'INVALID_INPUT',400);
  return value.trim().normalize('NFC');
}
export function link(value){
  try {
    const u=new URL(clean(value,500));
    if(u.protocol==='https:'&&!u.username&&!u.password) return u.href;
  }catch{}
  check(false,'UNSAFE_URL',400);
}
function validate(group,data){
  const d={};
  const fields=group?['name','description','category','purpose','membership','rules','place','scope']:
    ['title','format','purpose','startsAt','endsAt','publicArea','guidelines','safety','accessibility','demands','authorities','claimStatus','source','advisory','capacity','registration','provenance'];
  check(data && Object.keys(data).every(k=>fields.includes(k)),'INVALID_INPUT',400);
  for(const k of fields) d[k]=clean(data[k]??'',k==='rules'?2000:600,!['demands','authorities','claimStatus','source','advisory','capacity','place'].includes(k));
  if(group){
    check(catalogue.purposes.includes(d.purpose)&&Object.hasOwn(catalogue.categories,d.category)&&
      ['open','approval'].includes(d.membership)&&catalogue.scopes.includes(d.scope),'INVALID_GROUP',400);
    check((d.scope==='none')===(!d.place),'CHOOSE_PLACE',400);
  }else{
    check(Object.hasOwn(events.formats,d.format)&&events.claimStates.includes(d.claimStatus)&&
      ['none','open','approval'].includes(d.registration)&&['citizen','external','verified-organisation'].includes(d.provenance),'INVALID_EVENT',400);
    if(d.source) d.source=link(d.source);
    if(d.provenance==='external'||!['unknown','not-applicable'].includes(d.claimStatus)) check(d.source,'SOURCE_REQUIRED',400);
    check(!d.capacity||/^[1-9]\d{0,5}$/.test(d.capacity),'INVALID_CAPACITY',400);
    for(const key of ['startsAt','endsAt']){
      check(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(d[key])&&Number.isFinite(Date.parse(d[key]+'+05:30')),'INVALID_DATE',400);
    }
    check(d.startsAt<d.endsAt,'INVALID_DATE',400);
  }
  return d;
}
export const sensitiveFormats=['demonstration','sit-in','march','vigil','strike','movement','accountability','rights'];
export function draftAction(tx,body){
  const {actor,group,kind,get,run,reviewer,grants}=tx;
  const {action,id,version}=body;
  const draft=id&&get('SELECT * FROM ParticipationDraft WHERE id=? AND kind=?',id,kind);
  if(id)check(draft&&draft.version===version,'STALE_DRAFT',409);
  if(['save','submit'].includes(action)){
    check(group?grants.communities.requests:grants.events.submissions,'CAPABILITY_OFF',503);
    if(id)check(draft.actor===actor&&['draft','changes'].includes(draft.state));
    const data=validate(group,body.data);
    const key=id||randomUUID();
    const state=action==='save'?'draft':'pending';
    if(action==='submit') check(body.confirmed===true,'CONFIRMATION_REQUIRED',400);
    if(id)run("UPDATE ParticipationDraft SET state=?,data=?,version=version+1,updatedAt=CURRENT_TIMESTAMP WHERE id=?",state,JSON.stringify(data),key);
    else run('INSERT INTO ParticipationDraft(id,kind,actor,data,state) VALUES(?,?,?,?,?)',key,kind,actor,JSON.stringify(data),state);
    return {id:key,state};
  }
  check(reviewer&&draft&&draft.actor!==actor&&draft.state==='pending');
  check(group?grants.communities.management:grants.events.review,'CAPABILITY_OFF',503);
  check(['approveDraft','changes','rejectDraft'].includes(action),'INVALID_ACTION',400);
  const reason=clean(body.reason);
  const state=action==='approveDraft'?'approved':action==='changes'?'changes':'rejected';
  run('UPDATE ParticipationDraft SET state=?,reason=?,reviewer=?,version=version+1 WHERE id=?',state,reason,actor,id);
  if(state!=='approved')return {id,state};
  const d=validate(group,JSON.parse(draft.data));
  const internal=randomUUID();
  if(group){
    const slug=clean(body.slug,64);
    check(!slug.toLowerCase().startsWith('jn-'),'RESERVED_HANDLE',400);
    check(!get('SELECT 1 FROM CommunitySlug WHERE slug=?',slug),'SLUG_TAKEN',409);
    run(`INSERT INTO Community(id,publicId,name,description,purpose,category,scope,membership,state,approvedAt,coverageUntil,provenance)
      VALUES(?,?,?,?,?,?,?,?,'active',CURRENT_TIMESTAMP,datetime('now','+1 day'),?)`,
      internal,id,d.name,d.description,d.purpose,d.category,d.scope,d.membership,tx.reviewers.includes(draft.actor)?'janark':'citizen');
    run('INSERT INTO CommunitySlug VALUES(?,?,1)',slug,internal);
    run('INSERT INTO CommunityRule VALUES(?,1,?,CURRENT_TIMESTAMP)',internal,d.rules);
    run('INSERT INTO CommunityMembership(communityId,accountId,ruleVersion,owner,moderator) VALUES(?,?,1,1,1)',internal,draft.actor);
    if(d.place){
      const place=get('SELECT id FROM CivicPlace WHERE id=? AND level=?',d.place,d.scope);
      check(place,'UNKNOWN_PLACE',400);
      run('INSERT INTO CommunityLocation(communityId,placeId) VALUES(?,?)',internal,place.id);
    }
    return {id,state,slug};
  }
  check(grants.events.publication,'CAPABILITY_OFF',503);
  const sensitive=sensitiveFormats.includes(d.format)||body.sensitive===true;
  check(!sensitive||d.registration==='none','SENSITIVE_REGISTRATION_DISABLED',409);
  const owner=get('SELECT anonId FROM PhoneIdentity WHERE id=?',draft.actor);
  check(owner);
  const organisation=tx.organisations?.[draft.actor];
  if(d.provenance==='verified-organisation')check(organisation,'ORGANISATION_NOT_VERIFIED');
  const label=d.provenance==='verified-organisation'?organisation:owner.anonId;
  run(`INSERT INTO CivicEvent(id,publicId,organiserId,sensitive,approvalRequired,externalSource,advisory,claimStatus) VALUES(?,?,?,?,?,?,?,?)`,
    internal,id,draft.actor,+sensitive,+(d.registration==='approval'),d.source,d.advisory,d.claimStatus);
  run(`INSERT INTO EventRevision(eventId,version,review,title,format,purpose,demands,authorities,organiserLabel,provenance,
    startsAt,endsAt,timeZone,publicArea,capacity,registration,guidelines,accessibility,safety)
    VALUES(?,1,'approved',?,?,?,?,?,?,?,?,?,'Asia/Kolkata',?,?,?,?,?,?)`,
    internal,d.title,d.format,d.purpose,d.demands,d.authorities,label,d.provenance,
    new Date(d.startsAt+'+05:30').toISOString(),new Date(d.endsAt+'+05:30').toISOString(),
    d.publicArea,d.capacity?Number(d.capacity):null,+(d.registration!=='none'),d.guidelines,d.accessibility,d.safety);
  run("UPDATE CivicEvent SET approvedVersion=1,enforcement='visible' WHERE id=?",internal);
  return {id,state};
}
