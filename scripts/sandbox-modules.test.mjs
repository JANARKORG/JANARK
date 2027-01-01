import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { history } from './sqlite-preflight.mjs';
import { upgrade } from './sandbox-modules.mjs';

test('sandbox upgrade preserves profiles, rejects unknown reviewers and drift, and restarts safely',async t=>{
  const dir=mkdtempSync(tmpdir()+'/trial-modules-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=dir+'/test.db';
  const db=new DatabaseSync(file);
  t.after(()=>db.close());
  db.exec('CREATE TABLE _prisma_migrations(migration_name TEXT, checksum TEXT, finished_at TEXT, rolled_back_at TEXT)');
  for(const name of history){
    const sql=readFileSync('prisma/migrations/'+name+'/migration.sql','utf8');
    db.exec(sql);
    db.prepare('INSERT INTO _prisma_migrations VALUES(?,?,CURRENT_TIMESTAMP,NULL)').run(name,createHash('sha256').update(sql).digest('hex'));
  }
  db.exec("INSERT INTO PhoneIdentity(id,phoneHash,anonId,phoneHint) VALUES('test','hash','jn-test0001','Temporary')");
  await assert.rejects(upgrade(file,'missing'),/Unknown trial/);
  await upgrade(file,'test');
  await upgrade(file,'test');
  assert.equal(db.prepare('SELECT anonId FROM PhoneIdentity').get().anonId,'jn-test0001');
  db.exec('CREATE TABLE unexpected(id TEXT)');
  await assert.rejects(upgrade(file,'test'),/Unexpected sandbox/);
});
