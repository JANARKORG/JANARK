import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

test('Prisma shape matches combined candidate SQL on a disposable restore',t=>{
  const root=fileURLToPath(new URL('../../',import.meta.url));
  const temp=mkdtempSync(join(tmpdir(),'janark-modules-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const schema=join(temp,'schema.prisma');
  const config=join(temp,'prisma.config.ts');
  const file=join(temp,'fixture.db');
  const base=join(root,'prisma/migrations');
  const text=path=>readFileSync(path,'utf8');
  const fragment=(module,name)=>text(join(root,'post-launch',module,name));
  const original=text(join(root,'prisma/schema.prisma'));
  assert.ok(original.includes('model PhoneIdentity {'));
  const combined=original.replace('model ContentFlag {','model ContentFlag {\n  ParticipationCase ParticipationCase[]')
    .replace('model PhoneIdentity {',`model PhoneIdentity {
  CommAccess                                                     CommAccess[]
  CommAlert_CommAlert_actorToPhoneIdentity                       CommAlert[]            @relation("CommAlert_actorToPhoneIdentity")
  CommAlert_CommAlert_recipientToPhoneIdentity                   CommAlert[]            @relation("CommAlert_recipientToPhoneIdentity")
  CommBlock_CommBlock_peerToPhoneIdentity                        CommBlock[]            @relation("CommBlock_peerToPhoneIdentity")
  CommBlock_CommBlock_accountToPhoneIdentity                     CommBlock[]            @relation("CommBlock_accountToPhoneIdentity")
  CommPolicy                                                     CommPolicy?
  CommReport                                                     CommReport[]
  CommSeat                                                       CommSeat[]
  CommThread_CommThread_recipientToPhoneIdentity                 CommThread[]           @relation("CommThread_recipientToPhoneIdentity")
  CommThread_CommThread_senderToPhoneIdentity                    CommThread[]           @relation("CommThread_senderToPhoneIdentity")
  CivicEvent CivicEvent[]
  CommunityFollow CommunityFollow[]
  CommunityJoinRequest CommunityJoinRequest[]
  CommunityMembership CommunityMembership[]
  CommunityTransfer_CommunityTransfer_toAccountToPhoneIdentity CommunityTransfer[] @relation("CommunityTransfer_toAccountToPhoneIdentity")
  CommunityTransfer_CommunityTransfer_fromAccountToPhoneIdentity CommunityTransfer[] @relation("CommunityTransfer_fromAccountToPhoneIdentity")
  EventPreference EventPreference[]
  EventRegistration EventRegistration[]
  ParticipationDraft ParticipationDraft[]
  ParticipationEntry ParticipationEntry[]
  RegistrationDecision RegistrationDecision[]`);
  writeFileSync(schema,[combined,...['events','communities','shared','communication'].map(m=>fragment(m,'models.prisma'))].join('\n'));
  writeFileSync(config,'export default {schema:"./schema.prisma",datasource:{url:process.env.DATABASE_URL}}');
  const db=new DatabaseSync(file);
  try {
    for(const name of readdirSync(base).filter(x=>/^\d+_/.test(x)).sort()) db.exec(text(join(base,name,'migration.sql')));
    const extra=join(root,'post-launch/migrations');
    for(const name of readdirSync(extra).filter(x=>/^\d+_/.test(x)).sort()) {
      const sql=text(join(extra,name,'migration.sql'));
      const before=db.prepare('SELECT count(*) n FROM sqlite_schema').get().n;
      db.exec('BEGIN IMMEDIATE');
      assert.throws(()=>db.exec(sql+'; INSERT INTO DeliberateMissingTable VALUES (1)'));
      db.exec('ROLLBACK');
      assert.equal(db.prepare('SELECT count(*) n FROM sqlite_schema').get().n,before);
      db.exec('BEGIN IMMEDIATE;'+sql+';COMMIT;');
    }
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally { db.close(); }
  const diff=execFileSync(join(root,'node_modules/.bin/prisma'),['migrate','diff','--from-config-datasource','--to-schema',schema,'--config',config,'--script'],{env:{...process.env,DATABASE_URL:'file:'+file},encoding:'utf8'});
  assert.doesNotMatch(diff,/CREATE |ALTER |DROP /i);
});
