import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const trainingComponents: Record<string, ToolComponent> = {
  "cs2-recoil-control-trainer": dynamic(() => import("../training/RecoilControlTrainer")),
  "cs2-spray-pattern-trainer": dynamic(() => import("../training/SprayPatternTrainer")),
  "cs2-smoke-lineup-trainer": dynamic(() => import("../training/SmokeLineupTrainer")),
  "cs2-flashbang-lineup-trainer": dynamic(() => import("../training/FlashLineupTrainer")),
  "cs2-grenade-lineup-finder": dynamic(() => import("../training/LineupFinder")),
};
