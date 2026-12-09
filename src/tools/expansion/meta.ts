import type { DepartmentSlug, ToolMeta } from "../types";
import { EXPANSION } from "./catalog";
const baseRelated={steam:["steam-profile-checker","steamid-finder","report-cs2-player"],config:["cs2-fps-optimizer","cs2-frame-time-calculator","cs2-hardware-settings-advisor"],gameplay:["cs2-aim-trainer","cs2-gameplay-review","cs2-demo-bookmarks"],economy:["cs2-float-calculator","cs2-inventory-value","cs2-economy-calculator"]};
const DEPT: Record<string, DepartmentSlug> = {
  "cs2-hardware-fps-estimator": "hardware-lab", "cs2-bottleneck-calculator": "hardware-lab", "cs2-refresh-rate-test": "hardware-lab", "mouse-polling-rate-test": "hardware-lab",
  "mouse-click-speed-test": "hardware-lab", "gaming-keyboard-response-test": "hardware-lab",
  "cs2-ping-test": "hardware-lab", "cs2-packet-loss-test": "hardware-lab", "cs2-fps-cap-calculator": "hardware-lab", "cs2-network-troubleshooting": "hardware-lab",
  "cs2-weapon-damage-calculator": "performance-lab", "cs2-weapon-comparison": "performance-lab", "cs2-cooldown-calculator": "player-steam",
  "cs2-grenade-lineup-finder": "map-academy", "cs2-smoke-lineup-trainer": "map-academy", "cs2-flashbang-lineup-trainer": "map-academy",
  "cs2-spray-pattern-trainer": "aim-academy", "cs2-recoil-control-trainer": "aim-academy", "cs2-counter-strafe-trainer": "aim-academy", "cs2-practice-routine-generator": "aim-academy",
  "cs2-demo-timeline-viewer": "performance-lab", "cs2-community-server-browser": "player-steam",
  // Personal match statistics and rating calculators: measuring your own performance.
  "cs2-premier-rating-calculator": "performance-lab", "faceit-elo-calculator": "performance-lab", "cs2-rank-comparison": "performance-lab",
  "cs2-kd-calculator": "performance-lab", "cs2-adr-calculator": "performance-lab", "cs2-kast-calculator": "performance-lab",
  "cs2-headshot-percentage-calculator": "performance-lab", "cs2-win-rate-calculator": "performance-lab", "cs2-match-statistics-dashboard": "performance-lab",
};
const CAT_DEPT: Record<string, DepartmentSlug> = { steam: "player-steam", economy: "skin-intelligence", config: "performance-lab", gameplay: "player-steam" };
export const expansionTools:ToolMeta[]=EXPANSION.map(s=>{
  const live=s.mode!=="pending";
  return {slug:s.slug,name:s.name,title:s.name,h1:s.name,description:s.summary,category:s.cat,department:DEPT[s.slug]??CAT_DEPT[s.cat],blurb:s.summary.length>88?s.summary.slice(0,85).trimEnd()+"…":s.summary,keywords:[s.name.toLowerCase(),s.slug.replace(/-/g," ")],summary:s.summary,howTo:live?[s.mode==="calc"?"Enter your own numbers in the labeled fields.":"Open the interactive utility and enter the requested information.","Review the output and its stated limitations."]:[],sections:[{heading:"Method and limitations",body:[s.formula??s.reason??"Data dependency not yet available."]}],faq:[{q:"Is "+s.name+" free?",a:live?"Yes. This utility is free to use. The method and any data limitations are described above.":"This utility is not available yet; no result is generated."},{q:"What does the result represent?",a:s.formula??s.reason??"No data available."}],sources:s.source?[{label:s.source[0],url:s.source[1]}]:[{label:"Methodology and input definitions",url:"https://cs2police.com/about"}],dataDeps:[s.mode==="prices"?"Your quotes and optional cached Skinport price":s.mode==="weapons"?"Reviewed CS2 buy-menu price table":s.mode==="network"?"Same-origin HTTP endpoint":s.mode==="pending"?s.reason??"Verified data":"Browser and your own inputs"],updated:"2026-12-09",related:baseRelated[s.cat],status:live?"live":"unavailable",unavailableReason:s.reason,heuristic:s.heuristic,tests:s.mode==="calc"?["tests/unit/expansion/calculations.test.ts"]:[]};
});
