import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv/dist/2020.js';
import { capabilities } from '../../apps/web/src/lib/participation/access.mjs';
import defaults from '../../apps/web/src/lib/participation/features.json' with {type:'json'};
import { card, contract } from '../../apps/web/src/lib/participation/contract.mjs';

const platform={flags:true,moderation:true,auth:true,publicWrites:true,publishing:true,follows:true};
const now=Date.parse('2027-01-01T01:00:00Z');
function setup(deployment='development') {
  const policy=structuredClone(defaults);
  const env=policy.environments[deployment];
  env.issuedAt='2027-01-01T00:00:00Z';
  env.expiresAt='2027-01-02T00:00:00Z';
  return {env,input:{policy,platform,now,deployment}};
}

for(const name of ['development','internal','public']) test(name+' isolated defaults and bridge',()=>{
  const {env,input}=setup(name);
  input.tester=true;
  assert.ok(!capabilities({...input,policy:defaults}).events.browse);
  env.events.browse=env.events.communityLinks=true;
  assert.equal(capabilities(input).events.browse,true);
  assert.equal(capabilities(input).bridge,false);
  env.communities.browse=true;
  assert.equal(capabilities(input).bridge,false);
  env.communities.eventLinks=true;
  assert.equal(capabilities(input).bridge,true);
  env.events.browse=false;
  assert.equal(capabilities(input).communities.browse,true);
  assert.equal(capabilities(input).bridge,false);
  const other=name==='public'?'internal':'public';
  assert.ok(!capabilities({...input,deployment:other}).communities.browse);
  if(name==='internal') assert.ok(!capabilities({...input,tester:false}).communities.browse);
});

test('unknown keys, versions, malformed flags, stale dates and absent grants fail closed',()=>{
  for(const corrupt of [
    (e,i)=>i.policy.version='other', e=>e.events.extra=true, e=>delete e.events.registration,
    e=>e.communities.membership=1,e=>e.expiresAt='2027-01-01T01:00:00Z',
    e=>e.issuedAt='2027-01-01T02:00:00Z', e=>e.issuedAt=null,
    (e,i)=>i.deployment='preview',(e,i)=>i.platform={flags:true},
  ]) {
    const {env,input}=setup();
    env.events.browse=true;
    corrupt(env,input);
    assert.ok(!capabilities(input).events.browse);
  }
});

test('platform stops outrank local opt-in and sensitive registration stays closed',()=>{
  const {env,input}=setup();
  for(const flags of [env.communities,env.events]) for(const key in flags) flags[key]=true;
  assert.equal(capabilities(input).events.sensitiveRegistration,false);
  assert.equal(capabilities(input).communities.posting,true);
  const paused=capabilities({...input,platform:{...platform,publicWrites:false}});
  assert.equal(paused.communities.posting,false);
  assert.equal(paused.events.registration,false);
  assert.equal(paused.events.publication,false);
});

const fixtures={
  Community:{publicId:'cm-test',slug:'synthetic-topic',name:'Fixture',description:'Synthetic',purpose:'interest',
    category:'health',scope:'none',membership:'approval',provenance:'citizen'},
  Event:{publicId:'ev-test',title:'Fixture',format:'sit-in',purpose:'Synthetic',
    organiserLabel:'jn-test',provenance:'citizen',startsAt:'2027-01-01T00:00:00Z',
    endsAt:'2027-01-01T03:00:00Z',timeZone:'Asia/Kolkata',schedule:'scheduled'}
};
for(const [kind,row] of Object.entries(fixtures)) test(kind+' public schema and private field exclusions',()=>{
  const validate=new Ajv().compile({$defs:contract.components.schemas,$ref:'#/$defs/'+kind});
  assert.ok(validate(row));
  for(const key of ['id','organiserId','actorRef','sessionId','phoneHash','phone','members','attendance','participantCount','sensitive','registration','privateLocation']) {
    const raw={...row,[key]:'hidden'};
    assert.equal(validate(raw),false);
    assert.deepEqual(card(kind,raw),row);
  }
});

test('private contract rejects forged identities and unconfirmed actions',()=>{
  const ajv=new Ajv();
  const schema=contract.paths['/api/communities/{publicId}/join'].post.requestBody.content['application/json'].schema;
  const validate=ajv.compile(schema);
  const join={confirmed:true,ruleVersion:1};
  assert.ok(validate(join));
  assert.ok(!validate({...join,accountId:'forged'}));
  assert.ok(!validate({...join,confirmed:false}));
  const queue=contract.paths['/api/communities/{publicId}/manage/requests'].get;
  const accepts=ajv.compile(queue.responses[200].content['application/json'].schema);
  const row={requestId:'test',anonId:'jn-test',ruleVersion:1};
  assert.ok(accepts({nextCursor:null,items:[row]}));
  assert.ok(!accepts({nextCursor:null,items:[{...row,phoneHash:'hidden'}]}));
});

test('workspace payloads are module-specific and never accept identity overrides',()=>{
  for(const kind of ['communities','events']){
    const schema=contract.paths['/api/'+kind+'/workspace'].post.requestBody.content['application/json'].schema;
    const valid=new Ajv().compile(schema);
    const common={action:'announcement',text:'test',id:'test',version:1};
    assert.ok(valid(common));
    assert.ok(!valid({...common,reviewer:true}));
    assert.equal(valid({action:'reschedule',start:'test',end:'test',id:'test',version:1}),kind==='events');
  }
});
