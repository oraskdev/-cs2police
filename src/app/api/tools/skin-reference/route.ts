import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { json,fail,route } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
export const dynamic="force-dynamic";
export const GET=route(async(req:NextRequest)=>{
 const q=req.nextUrl.searchParams.get("q")?.trim()??"";
 if(q.length<2||q.length>300)return fail(400,"Enter an exact item market hash name.");
 const ip=(req.headers.get("x-forwarded-for")?.split(",")[0]??"0.0.0.0").trim();
 if(!(await rateLimit("skin-reference:"+ipHash(ip),20,60)).ok)return fail(429,"Too many requests. Try again in a minute.");
 const items=await db.itemPrice.findMany({where:{marketHashName:{equals:q,mode:"insensitive"}},take:3,select:{marketHashName:true,minUsdCents:true,suggestedUsdCents:true,updatedAt:true}});
 return json({items,source:"Skinport cached price",currency:"USD"});
});
