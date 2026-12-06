import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const configComponents: Record<string, ToolComponent> = {
  "cs2-crosshair-generator": dynamic(() => import("../config/CrosshairGenerator")),
  "cs2-crosshair-code-decoder": dynamic(() => import("../config/CrosshairDecoder")),
  "cs2-viewmodel-generator": dynamic(() => import("../config/ViewmodelGenerator")),
  "cs2-autoexec-generator": dynamic(() => import("../config/AutoexecGenerator")),
  "cs2-keybind-generator": dynamic(() => import("../config/KeybindGenerator")),
  "cs2-buy-binds-generator": dynamic(() => import("../config/BuyBinds")),
  "cs2-practice-config-generator": dynamic(() => import("../config/PracticeConfig")),
  "cs2-launch-options": dynamic(() => import("../config/LaunchOptions")),
  "cs2-radar-settings": dynamic(() => import("../config/RadarSettings")),
  "cs2-audio-settings": dynamic(() => import("../config/AudioSettings")),
  "cs2-fps-optimizer": dynamic(() => import("../config/FpsOptimizer")),
  "cs2-hardware-settings-advisor": dynamic(() => import("../config/HardwareAdvisor")),
  "cs2-config-diff": dynamic(() => import("../config/ConfigDiff")),
};
