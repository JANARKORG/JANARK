import { commands } from './routes.mjs';
import communities from './communities.json' with { type: 'json' };
import events from './events.json' with { type: 'json' };

const text = {type:'string',minLength:1};
const choice = values => ({type:'string',enum:values});
const object = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const date = {type:'string',pattern:'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$'};
const schemas = {
  Community: object({
    publicId:text, slug:{type:'string',pattern:'^[a-z0-9]+(-[a-z0-9]+)*$'},
    name:text, description:text, purpose:choice(communities.purposes),
    category:choice(Object.keys(communities.categories)), scope:choice(communities.scopes),
    membership:choice(['open','approval']),provenance:choice(['janark','citizen','verified-organisation']),
  }),
  Event: object({
    publicId:text, title:text, format:choice(Object.keys(events.formats)), purpose:text,
    organiserLabel:text, provenance:choice(['external','citizen','verified-organisation']),
    startsAt:date, endsAt:date, timeZone:text,
    schedule:choice(['scheduled','postponed','cancelled','completed']),
  }),
  Error: object({error:text,code:choice(['INVALID_INPUT','NOT_FOUND','CAPABILITY_OFF','UNAVAILABLE'])}),
};
const paths = {};
for (const [kind,base,param] of [['Community','communities','by-slug/{slug}'],['Event','events','{publicId}']]) {
  const key = kind === 'Community' ? 'slug' : 'publicId';
  const ref = name => ({$ref:'#/components/schemas/'+name});
  const response = name => ({description:name,content:{'application/json':{schema:ref(name)}}});
  schemas[kind+'Page'] = object({items:{type:'array',items:ref(kind),maxItems:50},nextCursor:{type:['string','null']}});
  const query = (name,schema=text) => ({name,in:'query',schema});
  paths['/api/'+base] = {get:{
    operationId:'list'+kind+'Cards',
    parameters:[query('q',{...text,maxLength:120}),query('limit',{type:'integer',minimum:1,maximum:50,default:20}),query('cursor'),query('category'),query('place',{...text,maxLength:100}),
      ...(kind==='Community'?[query('membership'),query('sort',choice(['recent']))]:
        [query('date'),query('from'),query('until'),query('organiser'),query('registration',choice(['open'])),query('community')])],
    responses:{200:response(kind+'Page'),400:response('Error'),503:response('Error')},
  }};
  paths['/api/'+base+'/'+param] = {get:{
    operationId:'get'+kind+'Card',parameters:[{in:'path',name:key,required:true,schema:text}],
    responses:{200:response(kind),...(kind==='Community'?{307:{description:'Current public slug'}}:{}),404:response('Error'),503:response('Error')},
  }};
}
const confirmation={type:'boolean',const:true};
const version={type:'integer',minimum:1};
const inputs={
  join:object({confirmed:confirmation,ruleVersion:version}),
  follow:object({confirmed:confirmation}),
  register:object({confirmed:confirmation,version}),
  cancel:object({requestId:text}),
  decision:{oneOf:[object({decision:choice(['approve'])}),
    object({decision:choice(['reject']),reason:choice(['rules','scope','duplicate','safety'])})]}
};
const json=schema=>({'application/json':{schema}});
const privateError={description:'Action refused',content:json(object({code:text}))};
const params=path=>[...path.matchAll(/\{(\w+)\}/g)].map(([,name])=>({name,in:'path',required:true,schema:text}));
const session=[{session:[]}];
for(const [method,path,action] of commands) {
  const operations=paths['/api/'+path]??={};
  const input=inputs[action]??object({});
  for(const variant of input.oneOf??[input]) variant.properties.turnstileToken=text;
  const success={description:'Original command receipt. Refetch private state after replay.',
    content:json(object({state:text,replayed:{type:'boolean'}}))};
  operations[method.toLowerCase()]={
    operationId:action,security:session,
    parameters:[...params(path),{name:'Idempotency-Key',in:'header',required:true,
      schema:{type:'string',pattern:'^[a-zA-Z0-9_-]{16,100}$'}}],
    requestBody:{required:Boolean(inputs[action]),content:json(input)},
    responses:{200:success,...(['join','register'].includes(action)?{202:success}:{}),default:privateError}
  };
}
for(const [path,operationId,properties] of [
  ['communities/mine','myCommunities',{publicId:text,name:text,slug:text,joined:{type:'boolean'},following:{type:'boolean'},requestId:{type:['string','null']}}],
  ['events/mine','myRegistrations',{publicId:text,title:text,startsAt:text,schedule:text}],
  ['communities/{publicId}/manage/requests','joinRequests',{requestId:text,anonId:text,ruleVersion:version}]
]) {
  paths['/api/'+path]={get:{operationId,security:session,parameters:[...params(path),...(operationId==='myCommunities'?[{in:'query',name:'following',schema:{type:'string',const:'1'}}]:[]),{in:'query',name:'cursor',schema:text},{in:'query',name:'limit',schema:{type:'integer',minimum:1,maximum:50}}],
    responses:{200:{description:'Private view',content:json(object({items:{type:'array',items:object(properties)},nextCursor:{type:['string','null']}}))},default:privateError}}};
}
const id={type:'string',pattern:'^[a-zA-Z0-9_-]{1,100}$'};
const optionalText={type:'string',maxLength:600};
const actionBody=(action,required={},optional={})=>({
  ...object({action:{const:action},...required}),properties:{action:{const:action},...required,...optional}
});
const workspaceResult={description:'Account-scoped view or command receipt',content:json({type:'object'})};
for(const kind of ['communities','events']){
  const group=kind==='communities';
  const root='/api/'+kind;
  const data=group?object({name:text,description:text,category:choice(Object.keys(communities.categories)),
    membership:choice(['open','approval']),purpose:choice(communities.purposes),scope:choice(communities.scopes),
    rules:text,place:optionalText}):{type:'object',additionalProperties:false,
    required:['title','format','purpose','startsAt','endsAt','publicArea','guidelines','safety','accessibility','registration','provenance','claimStatus'],
    properties:{title:text,format:choice(Object.keys(events.formats)),purpose:text,startsAt:text,endsAt:text,
      publicArea:text,guidelines:text,safety:text,accessibility:text,registration:choice(['none','open','approval']),
      provenance:choice(['external','citizen','verified-organisation']),claimStatus:choice(events.claimStates),
      demands:optionalText,authorities:optionalText,source:optionalText,advisory:optionalText,capacity:optionalText}};
  const revision={id,version};
  const operations=[
    actionBody('save',{data},{...revision,confirmed:{type:'boolean'}}),
    actionBody('submit',{data,confirmed:confirmation},revision),
    ...['approveDraft','changes','rejectDraft'].map(a=>actionBody(a,{...revision,reason:text},{slug:{type:['string','null']},sensitive:{type:'boolean'}})),
    ...['appeal','dismiss','restrict','restore'].map(a=>actionBody(a,{id,caseId:id,reason:text})),
    ...Object.entries({report:{reason:text},announcement:{text},record:{url:id},hide:{entryId:id},unlink:{other:id},
      ...(group?{rules:{text},transfer:{handle:text},acceptTransfer:{},moderator:{handle:text},revoke:{handle:text},archive:{},accept:{other:id},resource:{text,url:text}}:
        {summary:{text},propose:{other:id},postponed:{},completed:{},cancelled:{},reschedule:{start:text,end:text},saved:{enabled:{type:'boolean'}},interested:{enabled:{type:'boolean'}},admit:{requestId:id},decline:{requestId:id}})})
      .map(([action,props])=>actionBody(action,{...revision,...props}))
  ];
  if(!group)operations.push(actionBody('removePreference',{id,text:choice(['saved','interested'])}));
  const responses={200:workspaceResult,default:privateError};
  paths[root+'/workspace']={
    get:{operationId:kind+'Workspace',parameters:[{in:'query',name:'cards',schema:{type:'string',pattern:'^[a-zA-Z0-9_-]{1,100}(,[a-zA-Z0-9_-]{1,100}){0,11}$'}}],responses},
    post:{operationId:kind+'Command',security:session,parameters:[{name:'Idempotency-Key',in:'header',required:true,schema:{type:'string',pattern:'^[a-zA-Z0-9_-]{16,100}$'}}],
      requestBody:{required:true,content:json({oneOf:operations})},responses}
  };
  paths[root+'/workspace/{publicId}']={get:{operationId:kind+'DetailState',parameters:params('{publicId}'),responses}};
  paths[root+'/privacy']={get:{operationId:kind+'PrivacyControls',security:session,responses}};
}
paths['/api/communities/availability']={get:{operationId:'developmentAvailability',responses:{200:{description:'Current local exposure',content:json(object({communities:{type:'boolean'},events:{type:'boolean'},expiresAt:text,registry:{type:"boolean"},exits:{type:'boolean'},actions:{type:'object'}}))},default:privateError}}};
export const contract = {openapi:'3.1.0',info:{title:'Janark participation previews',version:'0.2.0'},paths,components:{schemas,securitySchemes:{session:{type:'apiKey',in:'cookie',name:'janark_sid'}}}};

// Only call after the SQL visibility and publication checks. Discard every
// field outside the public schema, even when a query selected a full row.
export function card(kind,row) {
  if (!['Event','Community'].includes(kind)) throw new TypeError('Unknown resource');
  return Object.fromEntries(schemas[kind].required.map(key=>[key,row[key]]));
}
