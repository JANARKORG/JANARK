import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

const base = new URL('../../prisma/migrations/', import.meta.url);
const read = url => readFileSync(url, 'utf8');
const candidate = name => read(new URL('../migrations/' + (name==='events'?'002_events':'001_communities') + '/migration.sql', import.meta.url));
function setup(t, modules, historical = false) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  for (const file of readdirSync(base).filter(f => /^\d+_/.test(f)).sort()) {
    db.exec(read(new URL(file+'/migration.sql',base)));
  }
  db.exec('PRAGMA foreign_keys=ON');
  if (historical) db.exec(`INSERT INTO CommunityShare
    (id,publicId,caption,mediaUrl,updatedAt) VALUES ('old','jnk-old','original','/local',CURRENT_TIMESTAMP)`);
  const snapshot = () => db.prepare('SELECT * FROM CommunityShare').all();
  const before = snapshot();
  for (const name of modules) {
    db.exec('BEGIN IMMEDIATE;'+candidate(name)+';COMMIT;');
  }
  assert.deepEqual(snapshot(),before);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  return db;
}

for (const order of [['communities'],['events'],['communities','events'],['events','communities']]) {
  for (const historical of [false,true]) test(order.join(' then ')+(historical?' upgrade':' clean'), t=>{
    const db = setup(t,order,historical);
    for (const [module,table] of [['communities','Community'],['events','CivicEvent']]) {
      const found = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name=?").get(table);
      assert.equal(Boolean(found),order.includes(module));
    }
  });
}

test('slug reservations, uniqueness, alias retention and rule history', t=>{
  const db = setup(t,['communities']);
  db.exec(`INSERT INTO Community(id,publicId,name,description,purpose,category,scope,membership)
    VALUES ('a','cm-a','Test','Synthetic','interest','health','none','open')`);
  const add = db.prepare("INSERT INTO CommunitySlug VALUES (?, 'a', 1)");
  for (const slug of ['mine','request','Bad','bad/slug','double--dash']) assert.throws(()=>add.run(slug),/CHECK/);
  add.run('first');
  assert.throws(()=>add.run('second'),/UNIQUE/);
  db.exec('UPDATE CommunitySlug SET current=0');
  add.run('second');
  assert.throws(()=>db.exec('DELETE FROM CommunitySlug'),/Preserve/);
  assert.throws(()=>db.exec("UPDATE Community SET state='active'"),/CHECK/);
  db.exec("INSERT INTO CommunityRule VALUES ('a',1,'original',CURRENT_TIMESTAMP)");
  assert.throws(()=>db.exec("UPDATE CommunityRule SET body='edited'"),/new rule/);
});

test('standalone event publication, privacy and cancellation',t=>{
  const db=setup(t,['events']);
  const add=db.prepare("INSERT INTO CivicEvent(id,publicId,organiserId) VALUES ('e','ev-test','actor')");
  assert.throws(()=>add.run(),/FOREIGN KEY/);
  db.exec("INSERT INTO PhoneIdentity(id,anonId,phoneHash,phoneHint) VALUES ('actor','jn-test','synthetic','00')");
  add.run();
  const publish=()=>db.exec("UPDATE CivicEvent SET approvedVersion=1,enforcement='visible'");
  assert.throws(publish,/Ineligible/);
  const insert=db.prepare(`INSERT INTO EventRevision(eventId,version,title,format,purpose,organiserLabel,provenance,startsAt,endsAt,timeZone,publicArea,guidelines,accessibility,safety,registration)
    VALUES('e',1,'Test','sit-in','Synthetic','jn-test','citizen','2027-05-01T01:00:00Z',?,'Asia/Kolkata','Public area','Test','Test','Test',1)`);
  for(const end of ['invalid','2027-04-30T12:00:00Z']) assert.throws(()=>insert.run(end),/CHECK/);
  insert.run('2027-05-01T02:00:00Z');
  assert.throws(publish,/Ineligible/);
  db.exec("UPDATE EventRevision SET review='approved'");
  assert.throws(publish,/Ineligible/);
  db.exec('UPDATE CivicEvent SET sensitive=0');
  publish();
  assert.throws(()=>db.exec("UPDATE EventRevision SET title='Changed'"),/new event/);
  db.exec("UPDATE CivicEvent SET schedule='cancelled'");
  assert.throws(()=>db.exec("UPDATE CivicEvent SET schedule='scheduled'"),/Terminal/);
});

import { directory } from '../../apps/web/src/lib/participation/directory.mjs';
import defaults from '../../apps/web/src/lib/participation/features.json' with {type:'json'};
function reader(db) {
  const policy=structuredClone(defaults);
  const profile=policy.environments.development;
  profile.issuedAt='2027-01-01T00:00:00Z';
  profile.expiresAt='2027-01-02T00:00:00Z';
  const context={policy,deployment:'development',platform:{flags:true,moderation:true},now:Date.parse('2027-01-01T06:00:00Z')};
  const read=path=>directory(new Request('https://example.invalid/api/'+path),{context,db,cursorKey:Buffer.alloc(32)});
  return {read,profile};
}
test('guest discovery, keyset pagination, aliases, fail closed and visibility on every request',async t=>{
  const db=setup(t,['communities']);
  const {profile,read}=reader(db);
  assert.equal(read('communities').status,503);
  profile.communities.browse=true;
  assert.equal(read('communities?q=test').status,503);
  profile.communities.discoverySearch=true;
  for(const id of ['a','b','c']){
    db.prepare(`INSERT INTO Community(id,publicId,name,description,purpose,category,scope,membership,state,approvedAt,coverageUntil)
      VALUES (?,?,'Test','Fixture','interest','health','city','open','active','2026-12-28','2027-01-02')`).run(id,'cm-'+id);
    db.prepare('INSERT INTO CommunitySlug VALUES (?,?,1)').run('test-'+id,id);
  }
  db.exec(`INSERT INTO CommunitySlug VALUES ('former','a',0);
    INSERT INTO CivicPlace(id,source,sourceId,name,level) VALUES ('p','test','test','City','city');
    INSERT INTO CivicPlaceAlias VALUES ('p','hi','नगर');
    INSERT INTO CommunityLocation VALUES ('a','p',null)`);
  assert.equal(read('communities/by-slug/former').headers.get('location'),'/api/communities/by-slug/test-a');
  assert.equal((await read('communities?q=नगर').json()).items.length,1);
  const first=await read('communities?limit=1').json();
  assert.equal(first.items[0].publicId,'cm-a');
  assert.equal(read('communities?q=test&cursor='+first.nextCursor).status,400);
  assert.equal(read('communities?limit=51').status,400);
  db.exec("UPDATE Community SET state='suspended' WHERE id IN ('a','b')");
  assert.equal(read('communities/by-slug/former').status,404);
  const page=await read('communities?cursor='+first.nextCursor).json();
  assert.deepEqual(page.items.map(x=>x.publicId),['cm-c']);
  assert.equal(page.nextCursor,null);
  assert.equal(read('communities?deployment=public').status,400);
  db.exec("UPDATE Community SET coverageUntil='2026-12-31'");
  assert.deepEqual((await read('communities').json()).items,[]);
});

test('standalone event search only returns the approved visible revision',async t=>{
  const db=setup(t,['events']);
  const {profile,read}=reader(db);
  profile.events.browse=profile.events.search=true;
  db.exec(`INSERT INTO PhoneIdentity(id,anonId,phoneHash,phoneHint) VALUES ('actor','jn-test','hidden','00');
    INSERT INTO CivicEvent(id,publicId,organiserId) VALUES ('e','ev-test','actor');
    INSERT INTO EventRevision(eventId,version,review,title,format,purpose,organiserLabel,provenance,startsAt,endsAt,timeZone,publicArea,guidelines,accessibility,safety)
      VALUES('e',1,'approved','Fixture','march','Synthetic','jn-test','citizen','2027-05-01T01:00:00Z','2027-05-01T02:00:00Z','Asia/Kolkata','Area','Test','Test','Test');
    UPDATE CivicEvent SET approvedVersion=1,enforcement='visible'`);
  assert.equal(read('events?communityId=other').status,400);
  const page=await read('events?q=march').json();
  assert.equal(page.items[0].publicId,'ev-test');
  assert.equal(JSON.stringify(page).includes('actor'),false);
  assert.equal(read('events/ev-test').status,200);
  db.exec("UPDATE PhoneIdentity SET anonId='jn-other' WHERE id='actor'");
  assert.equal(read('events/ev-test').status,404);
  db.exec("UPDATE PhoneIdentity SET anonId='jn-test' WHERE id='actor'");
  db.exec("UPDATE CivicEvent SET enforcement='suspended'");
  assert.equal(read('events/ev-test').status,404);
  assert.deepEqual((await read('events?q=march').json()).items,[]);
});
