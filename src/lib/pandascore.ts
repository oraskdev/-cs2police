import { env } from "@/lib/env";
import { providerFetch } from "@/lib/usage";
type Match={id:number;name:string;beginAt:string|null;league:string;teams:string[];status:string};
type Result={ok:true;matches:Match[];at:string}|{ok:false;message:string};
let cached:{until:number;value:Result}|null=null;
let flight:Promise<Result>|null=null;
const label=(v:unknown)=>typeof v==="string"?v.trim().slice(0,140):"";
export async function upcomingMatches():Promise<Result>{
 if(cached&&cached.until>Date.now())return cached.value;
 if(flight)return flight;
 const token=env.pandaScoreToken;if(!token)return {ok:false,message:"Esports schedule is not configured."};
 flight=(async():Promise<Result>=>{let value:Result;try{const r=await providerFetch("pandascore","https://api.pandascore.co/csgo/matches/upcoming?sort=begin_at&per_page=30",{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error"},{timeoutMs:10000,retries:0});
 if(!r.ok)throw Error("HTTP "+r.status);
 const j:unknown=await r.json();if(!Array.isArray(j))throw Error("Unexpected response");
 const matches:Match[]=j.filter(x=>x&&Number.isSafeInteger(x.id)).map(x=>({id:x.id,name:label(x.name)||"Scheduled match",beginAt:typeof x.begin_at==="string"&&Number.isFinite(Date.parse(x.begin_at))?x.begin_at:null,league:label(x.league?.name)||label(x.tournament?.name)||"CS2",teams:Array.isArray(x.opponents)?x.opponents.slice(0,2).map((o:{opponent?:{name?:unknown}})=>label(o?.opponent?.name)||"TBD"):[],status:label(x.status)}));
 value={ok:true,matches,at:new Date().toISOString()};}catch{value={ok:false,message:"The schedule provider is temporarily unavailable."};}
 cached={until:Date.now()+(value.ok?5*60000:60000),value};return value;})().finally(()=>{flight=null;});return flight;
}
