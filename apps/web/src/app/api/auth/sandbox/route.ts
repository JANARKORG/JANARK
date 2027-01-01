import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { sandboxActive, sandboxEnd } from "@/lib/public-sandbox";
import { requireCapability } from "@/lib/capabilities";
import { guardAnonymousWrite, turnstileConfigured } from "@/lib/anti-bot";
import { guardFail } from "@/lib/http";
import { prisma } from "@/lib/db";
import { hashPhone } from "@/lib/phone";
import { issueOtp, verifyOtp, otpLifetimeSeconds } from "@/lib/otp";
import { replaceSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

const challenge="__Host-janark-trial";
const uncached={"Cache-Control":"private, no-store"};
export async function POST(req:NextRequest){
  if(!sandboxActive() || req.headers.get("origin")!==process.env.NEXT_PUBLIC_SITE_URL)
    return NextResponse.json({code:"FEATURE_DISABLED"},{status:503});
  const paused=requireCapability("auth");
  if(paused)return paused;
  const body=await req.json().catch(()=>null);
  if(!body || !["request","verify","login"].includes(body.step))return new Response(null,{status:400});
  const start=body.step==="request";
  const gate=await guardAnonymousWrite({action:start?"otp-request":"otp-verify",body,req,
    phoneRequired:false,requireTurnstile:turnstileConfigured(),limit:start?8:20,windowMs:3600000});
  if(!gate.ok)return guardFail(gate);
  if(start){
    // 128 random bits. Store only the salted lookup key and the enrolment challenge hash.
    const code=randomBytes(16).toString("hex");
    const key=randomBytes(32).toString("hex");
    const ready=await issueOtp(prisma,hashPhone("trial:"+code),key,async()=>({ok:true}));
    if(!ready)return new Response(null,{status:503});
    const res=NextResponse.json({devCode:code.match(/.{4}/g)!.join("-")},{headers:uncached});
    res.cookies.set(challenge,key,sessionCookieOptions(otpLifetimeSeconds));
    return res;
  }
  const code=typeof body.code==="string"?body.code.replace(/[\s-]/g,"").toLowerCase():"";
  const invalid=()=>NextResponse.json({error:"Check your saved code. New profiles must be confirmed within 10 minutes."},{status:401,headers:uncached});
  if(!/^[a-f0-9]{32}$/.test(code))return invalid();
  const lookup="trial:"+code;
  async function signIn(){
    const phoneHash=hashPhone(lookup);
    return prisma.$transaction(async tx=>{
      const identity=await tx.phoneIdentity.findUnique({where:{phoneHash},select:{anonId:true,phoneHint:true}});
      if(identity?.phoneHint!=="Temporary")return null;
      await tx.phoneIdentity.update({where:{phoneHash},data:{lastSeenAt:new Date()}});
      return {identity,token:await replaceSession(tx,phoneHash)};
    });
  }
  const key=req.cookies.get(challenge)?.value;
  const result=body.step==="login"?await signIn():
    key && /^[a-f0-9]{64}$/.test(key)?await verifyOtp(prisma,lookup,key):null;
  if(!result)return invalid();
  const res=NextResponse.json({session:{anonId:result.identity.anonId,hint:"Temporary",anonymous:true,authenticated:true}},{headers:uncached});
  res.cookies.set(challenge,"",sessionCookieOptions(0));
  res.cookies.set(SESSION_COOKIE,result.token,sessionCookieOptions((sandboxEnd-Date.now())/1000));
  return res;
}
