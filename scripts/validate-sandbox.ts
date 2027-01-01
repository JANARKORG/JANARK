import assert from "node:assert/strict";
import {test} from "node:test";
import {NextRequest} from "next/server";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {applyFixtureMigrations} from "./fixture-migrations";

test("temporary OTP creates separate durable identities and rejects replay",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"trial-"));
  const file=join(dir,"sandbox.db");
  const sql=new DatabaseSync(file);
  applyFixtureMigrations(sql);
  const origin="https://janark.org";
  Object.assign(process.env,{DATABASE_URL:"file:"+file,PHONE_HASH_SALT:"test-only-unique-random-identity",NEXT_PUBLIC_SITE_URL:origin,
    JANARK_PROJECTION_WORKER:"1",JANARK_SMS_LIMIT_24H:"0",JANARK_PUBLIC_SANDBOX:"jan-2027",JANARK_DISABLE_FEATURES:""});
  const {prisma}=await import("../apps/web/src/lib/db");
  const {POST}=await import("../apps/web/src/app/api/auth/sandbox/route");
  const call=(step:string,cookie="",code="")=>POST(new NextRequest(origin+"/api/auth/sandbox",{method:"POST",headers:{origin,cookie,host:"janark.org","content-type":"application/json"},body:JSON.stringify({step,code})}));
  try {
    assert.equal((await call("request")).status,503);
    // The imported fixture client remains attached exclusively to the temporary file.
    process.env.DATABASE_URL="file:/data/sandbox.db";
    const profiles=[];
    for(let i=0;i<2;i++){
      const res=await call("request");
      assert.equal(res.status,200,await res.clone().text());
      const {devCode}=await res.json();
      assert.match(devCode,/^[a-f0-9]{4}(-[a-f0-9]{4}){7}$/);
      assert.equal((await call("login","",devCode)).status,401);
      const cookie=res.headers.get("set-cookie")!.split(";")[0];
      assert.equal((await call("verify","",devCode)).status,401);
      assert.equal((await call("verify",cookie,"654321")).status,401);
      const auth=await call("verify",cookie,devCode);
      assert.equal(auth.status,200);
      const {session}=await auth.json();
      const sid=auth.headers.getSetCookie().find(s=>s.startsWith("janark_sid="))!.split(";")[0];
      profiles.push({devCode,id:session.anonId,cookie:sid});
      assert.equal(session.hint,"Temporary");
      assert.ok(sql.prepare("SELECT 1 FROM PhoneIdentity WHERE anonId=?").get(session.anonId));
      assert.equal((await call("verify",cookie,devCode)).status,401);
    }
    assert.equal(sql.prepare("SELECT count(distinct anonId) n FROM PhoneIdentity").get()!.n,2);
    await prisma.$disconnect();
    const {GET}=await import("../apps/web/src/app/api/auth/me/route");
    const {POST:follow}=await import("../apps/web/src/app/api/follow/route");
    assert.notEqual(profiles[0].devCode,profiles[1].devCode);
    assert.equal((await call("login","","0".repeat(32))).status,401);
    const restored=await call("login","",profiles[0].devCode.toUpperCase());
    assert.equal((await restored.json()).session.anonId,profiles[0].id);
    const stale=await GET(new Request(origin+"/api/auth/me",{headers:{cookie:profiles[0].cookie}}));
    assert.equal(stale.status,401);
    profiles[0].cookie=restored.headers.getSetCookie().find(s=>s.startsWith("janark_sid="))!.split(";")[0];
    const headers={origin,host:"janark.org",cookie:profiles[0].cookie,"content-type":"application/json"};
    const me=await GET(new Request(origin+"/api/auth/me",{headers}));
    assert.equal((await me.json()).session.anonId,profiles[0].id);
    const result=await follow(new Request(origin+"/api/follow",{headers,method:"POST",body:JSON.stringify({anonId:profiles[1].id,action:"follow"})}));
    assert.equal(result.status,200);
    assert.ok(sql.prepare("SELECT 1 FROM AnonFollow WHERE followerId=? AND followingId=?").get(profiles[0].id,profiles[1].id));
  }finally{
    sql.close();await prisma.$disconnect();rmSync(dir,{recursive:true,force:true});
  }
});
