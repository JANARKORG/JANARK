import {randomUUID,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {records,keyOf,dto,digest} from './records.mjs';
import {check} from '../participation/workflow.mjs';
import {resolveAccount} from '../participation/participation.mjs';

function seal(key,id,data){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(id));
  const bytes=Buffer.concat([cipher.update(JSON.stringify(data)),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64');
}
function open(key,row){
  const bytes=Buffer.from(row.sealed,'base64');
  const d=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
  d.setAAD(Buffer.from(row.id));
  d.setAuthTag(bytes.subarray(12,28));
  return JSON.parse(Buffer.concat([d.update(bytes.subarray(28)),d.final()]).toString());
}
export function execute(db,env,b){
  const get=(q,...args)=>db.prepare(q).get(...args);
  const all=(q,...args)=>db.prepare(q).all(...args);
  const run=(q,...args)=>db.prepare(q).run(...args);
  const {flags:f,limits,session,key,reviewers}=env;
  const now=Date.now();
  const {op}=b;
  const actor=session?resolveAccount(get,session,new Date(now).toISOString()):null;
  const gate=on=>check(on,'DISABLED',503);
  const {person,blocked,record,source,resolve,search,alert,reconcile}=records({...env,now,get,all,run});
  const anon=id=>get('SELECT anonId FROM PhoneIdentity WHERE id=?',id)?.anonId;
  const prefs=id=>get('SELECT requests,alerts,citations FROM CommPolicy WHERE account=?',id)||{requests:'eligible',alerts:1,citations:1};
  const plain=links=>links.map(({start,raw,kind,id,label,href})=>({start,raw,kind,id,label,href}));
  if(op==='validate'){
    check(actor,'VERIFY_REQUIRED',401);
    resolve(b.text,actor,true);
    return {ok:true};
  }
  if(op==='resolve'){
    check(typeof b.text==='string'&&b.text.length<=20000,'INVALID_TEXT',400);
    return {links:plain(resolve(b.text,actor)),previews:f.previews};
  }
  if(op==='backlinks'){
    gate(f.backlinks&&f.reference);
    check(typeof b.kind==='string'&&typeof b.id==='string','INVALID_SOURCE',400);
    const row=get('SELECT id FROM CommCivic WHERE kind=? AND route=?',b.kind,b.id);
    const target=row?record(b.kind,row.id,actor,true):record(b.kind,b.id,actor);
    if(!target||target.kind==='user')return {items:[]};
    reconcile();
    const items=[];
    for(const r of all('SELECT DISTINCT source,revision FROM CommLink WHERE target=? LIMIT 25',keyOf(target))){
      const from=source(r.source,actor);
      if(from?.body&&digest(from.body)===r.revision&&from.href!==target.href&&!blocked(from.author,target.author))items.push(dto(from));
    }
    return {items};
  }
  check(actor,'VERIFY_REQUIRED',401);
  const me=anon(actor);
  if(b.expected!==undefined)check(me===b.expected,'SESSION_CHANGED',409);
  if(op==='search'&&b.trigger==='@')gate(f.user||f.community);
  if(op==='search'&&b.trigger==='#')gate(f.tag);
  if(op==='search'&&b.trigger==='./')gate(f.reference);
  if(op==='search')return {items:search(b,actor)};
  const before=Number.isSafeInteger(b.before)&&b.before>0?b.before:Number.MAX_SAFE_INTEGER;
  const canSee=t=>t&&t.state!=='declined'&&!blocked(t.sender,t.recipient);
  const find=id=>get('SELECT t.*,s.seen,s.archived,s.muted FROM CommThread t JOIN CommSeat s ON s.thread=t.id WHERE s.account=? AND t.id=?',actor,id);
  const other=t=>t.sender===actor?t.recipient:t.sender;
  const avatar=id=>{
    try{
      const value=JSON.parse(person(anon(id))?.prefsJson||'{}').avatarId;
      if(typeof value==='string'&&/^cs[0-9]{10,24}$/.test(value))return value;
    }catch{}
    return '';
  };
  const threadInfo=t=>({id:t.id,avatarId:avatar(other(t)),peer:anon(other(t)),state:t.state,incoming:t.recipient===actor,muted:!!t.muted,archived:!!t.archived,
    unread:get('SELECT COUNT(*) n FROM CommMessage WHERE thread=? AND seq>? AND author<>?',t.id,t.seen,actor).n});
  if(op==='summary'||op==='alerts'){
    if(op==='alerts')gate(f.notifications);
    const items=[];
    let unread=0;
    if(f.notifications){
      reconcile();
      const rows=all(`SELECT * FROM CommAlert WHERE recipient=? AND (seen=0 OR seq<?) ORDER BY seq DESC LIMIT 500`,actor,before);
      for(const a of rows){
        if(blocked(actor,a.actor))continue;
        let href;
        if(['request','message','accepted'].includes(a.kind)){
          const t=find(a.source);
          if(!f.messages||!canSee(t)||t.muted||t.archived||t.state==='pending'&&!f.requests)continue;
          href='/messages/'+t.id;
        }else{
          const r=source(a.source,actor);
          if(!r||r.author!==a.actor)continue;
          if(a.target){
            const target=source(a.target,actor);
            if(!target||target.author!==actor||!r.body||!get('SELECT 1 FROM CommLink WHERE source=? AND target=? AND revision=?',a.source,a.target,digest(r.body)))continue;
            if(a.kind==='reference'&&!f.referenceAlerts)continue;
          }else if(r.to!==actor)continue;
          href=r.href;
        }
        if(!a.seen)unread++;
        if(a.seq<before&&items.length<30)items.push({seq:a.seq,kind:a.kind,actor:anon(a.actor),href,created:a.created,seen:!!a.seen});
      }
    }
    const messages=f.messages?get(`SELECT COUNT(*) n FROM CommSeat s JOIN CommThread t ON t.id=s.thread WHERE s.account=? AND s.archived=0 AND s.muted=0
      AND (t.state='active' OR (? AND t.state='pending')) AND EXISTS(SELECT 1 FROM CommMessage WHERE thread=t.id AND author<>s.account AND seq>s.seen)
      AND NOT EXISTS(SELECT 1 FROM CommBlock WHERE (account=t.sender AND peer=t.recipient) OR (peer=t.sender AND account=t.recipient))`,actor,+f.requests).n:0;
    return {items,unread,messages,notifications:f.notifications,inbox:f.messages,requests:f.requests,polling:f.polling,reviewer:reviewers.includes(actor),preferences:prefs(actor)};
  }
  if(op==='read'){
    gate(f.notifications);
    check(b.all===true||Number.isSafeInteger(b.seq),'INVALID_ALERT',400);
    run('UPDATE CommAlert SET seen=1 WHERE recipient=? AND (? OR seq=?)',actor,+(b.all===true),b.seq??0);
    return {ok:true};
  }
  if(op==='preferences'){
    gate(f.messages||f.notifications);
    check(['eligible','following','approved','nobody'].includes(b.requests)&&typeof b.citations==='boolean'&&typeof b.alerts==='boolean','INVALID_PREFERENCES',400);
    run('INSERT INTO CommPolicy VALUES(?,?,?,?) ON CONFLICT(account) DO UPDATE SET requests=excluded.requests,alerts=excluded.alerts,citations=excluded.citations',actor,b.requests,+b.alerts,+b.citations);
    return {ok:true};
  }
  gate(f.messages);
  if(op==='reports'||op==='review'){
    check(reviewers.includes(actor),'FORBIDDEN');
    if(op==='reports')return {items:all('SELECT id,reason,created FROM CommReport WHERE reporter<>? ORDER BY created DESC LIMIT 30',actor)};
    const report=get('SELECT m.* FROM CommReport r JOIN CommMessage m ON m.id=r.message WHERE r.id=? AND r.reporter<>? AND m.author<>?',b.id,actor,actor);
    check(report,'NOT_FOUND',404);
    run('INSERT INTO CommAccess(report,reviewer,at) VALUES(?,?,?)',b.id,actor,now);
    return {text:open(key,report).text};
  }
  const pair=id=>get('SELECT * FROM CommThread WHERE min(sender,recipient)=min(?,?) AND max(sender,recipient)=max(?,?)',actor,id,actor,id);
  const eligible=peer=>{
    const mode=prefs(peer.id).requests;
    return peer.settings.allowProfileDiscovery!==false&&(mode==='eligible'||mode==='following'&&!!get('SELECT 1 FROM AnonFollow WHERE followerId=? AND followingId=?',peer.anonId,me));
  };
  if(op==='contact'){
    const peer=person(b.peer);
    if(!peer||peer.id===actor||blocked(actor,peer.id))return {available:false};
    const t=pair(peer.id);
    if(canSee(t)&&(t.state==='active'||f.requests))
      return {available:t.state==='pending'||prefs(peer.id).requests!=='nobody',thread:t.id};
    // Declined requests are indistinguishable from a new contact here.
    return {available:!!f.requests&&eligible(peer)};
  }
  if(op==='inbox'){
    const folder=b.folder??'';
    const query=b.query??'';
    check(['','Inbox','Archived','Requests','Blocked'].includes(folder)&&typeof query==='string'&&query.length<=32,'INVALID_SEARCH',400);
    const rows=folder==='Blocked'?[]:all(`SELECT t.*,s.seen,s.archived,s.muted,MAX(m.seq) latest
      FROM CommThread t JOIN CommSeat s ON s.thread=t.id JOIN CommMessage m ON m.thread=t.id
      JOIN PhoneIdentity peer ON peer.id=CASE WHEN t.sender=s.account THEN t.recipient ELSE t.sender END
      WHERE s.account=? AND t.state!='declined' AND (? OR t.state='active')
        AND (?='' OR ?=CASE WHEN s.archived THEN 'Archived' WHEN t.state='pending' THEN 'Requests' ELSE 'Inbox' END)
        AND instr(lower(peer.anonId),?)>0
        AND NOT EXISTS(SELECT 1 FROM CommBlock WHERE (account=s.account AND peer=peer.id) OR (account=peer.id AND peer=s.account))
      GROUP BY t.id HAVING MAX(m.seq)<? ORDER BY latest DESC LIMIT 51`,actor,+f.requests,folder,folder,query.toLowerCase(),before);
    const requestCount=f.requests?get(`SELECT count(*) n FROM CommThread t JOIN CommSeat s ON s.thread=t.id
      WHERE t.recipient=? AND s.account=t.recipient AND s.archived=0 AND t.state='pending'
      AND NOT EXISTS(SELECT 1 FROM CommBlock WHERE (account=t.sender AND peer=t.recipient) OR (peer=t.sender AND account=t.recipient))`,actor).n:0;
    const items=rows.slice(0,50).map(row=>{
      const info=threadInfo(row);
      if(b.preview!==true)return info;
      const last=get('SELECT id,sealed,sent FROM CommMessage WHERE thread=? AND seq=?',row.id,row.latest);
      return {...info,sent:last.sent,preview:open(key,last).text.replace(/\s+/g,' ').slice(0,120)};
    });
    return {requestCount,requests:f.requests,notifications:f.notifications,polling:f.polling,reviewer:reviewers.includes(actor),items,
      next:rows.length>50?rows[49].latest:null,blocks:all('SELECT anonId FROM CommBlock JOIN PhoneIdentity ON id=peer WHERE account=?',actor).map(r=>r.anonId)};
  }
  if(op==='block'||op==='unblock'){
    const peer=person(b.peer);
    check(peer&&peer.id!==actor,'NOT_FOUND',404);
    if(op==='block'){
      run('INSERT OR IGNORE INTO CommBlock VALUES(?,?)',actor,peer.id);
      run("UPDATE CommThread SET state='declined' WHERE state='pending' AND min(sender,recipient)=min(?,?) AND max(sender,recipient)=max(?,?)",actor,peer.id,actor,peer.id);
    }else run('DELETE FROM CommBlock WHERE account=? AND peer=?',actor,peer.id);
    return {ok:true};
  }
  if(op==='send'){
    check(typeof b.retry==='string'&&/^[\w-]{16,80}$/.test(b.retry)&&typeof b.text==='string'&&b.text.trim()&&b.text.length<=3000,'INVALID_MESSAGE',400);
    const peer=person(b.peer);
    check(peer&&peer.id!==actor&&!blocked(actor,peer.id),'CONTACT_UNAVAILABLE',403);
    let t=pair(peer.id);
    const old=get('SELECT * FROM CommMessage WHERE author=? AND retry=?',actor,b.retry);
    if(old){
      check(t&&old.thread===t.id&&open(key,old).text===b.text,'KEY_REUSED',409);
      return {thread:t.id,id:old.id};
    }
    check(get('SELECT count(*) n FROM CommMessage WHERE author=? AND sent>?',actor,now-3600000).n<limits.messagesPerHour,'SLOW_DOWN',429);
    if(!t){
      gate(f.requests);
      check(eligible(peer),'CONTACT_UNAVAILABLE');
      check(get("SELECT count(*) n FROM CommThread WHERE sender=? AND state='pending'",actor).n<limits.requestsPerDay,'SLOW_DOWN',429);
      check(get('SELECT count(*) n FROM CommMessage m JOIN CommThread t ON m.thread=t.id WHERE t.sender=? AND m.author=? AND m.sent>? AND m.seq=(SELECT min(seq) FROM CommMessage WHERE thread=t.id)',actor,actor,now-86400000).n<limits.requestsPerDay,'SLOW_DOWN',429);
      t={id:randomUUID(),state:'pending'};
      run('INSERT INTO CommThread(id,sender,recipient) VALUES(?,?,?)',t.id,actor,peer.id);
    }else check(t.state==='active'&&prefs(peer.id).requests!=='nobody','CONTACT_UNAVAILABLE');
    check(!b.thread||b.thread===t.id,'WRONG_CONVERSATION',409);
    const id=randomUUID();
    const links=resolve(b.text,actor,true).map(({target,start})=>({target,start}));
    run('INSERT INTO CommMessage(id,thread,author,retry,sealed,sent) VALUES(?,?,?,?,?,?)',id,t.id,actor,b.retry,seal(key,id,{text:b.text,links}),now);
    run('UPDATE CommSeat SET archived=0 WHERE thread=?',t.id);
    if(!get('SELECT muted FROM CommSeat WHERE account=? AND thread=?',peer.id,t.id).muted)
      alert(peer.id,actor,t.state==='pending'?'request':'message',t.id,id);
    return {thread:t.id,id};
  }
  const t=find(b.thread);
  check(canSee(t),'NOT_FOUND',404);
  if(t.state==='pending')gate(f.requests);
  if(op==='seat')return {...threadInfo(t),polling:f.polling};
  if(op==='thread'){
    const rows=all('SELECT * FROM CommMessage WHERE thread=? AND seq<? ORDER BY seq DESC LIMIT 31',t.id,before);
    return {polling:f.polling,...threadInfo(t),older:rows.length>30,items:rows.slice(0,30).reverse().map(r=>{
      const {text,links}=open(key,r);
      const visible=resolve(text,actor).filter(l=>links.some(saved=>saved.start===l.start&&saved.target===l.target));
      return {id:r.id,seq:r.seq,mine:r.author===actor,sent:r.sent,text,links:plain(visible)};
    })};
  }
  if(op==='accept'||op==='decline'){
    check(t.state==='pending'&&t.recipient===actor,'FORBIDDEN');
    run('UPDATE CommThread SET state=? WHERE id=?',op==='accept'?'active':'declined',t.id);
    run('UPDATE CommAlert SET seen=1 WHERE recipient=? AND source=?',actor,t.id);
    if(op==='accept')alert(t.sender,actor,'accepted',t.id);
  }else if(op==='seen'){
    check(t.state==='active','FORBIDDEN');
    check(Number.isSafeInteger(b.seq)&&get('SELECT 1 FROM CommMessage WHERE seq=? AND thread=?',b.seq,t.id),'NOT_FOUND',404);
    run('UPDATE CommSeat SET seen=max(seen,?) WHERE thread=? AND account=?',b.seq,t.id,actor);
    run('UPDATE CommAlert SET seen=1 WHERE recipient=? AND source=? AND target IN (SELECT id FROM CommMessage WHERE thread=? AND seq<=?)',actor,t.id,t.id,b.seq);
  }else if(op==='mute'||op==='archive'){
    check(typeof b.enabled==='boolean','INVALID_INPUT',400);
    run('UPDATE CommSeat SET '+(op==='mute'?'muted':'archived')+'=? WHERE thread=? AND account=?',+b.enabled,t.id,actor);
  }else if(op==='report'){
    check(['harassment','threat','spam','impersonation','fraud','unwanted contact'].includes(b.reason),'INVALID_REASON',400);
    check(get('SELECT 1 FROM CommMessage WHERE id=? AND thread=? AND author<>?',b.id,t.id,actor),'NOT_FOUND',404);
    run('INSERT OR IGNORE INTO CommReport VALUES(?,?,?,?,?)',randomUUID(),b.id,actor,b.reason,now);
  }else check(false,'INVALID_ACTION',400);
  return {ok:true};
}
