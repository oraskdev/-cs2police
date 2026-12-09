import dynamic from "next/dynamic";
import type { ToolComponent } from "../types";

export const steamComponents: Record<string, ToolComponent> = {
  "steam-profile-checker": dynamic(() => import("../steam/SteamLookup").then((m) => m.ProfileChecker)),
  "vac-ban-checker": dynamic(() => import("../steam/SteamLookup").then((m) => m.VacChecker)),
  "steam-game-ban-checker": dynamic(() => import("../steam/SteamLookup").then((m) => m.GameBanChecker)),
  "steamid-finder": dynamic(() => import("../steam/SteamLookup").then((m) => m.SteamIdFinder)),
  "steam-vanity-url-resolver": dynamic(() => import("../steam/SteamLookup").then((m) => m.VanityResolver)),
  "steamid-converter": dynamic(() => import("../steam/SteamIdConverter")),
  "report-cs2-player": dynamic(() => import("../steam/ReportAssistant")),
  "cs2-ban-tracker": dynamic(() => import("../steam/BanTracker")),
  "patch-tracker": dynamic(() => import("../steam/PatchTracker")),
  status: dynamic(() => import("../steam/LiveStatus").then((m) => m.ServerStatus)),
  "cs2-player-count": dynamic(() => import("../steam/LiveStatus").then((m) => m.PlayerCount)),
  "cs2-inventory-value": dynamic(() => import("../inventory/InventoryTools").then((m) => m.InventoryValue)),
  "cs2-inventory-lookup": dynamic(() => import("../inventory/InventoryTools").then((m) => m.InventoryLookup)),
  "cs2-tournament-calendar": dynamic(() => import("../esports/TournamentCalendarTool")),
};
