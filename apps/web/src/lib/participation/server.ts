import { hostedModules, moduleReviewers, sandboxPolicy } from './runtime';
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { capabilities as platform } from '@/lib/capabilities';
import { guardAnonymousWrite } from '@/lib/anti-bot';
import { resolveSessionFromRequest } from '@/lib/session';
import { publicSource } from '@/lib/linked-cards';
import { capabilities } from './access.mjs';
import { directory } from './directory.mjs';
import { participationRoute } from './routes.mjs';
import { workspaceRoute } from './workspace.mjs';

const closed=()=>Response.json({code:'FEATURE_DISABLED'},{status:503,headers:{'Cache-Control':'no-store'}});
export async function handle(req:Request) {
  const hosted=hostedModules();
  const root=process.env.JANARK_PARTICIPATION_DIR || '';
  if(hosted ? req.headers.get('host')!=='janark.org' : process.env.NODE_ENV!=='development'||!root||!root.includes('/janark-participation-')||
    process.env.DATABASE_URL!=='file:'+join(root,'local.db')||
    req.headers.get('host')!==new URL(process.env.NEXT_PUBLIC_SITE_URL||'http://invalid').host ||
    !req.headers.get('host')?.startsWith('localhost:')) return closed();
  let db:Database.Database|undefined;
  try {
    const deployment=hosted?'public':'development';
    const context={deployment,policy:hosted?sandboxPolicy:JSON.parse(readFileSync(join(root,'policy.json'),'utf8')),platform:platform().features};
    const access=capabilities(context);
    const path=new URL(req.url).pathname;
    if(path==='/api/communities/availability') return Response.json({
      communities:'browse' in access.communities && !!access.communities.browse,events:'browse' in access.events && !!access.events.browse,registry:true,exits:'exits' in access && !!access.exits,actions:{communities:access.communities,events:access.events},expiresAt:context.policy.environments[deployment].expiresAt
    },{headers:{'Cache-Control':'no-store'}});
    db=new Database(hosted?'/data/sandbox.db':join(root,'local.db'),{fileMustExist:true});
    db.pragma('foreign_keys=ON');
    const host={db,organisations:!hosted && process.env.JANARK_DEV_ORG?{[process.env.JANARK_DEV_ORG]:"Synthetic organisation"}:{},context,guardAnonymousWrite,resolveSessionFromRequest,publicSource,
      reviewers:moduleReviewers(),cursorKey:process.env.JANARK_CURSOR_KEY};
    if(path.includes('/workspace')||path.endsWith('/privacy')) return await workspaceRoute(req,host);
    if(req.method==='GET'&&!path.endsWith('/mine')&&!path.endsWith('/manage/requests')) return directory(req,host);
    return await participationRoute(req,host);
  }catch{return closed()}finally{db?.close()}
}
