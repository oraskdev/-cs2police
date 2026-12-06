import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const gameplayComponents: Record<string, ToolComponent> = {
  "cs2-economy-calculator": dynamic(() => import("../gameplay/EconomyCalculator")),
  "cs2-buy-round-planner": dynamic(() => import("../gameplay/BuyRoundPlanner")),
  "cs2-round-timers": dynamic(() => import("../gameplay/RoundTimers")),
  "cs2-float-calculator": dynamic(() => import("../gameplay/FloatCalculator")),
  "cs2-error-code-finder": dynamic(() => import("../gameplay/ErrorCodeFinder")),
  "cs2-demo-metadata-parser": dynamic(() => import("../gameplay/DemoMetadataParser")),
  "cs2-demo-bookmarks": dynamic(() => import("../gameplay/DemoBookmarks")),
  "cs2-gameplay-review": dynamic(() => import("../gameplay/GameplayReview")),
};
