import type { MetadataRoute } from "next";
import { visibleTools } from "@/lib/visible-tools";

export const revalidate = 300;

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const tools = await visibleTools();
  return {
    name: "CS2Police — Play Fair. Fight Cheaters.",
    short_name: "CS2Police",
    description: `${tools.length} free CS2 tools for Steam profile checks, VAC bans, reports and game settings.`,
    start_url: "/?utm_source=pwa&utm_medium=app",
    scope: "/",
    display: "standalone",
    background_color: "#0B111B",
    theme_color: "#0B111B",
    categories: ["games", "utilities"],
    icons: [
      { src: "/brand/mark.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Report a player", url: "/report-now" },
      { name: "VAC ban checker", url: "/vac-ban-checker" },
      { name: "All tools", url: "/tools" },
      { name: "Config vault", url: "/vault" },
      { name: "Match review", url: "/match-review" },
    ],
  };
}
