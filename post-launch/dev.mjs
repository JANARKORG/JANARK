import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
import {rmSync,existsSync,mkdtempSync,cpSync,readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {maintain} from './maintenance.mjs';
import features from '../apps/web/src/lib/participation/features.json' with {type:'json'};

const port=Number(process.env.PARTICIPATION_PORT??3317);
if (!Number.isInteger(port)||port<1024||port>65535) throw Error('Invalid port');
const temp=mkdtempSync(join(tmpdir(),'janark-participation-'));
const file=join(temp,'local.db');
const db=new DatabaseSync(file);
db.exec("CREATE TABLE PreviewMigration(name TEXT PRIMARY KEY, checksum TEXT NOT NULL)");
for(const root of ['prisma/migrations','post-launch/migrations']) {
  for(const dir of readdirSync(root).filter(d=>/^\d+_/.test(d)).sort()) {
    const sql=readFileSync(join(root,dir,'migration.sql'),'utf8');
    if(root==='post-launch/migrations') db.exec('BEGIN IMMEDIATE');
    db.exec(sql);
    db.prepare('INSERT INTO PreviewMigration VALUES (?,?)').run(dir,createHash('sha256').update(sql).digest('hex'));
    if(root==='post-launch/migrations') db.exec('COMMIT');
  }
}
const salt=randomBytes(32).toString('hex');
const reviewer='dev-reviewer';
db.prepare("INSERT INTO PhoneIdentity(id,phoneHash,anonId,phoneHint) VALUES (?,?,'jn-review01','00')").run(reviewer,createHash('sha256').update(salt+':910000000000').digest('hex'));
for(const [i,phone] of ['0000000003','0000000004'].entries()){
  db.prepare("INSERT INTO PhoneIdentity(id,phoneHash,anonId,phoneHint) VALUES (?,?,?,?)").run('fixture-'+i,createHash('sha256').update(salt+':91'+phone).digest('hex'),'jn-fixture'+i,phone.slice(-2));
}
db.exec("INSERT INTO CivicPlace(id,source,sourceId,name,level) VALUES ('test-city','synthetic','city','Test City','city'),('test-ward','synthetic','ward','Test Ward','ward')");
const network=process.argv.includes('--network');
const users=network?(await import('./seed-network.mjs')).networkIdentities(db,salt):null;
db.close();
setInterval(()=>{
  const local=new DatabaseSync(file);
  try {maintain(local)}catch {console.warn('Preview retention retry scheduled')}finally{local.close()}
},60000).unref();
const profile=features.environments.development;
const date=ts=>new Date(ts).toISOString().replace(/\.\d+Z$/,'Z');
profile.issuedAt=date(Date.now());
profile.expiresAt=date(Date.now()+8*3600000);
profile.privacyExits=true;
for(const key of 'browse discoverySearch membership approvals follow posting associations requests moderation management ownership announcements resources eventLinks'.split(' ')) profile.communities[key]=true;
for(const key of 'browse search submissions review publication updates registration privatePreferences records communityLinks outcomes'.split(' ')) profile.events[key]=true;
cpSync('config/communication.preview.json',join(temp,'communication.json'));
writeFileSync(join(temp,'policy.json'),JSON.stringify(features));
mkdirSync('.next',{recursive:true});
const workspace=mkdtempSync(resolve('.next/janark-preview-'));
for(const part of ['config','apps/web/src','apps/web/node_modules','apps/web/public','apps/web/tsconfig.json','apps/web/next.config.ts','apps/web/postcss.config.mjs','apps/web/package.json','prisma/schema.prisma','package.json']) {
  cpSync(part,join(workspace,part),{recursive:true});
}
// Exclude generated caches from Tailwind scanning in the ignored snapshot.
const css=join(workspace,'apps/web/src/app/globals.css');
writeFileSync(css,readFileSync(css,'utf8').replace('@import "tailwindcss";','@import "tailwindcss" source("../");'));
const origin='http://localhost:'+port;
console.log('Disposable preview',origin,temp);
const cached=resolve('node_modules/.cache/mongodb-memory-server/mongod-arm64-darwin-8.2.6');
if(process.platform==='darwin'&&process.arch==='arm64'&&existsSync(cached)) process.env.MONGOMS_SYSTEM_BINARY??=cached;
process.env.MONGOMS_RUNTIME_DOWNLOAD='false';
const {MongoMemoryServer}=await import('mongodb-memory-server');
const mongo=process.env.JANARK_TEST_MONGO_OFFLINE==='1'?null:await MongoMemoryServer.create({instance:{ip:'127.0.0.1',dbName:'isolated'}});
const seed=network||process.argv.includes('--seed');
const marker=randomBytes(20).toString('hex');
if(seed) writeFileSync(join(workspace,'apps/web/public',marker+'.txt'),marker);
const child=spawn(process.execPath,[resolve('node_modules/next/dist/bin/next'),'dev','-H','localhost','-p',String(port)],{
  cwd:join(workspace,'apps/web'),stdio:'inherit',env:{
    PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'development',NEXT_TELEMETRY_DISABLED:'1',
    NEXT_PUBLIC_JANARK_COMMUNICATION_PREVIEW:'1',EXPOSE_DEV_OTP:'1',NEXT_PUBLIC_SITE_URL:origin,DATABASE_URL:'file:'+file,
    PHONE_HASH_SALT:salt,JANARK_REVIEWER_IDS:reviewer+",fixture-0",JANARK_DEV_ORG:"fixture-1",JANARK_PARTICIPATION_DIR:temp,
    JANARK_DISABLE_FEATURES:'telemetry',MONGODB_URI:mongo?.getUri('isolated')??'mongodb://127.0.0.1:1/isolated',
    JANARK_PREVIEW_MESSAGE_KEY:randomBytes(32).toString('hex'),JANARK_CURSOR_KEY:randomBytes(32).toString('hex')
  }
});
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>child.kill(signal));
child.on('exit',async code=>{await mongo?.stop();
  rmSync(temp,{recursive:true,force:true});
  rmSync(workspace,{recursive:true,force:true});
  process.exitCode=process.exitCode||code||0});

if(seed){
  try {
    if(!mongo) throw Error('Seed mode requires the disposable MongoDB server');
    const {seedPreview}=await import('./seed-preview.mjs');
    if(network){
      await (await import('./seed-network.mjs')).seedNetwork(port,marker,child,users);
      const cleanup=new DatabaseSync(file);
      cleanup.exec("DELETE FROM AuthSession WHERE id GLOB 'fixture-*'");
      cleanup.close();
    }else await seedPreview(port,marker,child);
  } catch(error) {
    console.error('Preview seed failed',error);
    process.exitCode=1;
    child.kill('SIGTERM');
  }
}
