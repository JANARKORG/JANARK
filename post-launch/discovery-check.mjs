import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const port=Number(process.env.PARTICIPATION_PORT||3317);
const base='http://localhost:'+port;
const dir='docs/screenshots/discovery';
mkdirSync(dir,{recursive:true});
const get=async path=>(await (await fetch(base+'/api/'+path)).json()).items;
const groups=await get('communities');
const events=await get('events');
const g=groups.find(x=>x.slug==='preview-transport');
const e=events.find(x=>x.title.startsWith('Bus stop'));
assert.ok(g&&e,'Start the seeded developer preview');
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message.slice(0,100)));
  for(const width of [1440,390,360,768,1024,1920]){
    await page.setViewportSize({width,height:width<400?844:1080});
    for(const [name,path,selector] of [
      ['communities','communities','.civic-card'],
      ['community','communities/'+g.slug,'.civic-cover h1'],
      ['events','events','.civic-card'],
      ['event','events/'+e.publicId,'.civic-cover h1'],
      ['news','explore?view=news','.civic-cover'],
      ['institutions','explore?view=institutions','.civic-card']
    ]){
      await page.goto(base+'/unreleased/'+path,{waitUntil:'domcontentloaded'});
      await page.locator('main '+selector).first().waitFor().catch(async err=>{console.log((await page.locator('body').innerText()).slice(0,480));throw err});
      await page.evaluate(()=>document.fonts.ready);
      await page.locator('main').evaluate(n=>n.parentElement.scrollTop=0);
      if(width>=1280)await page.locator('aside a[href$="/communities"]').first().waitFor();
      if([390,1440].includes(width))await page.screenshot({path:dir+'/'+name+'-'+width+'.png'});
      assert.equal(await page.locator('aside[aria-label*="Trending"],[aria-label*="Rising voices"]').count(),0);
      const slots=page.locator('aside [data-ad-preview]:visible');
      assert.equal(await slots.count(),width>=1024?2:0);
      if(width>=1024)assert.deepEqual(await slots.evaluateAll(nodes=>nodes.map(n=>n.offsetHeight)),[80,80]);
      assert.equal(await page.locator('aside nav').getByText('Discover',{exact:true}).count(),0);
      const clipped=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('main,.civic,.civic-card')].some(n=>n.scrollWidth>n.clientWidth+1));
      assert.ok(!clipped,name+' overflow '+width);
    }
    if(width===390){
      await page.locator('header button[aria-expanded]:visible').first().click();
      await page.getByRole('link',{name:'Communities',exact:true}).first().waitFor();
      await page.screenshot({path:dir+'/navigation.png'});
      await page.keyboard.press('Escape');
    }
    console.log(width,'passed');
  }
  const go=path=>page.goto(base+'/unreleased/'+path,{waitUntil:'domcontentloaded'});
  await go('communities');
  await page.getByRole('searchbox',{name:'Search communities'}).fill('trees');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await page.waitForURL('**/communities?q=trees');
  await page.locator('main .civic-card').first().waitFor();
  assert.equal(await page.locator('main .civic-card').count(),1);
  await page.locator('main .civic-card button').first().click();
  await page.getByPlaceholder('10-digit mobile').first().waitFor();
  await go('events?view=calendar&month='+e.startsAt.slice(0,7));
  await page.getByLabel(e.startsAt.slice(0,10)+' · Show events').click();
  await page.locator('main .civic-card h2 a').first().waitFor();
  await go('events?place=NoSuchLocation');
  await page.getByText(/No events match/).waitFor();
  await go('explore?view=institutions');
  await page.getByPlaceholder('Search by problem, service or department').fill('refund');
  await page.getByText('View institution →',{exact:true}).click();
  await page.getByText('Suggest a correction').waitFor();
  await go('explore?view=news');
  await page.getByText(/No sourced news/).waitFor();
  assert.ok(!(await page.locator('main').innerText()).includes(e.title));
  await go('');
  await page.waitForSelector('main');
  await page.locator('[data-placement="feed-middle"]').first().waitFor();
  assert.equal(await page.locator('aside [data-ad-preview]:visible').count(),2);
  assert.equal(await page.locator('aside nav').getByText('Home',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  console.log('Search, login prompt, calendar, no matches, service routing and news separation passed');
}finally{await browser.close()}
