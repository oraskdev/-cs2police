import { EXPANSION } from "./catalog";
export const fmt=(x:number,p=0)=>x.toLocaleString("en-US",{maximumFractionDigits:p,minimumFractionDigits:p});
export const usd=(x:number)=>"$"+fmt(x,2);
export const signed=(x:number)=>(x>0?"+":"")+fmt(x,1);
export const pct=(x:number)=>fmt(x*100,1)+"%";
export function faceitLevel(elo:number){return [500,750,900,1050,1200,1350,1530,1750,2000].findIndex(n=>elo<=n)+1||10;}
export function calculate(slug:string,values:number[]):string[][]{
  const spec=EXPANSION.find(s=>s.slug===slug);
  if(!spec?.fields||values.length!==spec.fields.length||values.some((v,i)=>!Number.isFinite(v)||v<spec.fields![i].min||v>spec.fields![i].max||(spec.fields![i].step===1&&!Number.isInteger(v)))) throw Error("Enter valid values within the displayed ranges.");
  const [a=0,b=0,c=0,d=0,e=0]=values;
  switch(slug){
    case "cs2-premier-rating-calculator": { return [["Projected rating",fmt(Math.max(0,a+b*d-c*e))],["Net change",signed(b*d-c*e)]]; }
    case "faceit-elo-calculator": { const rating=Math.max(100,a+b*d-c*e);return [["Projected Elo",fmt(rating)],["Projected skill level",String(faceitLevel(rating))],["Net change",signed(rating-a)]]; }
    case "cs2-rank-comparison": { return [["Premier difference (B − A)",signed(b-a)],["FACEIT difference (B − A)",signed(d-c)],["FACEIT A / B","Level "+faceitLevel(c)+" / Level "+faceitLevel(d)]]; }
    case "cs2-kd-calculator": { return [["K/D",b===0?"Undefined (0 deaths)":fmt(a/b,2)],["Kill differential",signed(a-b)]]; }
    case "cs2-adr-calculator": { return [["ADR",fmt(a/b,1)],["Damage per 10 rounds",fmt(10*a/b,1)]]; }
    case "cs2-kast-calculator": { if(a>b)throw Error("Qualifying rounds cannot exceed total rounds.");return [["KAST",pct(a/b)],["Nonqualifying rounds",fmt(b-a)]]; }
    case "cs2-headshot-percentage-calculator": { if(a>b)throw Error("Headshot kills cannot exceed total kills.");return [["Headshot percentage",pct(a/b)],["Other kills",fmt(b-a)]]; }
    case "cs2-win-rate-calculator": { if(a+b+c===0)throw Error("Enter at least one match.");return [["Win rate",pct(a/(a+b+c))],["Matches",fmt(a+b+c)],["Loss rate",pct(b/(a+b+c))]]; }
    case "cs2-trade-up-calculator": { const cost=a*b+c;return [["Total input cost",usd(cost)],["Break-even gross price",usd(cost/(1-d/100))]]; }
    case "steam-market-fee-calculator": { const cents=Math.round(a*100),fee=(rate:number)=>rate===0?0:Math.max(1,Math.floor(cents*rate/100));const x=fee(b),y=fee(c);return [["Steam fee",usd(x/100)],["Publisher fee",usd(y/100)],["Estimated buyer total",usd((cents+x+y)/100)]]; }
    case "cs2-skin-wear-checker": { if(a>b)throw Error("Minimum must not exceed maximum.");const ranges=[["Factory New",0,.07],["Minimal Wear",.07,.15],["Field-Tested",.15,.38],["Well-Worn",.38,.45],["Battle-Scarred",.45,1.000001]];return ranges.map(([name,min,max])=>[String(name),b>=Number(min)&&a<Number(max)?"Possible":"Not possible"]); }
    case "cs2-skin-portfolio-profit-calculator": { const cost=a+d,net=b*(1-c/100),p=net-cost;return [["Net proceeds",usd(net)],["Profit / loss",usd(p)],["ROI",pct(p/cost)]]; }
    case "cs2-hardware-fps-estimator": { const x=a*(1+b/100);return [["Scenario FPS",fmt(x,1)],["Scenario frame time",fmt(1000/x,2)+" ms"]]; }
    case "cs2-bottleneck-calculator": { const t=Math.max(a,b);return [["Slower measured stage",a===b?"Equal":a>b?"CPU":"GPU"],["Idealized FPS ceiling",fmt(1000/t,1)],["Frame-time gap",fmt(Math.abs(a-b),2)+" ms"]]; }
    case "cs2-fps-cap-calculator": { return [["Estimated capped ceiling",fmt(Math.min(a,b),1)+" FPS"],["Target frame budget",fmt(1000/b,2)+" ms"],["Display refresh period",fmt(1000/c,2)+" ms"]]; }
    case "cs2-weapon-damage-calculator": { return [["Hits needed",String(Math.ceil(a/b))],["Damage at that hit count",fmt(Math.ceil(a/b)*b,1)]]; }
    case "steam-level-xp-calculator": { if(!Number.isInteger(a)||!Number.isInteger(b)||b<a)throw Error("Enter whole levels with target at or above starting level.");let xp=0;for(let i=a;i<b;i++)xp+=100*(Math.floor(i/10)+1);return [["XP needed",fmt(xp)],["Levels to gain",fmt(b-a)]]; }
    default:throw Error("Calculator unavailable");
  }
}
