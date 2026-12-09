import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/**
 * Crawl policy. Privacy never relies on this file: private routes are also noindex (meta + X-Robots-Tag)
 * and require authentication. Search and AI discovery crawlers are welcome on public content.
 */
export default function robots(): MetadataRoute.Robots {
  const disallow = ["/admin", "/dashboard", "/cases", "/checkout", "/lookup/", "/signin", "/api/", "/embed/", "/match-review", "/vault", "/unsubscribe", "/skins/portfolio", "/teams"]; // /og stays crawlable: it serves every page's social preview image.
  // /share/{token} (owner-created card links) and /c/{shareId} also stay crawlable so link previews can fetch their
  // OG image; they are noindex (meta + X-Robots-Tag from src/proxy.ts), unguessable and revocable, and in no sitemap.
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      // Explicitly named so the owner's AI-discovery policy is visible and easy to change.
      { userAgent: ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "CCBot"], allow: "/", disallow },
    ],
    sitemap: `${env.origin}/sitemap.xml`,
    host: env.origin,
  };
}
