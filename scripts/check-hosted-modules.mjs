import assert from 'node:assert/strict';
const site='https://janark.org';
let failed=false;
async function check(name, fn){
  try { await fn(); console.log('PASS',name); }
  catch(error){ failed=true; console.error('FAIL',name,error.message.slice(0,150)); }
}
await check('Quick share shortcut',async()=>{
  const response=await fetch(site+'/unreleased',{signal:AbortSignal.timeout(10000)});
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(/<a(?=[^>]*aria-label="Quick share")(?=[^>]*href="\/unreleased\/share\/new")/.test(html));
});
for(const slug of ['share/new','memes/new','notice/new','issues/new','communities','events','notifications','messages','login','feed/new','reports/new','vote/new','petitions/new','settings']){
  await check(slug,async()=>{
    const response=await fetch(site+'/unreleased/'+slug,{redirect:'error',signal:AbortSignal.timeout(10000)});
    assert.equal(response.status,200);
    const html=await response.text();
    assert.ok(html.includes('<html')&&!html.includes('NEXT_HTTP_ERROR_FALLBACK;404')&&!html.includes('NEXT_REDIRECT'),'Page failed during rendering');
  });
}
for(const path of ['communities/availability','events/workspace','communities/workspace','civic-directory','feed?limit=3','follow/suggestions']){
  await check(path,async()=>{
    const response=await fetch(site+'/api/'+path,{signal:AbortSignal.timeout(10000)});
    assert.equal(response.status,200);
    const body=await response.json();
    if(path.endsWith('availability')) assert.ok(body.communities&&body.events&&body.registry&&body.exits);
    if(path.startsWith('feed')) assert.ok(Array.isArray(body.posts));
  });
}
await check('guest inbox denied',async()=>{
  const r=await fetch(site+'/api/communication',{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:JSON.stringify({op:'summary'}),signal:AbortSignal.timeout(10000)});
  assert.equal(r.status,401);
});
if(failed)process.exitCode=1;
