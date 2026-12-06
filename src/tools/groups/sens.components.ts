import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const sensComponents: Record<string, ToolComponent> = {
  "cs2-sensitivity-converter": dynamic(() => import("../sens/GameConverter").then((m) => m.SensitivityConverter)),
  "valorant-to-cs2-sensitivity": dynamic(() => import("../sens/GameConverter").then((m) => m.ValorantToCs2)),
  "fortnite-to-cs2-sensitivity": dynamic(() => import("../sens/GameConverter").then((m) => m.FortniteToCs2)),
  "pubg-to-cs2-sensitivity": dynamic(() => import("../sens/GameConverter").then((m) => m.PubgToCs2)),
  "overwatch-to-cs2-sensitivity": dynamic(() => import("../sens/GameConverter").then((m) => m.OverwatchToCs2)),
  "apex-to-cs2-sensitivity": dynamic(() => import("../sens/GameConverter").then((m) => m.ApexToCs2)),
  "edpi-calculator": dynamic(() => import("../sens/EdpiCalculator")),
  "cm-360-calculator": dynamic(() => import("../sens/Cm360Calculator")),
  "mouse-dpi-converter": dynamic(() => import("../sens/DpiConverter")),
  "cs2-zoom-sensitivity-calculator": dynamic(() => import("../sens/ZoomCalculator")),
  "cs2-resolution-calculator": dynamic(() => import("../sens/ResolutionCalculator")),
  "cs2-stretched-resolution-calculator": dynamic(() => import("../sens/StretchedCalculator")),
  "cs2-frame-time-calculator": dynamic(() => import("../sens/FrameTimeCalculator")),
};
