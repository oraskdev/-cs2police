import { readFile } from "node:fs/promises";
import { createSign } from "node:crypto";
import { countApi } from "@/lib/usage";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ROOT = "https://www.googleapis.com/webmasters/v3";
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const PROPERTY = process.env.GSC_PROPERTY?.trim() || process.env.GSC_SITE_URL?.trim() || "sc-domain:cs2police.com";
const SECRET_PATH = process.env.GSC_CREDENTIALS_FILE?.trim() || "/etc/secrets/google-search-console.json";
type Credentials = { type: "service_account"; client_email: string; private_key: string };
export type SearchRow = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };
export type SearchMetrics = { property: string; start: string; end: string; total: SearchRow | null; queries: SearchRow[]; pages: SearchRow[]; opportunities: SearchRow[] };
export type SearchStatus = { ok: true; data: SearchMetrics; fetchedAt: string } | { ok: false; message: string };
let tokenCache: { value: string; until: number } | null = null;
let tokenFlight: Promise<string> | null = null;
const cache = new Map<string, { until: number; result: SearchStatus }>();
const inflight = new Map<string, Promise<SearchStatus>>();

class SearchConsoleError extends Error {}

function b64(v: unknown): string { return Buffer.from(JSON.stringify(v)).toString("base64url"); }
async function credentials(): Promise<Credentials> {
  let raw: string;
  try { raw = process.env.GSC_SERVICE_ACCOUNT_JSON?.trim() || await readFile(/* turbopackIgnore: true */ SECRET_PATH, "utf8"); } catch { throw new SearchConsoleError("Search Console secret file is missing. Set GSC_SERVICE_ACCOUNT_JSON or add google-search-console.json to Render Secret Files."); }
  let c: Partial<Credentials>;
  try { c = JSON.parse(raw); } catch { throw new SearchConsoleError("Search Console secret file is not valid JSON."); }
  if (!c || c.type !== "service_account" || typeof c.client_email !== "string" || !c.client_email.endsWith(".iam.gserviceaccount.com") || typeof c.private_key !== "string" || !c.private_key.includes("PRIVATE KEY")) throw new SearchConsoleError("Search Console secret file must contain Google service-account credentials.");
  return c as Credentials;
}
async function newToken(): Promise<string> {
  const c = await credentials(), iat = Math.floor(Date.now()/1000);
  const unsigned = b64({alg:"RS256",typ:"JWT"}) + "." + b64({iss:c.client_email,scope:SCOPE,aud:TOKEN_URL,iat,exp:iat+3600});
  let jwt: string;
  try { jwt = unsigned + "." + createSign("RSA-SHA256").update(unsigned).end().sign(c.private_key).toString("base64url"); }
  catch { throw new SearchConsoleError("Google credential signing failed; check the service-account key."); }
  const response = await fetch(TOKEN_URL, {method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:jwt}),signal:AbortSignal.timeout(10000),cache:"no-store",redirect:"error"});
  void countApi("google-search-console-oauth",!response.ok);
  if(!response.ok)throw new SearchConsoleError("Google rejected the service-account credentials. Check that the key is active.");
  const result = await response.json() as { access_token?:string; expires_in?:number };
  if(typeof result.access_token!=="string")throw new SearchConsoleError("Google returned no access token.");
  tokenCache={value:result.access_token,until:Date.now()+Math.max(0,Math.min(3600,result.expires_in??3600)-120)*1000};
  return result.access_token;
}
async function token(): Promise<string>{
  if(tokenCache&&tokenCache.until>Date.now())return tokenCache.value;
  if(!tokenFlight) tokenFlight=newToken().finally(()=>{tokenFlight=null;});
  return tokenFlight;
}
async function query(access:string,start:string,end:string,dimensions:string[],limit:number):Promise<SearchRow[]>{
  const response=await fetch(ROOT+"/sites/"+encodeURIComponent(PROPERTY)+"/searchAnalytics/query",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({startDate:start,endDate:end,dimensions,rowLimit:limit,type:"web",dataState:"final"}),signal:AbortSignal.timeout(12000),cache:"no-store",redirect:"error"});
  void countApi("google-search-console",!response.ok);
  if(response.status===401||response.status===403){tokenCache=null;throw new SearchConsoleError("Google access denied. Enable Search Console API in the credential project and add the service-account email to the selected Search Console property.");}
  if(response.status===404)throw new SearchConsoleError("Search Console property not found. Check the domain or URL-prefix property name.");
  if(!response.ok)throw new SearchConsoleError("Google Search Console is temporarily unavailable (HTTP "+response.status+").");
  const data=await response.json() as {rows?:SearchRow[]};
  return Array.isArray(data.rows)?data.rows.filter(x=>Number.isFinite(x.clicks)&&Number.isFinite(x.impressions)&&Number.isFinite(x.ctr)&&Number.isFinite(x.position)):[];
}
export async function getSearchConsole(start:string,end:string):Promise<SearchStatus>{
  const today=new Date().toISOString().slice(0,10);
  const actualEnd=end>today?today:end;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(actualEnd)||start>actualEnd)return {ok:false,message:"Select a valid date range."};
  const key=start+":"+actualEnd;
  const hit=cache.get(key);if(hit&&hit.until>Date.now())return hit.result;
  const pending=inflight.get(key);if(pending)return pending;
  const work=(async():Promise<SearchStatus>=>{
    let result:SearchStatus;
    try{
      const access=await token();
      const [totals,queries,pages]=await Promise.all([query(access,start,actualEnd,[],1),query(access,start,actualEnd,["query"],1000),query(access,start,actualEnd,["page"],50)]);
      result={ok:true,data:{property:PROPERTY,start,end:actualEnd,total:totals[0]??null,queries:queries.slice(0,25),pages:pages.slice(0,25),opportunities:queries.filter(x=>x.position>=11&&x.position<=30&&x.impressions>=10).sort((a,b)=>b.impressions-a.impressions).slice(0,20)},fetchedAt:new Date().toISOString()};
    }catch(e){result={ok:false,message:e instanceof SearchConsoleError?e.message:"Unable to reach Google Search Console. Check configuration and retry."};}
    if(cache.size>=24)cache.delete(cache.keys().next().value!);
    cache.set(key,{until:Date.now()+(result.ok?15*60000:60000),result});
    return result;
  })().finally(()=>{inflight.delete(key);});
  inflight.set(key,work);return work;
}
