import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directory} from '../../apps/web/src/lib/civic-registry.mjs';
import registry from '../../apps/web/src/lib/civic-registry.json' with {type:'json'};

test('unapproved, duplicate, stale and retracted material cannot surface',()=>{
  const now=Date.parse('2026-12-30');
  const reviewed='2026-12-29';
  const sources=[{id:'test',publisher:'Test fixture',status:'approved',permission:'fixture only',origin:'https://example.invalid',reviewed}];
  const row={url:'https://example.invalid/test',title:'Fixture',category:'transport',kind:'official',region:'local',
    status:'approved',sourceId:'test',reviewed,summary:'Synthetic test only',published:'2026-12-01',retrieved:'2026-12-02'};
  const read=stories=>directory({sources,stories,institutions:[]},now).stories;
  assert.equal(read([row,{...row,url:row.url+'?utm_campaign=a#section'}]).length,1);
  for(const change of [{status:'pending'},{sourceId:'other'},{url:'javascript:alert(1)'},{url:'https://example.invalid@other.invalid'},{reviewed:'2025-01-01'},{published:'2027-01-01'}])
    assert.deepEqual(read([{...row,...change}]),[]);
  assert.deepEqual(read([row,{...row,status:'retracted',reviewed:'2026-12-30'}]),[]);
  assert.equal(directory(registry,now).authorities.length,3);
  assert.equal(directory(registry,Date.parse('2028-01-01')).authorities.length,0);
});
