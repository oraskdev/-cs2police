import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const practiceComponents: Record<string, ToolComponent> = {
  "reaction-time-test": dynamic(() => import("../practice/ReactionTimeTest")),
  "cs2-aim-trainer": dynamic(() => import("../practice/AimTrainer")),
  "aim-accuracy-tracker": dynamic(() => import("../practice/AimAccuracyTracker")),
  "cs2-map-callouts": dynamic(() => import("../practice/MapCallouts")),
  "cs2-callout-trainer": dynamic(() => import("../practice/CalloutTrainer")),
};
