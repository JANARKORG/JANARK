import { DatabaseSync, backup } from 'node:sqlite';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectSnapshot } from './sqlite-preflight.mjs';

const names = ['001_communities','002_events','003_participation','004_custody','005_communication'];
const migrations = names.map(name => readFileSync('post-launch/migrations/'+name+'/migration.sql','utf8'));
const checksum = createHash('sha256').update(JSON.stringify(migrations)).digest('hex');
const extension = migrations.join('\n') + '\nCREATE TABLE TrialSchema(checksum TEXT PRIMARY KEY);';

export async function upgrade(file, reviewer) {
  if (!existsSync(file) || !reviewer) throw Error('Missing sandbox database or reviewer');
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE');
    if (!db.prepare("SELECT 1 FROM PhoneIdentity WHERE id=? AND phoneHint='Temporary'").get(reviewer))
      throw Error('Unknown trial reviewer');
    const installed = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='TrialSchema'").get();
    if (inspectSnapshot(file, installed ? extension : '').status !== 'migration-managed-current')
      throw Error('Unexpected sandbox schema or history');
    if (!installed) {
      const target = mkdtempSync(file+'.before-modules-')+'/backup.db';
      const source = new DatabaseSync(file,{readOnly:true});
      try { await backup(source,target); } finally { source.close(); }
      if (inspectSnapshot(target).status !== 'migration-managed-current') throw Error('Backup check failed');
      db.exec(extension);
      db.prepare('INSERT INTO TrialSchema VALUES (?)').run(checksum);
    }
    if (db.prepare('SELECT checksum FROM TrialSchema').get()?.checksum !== checksum ||
        db.prepare('PRAGMA foreign_key_check').get()) throw Error('Invalid module migration');
    db.exec('COMMIT');
  } finally { db.close(); }
  if (inspectSnapshot(file,extension).status !== 'migration-managed-current') throw Error('Module check failed');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const env=process.env;
  if(env.DATABASE_URL!=='file:/data/sandbox.db'||env.JANARK_PUBLIC_SANDBOX!=='jan-2027'||
    env.NEXT_PUBLIC_SITE_URL!=='https://janark.org'||env.NEXT_PUBLIC_JANARK_TRIAL_MODULES!=='1'||
    !/^[a-f0-9]{64}$/.test(env.JANARK_PREVIEW_MESSAGE_KEY||'')||
    !/^[a-f0-9]{64}$/.test(env.JANARK_CURSOR_KEY||'')||
    env.JANARK_CURSOR_KEY===env.JANARK_PREVIEW_MESSAGE_KEY) throw Error('Invalid trial module settings');
  await upgrade('/data/sandbox.db',env.JANARK_TRIAL_REVIEWER_ID);
}
