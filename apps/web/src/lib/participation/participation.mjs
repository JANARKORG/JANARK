import { createHash, randomUUID } from 'node:crypto';
import { createHmac } from 'node:crypto';
import { capabilities } from './access.mjs';

class Refusal extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}
function requireThat(condition, status, code) {
  if (!condition) throw new Refusal(status, code);
}
const digest = value => createHash('sha256').update(value).digest('hex');
const reply = (status, body) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }
});
const fields = {
  join: ['confirmed','ruleVersion'], cancel: ['requestId'], leave: [],
  follow: ['confirmed'], unfollow: [], approve: ['requestId'], reject: ['requestId','reason'],
  register: ['confirmed','version'], withdraw: []
};
const exits = new Set(['cancel','leave','unfollow','withdraw']);
const decisions = new Set(['approve','reject']);
const token = /^[a-zA-Z0-9_-]{1,100}$/;
function validate(action, input) {
  const keys = fields[action];
  requireThat(input && typeof input === 'object' && !Array.isArray(input) &&
    Object.keys(input).length === keys.length && keys.every(k=>Object.hasOwn(input,k)),400,'INVALID_INPUT');
  if (keys.includes('confirmed')) requireThat(input.confirmed === true,400,'CONFIRMATION_REQUIRED');
  for (const name of ['version','ruleVersion']) if (keys.includes(name))
    requireThat(Number.isSafeInteger(input[name]) && input[name]>0,400,'INVALID_INPUT');
  if (keys.includes('requestId')) requireThat(typeof input.requestId === 'string' &&
    token.test(input.requestId),400,'INVALID_INPUT');
  if (action==='reject') requireThat(['rules','scope','duplicate','safety'].includes(input.reason),400,'INVALID_REASON');
}

function communityCommand(tx, action, body, publicId) {
  const {get,run,actor,stamp,grants}=tx;
  const group=get('SELECT id,state,membership,approvedAt,coverageUntil FROM Community WHERE publicId=?',publicId);
  requireThat(group,404,'NOT_FOUND');
  const id=group.id;
  const member=get('SELECT moderator FROM CommunityMembership WHERE communityId=? AND accountId=?',id,actor);
  if (!exits.has(action)) {
    requireThat(group.state==='active' && Date.parse(group.approvedAt)<=Date.parse(stamp) &&
      Date.parse(stamp)<Date.parse(group.coverageUntil),404,'NOT_FOUND');
    if (action==='join' && group.membership==='approval')
      requireThat(grants.communities.approvals,503,'CAPABILITY_OFF');
  }
  if (decisions.has(action)) requireThat(member?.moderator===1,403,'NOT_ALLOWED');
  const rule=get(`SELECT max(version) AS version FROM CommunityRule
    WHERE communityId=? AND julianday(publishedAt)<=julianday(?)`,id,stamp)?.version;
  const add=account=>run('INSERT INTO CommunityMembership(communityId,accountId,ruleVersion) VALUES(?,?,?)',id,account,rule);
  return () => {
    let state;
    if (action==='join') {
      requireThat(rule===body.ruleVersion,412,'RULES_CHANGED');
      if (member) return 'joined';
      const pending=get("SELECT id FROM CommunityJoinRequest WHERE communityId=? AND accountId=? AND state='pending'",id,actor);
      requireThat(!pending,409,'REQUEST_PENDING');
      if (group.membership==='approval') {
        run('INSERT INTO CommunityJoinRequest(id,communityId,accountId,ruleVersion) VALUES(?,?,?,?)',randomUUID(),id,actor,rule);
        state='pending';
      } else {
        add(actor);
        state='joined';
      }
    } else if (decisions.has(action) || action==='cancel') {
      const pending=get("SELECT accountId,ruleVersion FROM CommunityJoinRequest WHERE communityId=? AND id=? AND state='pending'",id,body.requestId);
      requireThat(pending && (action==='cancel' ? pending.accountId===actor : pending.accountId!==actor),404,'NOT_FOUND');
      if (action==='approve') {
        requireThat(group.membership==='approval' && rule===pending.ruleVersion,412,'RULES_CHANGED');
        add(pending.accountId);
      }
      state=action==='cancel'?'cancelled':action==='approve'?'approved':'rejected';
      run('UPDATE CommunityJoinRequest SET state=?, reason=? WHERE id=?',state,body.reason??null,body.requestId);
    } else if (action==='follow') {
      run('INSERT INTO CommunityFollow VALUES (?,?) ON CONFLICT DO NOTHING',id,actor);
      state='following';
    } else {
      if (action==='leave') {
        requireThat(member,409,'NOT_JOINED');
        run('DELETE FROM CommunityMembership WHERE communityId=? AND accountId=?',id,actor);
      }
      run('DELETE FROM CommunityFollow WHERE communityId=? AND accountId=?',id,actor);
      state=action==='leave'?'left':'unfollowed';
    }
    const {revision}=get('UPDATE Community SET revision=revision+1 WHERE id=? RETURNING revision',id);
    run(`INSERT INTO CommunityAudit(id,communityId,revision,actorRef,action,reason,policyVersion)
      VALUES(?,?,?,?,?,?,?)`,randomUUID(),id,revision,actor,action,body.reason??state,'participation.v1');
    return state;
  };
}

function eventCommand({get,run,actor,stamp},action,body,publicId) {
  const integrated=!!get("SELECT 1 FROM sqlite_schema WHERE name='RegistrationDecision'");
  const event=get(`SELECT e.id,${integrated?'e.approvalRequired,':''}e.approvedVersion,e.schedule,e.sensitive,e.enforcement,
      r.review,r.capacity,r.registration,r.startsAt FROM CivicEvent e
      LEFT JOIN EventRevision r ON r.eventId=e.id AND r.version=e.approvedVersion
      WHERE e.publicId=?`,publicId);
  requireThat(event,404,'NOT_FOUND');
  if(action==='withdraw') return ()=>{
    if(integrated) run('DELETE FROM RegistrationDecision WHERE eventId=? AND accountId=?',event.id,actor);
    run('DELETE FROM EventRegistration WHERE eventId=? AND accountId=?',event.id,actor);
    return 'withdrawn';
  };
  requireThat(event.enforcement==='visible' && event.review==='approved',404,'NOT_FOUND');
  requireThat(event.approvedVersion===body.version,409,'EVENT_CHANGED');
  requireThat(event.sensitive===0 && event.registration===1 && event.schedule==='scheduled' &&
    Date.parse(stamp)<Date.parse(event.startsAt),409,'REGISTRATION_CLOSED');
  return ()=>{
    if(integrated) run("DELETE FROM EventRegistration WHERE eventId=? AND holdUntil<=CURRENT_TIMESTAMP",event.id);
    if (get('SELECT 1 FROM EventRegistration WHERE eventId=? AND accountId=?',event.id,actor)) {
      if(integrated) run('UPDATE EventRegistration SET confirmedVersion=?,holdUntil=NULL WHERE eventId=? AND accountId=?',body.version,event.id,actor);
      return 'registered';
    }
    if(event.approvalRequired){
      run('INSERT OR IGNORE INTO RegistrationDecision VALUES (?,?,?,?)',randomUUID(),event.id,actor,body.version);
      return 'pending';
    }
    if (event.capacity!==null) {
      const {used}=get('SELECT count(*) AS used FROM EventRegistration WHERE eventId=?',event.id);
      requireThat(used<event.capacity,409,'CAPACITY_REACHED');
    }
    run('INSERT INTO EventRegistration(eventId,accountId,confirmedVersion) VALUES (?,?,?)',event.id,actor,body.version);
    return 'registered';
  };
}

// Isolated command boundary. A trusted host resolves the existing Janark session,
// validates origin/challenge and applies per-action rate limits before calling.
// Never pass a request body as the context or the guard decision.
export function participate({db,context,session,guard}, {action,publicId,key,input}) {
  let started=false;
  try {
    requireThat(Object.hasOwn(fields,action) && typeof publicId==='string' && token.test(publicId)
      && typeof key==='string' && token.test(key) && key.length>=16,400,'INVALID_INPUT');
    validate(action,input);
    requireThat(guard?.origin===true && guard.challenge===true,403,'NOT_ALLOWED');
    requireThat(guard.rateAllowed===true,429,'RATE_LIMITED');
    db.exec('BEGIN IMMEDIATE');
    started=true;
    const now=context.now??Date.now();
    const grants=capabilities({...context,now});
    const flags=grants.communities;
    const enabled=exits.has(action) ? grants.exits : action==='register' ? grants.events.registration :
      decisions.has(action) ? flags.approvals : action==='follow' ? flags.follow : flags.membership;
    requireThat(enabled && grants.exits,503,'CAPABILITY_OFF');
    const stamp=new Date(now).toISOString();
    const get=(sql,...args)=>db.prepare(sql).get(...args);
    const run=(sql,...args)=>db.prepare(sql).run(...args);
    const actor=resolveAccount(get,session,stamp);
    const tx={get,run,stamp,actor,grants};
    const apply=(action==='register'||action==='withdraw'?eventCommand:communityCommand)(tx,action,input,publicId);
    const fingerprint=digest(JSON.stringify([action,publicId,...fields[action].map(k=>input[k])]));
    const operation='participation.v1';
    const prior=get('SELECT fingerprint,entityId FROM WriteReceipt WHERE actor=? AND operation=? AND requestId=?',actor,operation,key);
    requireThat(!prior || prior.fingerprint===fingerprint,409,'KEY_REUSED');
    const state=prior?.entityId??apply();
    if (!prior) run('INSERT INTO WriteReceipt(actor,operation,requestId,fingerprint,entityId,createdAt) VALUES(?,?,?,?,?,?)',
      actor,operation,key,fingerprint,state,stamp);
    db.exec('COMMIT');
    started=false;
    return reply(state==='pending'?202:200,{state,replayed:Boolean(prior)});
  } catch (e) {
    if (started) db.exec('ROLLBACK');
    if (e instanceof Refusal) return reply(e.status,{code:e.message});
    if (e.message.includes('FINAL_OWNER')) return reply(409,{code:'FINAL_OWNER'});
    return reply(503,{code:'UNAVAILABLE'});
  }
}

export function resolveAccount(get,session,stamp) {
    const identity=get(`SELECT p.id FROM AuthSession s JOIN PhoneIdentity p ON p.phoneHash=s.phoneHash
      WHERE s.id=? AND s.phoneHash=? AND s.revokedAt IS NULL AND julianday(s.expiresAt)>julianday(?)`,
      session?.sessionId??null,session?.phoneHash??null,stamp);
    requireThat(identity,401,'VERIFY_REQUIRED');
    return identity.id;
}

// Limited to the current account or one assigned request queue. Joining and
// following are independent. Never return the identity or internal FK columns.
export function privateView({db,context,session,cursorKey},{view,publicId,cursor,limit='20'}) {
  let started=false;
  try {
    db.exec('BEGIN');
    started=true;
    const now=context.now??Date.now();
    const stamp=new Date(now).toISOString();
    const grants=capabilities({...context,now});
    const get=(sql,...args)=>db.prepare(sql).get(...args);
    const actor=resolveAccount(get,session,stamp);
    const all=(sql,...args)=>db.prepare(sql).all(...args);
    requireThat(/^([1-9]|[1-4]\d|50)$/.test(limit),400,'INVALID_INPUT');
    let items;
    if(view==='requests') {
      requireThat(grants.communities.approvals,503,'CAPABILITY_OFF');
      const group=get(`SELECT c.id FROM Community c JOIN CommunityMembership m ON m.communityId=c.id
        WHERE c.publicId=? AND m.accountId=? AND m.moderator=1 AND c.state='active'
        AND julianday(c.coverageUntil)>julianday(?)`,publicId,actor,stamp);
      requireThat(group,403,'NOT_ALLOWED');
      items=all(`SELECT r.id AS requestId,p.anonId,r.ruleVersion FROM CommunityJoinRequest r
        JOIN PhoneIdentity p ON p.id=r.accountId WHERE r.communityId=? AND r.state='pending'
        ORDER BY r.createdAt,r.id`,group.id);
    } else if(view==='communities') {
      requireThat(grants.communities.browse && grants.exits,503,'CAPABILITY_OFF');
      items=all(`SELECT c.publicId,c.name,s.slug,m.accountId IS NOT NULL AS joined,
        f.accountId IS NOT NULL AS following,r.id AS requestId FROM Community c
        JOIN CommunitySlug s ON s.communityId=c.id AND s.current=1
        LEFT JOIN CommunityMembership m ON m.communityId=c.id AND m.accountId=?
        LEFT JOIN CommunityFollow f ON f.communityId=c.id AND f.accountId=?
        LEFT JOIN CommunityJoinRequest r ON r.communityId=c.id AND r.accountId=? AND r.state='pending'
        WHERE (m.accountId IS NOT NULL OR f.accountId IS NOT NULL OR r.id IS NOT NULL)
        AND c.state='active' AND julianday(c.coverageUntil)>julianday(?)
        ORDER BY c.name,c.publicId`,actor,actor,actor,stamp)
        .map(row=>({...row,joined:Boolean(row.joined),following:Boolean(row.following)}));
    } else {
      requireThat(view==='events',400,'INVALID_INPUT');
      requireThat(grants.events.browse && grants.exits,503,'CAPABILITY_OFF');
      items=all(`SELECT e.publicId,r.title,r.startsAt,e.schedule FROM EventRegistration g
        JOIN CivicEvent e ON e.id=g.eventId JOIN EventRevision r ON r.eventId=e.id AND r.version=e.approvedVersion
        WHERE g.accountId=? AND e.enforcement='visible' AND e.sensitive=0 AND r.review='approved'
        AND g.confirmedVersion=e.approvedVersion AND e.schedule IN ('scheduled','postponed')
        AND julianday(r.endsAt)>julianday(?) ORDER BY r.startsAt,e.publicId`,actor,stamp);
    }
    db.exec('COMMIT');
    started=false;
    const mark=row=>createHmac('sha256',cursorKey).update(JSON.stringify([actor,view,publicId,row.publicId||row.requestId])).digest('base64url');
    let offset=0;
    if(cursor){
      requireThat(cursorKey,400,'INVALID_INPUT');
      offset=items.findIndex(x=>mark(x)===cursor)+1;
      requireThat(offset>0,400,'INVALID_INPUT');
    }
    const slice=items.slice(offset,offset+Number(limit));
    const more=items.length>offset+slice.length;
    requireThat(!more||cursorKey,503,'UNAVAILABLE');
    return reply(200,{items:slice,nextCursor:more?mark(slice.at(-1)):null});
  } catch(e) {
    if(started) db.exec('ROLLBACK');
    return e instanceof Refusal?reply(e.status,{code:e.message}):reply(503,{code:'UNAVAILABLE'});
  }
}
