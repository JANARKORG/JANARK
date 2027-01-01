import {test} from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {randomUUID,randomBytes} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {execute} from '../../apps/web/src/lib/communication/service.mjs';
import {tokens,active} from '../../apps/web/src/lib/communication/tokens.mjs';
import defaults from '../../config/communication.preview.json' with {type:'json'};

const handle=id=>'jn-'+id.repeat(8);
function setup(t){
  const db=new Database(':memory:');
  t.after(()=>db.close());
  for(const base of ['prisma','post-launch']){
    const root=base+'/migrations/';
    for(const name of readdirSync(root).filter(x=>/^\d+_/.test(x)).sort())db.exec(readFileSync(root+name+'/migration.sql','utf8'));
  }
  const env={...structuredClone(defaults),resources:[],discussions:[],access:{events:{},communities:{}},key:randomBytes(32),reviewers:['r']};
  for(const id of ['a','b','c','r']){
    db.prepare("INSERT INTO PhoneIdentity(id,phoneHash,anonId,phoneHint) VALUES (?,?,?,'00')").run(id,'hash-'+id,handle(id));
    db.prepare("INSERT INTO AuthSession(id,phoneHash,tokenHash,expiresAt) VALUES (?,?,?,datetime('now','+1 day'))").run(id,'hash-'+id,'token-'+id);
  }
  const call=(who,op,input={})=>db.transaction(()=>execute(db,{...env,session:who?{sessionId:who,phoneHash:'hash-'+who}:null},{...input,op})).immediate();
  const send=(from,to,text='Private test',retry=randomUUID())=>call(from,'send',{peer:handle(to),retry,text});
  const notice=(n,author,description)=>db.prepare("INSERT INTO Notice(id,publicId,title,author,authorAnonId,target,description,updatedAt) VALUES(?,?,'Public post','Citizen',?,'national',?,CURRENT_TIMESTAMP)").run('n'+n,'jnk-261230-abc-000'+n,handle(author),description);
  return {db,env,call,send,notice};
}
test('context detection, multi-word, Unicode, plural aliases and literal boundaries',()=>{
  for(const s of ['abc@example.com','https://a.test/./abc','`@handle','```\n#word','x./vote/a','./unknown/t'])assert.equal(active(s,s.length),null);
  for(const [s,q] of [['./election co','election co'],['#नागरिक','नागरिक'],['./votes/',''],['@group','group']])assert.equal(active(s,s.length).q,q);
  assert.equal(active('./votes/',8).type,'vote');
  assert.deepEqual(tokens('@jn-aaaaaaaa #सड़क [issue:abc]').map(t=>t.kind),['handle','tag','issue']);
});
test('authorised search, discovery preferences, moderation gates and sensitive input',t=>{
  const {call,db,env}=setup(t);
  const search=q=>call('a','search',{trigger:'@',q}).items;
  assert.equal(search(handle('b')).length,1);
  assert.deepEqual(search('919999999999'),[]);
  assert.throws(()=>search('mail@example.org'));
  assert.throws(()=>call(null,'search',{trigger:'@',q:'jn'}));
  db.prepare("INSERT INTO PhoneSettings(id,phoneHash,prefsJson,updatedAt) VALUES('p','hash-b',?,CURRENT_TIMESTAMP)").run(JSON.stringify({preferences:{allowProfileDiscovery:false}}));
  assert.deepEqual(search(handle('b')),[]);
  env.flags.user=false;
  assert.deepEqual(search(handle('c')),[]);
  env.flags.messages=false;
  assert.throws(()=>call('a','inbox'),/DISABLED/);
});
test('private references are encrypted and never cause a backlink or third-party alert',t=>{
  const {db,notice,send,call}=setup(t);
  notice(1,'c','Public');
  const message='Private sentence @'+handle('c')+' [notice:jnk-261230-abc-0001]';
  const {thread}=send('a','b',message);
  assert.equal(call('b','thread',{thread}).items[0].links.length,2);
  assert.equal(call('c','alerts').unread,0);
  assert.equal(call(null,'backlinks',{kind:'notice',id:'n1'}).items.length,0);
  assert.ok(!db.prepare('SELECT sealed FROM CommMessage').get().sealed.includes('Private'));
  assert.throws(()=>send('b','c','[issue:unknown]'),/REFERENCE_UNAVAILABLE/);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM CommThread').get().n,1);
});
test('idempotency, deny unrelated reads, approval, unread high water mark and session revocation',t=>{
  const {db,send,call}=setup(t);
  const retry=randomUUID();
  const first=send('a','b','Only once',retry);
  const {thread}=first;
  assert.deepEqual(send('a','b','Only once',retry),first);
  assert.throws(()=>send('a','b','Different',retry),/KEY_REUSED/);
  assert.throws(()=>call('c','thread',{thread}),/NOT_FOUND/);
  assert.throws(()=>call('a','accept',{thread}));
  assert.throws(()=>send('a','b'));
  call('b','accept',{thread});
  const seq=call('b','thread',{thread}).items[0].seq;
  send('a','b','Second');
  call('b','seen',{thread,seq});
  assert.equal(call('b','thread',{thread}).unread,1);
  db.exec("UPDATE AuthSession SET revokedAt=CURRENT_TIMESTAMP WHERE id='b'");
  assert.throws(()=>call('b','thread',{thread}),e=>e.status===401);
});
test('declines, blocks, follow-only privacy, archives and mutes',t=>{
  const {db,call,send}=setup(t);
  call('b','preferences',{requests:'following',alerts:true,citations:true});
  assert.throws(()=>send('a','b'));
  db.prepare("INSERT INTO AnonFollow(id,followerId,followingId) VALUES('f',?,?)").run(handle('b'),handle('a'));
  const {thread}=send('a','b');
  call('b','decline',{thread});
  assert.throws(()=>send('a','b'));
  const second=send('a','c').thread;
  call('c','accept',{thread:second});
  call('c','mute',{thread:second,enabled:true});
  call('c','archive',{thread:second,enabled:true});
  assert.equal(call('c','summary').messages,0);
  call('c','block',{peer:handle('a')});
  assert.throws(()=>send('a','c'));
  assert.deepEqual(call('a','search',{q:handle('c'),trigger:'@'}).items,[]);
});
test('review access is limited to reported message and audited',t=>{
  const {db,call,send}=setup(t);
  const {id,thread}=send('a','b','One');
  call('b','accept',{thread});
  send('a','b','Two');
  call('b','report',{id,thread,reason:'spam'});
  const report=call('r','reports').items[0];
  assert.throws(()=>call('c','review',{id:report.id}));
  assert.throws(()=>call('r','thread',{thread}));
  assert.deepEqual(call('r','review',{id:report.id}),{text:'One'});
  assert.equal(db.prepare('SELECT count(*) n FROM CommAccess').get().n,1);
});
test('current source revision, deduplicated alerts, author scope and removal',t=>{
  const {call,notice,db}=setup(t);
  notice(1,'b','Original');
  const ref='[notice:jnk-261230-abc-0001]';
  notice(2,'a',ref+' '+ref+' @'+handle('c'));
  const backlinks=()=>call(null,'backlinks',{kind:'notice',id:'n1'}).items;
  assert.equal(backlinks().length,1);
  assert.equal(call('b','alerts').unread,1);
  assert.equal(call('c','alerts').unread,1);
  const seq=call('b','alerts').items[0].seq;
  call('c','read',{seq});
  assert.equal(call('b','alerts').unread,1);
  call('b','read',{seq});
  db.exec("UPDATE Notice SET description=description||' extra' WHERE id='n2'");
  assert.equal(call('b','alerts').unread,0);
  assert.equal(backlinks().length,1);
  db.exec("UPDATE Notice SET description='Removed' WHERE id='n2'");
  assert.equal(backlinks().length,0);
  assert.deepEqual(call('c','alerts').items,[]);
  db.exec("DELETE FROM Notice WHERE id='n1'");
  assert.deepEqual(call(null,'resolve',{text:ref}).links,[]);
});

test('inbox search and folders apply before pagination and respect blocks',t=>{
  const {call,send,db}=setup(t);
  const {thread}=send('a','b');
  call('b','accept',{thread});
  for(let n=0;n<51;n++){
    const id='extra'+n;
    db.prepare("INSERT INTO PhoneIdentity(id,phoneHash,anonId,phoneHint) VALUES(?,?,?,'00')").run(id,'hash-'+id,'jn-'+String(n).padStart(8,'0'));
    db.prepare("INSERT INTO CommThread(id,sender,recipient) VALUES(?,?,'a')").run(id,id);
    db.prepare('INSERT INTO CommMessage(id,thread,author,retry,sealed,sent) VALUES(?,?,?,?,?,?)').run(id,id,id,id,Buffer.alloc(1),Date.now());
  }
  const page=call('a','inbox',{folder:'Requests'});
  assert.equal(page.items.length,50);
  assert.equal(call('a','inbox',{folder:'Requests',before:page.next}).items.length,1);
  assert.equal(call('a','inbox',{folder:'Inbox'}).items[0].id,thread);
  assert.equal(call('a','inbox',{query:'JN-BB'}).items[0].id,thread);
  call('b','block',{peer:handle('a')});
  assert.deepEqual(call('a','inbox',{query:'jn-bb'}).items,[]);
});

test('message previews are opt-in, participant-only and pending requests cannot be marked seen',t=>{
  const {call,send,env,db}=setup(t);
  env.limits.requestsPerDay=1;
  const {thread}=send('a','b');
  db.prepare('UPDATE CommMessage SET sent=0').run();
  assert.throws(()=>send('a','c'),/SLOW_DOWN/);
  assert.equal(call('b','inbox').items[0].preview,undefined);
  const list=call('b','inbox',{preview:true});
  assert.equal(list.requestCount,1);
  assert.equal(list.items[0].preview,'Private test');
  assert.equal(call('b','contact',{peer:handle('a')}).thread,thread);
  assert.deepEqual(call('c','inbox',{preview:true}).items,[]);
  const seq=call('b','thread',{thread}).items[0].seq;
  assert.throws(()=>call('b','seen',{thread,seq}),/FORBIDDEN/);
  assert.throws(()=>send('b','a'));
  call('b','block',{peer:handle('a')});
  assert.equal(call('a','contact',{peer:handle('b')}).available,false);
  assert.throws(()=>send('a','b'));
  assert.equal(call('b','inbox',{preview:true}).requestCount,0);
  call('c','preferences',{requests:'nobody',alerts:false,citations:false});
  assert.equal(call('a','contact',{peer:handle('c')}).available,false);
});
