import { verify } from 'node:crypto';
const APPLICATION = "cs2police";
const PUBLIC_KEY = "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAx9kbEwoHSAtMqKg/nO3G\ntmMLMnYFoJxEHw7v6dXSS41S0wno1LZFhmpzHFmYdOq2x4ElRVjunjPGchPpSKFB\nkyIOSrBvuKSK5FHVIwD9rBPxxN4skjl+JHazT1e7Zdx1kpxwtSErYC0SkhkTKt22\nlkcxJ1mmCo4knTSL4jn4ggrbJ6Gm24/ujUzDqVNL6xHLPcITv+XXQywS4e0MWZar\nnvzGIlzQqYq1qK5bHpnNEmHkGIcbG1uJ3TE5nzeIK+7wwb9h9ggx1wUR2J95vyks\ni/ao0Nfs07s7v4z02BI93yepal9ImHRVtCC8Y9rjQk01LMxawtTc9XojlVs9BF2q\npwIDAQAB\n-----END PUBLIC KEY-----\n";
function authorized(request, campaign) {
  const timestamp = request.headers.get('x-pulse-time') ?? '';
  const signature = request.headers.get('x-pulse-signature') ?? '';
  if (!/^\d{10}$/.test(timestamp) || !/^[A-Za-z0-9+/=]{344}$/.test(signature)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 60) return false;
  const message = Buffer.from((campaign ? 'mystats/campaigns/v1:' + APPLICATION + ':' + campaign : 'portfolio-pulse/v1:' + APPLICATION) + ':' + timestamp);
  return [PUBLIC_KEY, "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEArKTrkKOUwwT1rDm/2a6p\nmd0R25RVLXQshVpBoo6QwqgnvNaSOswpLu3VC7BUqQNtoHuD+kVTM1zinvwdStdw\nGHG0uiX3niChrf+M4psMLGCuRZcQEjJqy37lY+CEpoR1RSl8NJH/GisQZ0siLhFV\nZpLI6TAMt7fAnBGghQxkceBSeW9moa9laF52Ia4j5b51iKh996UtZKm6hDHgHBch\n6l/CbHRmTbsNZX1Cp5JT0gNwjSbJ77zw7YZ5sNCztxVBLMqpDSelA+Wk00pWZAds\npPseXk8dL7VXRfzcJzp1MyBPQyfSrxD1Yg+KI6EeGxtAHq/YO7KJsTAVFXc1SFkU\nuwIDAQAB\n-----END PUBLIC KEY-----\n"].some(key => verify('RSA-SHA256', message, key, Buffer.from(signature, 'base64')));
}

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
const DAY=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
function windowFor(period){
 const [r,a,b]=period.split('.');
 const today=Date.parse(iso(Date.now()));
 const count={today:1,yesterday:1,'7d':7,'30d':30,'90d':90}[r];
 const custom=/^custom\.\d{4}-\d{2}-\d{2}\.\d{4}-\d{2}-\d{2}$/.test(period);
 if(!custom&&(!count||r!==period))throw Error('Invalid range');
 const end=custom?Date.parse(b)+DAY:today+(r==='yesterday'?0:DAY);
 const start=custom?Date.parse(a):end-count*DAY;
 if(!(end>start&&end-start<=90*DAY&&end<=today+DAY))throw Error('Invalid range');
 return {start:new Date(start),end:new Date(end),prev:new Date(start-(end-start)),days:(end-start)/DAY};
}
function family(path){
 const k=String(path).split(/[?#]/)[0].split('/')[1];
 return !k?'/':['tools','reports','players','search','shop','about','leaderboard','blog','login','register','pricing','cases','news','guides','en','he'].includes(k)?'/'+k:'Other pages';
}
export async function GET(request){
 const period=new URL(request.url).searchParams.get('campaign');
 if(!authorized(request,period))return Response.json({error:'Forbidden'},{status:403,headers});
 try{
  if(!period)return Response.json({appId:APPLICATION,report:{...await audience(),asOf:new Date().toISOString()}},{headers});
  const w=windowFor(period);
  const data=await report(w);
  return Response.json({appId:APPLICATION,campaign:{...data,asOf:new Date().toISOString(),from:iso(w.start),to:iso(+w.end-DAY),prevFrom:iso(w.prev),prevTo:iso(+w.start-DAY),timezone:'UTC'}},{headers});
 }catch{return Response.json({error:'Source unavailable'},{status:503,headers})}
}

import {db} from '@/lib/db';
import {summary,channels,dailySeries,realtimeVisitors,breakdown,aiReferrals,campaigns} from '@/lib/admin/analytics';
const opts={tz:'UTC',includeBots:false,includeStaff:false};
const countAccounts=(a,b)=>db.user.count({where:{createdAt:{gte:a,lt:b}}});
async function audience(){
 const now=Date.now(),a=new Date(now-DAY),b=new Date(now),p=new Date(now-2*DAY);
 const [accounts,new24,previous24]=await Promise.all([db.user.count(),countAccounts(a,b),countAccounts(p,a)]);
 return {accounts,new24,previous24,source:'Registered CS2Police accounts',period:'Last 24 hours'};
}
async function report(w){
 const prev={start:w.prev,end:w.start};
 const cur=await summary(w,opts),old=await summary(prev,opts);
 const [signups,previousSignups]=await Promise.all([countAccounts(w.start,w.end),countAccounts(w.prev,w.start)]);
 const chan=await channels(w,opts),providers=await aiReferrals(w,opts),online=await realtimeVisitors(opts);
 const daily=await dailySeries(w,opts,iso(w.start),w.days);
 const landing=await breakdown('landing',w,opts),paid=await campaigns(w,opts);
 const pages=await db.$queryRaw`SELECT CASE WHEN path='/' THEN '/' WHEN split_part(path,'/',2) IN ('tools','reports','players','search','shop','about','leaderboard','blog','login','register','pricing','cases','news','guides','en','he') THEN '/'||split_part(path,'/',2) ELSE 'Other pages' END AS label,count(*)::int AS pageviews,count(DISTINCT "visitorHash")::int AS visitors FROM "PageView" WHERE ts>=${w.start} AND ts<${w.end} AND NOT "isBot" AND NOT "isStaff" GROUP BY 1 ORDER BY pageviews DESC`;
 return {...cur,visitorLabel:'Visitor-days',previousVisitors:old.visitors,signups,previousSignups,online,internal:false,
  channels:chan.map(v=>({label:v.channel,count:v.visitors})),channelBasis:'First touch per visitor-day',
  entries:landing.rows.map(v=>({label:family(v.key),count:v.entries})),
  campaigns:paid.map(v=>({label:String(v.campaign||v.source||'Tagged').replace(/[^a-z0-9 _.-]/gi,'').slice(0,60),visitors:v.visitors,signups:v.signups})),
  search:{...cur,visitorLabel:'Visitor-days',daily,pages,channels:chan.map(v=>({label:v.channel,visitors:v.visitors})),
    providers:providers.map(v=>({label:v.key,visitors:v.visitors,pageviews:v.views})),
    basis:'Visitor IDs rotate at UTC midnight. Staff and bots are excluded.'}};
}
