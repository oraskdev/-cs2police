import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";
import { EXPANSION } from "./catalog";
const Utility = dynamic(()=>import("./Utility"));
export const expansionComponents:Record<string,ToolComponent>=Object.fromEntries(EXPANSION.filter(s=>s.mode!=="pending").map(s=>[s.slug,function ExpansionUtility(){return <Utility slug={s.slug}/>;}]));
