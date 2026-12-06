import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2"],
  compress: true,
  reactStrictMode: true,
  images: { unoptimized: true },
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
      { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      // Widget loader script included by third-party sites: cacheable, loadable cross-origin, served as JavaScript.
      { source: "/widget.js", headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }, { key: "Cross-Origin-Resource-Policy", value: "cross-origin" }, { key: "X-Content-Type-Options", value: "nosniff" }] },
    ];
  },
};

export default config;
