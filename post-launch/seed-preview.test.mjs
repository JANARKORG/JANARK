import {test} from 'node:test';
import assert from 'node:assert/strict';

const port = Number(process.env.PARTICIPATION_PORT || 3317);
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535);
async function read(path) {
  const response = await fetch(`http://localhost:${port}/api/${path}`, {redirect:'error'});
  assert.equal(response.status, 200, path);
  return response.json();
}

test('fresh preview publishes two posts per author and one linked event per community', async () => {
  const {posts} = await read('feed');
  assert.equal(posts.length, 6);
  assert.equal(new Set(posts.map(p => p.publicId)).size, 6);
  const authors = new Set(posts.map(p => p.authorAnonId));
  assert.equal(authors.size, 3);
  for (const id of authors) {
    const profile = await read('profiles/' + encodeURIComponent(id));
    assert.equal(profile.profile.anonId, id);
    assert.ok(profile.profile.avatarId);
    assert.equal(profile.discussionsUnavailable, false);
    assert.equal(profile.counts.posts, 2);
    const own = posts.filter(p => p.authorAnonId === id);
    assert.deepEqual(own.map(p => p.type).sort(), ['discussion', 'notice']);
    for (const post of own) {
      const linked = post.type === 'discussion'
        ? profile.posts.discussions.find(item => item.feedPostId === post.id)
        : profile.posts.notices.find(item => item.id === post.refId);
      assert.equal(linked?.authorAnonId, id);
    }
  }
  const {items:groups} = await read('communities');
  const {items:events} = await read('events');
  assert.equal(groups.length, 3);
  assert.equal(events.length, 3);
  assert.equal(new Set(groups.map(g=>g.scope)).size,3);
  assert.equal(new Set(groups.map(g=>g.membership)).size,2);
  assert.equal(new Set(events.map(e=>e.format)).size,3);
  assert.equal(new Set(events.map(e=>e.provenance)).size,2);
  for (const group of groups) {
    const detail = await read('communities/workspace/' + group.publicId);
    assert.equal(detail.links.length, 1);
    const event = events.find(e => e.publicId === detail.links[0].publicId);
    assert.ok(event);
    assert.equal(event.purpose,group.description);
    assert.ok(Date.parse(event.startsAt) > Date.now());
    const notice = posts.find(p => p.title === event.title + ' agenda');
    assert.ok(detail.entries.some(entry => entry.url === '/notice/' + notice.refId));
  }
});

test('filters respect scope, approved associations and card field boundaries', async () => {
  const cases=[
    ['communities?place=ward',1],['communities?membership=approval',1],
    ['communities?sort=recent',3],['events?organiser=verified-organisation',1],
    ['events?community=trees',1],['events?category=volunteer',1],
    ['events?place=Test%20City',2],['events?registration=open',3],
    ['events?until=2000-01-01',0]
  ];
  for(const [path,count] of cases)assert.equal((await read(path)).items.length,count,path);
  for(const module of ['communities','events']){
    const {items}=await read(module);
    const batch=await read(module+'/workspace?cards='+items.map(i=>i.publicId).join(','));
    assert.equal(batch.items.length,3);
    for(const {extra} of batch.items){
      assert.equal(extra.links.length,1);
      assert.equal(extra.links[0].state,'approved');
      assert.doesNotMatch(JSON.stringify(extra),/phoneHash|accountId|requestId|history|queue|actor|email/i);
      if(module==='events'){
        assert.deepEqual(extra.preferences,[]);
        assert.equal(extra.registered,false);
      }else{
        assert.equal(extra.member,false);
        assert.equal(extra.following,false);
      }
    }
  }
});
