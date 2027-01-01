import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const browser=await chromium.launch();
try{
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.goto(process.argv[2]||pathToFileURL(resolve('apps/web/public/simulations/india-us.html')).href);
assert.deepEqual(errors,[]);
const data=await page.evaluate(()=>({rows,options,formats,people}));
const {rows,options,formats,people}=data;
assert.equal(new Set(rows.map(r=>r.user)).size,12);
assert.equal(Object.keys(people).length,12);
assert.deepEqual(new Set(rows.filter(x=>x.post).map(x=>x.kind)),new Set(formats));
const ids=new Map(),actions=new Set();
let prev='';
for(const row of rows){
 assert.ok(people[row.user]&&row.body);
 assert.ok(prev<row.day+row.time);prev=row.day+row.time;
 assert.ok(!ids.has(row.key));
 if(row.target)assert.ok(ids.has(row.target),row.target);
 if(!row.post)assert.ok(row.target);
 if(row.kind==='Ballot'){assert.equal(ids.get(row.target).kind,'Vote');assert.ok(options[row.body])}
 if(row.kind==='Support')assert.equal(ids.get(row.target).kind,'Petition');
 if(['React','Support','Ballot'].includes(row.kind)){
 const k=[row.kind,row.user,row.target].join('-');
 assert.ok(!actions.has(k));actions.add(k)
 }
 ids.set(row.key,row)
}
for(const width of [360,768,1280]){
 await page.setViewportSize({width,height:800});
 await page.locator('[data-view="timeline"]').click();
 await page.waitForFunction(n=>document.querySelectorAll('article').length===n,rows.length);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('[data-view="people"]').click();
 await page.waitForFunction(()=>document.querySelectorAll('article').length===12);
 await page.locator('[data-view="user/A"]').first().click();
 await page.waitForFunction(()=>location.hash==='#user/A');
 await page.locator('[data-view="thread/poll"]').last().click();
 await page.waitForFunction(()=>document.querySelectorAll('.bar').length===5);
 await page.locator('select').last().selectOption('time/Late night');
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Late night'));
}
assert.deepEqual(errors,[]);
console.log('Verified',rows.length,'actions',Object.fromEntries([...new Set(rows.map(x=>x.kind))].map(k=>[k,rows.filter(x=>x.kind===k).length])));
}finally{await browser.close()}
