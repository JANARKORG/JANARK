import { participate, privateView } from './participation.mjs';
import { capabilities } from './access.mjs';

export const commands = [
  ['POST','communities/{publicId}/join','join','membership'],
  ['POST','communities/{publicId}/cancel','cancel','exits'],
  ['POST','communities/{publicId}/leave','leave','exits'],
  ['PUT','communities/{publicId}/follow','follow','follow'],
  ['DELETE','communities/{publicId}/follow','unfollow','exits'],
  ['POST','communities/{publicId}/requests/{requestId}/decision','decision','approvals'],
  ['PUT','events/{publicId}/registration','register','registration'],
  ['DELETE','events/{publicId}/registration','withdraw','exits']
];
const routes=commands.map(([method,path,action,gate])=>({
  method,action,gate,
  pattern:new RegExp('^/api/'+path.replaceAll(/\{\w+\}/g,'([a-zA-Z0-9_-]{1,100})')+'$')
}));
const deny=(status,code)=>Response.json({code},{status,headers:{'Cache-Control':'private, no-store'}});

// Inject the Janark server's guardAnonymousWrite and resolveSessionFromRequest.
// No browser-controlled fields are used for authentication or capability grants.
export async function participationRoute(req,host) {
  try {
    const url=new URL(req.url);
    const params=url.searchParams;
    const allowed=["cursor","limit"];
    if(url.pathname==="/api/communities/mine")allowed.push("following");
    if(url.search && (req.method!=="GET" || [...params.keys()].some(k=>!allowed.includes(k) || params.getAll(k).length!==1) ||
        (params.has("following") && params.get("following")!=="1"))) return deny(400,'INVALID_INPUT');
    const {pathname}=url;
    const {db,context,resolveSessionFromRequest,guardAnonymousWrite}=host;
    if(req.method==='GET') {
      const mine=pathname.match(/^\/api\/(communities|events)\/mine$/);
      const requests=pathname.match(/^\/api\/communities\/([a-zA-Z0-9_-]{1,100})\/manage\/requests$/);
      if(!mine && !requests) return deny(404,'NOT_FOUND');
      const session=await resolveSessionFromRequest(req);
      return privateView({db,context,session,cursorKey:host.cursorKey},{following:params.has("following"),cursor:url.searchParams.get('cursor'),limit:url.searchParams.get('limit')??'20',view:mine?.[1]??'requests',publicId:requests?.[1]});
    }
    const route=routes.find(r=>r.method===req.method && r.pattern.test(pathname));
    if(!route) return deny(404,'NOT_FOUND');
    const [,publicId,requestId]=pathname.match(route.pattern);
    const grants=capabilities(context);
    const scope=pathname.startsWith('/api/events/')?grants.events:grants.communities;
    if(!grants.exits || (route.gate!=='exits' && !scope[route.gate])) return deny(503,'CAPABILITY_OFF');
    const key=req.headers.get('idempotency-key');
    if(!key || !/^[\w-]{16,100}$/.test(key)) return deny(400,'INVALID_INPUT');
    if(req.body && req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')
      return deny(400,'INVALID_INPUT');
    const body=req.body?await req.json().catch(()=>null):{};
    if(!body || typeof body!=='object' || Array.isArray(body)) return deny(400,'INVALID_INPUT');
    const {turnstileToken,...input}=body;
    let action=route.action;
    if(action==='decision') {
      if(!['approve','reject'].includes(input.decision) || 'requestId' in input) return deny(400,'INVALID_INPUT');
      action=input.decision;
      delete input.decision;
      input.requestId=requestId;
    }
    const session=await resolveSessionFromRequest(req);
    if(!session) return deny(401,'VERIFY_REQUIRED');
    // Guard mutates its body with a private voterKey. Never forward that copy.
    const gate=await guardAnonymousWrite({req,action:'participation-'+action,body:{...input,turnstileToken},
      phoneRequired:true,requireTurnstile:true,limit:30,windowMs:3600000});
    if(!gate.ok) return gate.status===429?deny(429,'RATE_LIMITED'):deny(403,'NOT_ALLOWED');
    if(!gate.voterKey || gate.voterKey!==session.phoneHash) return deny(401,'VERIFY_REQUIRED');
    return participate({db,context,session,guard:{origin:true,challenge:true,rateAllowed:true}},
      {action,publicId,key,input});
  } catch {
    return deny(503,'UNAVAILABLE');
  }
}
