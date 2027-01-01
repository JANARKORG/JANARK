import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
const base=new URL(process.env.BASE_URL||"http://localhost:3349");
assert.equal(base.hostname,"localhost");
const browser=await chromium.launch();
const out=process.env.COMPOSER_SHOTS||".next/composer";
mkdirSync(out,{recursive:true});
try {
for(const width of [1440,390,768]){
 const page=await browser.newPage({viewport:{width,height:width===390?844:960}});
 page.setDefaultTimeout(18000);
 const errors=[];
 page.on("pageerror",err=>errors.push(err.message));
 await page.route("**/*",r=>{
   const req=r.request();
   if(new URL(req.url()).origin!==base.origin||req.method()!=="GET")return r.abort();
   return r.continue();
 });
 await page.addInitScript(()=>{navigator.geolocation.getCurrentPosition=()=>{throw Error("Automatic GPS")}});
 const sheet=page.locator(".post-sheet");
 const title=sheet.locator('textarea[required],input[required]').first();
 for(const path of ["issues","reports","petitions","vote","feed","notice"]){
   await page.goto(new URL("/unreleased/"+path+"/new",base).href,{waitUntil:"domcontentloaded",timeout:60000});
   await sheet.waitFor();
   await page.evaluate(()=>document.fonts.ready);
   assert.equal(await sheet.locator(".post-types a").count(),8);
   assert(await sheet.locator("button[type=submit]").isDisabled());
   assert(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1),path+" overflow");
   if(path==="issues")await page.screenshot({path:out+"/"+width+".png"});
   if(["issues","reports","petitions"].includes(path)){
     const scope=sheet.getByLabel("Geographic scope");
     await scope.selectOption({label:"National"});
     assert.equal(await sheet.getByText("Use device location").count(),0);
     await scope.selectOption({label:"District"});
   }
   const sample="A safer crossing near the library · "+path;
   await title.fill(sample);
   await sheet.locator("#post-body").fill("Please review the pedestrian crossing.");
   if(path==="issues"){
     await sheet.getByRole("button",{name:"Photo",exact:true}).click();
     await sheet.locator('input[type="url"]').first().waitFor({state:"attached"});
     await sheet.locator("#post-body").selectText();
     await sheet.getByText("Bold",{exact:true}).click();
     assert.match(await sheet.locator("#post-body").inputValue(),/\*\*/);
   }
   await sheet.getByText("Save draft",{exact:true}).click();
   await page.reload({waitUntil:"domcontentloaded"});
   await page.waitForFunction(s=>document.querySelector(".post-sheet :is(textarea,input)[required]")?.value===s,sample);
   await sheet.getByText("Preview",{exact:true}).click();
   await sheet.locator('[tabindex="-1"]').filter({hasText:sample}).first().waitFor();
   if(path==="issues")await sheet.locator('[tabindex="-1"] strong').filter({hasText:"pedestrian"}).waitFor();
   console.log(width,path);
   assert.deepEqual(errors,[]);
 }
 await sheet.locator('.post-types a').first().click();
 await page.waitForFunction(()=>document.querySelector("#post-title")?.value.endsWith("issues"));
 if(width===1440){
   await page.route("**/api/auth/me",r=>r.fulfill({json:{session:{anonId:"jn-aaaaaaaa",anonymous:true,authenticated:true,hint:"test"}}}));
   await page.route("**/api/communication",r=>{
     const {trigger,op}=r.request().postDataJSON();
     const item={label:"Fixture crossing",kind:"issue",href:"/issues/fixture",insert:trigger+"fixture"};
     return r.fulfill({json:op==="search"?{items:[item]}:{links:[],previews:false}});
   });
   await page.reload();
   await sheet.getByText("jn-aaaaaaaa",{exact:true}).waitFor();
   await title.fill("Crossing");
   await page.locator(".post-context").getByText("Fixture crossing",{exact:false}).waitFor();
   const body=sheet.locator("#post-body");
   for(const token of ["@cross","./issue/cross","#cross"]){
     await body.fill(token);
     await sheet.getByRole("option",{name:/Fixture crossing/}).waitFor();
     await body.press("Enter");
     assert.match(await body.inputValue(),/fixture/);
   }
   await page.locator(".post-context").getByText("+ Add reference").click();
   assert.match(await body.inputValue(),/\.\/fixture/);
   await sheet.getByRole("button",{name:"Photo",exact:true}).click();
   await sheet.getByText("Upload / paste",{exact:true}).click();
   const file=sheet.locator('input[type=file]');
   await page.route("**/api/upload",r=>r.fulfill({status:413,json:{error:"Attachment rejected"}}));
   await file.setInputFiles(out+"/1440.png");
   await sheet.getByText("Attachment rejected",{exact:false}).waitFor();
   await page.route("**/api/upload",r=>r.fulfill({json:{url:"/uploads/aaaaaaaaaaaaaaaa.png"}}));
   await file.setInputFiles(out+"/1440.png");
   await sheet.getByText("Uploaded file attached").waitFor();
   await sheet.getByLabel("Remove attachment").click();
   assert.equal(await sheet.getByText("Uploaded file attached").count(),0);
   await page.route("**/api/capabilities",r=>r.fulfill({json:{features:{publicWrites:false}}}));
   await page.reload();
   await sheet.getByText(/Publishing is paused/).waitFor();
   assert(await sheet.locator("button[type=submit]").isDisabled());
   console.log("Mocked keyboard selection, related references, upload retry, removal and publishing gate passed");
 }
 await page.close();
}
}finally{await browser.close()}
