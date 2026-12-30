import { createHmac, timingSafeEqual } from 'node:crypto';
import { capabilities } from './access.mjs';
import { card } from './contract.mjs';

const headers = {'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'};
const send = (status, data) => Response.json(data,{status,headers});
const error = (status, code) => send(status,{code,error:code.toLowerCase().replaceAll('_',' ')});
const community = `
  SELECT c.publicId, s.slug, c.name, c.description, c.purpose, c.category,
    c.scope, c.membership, c.provenance
  FROM Community c JOIN CommunitySlug s ON s.communityId=c.id AND s.current=1
  WHERE c.visibility='public' AND c.state='active'
    AND julianday(c.approvedAt)<=julianday(?) AND julianday(c.coverageUntil)>julianday(?)`;
const event = `
  SELECT e.publicId, r.title, r.format, r.purpose, r.organiserLabel, r.provenance,
    strftime('%Y-%m-%dT%H:%M:%SZ',r.startsAt) startsAt,
    strftime('%Y-%m-%dT%H:%M:%SZ',r.endsAt) endsAt, r.timeZone, e.schedule
  FROM CivicEvent e JOIN EventRevision r ON r.eventId=e.id AND e.approvedVersion=r.version
  JOIN PhoneIdentity author ON author.id=e.organiserId AND (author.anonId=r.organiserLabel OR r.provenance='verified-organisation')
  WHERE e.enforcement='visible' AND r.review='approved' AND r.provenance IN ('citizen','external','verified-organisation')`;

// Cursor contains public sort values only. Bind it to the query without
// serialising the user's search terms into links.
export function cursors(key, resource, q) {
  const mac = payload => createHmac('sha256',key).update(JSON.stringify([resource,q,payload])).digest();
  return {
    encode(values) {
      const payload=Buffer.from(JSON.stringify(values)).toString('base64url');
      return payload+'.'+mac(payload).toString('base64url');
    },
    decode(token) {
      if (!token || token.length>2048 || !/^[\w-]+\.[\w-]{43}$/.test(token)) return null;
      const [payload,sig]=token.split('.');
      if (!timingSafeEqual(mac(payload),Buffer.from(sig,'base64url'))) return null;
      return JSON.parse(Buffer.from(payload,'base64url').toString());
    }
  };
}

// The host supplies a server-owned SQLite handle and fresh deployment context.
// No environment selection, identity or policy override comes from the URL.
export function directory(request,{db,context,cursorKey}) {
  try {
    const {pathname,searchParams:p}=new URL(request.url);
    const match=pathname.match(/^\/api\/(communities(?:\/by-slug\/([a-z0-9-]+))?|events(?:\/([\w-]+))?)$/);
    if (!match) return error(404,'NOT_FOUND');
    const isGroup=match[1].startsWith('communities');
    const kind=isGroup?'Community':'Event';
    const now=context.now??Date.now();
    const grants=capabilities({...context,now})[isGroup?'communities':'events'];
    if (!grants.browse || request.method!=='GET') return error(503,'CAPABILITY_OFF');
    const detail=match[2]||match[3];
    const keys=[...p.keys()];
    if (new Set(keys).size!==keys.length || keys.some(k=>detail || !(isGroup?['limit','q','cursor','category','membership','place','sort']:['limit','q','cursor','category','date','place','from','until','organiser','registration','community']).includes(k)))
      return error(400,'INVALID_INPUT');
    if((p.has('sort')&&p.get('sort')!=='recent')||(p.has('registration')&&p.get('registration')!=='open')||
        (p.has('community')&&(!p.get('community').trim()||p.get('community').length>100)))return error(400,'INVALID_INPUT');
    const stamp=new Date(now).toISOString();
    const args=isGroup?[stamp,stamp]:[];
    let sql=isGroup?community:event;
    if (detail) {
      sql+=isGroup?' AND c.id=(SELECT communityId FROM CommunitySlug WHERE slug=?)':' AND e.publicId=?';
      const row=db.prepare(sql).get(...args,detail);
      if (!row) return error(404,'NOT_FOUND');
      if (isGroup && row.slug!==detail) {
        return new Response(null,{status:307,headers:{...headers,Location:'/api/communities/by-slug/'+row.slug}});
      }
      return send(200,card(kind,row));
    }
    const q=(p.get('q')??'').trim().normalize('NFC');
    const limit=p.get('limit')??'20';
    if ((p.has('q') && !q) || q.length>120 || !/^([1-9]|[1-4]\d|50)$/.test(limit)) return error(400,'INVALID_INPUT');
    if ((q||p.has('place')||p.has('community')) && !grants[isGroup?'discoverySearch':'search']) return error(503,'CAPABILITY_OFF');
    if(p.has('category')) {
      sql+=isGroup?' AND c.category=?':' AND r.format=?';
      args.push(p.get('category'));
    }
    if(p.has('membership')) {sql+=' AND c.membership=?';args.push(p.get('membership'))}
    if(p.has('date')) {sql+=" AND date(r.startsAt,'+330 minutes')=?";args.push(p.get('date'))}
    if(p.has('place')){
      const place=p.get('place').trim();
      if(!place||place.length>100)return error(400,'INVALID_INPUT');
      sql+=isGroup?` AND EXISTS (SELECT 1 FROM CommunityLocation l JOIN CivicPlace a ON l.placeId=a.id
        WHERE l.communityId=c.id AND instr(lower(a.name),lower(?))>0)`:' AND instr(lower(r.publicArea),lower(?))>0';
      args.push(place);
    }
    for(const [field,op] of [['from','>='],['until','<=']]){
      if(!p.has(field))continue;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(p.get(field)))return error(400,'INVALID_INPUT');
      sql+=" AND date(r.startsAt,'+330 minutes')"+op+"?";
      args.push(p.get(field));
    }
    if(p.has('organiser')){sql+=' AND r.provenance=?';args.push(p.get('organiser'))}
    if(p.has('registration')){
      if(!grants.registration)return error(503,'CAPABILITY_OFF');
      sql+=" AND r.registration=1 AND NOT e.sensitive AND e.schedule='scheduled' AND julianday(r.startsAt)>julianday(?)";
      args.push(stamp);
    }
    if(p.has('community')){
      if(!grants.communityLinks)return error(503,'CAPABILITY_OFF');
      sql+=` AND EXISTS(SELECT 1 FROM EventCommunity b JOIN Community c ON c.id=b.communityId
        WHERE b.eventId=e.id AND b.state='approved' AND c.visibility='public' AND c.state='active'
        AND julianday(c.approvedAt)<=julianday(?) AND julianday(c.coverageUntil)>julianday(?) AND instr(lower(c.name),lower(?))>0)`;
      args.push(stamp,stamp,p.get('community'));
    }
    if (q) {
      const fields=isGroup?['c.name','c.description','c.category']:['r.title','r.purpose','r.format','r.publicArea','r.organiserLabel'];
      const parts=fields.map(f=>'instr(lower('+f+'),lower(?))>0');
      args.push(...fields.map(()=>q));
      if(isGroup) {
        parts.push(`EXISTS (SELECT 1 FROM CommunityLocation l JOIN CivicPlace a ON l.placeId=a.id
          LEFT JOIN CivicPlaceAlias x ON x.placeId=a.id WHERE l.communityId=c.id
          AND (instr(lower(a.name),lower(?))>0 OR instr(lower(x.alias),lower(?))>0))`);
        args.push(q,q);
      }
      sql+=' AND ('+parts.join(' OR ')+')';
    }
    if (!cursorKey || cursorKey.length<32) return error(503,'UNAVAILABLE');
    const cursor=cursors(cursorKey,kind,[...p].filter(([k])=>k!=="cursor"&&k!=="limit").sort());
    const recent=isGroup&&p.get('sort')==='recent';
    if(recent)sql=sql.replace('SELECT c.publicId','SELECT -julianday(c.approvedAt) AS recent,c.publicId');
    const order=recent?'recent, publicId':isGroup?'name, publicId':'startsAt, publicId';
    sql='SELECT * FROM ('+sql+')';
    if (p.has('cursor')) {
      const values=cursor.decode(p.get('cursor'));
      if (!values) return error(400,'INVALID_INPUT');
      sql+=' WHERE ('+order+') > (?,?)';
      args.push(...values);
    }
    const rows=db.prepare(sql+' ORDER BY '+order+' LIMIT ?').all(...args,Number(limit)+1);
    const items=rows.slice(0,Number(limit)).map(row=>card(kind,row));
    const last=items.at(-1);
    const nextCursor=rows.length>items.length?cursor.encode([recent?rows[items.length-1].recent:isGroup?last.name:last.startsAt,last.publicId]):null;
    return send(200,{items,nextCursor});
  } catch {
    return error(503,'UNAVAILABLE');
  }
}
