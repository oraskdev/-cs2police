import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const researchComponents: Record<string, ToolComponent> = {
  "cs2-skin-viewer": dynamic(() => import("../viewer/SkinViewer")),
  "cs2-sticker-catalog": dynamic(() => import("../research/StickerCatalog")),
  "cs2-doppler-phase-checker": dynamic(() => import("../research/DopplerChecker")),
  "hltv-rating-estimator": dynamic(() => import("../research/HltvRating")),
  "cs2-community-server-browser": dynamic(() => import("../research/ServerBrowser")),
  "cs2-wall-penetration-reference": dynamic(() => import("../research/WallPenetration")),
};
