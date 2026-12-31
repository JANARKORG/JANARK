import assert from 'node:assert/strict';
const port=Number(process.env.PARTICIPATION_PORT??3317);
const origin='http://localhost:'+port;
const totals={};
let following=0,followers=0;
for(let i=1;i<=50;i++){
  const id=i<=47?'jn-demo'+String(i).padStart(4,'0'):['jn-fixture1','jn-fixture0','jn-review01'][i-48];
  const res=await fetch(origin+'/api/profiles/'+id);
  assert.ok(res.ok,id);
  const {profile,counts,posts,discussionsUnavailable}=await res.json();
  assert.equal(profile.anonId,id);
  assert.ok(profile.avatarId && !discussionsUnavailable,id);
  assert.ok(counts.followers>=1 && counts.following>=4 && counts.following<=14,id);
  following+=counts.following;
  followers+=counts.followers;
  assert.equal(counts.posts,4,id);
  for(const [key,list] of Object.entries(posts)){
    if(!list.length)continue;
    assert.equal(list.length,1,id+' '+key);
    totals[key]=(totals[key]??0)+1;
  }
}
console.log({totals,followers,following});
assert.equal(followers,following);
assert.deepEqual(Object.values(totals),Array(8).fill(25));
