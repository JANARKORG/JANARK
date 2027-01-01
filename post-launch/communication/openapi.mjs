// Emit a portable OpenAPI document with node post-launch/communication/openapi.mjs
import {pathToFileURL} from 'node:url';
const str={type:'string'}, num={type:'integer'}, bool={type:'boolean'};
const list=items=>({type:'array',items});
const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required});
const choice=(...values)=>({...str,enum:values});
const kind=choice('issue','report','petition','vote','discussion','notice','event','institution','resource','share','meme','community','user','tag','entry','comment');
const record={id:str,kind,label:str,href:str};
const links=list(obj({...record,start:num,raw:str}));
const contact={avatarId:str,id:str,peer:str,state:choice('active','pending'),incoming:bool,muted:bool,archived:bool,unread:num};
const capabilities={requests:bool,notifications:bool,polling:bool,reviewer:bool};
const policy=choice('eligible','following','approved','nobody');
const summary=obj({...capabilities,inbox:bool,unread:num,messages:num,preferences:obj({requests:policy,alerts:num,citations:num}),
  items:list(obj({seq:num,kind:str,actor:str,href:str,created:num,seen:bool}))});
const ok=obj({ok:{const:true}});
const commands=[],results=new Map();
function define(names,fields={},response=ok,optional={}){
  for(const op of names.split(' ')){
    commands.push(obj({op:{const:op},expected:str,...fields,...optional},['op',...Object.keys(fields)]));
    results.set(response,[...(results.get(response)||[]),op]);
  }
}
define('search',{trigger:choice('@','#','./')},obj({items:list(obj({...record,insert:str}))}),{type:str,q:{...str,maxLength:80}});
define('validate',{text:str});
define('resolve',{text:{...str,maxLength:20000}},obj({links,previews:bool}));
define('backlinks',{kind,id:str},obj({items:list(obj(record))}));
define('summary alerts',{},summary,{before:num});
define('read',{seq:num});
define('read',{all:{const:true}});
define('preferences',{requests:policy,alerts:bool,citations:bool});
define('contact',{peer:str},obj({available:bool,thread:str},['available']));
define('inbox',{},obj({...capabilities,requestCount:num,items:list(obj({...contact,preview:str,sent:num},Object.keys(contact))),next:{type:['integer','null']},blocks:list(str)}),{before:num,folder:str,query:str,preview:bool});
define('seat',{thread:str},obj({...contact,polling:bool}));
define('thread',{thread:str},obj({...contact,polling:bool,older:bool,items:list(obj({id:str,seq:num,mine:bool,sent:num,text:str,links}))}),{before:num});
define('send',{peer:str,retry:{...str,pattern:'^[A-Za-z0-9_-]{16,80}$'},text:{...str,maxLength:3000,minLength:1}},obj({id:str,thread:str}),{thread:str});
define('accept decline',{thread:str});
define('seen',{thread:str,seq:num});
define('mute archive',{thread:str,enabled:bool});
define('block unblock',{peer:str});
define('report',{thread:str,id:str,reason:choice('harassment','threat','spam','impersonation','fraud','unwanted contact')});
define('reports',{},obj({items:list(obj({id:str,reason:str,created:num}))}));
define('review',{id:str},obj({text:str}));
const json=schema=>({'application/json':{schema}});
export const contract={openapi:'3.1.0',info:{title:'Janark communication preview',version:'1.0.0'},paths:{
  '/api/communication':{post:{operationId:'communication',description:'Same-origin session required except resolve and backlinks. expected guards against account changes. Reports and review are reviewer only.',
    requestBody:{required:true,content:json({oneOf:commands})},
    responses:{200:{description:'Result by command',content:json({anyOf:[...results].map(([schema,ops])=>({...schema,title:[...new Set(ops)].join(', ')}))})},
      default:{description:'Invalid, unauthorised, throttled or unavailable',content:json(obj({code:str}))}}}}
}};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(contract,null,2));
