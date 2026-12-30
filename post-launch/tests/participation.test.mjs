import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {participate,privateView} from '../../apps/web/src/lib/participation/participation.mjs';
import defaults from '../../apps/web/src/lib/participation/features.json' with {type:'json'};

function fixture(t){
  const temp=mkdtempSync(join(tmpdir(),'janark-joins-'));
  const file=join(temp,'test.db');
  const db=new DatabaseSync(file);
  t.after(()=>{ db.close();rmSync(temp,{recursive:true,force:true}); });
  const root=new URL('../../prisma/migrations/',import.meta.url);
  for(const dir of readdirSync(root).filter(d=>/^\d+_/.test(d)).sort())
    db.exec(readFileSync(new URL(dir+'/migration.sql',root),'utf8'));
  for(const module of ['events','communities'])
    db.exec(readFileSync(new URL('../migrations/'+(module==='events'?'002_events':'001_communities')+'/migration.sql',import.meta.url),'utf8'));
  db.exec('PRAGMA foreign_keys=ON');
  for(const a of ['a','b','m']){
    db.prepare("INSERT INTO PhoneIdentity(id,anonId,phoneHash,phoneHint) VALUES (?,?,?,'00')").run(a,'jn-'+a,'hash-'+a);
    db.prepare("INSERT INTO AuthSession(id,tokenHash,phoneHash,expiresAt) VALUES (?,?,?,'2028-01-01')").run('s-'+a,'token-'+a,'hash-'+a);
  }
  for(const id of ['open','approval']){
    db.prepare(`INSERT INTO Community(id,publicId,name,description,purpose,category,scope,membership,state,approvedAt,coverageUntil)
      VALUES (?,?,?,'Synthetic','interest','health','none',?,'active','2026-01-01','2028-01-01')`).run(id,'cm-'+id,id,id);
    db.prepare("INSERT INTO CommunitySlug VALUES (?,?,1)").run(id,id);
    db.prepare("INSERT INTO CommunityRule VALUES (?,1,'Synthetic','2026-01-01')").run(id);
  }
  db.exec(`INSERT INTO CommunityMembership(communityId,accountId,ruleVersion,moderator,owner) VALUES ('approval','m',1,1,1);
    INSERT INTO CivicEvent(id,publicId,organiserId,sensitive) VALUES ('e','ev-test','m',0);
    INSERT INTO EventRevision(eventId,version,review,title,format,purpose,organiserLabel,provenance,startsAt,endsAt,timeZone,publicArea,guidelines,accessibility,safety,registration,capacity)
    VALUES('e',1,'approved','Fixture','volunteer','Synthetic','jn-m','citizen','2027-05-01T01:00:00Z','2027-05-01T02:00:00Z','Asia/Kolkata','Area','Test','Test','Test',1,1);
    UPDATE CivicEvent SET approvedVersion=1,enforcement='visible';`);
  const policy=structuredClone(defaults);
  const env=policy.environments.development;
  Object.assign(env,{issuedAt:'2027-01-01T00:00:00Z',expiresAt:'2027-01-02T00:00:00Z',privacyExits:true});
  Object.assign(env.communities,{membership:true,moderation:true,approvals:true,follow:true,browse:true});
  Object.assign(env.events,{registration:true,browse:true});
  const platform={flags:true,moderation:true,auth:true,publicWrites:true,follows:true};
  const context={deployment:'development',now:Date.parse('2027-01-01T03:00:00Z'),policy,platform};
  const options=a=>({context,guard:{origin:true,challenge:true,rateAllowed:true},session:{sessionId:'s-'+a,phoneHash:'hash-'+a}});
  const act=(a,cmd)=>participate({db,...options(a)},cmd);
  const view=(a,view,publicId)=>privateView({db,...options(a)},{view,publicId});
  async function race(entries){
    const signal=new SharedArrayBuffer(4);
    const workers=entries.map(([a,command])=>new Worker(new URL('./race-worker.mjs',import.meta.url),
      {workerData:{file,signal,options:options(a),command}}));
    await Promise.all(workers.map(w=>once(w,'message')));
    const replies=workers.map(w=>once(w,'message'));
    Atomics.store(new Int32Array(signal),0,1);
    Atomics.notify(new Int32Array(signal),0);
    return (await Promise.all(replies)).map(([data])=>data[0]).sort();
  }
  return {db,act,view,env,options,race};
}
let next=0;
const cmd=(action,input={},publicId='cm-open')=>({action,input,publicId,key:'synthetic-key-000'+(++next)});
const joinGroup=(group='cm-open')=>cmd('join',{confirmed:true,ruleVersion:1},group);
const register=()=>cmd('register',{confirmed:true,version:1},'ev-test');

test('two SQLite writers, one membership and one final place',async t=>{
  const {race,db}=fixture(t);
  assert.deepEqual(await race([['a',joinGroup()],['a',joinGroup()]]),[200,200]);
  assert.equal(db.prepare("SELECT count(*) n FROM CommunityMembership WHERE communityId='open'").get().n,1);
  assert.deepEqual(await race([['a',register()],['b',register()]]),[200,409]);
  assert.equal(db.prepare('SELECT count(*) n FROM EventRegistration').get().n,1);
});

test('separate follow, join, own records, replay isolation and privacy exits',async t=>{
  const {act,view,env}=fixture(t);
  const join=joinGroup();
  assert.equal(act('a',cmd('follow',{confirmed:true})).status,200);
  assert.equal((await view('a','communities').json()).items[0].joined,false);
  assert.equal(act('a',join).status,200);
  assert.equal((await act('a',join).json()).replayed,true);
  assert.equal(act('a',{...join,publicId:'cm-approval'}).status,409);
  assert.deepEqual((await view('b','communities').json()).items,[]);
  env.communities.membership=false;
  assert.equal(act('a',cmd('leave')).status,200);
  assert.equal(act('a',join).status,503);
  assert.deepEqual((await view('a','communities').json()).items,[]);
});

test('approval is scoped, private, cancellable and bound to current rules',async t=>{
  const {act,view,db}=fixture(t);
  const pending=()=>act('a',joinGroup('cm-approval'));
  assert.equal(pending().status,202);
  assert.equal(pending().status,409);
  assert.equal(view('b','requests','cm-approval').status,403);
  const [row]=(await view('m','requests','cm-approval').json()).items;
  assert.deepEqual(Object.keys(row),['requestId','anonId','ruleVersion']);
  const {requestId}=row;
  assert.equal(act('b',cmd('cancel',{requestId},'cm-approval')).status,404);
  assert.equal(act('m',cmd('approve',{requestId},'cm-open')).status,403);
  assert.equal(act('a',cmd('cancel',{requestId},'cm-approval')).status,200);
  assert.equal(pending().status,202);
  const id=() => db.prepare("SELECT id FROM CommunityJoinRequest WHERE state='pending'").get().id;
  assert.equal(act('m',cmd('reject',{requestId:id(),reason:'scope'},'cm-approval')).status,200);
  assert.equal(pending().status,202);
  assert.equal(act('m',cmd('approve',{requestId:id()},'cm-approval')).status,200);
  assert.equal((await view('a','communities').json()).items[0].joined,true);
  assert.equal((await act('m',cmd('leave',{},'cm-approval')).json()).code,'FINAL_OWNER');
  db.exec("INSERT INTO CommunityRule VALUES ('open',2,'Updated','2026-12-01')");
  assert.equal(act('b',joinGroup()).status,412);
});

test('registration privacy, confirmation, versioning, withdrawal and cancellation',async t=>{
  const {act,view,env,db}=fixture(t);
  const r=register();
  assert.equal(act('a',{...r,input:{confirmed:false,version:1}}).status,400);
  assert.equal(act('a',{...r,input:{confirmed:true,version:2}}).status,409);
  assert.equal(act('a',r).status,200);
  assert.equal((await act('a',r).json()).replayed,true);
  assert.deepEqual((await view('m','events').json()).items,[]);
  assert.equal((await view('a','events').json()).items.length,1);
  env.events.registration=false;
  assert.equal(act('a',cmd('withdraw',{},'ev-test')).status,200);
  env.events.registration=true;
  assert.equal(act('b',register()).status,200);
  db.exec("UPDATE CivicEvent SET schedule='cancelled'");
  assert.equal(act('a',register()).status,409);
  assert.equal(db.prepare('SELECT count(*) n FROM EventRegistration').get().n,0);
});

test('fail closed for forged identity, guard failures, expired sessions and interrupted receipts',t=>{
  const {db,options,act}=fixture(t);
  const check=opts=>participate({db,...opts},joinGroup()).status;
  const opts=options('a');
  assert.equal(check({...opts,session:null}),401);
  assert.equal(check({...opts,guard:{}}),403);
  assert.equal(check({...opts,guard:{...opts.guard,rateAllowed:false}}),429);
  assert.equal(act('a',{...joinGroup(),input:{accountId:'m',ruleVersion:1,confirmed:true}}).status,400);
  db.exec("UPDATE AuthSession SET expiresAt='2026-01-01' WHERE id='s-b'");
  assert.equal(act('b',joinGroup()).status,401);
  db.exec("CREATE TRIGGER fail_receipt BEFORE INSERT ON WriteReceipt BEGIN SELECT RAISE(ABORT,'fault'); END;");
  assert.equal(check(opts),503);
  assert.equal(db.prepare('SELECT count(*) n FROM CommunityAudit').get().n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM CommunityMembership WHERE accountId='a'").get().n,0);
});

import {participationRoute} from '../../apps/web/src/lib/participation/routes.mjs';

test('HTTP boundary gates direct requests and isolates the existing write guard mutation',async t=>{
  const {db,env,options}=fixture(t);
  const {context,session}=options('a');
  const host={db,context,resolveSessionFromRequest:async()=>session,
    guardAnonymousWrite:async({body})=>{
      body.voterKey='hash-a';
      return {ok:true,voterKey:body.voterKey};
    }};
  const send=(path,method='GET',body)=>participationRoute(new Request('https://test.invalid/api/'+path,{
    method,headers:{'content-type':'application/json','idempotency-key':'test-http-00000000001'},
    body:JSON.stringify(body)
  }),host);
  const join=()=>send('communities/cm-open/join','POST',{confirmed:true,ruleVersion:1});
  env.communities.membership=false;
  assert.equal((await join()).status,503);
  env.communities.membership=true;
  assert.equal((await send('communities/cm-open/join','POST',{confirmed:true,ruleVersion:1,voterKey:'forged'})).status,400);
  assert.equal((await join()).status,200);
  const mine=await send('communities/mine');
  assert.equal(mine.headers.get('cache-control'),'private, no-store');
  assert.deepEqual((await mine.json()).items,[{publicId:'cm-open',name:'open',slug:'open',joined:true,following:false,requestId:null}]);
  host.guardAnonymousWrite=async()=>({ok:true,voterKey:'hash-b'});
  assert.equal((await join()).status,401);
  host.guardAnonymousWrite=async()=>({ok:false,status:429});
  assert.equal((await join()).status,429);
  host.resolveSessionFromRequest=async()=>null;
  assert.equal((await join()).status,401);
});

test('old receipt never rejoins after leave or registers after withdrawal',async t=>{
  const {act,view}=fixture(t);
  const join=joinGroup();
  const r=register();
  act('a',join);
  act('a',r);
  act('a',cmd('leave'));
  act('a',cmd('withdraw',{},'ev-test'));
  assert.equal((await act('a',join).json()).replayed,true);
  assert.equal((await act('a',r).json()).replayed,true);
  for(const kind of ['communities','events']) assert.deepEqual((await view('a',kind).json()).items,[]);
});

test('private cursor cannot cross accounts and safety pauses preserve exits',async t=>{
 const {db,act,options}=fixture(t);
 for(const user of ['a','b'])for(const group of ['cm-open','cm-approval']){
   assert.equal(act(user,cmd('follow',{confirmed:true},group)).status,200);
 }
 const page=(a,cursor)=>privateView({db,...options(a),cursorKey:'test-only-key'},{view:'communities',limit:'1',cursor});
 const first=await page('a').json();
 assert.equal(first.items.length,1);
 assert.equal(page('b',first.nextCursor).status,400);
 const second=await page('a',first.nextCursor).json();
 assert.notEqual(first.items[0].publicId,second.items[0].publicId);
 assert.equal(second.nextCursor,null);
 options('a').context.platform.moderation=false;
 assert.equal(act('a',joinGroup()).status,503);
 assert.equal(act('a',cmd('unfollow')).status,200);
});

test('approval and cancellation race commits one decision and one consistent membership', async t=>{
  const {act,race,db}=fixture(t);
  const group='cm-approval';
  assert.equal(act('a',joinGroup(group)).status,202);
  const requestId=db.prepare("SELECT id FROM CommunityJoinRequest WHERE state='pending'").get().id;
  const outcomes=await race([
    ['m',cmd('approve',{requestId},group)],
    ['a',cmd('cancel',{requestId},group)]
  ]);
  assert.deepEqual(outcomes,[200,404]);
  const {state}=db.prepare('SELECT state FROM CommunityJoinRequest WHERE id=?').get(requestId);
  assert.ok(['cancelled','approved'].includes(state));
  const member=db.prepare("SELECT 1 FROM CommunityMembership WHERE accountId='a' AND communityId='approval'").get();
  assert.equal(Boolean(member),state==='approved');
  assert.equal(db.prepare("SELECT count(*) n FROM CommunityAudit WHERE action IN ('approve','cancel')").get().n,1);
});

test('pending queue continues after prior row disappears and rechecks moderator permissions',async t=>{
  const {db,act,options}=fixture(t);
  for(const user of ['a','b'])assert.equal(act(user,joinGroup('cm-approval')).status,202);
  const page=cursor=>privateView({db,...options('m'),cursorKey:'test-only-key'},
    {view:'requests',publicId:'cm-approval',limit:'1',cursor});
  const first=await page().json();
  const requestId=first.items[0].requestId;
  assert.ok(first.nextCursor);
  assert.equal(act('m',cmd('approve',{requestId},'cm-approval')).status,200);
  const second=await page(first.nextCursor).json();
  assert.equal(second.items.length,1);
  assert.notEqual(second.items[0].requestId,requestId);
  assert.deepEqual(Object.keys(second.items[0]),['requestId','anonId','ruleVersion']);
  assert.equal(second.nextCursor,null);
  db.exec("UPDATE CommunityMembership SET moderator=0 WHERE accountId='m'");
  assert.equal(page(first.nextCursor).status,403);
});

test('following is filtered before paging and private cursors cannot change view or filter',async t=>{
  const {db,act,options}=fixture(t);
  assert.equal(act('a',joinGroup('cm-approval')).status,202);
  assert.equal(act('a',cmd('follow',{confirmed:true})).status,200);
  const opts=options('a');
  const host={db,context:opts.context,cursorKey:'test-only-key',resolveSessionFromRequest:async()=>opts.session};
  const read=q=>participationRoute(new Request('https://example.test/api/communities/mine?'+q),host);
  const first=await (await read('limit=1')).json();
  assert.equal(first.items[0].following,false);
  const filtered=await (await read('limit=1&following=1')).json();
  assert.equal(filtered.items[0].publicId,'cm-open');
  assert.equal(filtered.nextCursor,null);
  assert.equal((await read('following=1&cursor='+first.nextCursor)).status,400);
  assert.equal((await read('cursor='+first.nextCursor+'invalid')).status,400);
  assert.equal((await read('limit=1&limit=2')).status,400);
  assert.equal((await read('following=0')).status,400);
  assert.equal(privateView({...host,...opts},{view:'events',cursor:first.nextCursor}).status,400);
});

test('unpublished community cannot expose pending identities but the applicant can still exit',async t=>{
  const {db,act,view}=fixture(t);
  assert.equal(act('a',joinGroup('cm-approval')).status,202);
  const {requestId}=(await view('a','communities').json()).items[0];
  db.exec("UPDATE Community SET approvedAt='2027-02-01' WHERE id='approval'");
  assert.equal(view('m','requests','cm-approval').status,403);
  assert.deepEqual((await view('a','communities').json()).items,[]);
  assert.equal(act('a',cmd('cancel',{requestId},'cm-approval')).status,200);
});

test('registration requires the same organiser identity as discovery and withdrawal survives a mismatch',async t=>{
  const {db,act,view}=fixture(t);
  assert.equal(act('a',register()).status,200);
  db.exec("UPDATE PhoneIdentity SET anonId='jn-renamed' WHERE id='m'");
  assert.equal(act('b',register()).status,404);
  assert.deepEqual((await view('a','events').json()).items,[]);
  assert.equal(act('a',cmd('withdraw',{},'ev-test')).status,200);
});
