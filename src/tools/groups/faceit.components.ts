import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const faceitComponents: Record<string, ToolComponent> = {
  "faceit-profile-finder": dynamic(() => import("../faceit/FaceitTools").then((m) => m.FaceitFinder)),
  "faceit-stats": dynamic(() => import("../faceit/FaceitTools").then((m) => m.FaceitStatsTool)),
};
