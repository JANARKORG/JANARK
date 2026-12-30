import {createHash} from 'node:crypto';
import {tokens,kinds} from './tokens.mjs';
import {check} from '../participation/workflow.mjs';

export const digest=s=>createHash('sha256').update(s).digest('hex');
const handle=s=>typeof s==='string'&&/^jn-[a-z0-9]{8}$/.test(s);
export const dto=r=>({kind:r.kind,id:r.id,label:r.label.slice(0,150),href:r.href});
export const keyOf=r=>r.kind+':'+(r.key||r.id);

export function records({get,all,run,flags:f,limits,access,resources,discussions,now}){
  const cache=new Map();
  function person(anon){
    if(!handle(anon))return;
    if(cache.has(anon))return cache.get(anon);
    const p=get('SELECT p.id,p.anonId,p.phoneHash,s.prefsJson FROM PhoneIdentity p LEFT JOIN PhoneSettings s ON s.phoneHash=p.phoneHash WHERE p.anonId=?',anon);
    if(p){
      try{p.settings=JSON.parse(p.prefsJson||'{}').preferences||{}}catch{p.settings={allowProfileDiscovery:false}}
      cache.set(anon,p);
    }
    return p;
  }
  const blocked=(a,b)=>!!(a&&b&&get('SELECT 1 FROM CommBlock WHERE (account=? AND peer=?) OR (account=? AND peer=?)',a,b,b,a));
  function record(kind,id,viewer,internal=false){
    if(!id||typeof id!=='string'||id.length>128)return;
    if(kind==='handle')kind=id.startsWith('jn-')?'user':'community';
    if(kind==='user'&&!f.user)return;
    if(kind==='user'&&f.user){
      const p=person(id);
      if(p&&p.settings.allowProfileDiscovery!==false&&!blocked(viewer,p.id))return {kind,id,author:p.id,label:'@'+id,href:'/u/'+id};
      return;
    }
    if(kind==='tag'&&f.tag&&get('SELECT 1 FROM Hashtag WHERE tag=?',id))return {kind,id,label:'#'+id,href:'/?tag='+encodeURIComponent(id)};
    if(kind==='community'){
      if(!f.community||!access.communities.browse)return;
      if(!internal){
        id=get('SELECT communityId FROM CommunitySlug WHERE slug=?',id)?.communityId;
        if(!id)return;
        internal=true;
      }
    }else if(!f.reference)return;
    if(kind==='institution'||kind==='resource'){
      const i=resources.find(x=>x.id===id);
      if(i)return {kind,id,label:kind==='institution'?i.name:i.channel,href:'/explore?view=institutions&tab=directory&id='+encodeURIComponent(id)};
      return;
    }
    if(kind==='event'&&!access.events.browse)return;
    if(kind==='discussion'){
      const r=discussions.find(d=>d.publicId===id);
      const p=person(r?.authorAnonId);
      if(r&&p&&!blocked(viewer,p.id)&&r.href==='/p/'+id&&(!r.authorHash||p.phoneHash===r.authorHash)&&!get('SELECT 1 FROM CommCivic WHERE publicId=?',id))
        return {kind,id,label:r.title,href:r.href,author:p.id,body:r.body};
      return;
    }
    const rows=internal?all('SELECT * FROM CommCivic WHERE kind=? AND id=? LIMIT 2',kind,id):all('SELECT * FROM CommCivic WHERE publicId=? LIMIT 2',id);
    const r=rows[0];
    if(rows.length!==1||r.kind!==kind||!r.publicId)return;
    const owner=person(r.owner);
    if((r.owner&&!owner)||(r.hash&&owner?.phoneHash!==r.hash)||blocked(viewer,owner?.id))return;
    if(kind==='community'){
      if(r.route.startsWith('jn-')||!/^[a-z0-9-]+$/.test(r.route))return;
      return {kind,id:r.route,key:r.id,label:r.title,href:'/communities/'+r.route,body:r.body};
    }
    if(kind!=='event'&&!/^jnk-[0-9]{6}-[a-z]{3}-[0-9]{4,}$/.test(r.publicId))return;
    return {kind,id:r.publicId,key:r.id,label:r.title,author:owner?.id,href:(kind==='event'?'/events/':'/p/')+encodeURIComponent(r.publicId),body:r.body};
  }
  function source(key,viewer){
    const [kind,id]=key.split(':');
    if(kind==='follow'){
      const row=get('SELECT * FROM AnonFollow WHERE id=?',id);
      const p=person(row?.followerId);
      if(p&&p.settings.allowProfileDiscovery!==false&&!blocked(viewer,p.id))return {author:p.id,kind,href:'/u/'+p.anonId,to:person(row.followingId)?.id};
      return;
    }
    if(kind==='entry'){
      const r=get("SELECT * FROM ParticipationEntry WHERE id=? AND state='visible' AND kind='announcement'",id);
      if(!r||blocked(viewer,r.author))return;
      const parent=get('SELECT id FROM Community WHERE publicId=?',r.scope);
      const root=parent?record('community',parent.id,viewer,true):record('event',r.scope,viewer);
      if(root&&(parent?access.communities.announcements:access.events.updates))return {...root,kind,body:r.body,author:r.author};
      return;
    }
    if(kind!=='comment')return record(kind,id,viewer,true);
    const c=get('SELECT * FROM EngagementComment WHERE id=? AND NOT EXISTS(SELECT 1 FROM CommentHold WHERE commentId=?)',id,id);
    const p=person(c?.authorAnonId);
    if(!p||p.phoneHash!==c.authorHash||blocked(viewer,p.id))return;
    const type=({demand:'petition',proposal:'vote'})[c.targetType]||c.targetType;
    const root=get('SELECT id FROM CommCivic WHERE kind=? AND route=?',type,c.targetId);
    const discussion=type==='feed'&&discussions.find(d=>String(d._id)===c.targetId);
    const post=discussion?record('discussion',discussion.publicId,viewer):root&&record(type,root.id,viewer,true);
    if(!post)return;
    const parent=c.parentId&&get('SELECT authorAnonId FROM EngagementComment WHERE id=? AND NOT EXISTS(SELECT 1 FROM CommentHold WHERE commentId=?)',c.parentId,c.parentId);
    if(c.parentId&&!parent)return;
    return {...post,kind,body:c.body,author:p.id,to:parent?person(parent.authorAnonId)?.id:post.author,reply:!!parent};
  }
  function resolve(text,viewer,strict=false){
    const links=[];
    let mentions=0;
    for(const token of tokens(text)){
      if(token.kind==='handle')mentions++;
      if(mentions>limits.mentions||links.length>=limits.references){
        check(!strict,'TOO_MANY_REFERENCES',400);break;
      }
      const row=record(token.kind,token.id,viewer);
      if(row)links.push({...token,...dto(row),target:keyOf(row),author:row.author});
      else if(strict&&token.kind!=='tag')check(false,'REFERENCE_UNAVAILABLE',400);
    }
    return links;
  }
  function search({trigger,type='',q=''},viewer){
    check(typeof q==='string'&&typeof type==='string'&&['@','#','./'].includes(trigger),'INVALID_SEARCH',400);
    const term=q.trim().normalize('NFC').toLowerCase();
    check(term.length<=80&&/^[\p{L}\p{M}\p{N} _-]*$/u.test(term)&&(!type||Object.hasOwn(kinds,type)),'INVALID_SEARCH',400);
    if((!term&&!type)||/\d{7}/.test(term)||['everyone','all'].includes(term))return [];
    const found=new Map();
    function add(kind,id){
      const r=record(kind,id,viewer);
      if(!r||r.author===viewer&&kind==='user')return;
      const item=dto(r);
      item.insert=kind==='user'||kind==='community'?'@'+item.id:kind==='tag'?'#'+id:'['+kind+':'+item.id+']';
      found.set(keyOf(r),item);
    }
    if(trigger==='@'){
      if(f.user&&term.length>=2)for(const p of all('SELECT anonId FROM PhoneIdentity WHERE instr(lower(anonId),?) ORDER BY anonId=? DESC,anonId LIMIT 20',term,term))add('user',p.anonId);
      if(f.community&&access.communities.discoverySearch)for(const c of all('SELECT slug FROM CommunitySlug s JOIN Community c ON c.id=s.communityId WHERE instr(slug,?) OR instr(lower(name),?) LIMIT 18',term,term))add('community',c.slug);
    }else if(trigger==='#'&&f.tag){
      for(const t of all('SELECT tag FROM Hashtag WHERE instr(lower(tag),?)=1 ORDER BY tag LIMIT 12',term))add('tag',t.tag);
    }else if(trigger==='./'&&f.reference){
      const match=k=>!type||kinds[type]===k;
      for(const r of all(`SELECT kind,publicId FROM CommCivic WHERE kind!='community' AND (? OR kind!='event') AND (?='' OR kind=?) AND (instr(lower(title),?) OR instr(publicId,?)) ORDER BY publicId=? DESC,publicId DESC LIMIT 18`,Number(!!access.events.search),type,kinds[type]||'',term,term,term))add(r.kind,r.publicId);
      for(const r of resources)for(const k of ['institution','resource'])if(match(k)&&[r.name,r.service,r.channel,...r.aliases].join(' ').toLowerCase().includes(term))add(k,r.id);
      if(match('discussion'))for(const d of discussions)if(d.title.toLowerCase().includes(term)||d.publicId===term)add('discussion',d.publicId);
    }
    const score=x=>[x.id,x.label.toLowerCase()].reduce((n,s)=>Math.min(n,s===term?0:s.startsWith(term)?1:2),2);
    return [...found.values()].sort((a,b)=>score(a)-score(b)).slice(0,limits.suggestions);
  }
  function alert(recipient,actor,kind,source,target=''){
    if(!f.notifications||!recipient||!actor||actor===recipient||blocked(actor,recipient))return;
    const pref=person(get('SELECT anonId FROM PhoneIdentity WHERE id=?',recipient)?.anonId)?.settings;
    if(!pref||pref[{mention:'notifyMentions',reply:'notifyReplies',comment:'notifyReplies',follow:'notifyFollows'}[kind]]===false)return;
    const settings=get('SELECT * FROM CommPolicy WHERE account=?',recipient);
    if(kind==='reference'&&(!f.referenceAlerts||settings?.citations===0))return;
    if(['request','message','accepted'].includes(kind)&&settings?.alerts===0)return;
    if(get('SELECT count(*) n FROM CommAlert WHERE actor=? AND created>?',actor,now-3600000).n>=limits.alertsPerHour)return;
    run('INSERT OR IGNORE INTO CommAlert(recipient,actor,kind,source,target,created) VALUES(?,?,?,?,?,?)',recipient,actor,kind,source,target,now);
  }
  function reconcile(){
    // Bounded reconciliation for legacy public discussions. Never persist Mongo bodies.
    for(const d of discussions){
      if(!d.body||!d.publicId||!/^jnk-\d{6}-[a-z]{3}-\d{4}$/.test(d.publicId))continue;
      const key='discussion:'+d.publicId;
      if(!tokens(d.body).length&&!get('SELECT 1 FROM CommLink WHERE source=?',key))continue;
      if(!get('SELECT 1 FROM CommLink WHERE source=? AND revision=?',key,digest(d.body)))
        run('INSERT OR IGNORE INTO CommPending(source) VALUES(?)',key);
    }
    for(const {source:key} of all('SELECT source FROM CommPending ORDER BY rowid LIMIT 40')){
      const r=source(key,null);
      run('DELETE FROM CommLink WHERE source=?',key);
      if(r?.to)alert(r.to,r.author,r.kind==='follow'?'follow':r.reply?'reply':'comment',key);
      if(r?.body){
        for(const l of resolve(r.body,r.author)){
          if(l.target===key)continue;
          run('INSERT INTO CommLink VALUES(?,?,?,?)',key,digest(r.body),l.start,l.target);
          if(l.kind!=='community')alert(l.author,r.author,l.kind==='user'?'mention':'reference',key,l.target);
        }
      }
      run('DELETE FROM CommPending WHERE source=?',key);
    }
  }
  return {person,blocked,record,source,resolve,search,alert,reconcile};
}
