import { hostedModules, moduleReviewers, sandboxPolicy } from '@/lib/participation/runtime';
import Database from 'better-sqlite3';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {capabilities} from '@/lib/capabilities';
import {resolveSessionFromRequest} from '@/lib/session';
import {capabilities as participation} from '@/lib/participation/access.mjs';
import {execute} from '@/lib/communication/service.mjs';
import {tokens} from '@/lib/communication/tokens.mjs';
import registry from '@/lib/civic-registry.json';
import {directory} from '@/lib/civic-registry.mjs';
import {connectMongo} from '@/lib/mongo';
import {FeedPost} from '@/lib/mongo-models';
import defaults from '../../../../../config/communication.preview.json';


const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const disabled=()=>send({code:'DISABLED'},503);
const exact=(obj,base)=>obj&&Object.keys(obj).length===Object.keys(base).length&&Object.keys(base).every(k=>typeof obj[k]===typeof base[k]);
async function mongo(b){
  const ids=typeof b.text==='string'?tokens(b.text).filter(t=>t.kind==='discussion').map(t=>t.id):[];
  const search=b.op==='search'&&b.trigger==='./'&&(!b.type||b.type==='discussion')&&typeof b.q==='string'&&/^[\p{L}\p{N}\p{M}_ -]{0,80}$/u.test(b.q)&&(b.q||b.type);
  const publication=['alerts','summary','backlinks'].includes(b.op);
  if(!search&&!ids.length&&b.op!=='thread'&&!publication)return [];
  try{
    await connectMongo();
    const filter=search?{$or:[{title:{$regex:b.q,$options:'i'}},{publicId:b.q}]}:ids.length?{publicId:{$in:ids}}:{};
    return await FeedPost.find({type:'discussion',...filter}).sort({createdAt:-1}).limit(search?12:40)
      .select(publication?'title publicId authorAnonId authorHash href body':'title publicId authorAnonId authorHash href -_id').maxTimeMS(750).lean();
  }catch{return []}
}
export async function handle(req,guardAnonymousWrite,validation){
  let db;
  try{
    const dir=process.env.JANARK_PARTICIPATION_DIR;
    const site=process.env.NEXT_PUBLIC_SITE_URL;
    const key=process.env.JANARK_PREVIEW_MESSAGE_KEY;
    const hosted=hostedModules();
    if((!hosted && (process.env.NODE_ENV!=='development'||!dir?.includes('/janark-participation-')||!site?.startsWith('http://localhost:')||process.env.DATABASE_URL!=='file:'+join(dir,'local.db')))||
      req.headers.get('host')!==new URL(site).host||req.headers.get('origin')!==site||
      !/^[0-9a-f]{64}$/.test(key||''))return disabled();
    const config=hosted?defaults:JSON.parse(readFileSync(join(dir,'communication.json'),'utf8'));
    const platform=capabilities().features;
    const policy=hosted?sandboxPolicy:JSON.parse(readFileSync(join(dir,'policy.json'),'utf8'));
    const access=participation({policy,platform,deployment:hosted?'public':'development'});
    if(!platform.auth||!platform.flags||!platform.moderation||!platform.publicWrites||!Object.hasOwn(access,'exits')||
      !exact(config,defaults)||config.version!==1||!exact(config.flags,defaults.flags)||!exact(config.limits,defaults.limits)||
      Object.entries(config.limits).some(([k,n])=>!Number.isSafeInteger(n)||n<1||n>defaults.limits[k]))return disabled();
    if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>96000)return send({code:'INVALID_INPUT'},400);
    const b=validation||await req.json().catch(()=>null);
    if(typeof b?.op!=='string'||Object.values(b).some(v=>typeof v==='object'))return send({code:'INVALID_INPUT'},400);
    const guest=['backlinks','resolve'].includes(b.op);
    const session=await resolveSessionFromRequest(req);
    if(!guest&&!session)return send({code:'VERIFY_REQUIRED'},401);
    if(!validation){
    const gate=await guardAnonymousWrite({req,body:{},action:'communication-'+(b.op==='search'?'search':'access'),phoneRequired:!guest,
      limit:b.op==='search'?config.limits.queriesPerMinute:240,windowMs:60000});
    if(!gate.ok)return send({code:'SLOW_DOWN'},gate.status||429);
    }
    const discussions=config.flags.reference?await mongo(b):[];
    db=new Database(hosted?'/data/sandbox.db':join(dir,'local.db'),{fileMustExist:true});
    db.pragma('foreign_keys=ON');
    const env={...config,session,key:Buffer.from(key,'hex'),access,resources:directory(registry).authorities,discussions,
      reviewers:moduleReviewers()};
    const result=db.transaction(()=>{
      if(validation)return execute(db,env,{...validation,op:'validate'});
      return execute(db,env,b);
    }).immediate();
    return send(result);
  }catch(e){
    if(e.status&&Number.isInteger(e.status))return send({code:e.code||e.message},e.status);
    console.warn('[communication]',e.name,e.code);
    return send({code:'UNAVAILABLE'},503);
  }finally{db?.close()}
}

export async function validatePublication(req,body){
  const text=['body','caption','description','summary','why'].map(k=>typeof body[k]==='string'?body[k]:'').join('\n');
  if(!tokens(text).some(t=>t.kind!=='tag'))return true;
  const response=await handle(req,null,{op:'validate',text});
  return response.ok;
}
