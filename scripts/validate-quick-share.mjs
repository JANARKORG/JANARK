import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=new URL(process.env.BASE_URL||'http://localhost:3540');
assert.equal(origin.hostname,'localhost');
const browser=await chromium.launch();
try{
  for(const width of [320,390,768,1440]){
    const page=await browser.newPage({viewport:{width,height:850}});
    await page.addInitScript(()=>{navigator.geolocation.getCurrentPosition=()=>{throw Error("Unexpected GPS request")}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(new URL('/unreleased',origin).href);
    const link=page.getByRole('link',{name:'Quick share',exact:true});
    await link.focus();
    await link.press('Enter');
    const picker=page.getByRole('navigation',{name:'Post type'});
    for(const label of ['Share','Meme','Report','Share']){
      const active=picker.locator('[aria-current=page]');
      if(label!=='Share'||page.url().includes('/reports/'))await picker.getByRole('link',{name:label,exact:true}).click();
      await active.filter({hasText:label}).waitFor();
      assert.equal(await link.count(),0);
      assert.equal(await picker.getByRole('link').count(),8);
      assert.ok(await picker.evaluate(n=>n.scrollWidth<=n.clientWidth+1 && [...n.children].every(a=>a.scrollWidth<=a.clientWidth+1)),label+' '+width);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',width);
    await page.close();
  }
}finally{await browser.close()}
