import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2"],
  compress: true,
  // Leave room for concurrent renders on the 512 MiB web instance.
  cacheMaxMemorySize: 8 * 1024 * 1024,
  reactStrictMode: true,
  images: { unoptimized: true },
  // CSS is inlined into each HTML document so session-replay tools (Microsoft Clarity) record the styles with the page.
  // Linked, content-hashed stylesheets disappear on every deploy, which made older recordings replay as plain text.
  experimental: { inlineCss: true },
  // Version skew protection: a tab opened before a deploy still asks for the old build's scripts and styles, which no
  // longer exist afterwards, and the page then renders unstyled. With a deployment id Next.js notices the new version on
  // the next navigation and does a full page load instead. Render sets RENDER_GIT_COMMIT at build time.
  ...(process.env.RENDER_GIT_COMMIT ? { deploymentId: process.env.RENDER_GIT_COMMIT.slice(0, 12) } : {}),
  async headers() {
    return [
      { source: "/cs2police-partnerships.pdf", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
      // Build assets are public and immutable: let replay tools (Clarity's player) and other origins load fonts and CSS.
      { source: "/_next/static/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Cross-Origin-Resource-Policy", value: "cross-origin" }] },
      { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      // Widget loader script included by third-party sites: cacheable, loadable cross-origin, served as JavaScript.
      { source: "/widget.js", headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }, { key: "Cross-Origin-Resource-Policy", value: "cross-origin" }, { key: "X-Content-Type-Options", value: "nosniff" }] },
    ];
  },
};

export default config;
