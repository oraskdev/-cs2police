// Renders PNG icons (PWA + browser extension + apple-touch) from the SVG brand mark using Playwright's Chromium.
import { chromium } from "playwright";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const svg = readFileSync("public/brand/mark.svg", "utf8");
const out = [
  ["public/brand/icon-192.png", 192, 0.1],
  ["public/brand/icon-512.png", 512, 0.1],
  ["public/brand/icon-maskable-512.png", 512, 0.22],
  ["public/apple-touch-icon.png", 180, 0.12],
  ["extension/icon-48.png", 48, 0.04],
  ["extension/icon-128.png", 128, 0.06],
];
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined) });
const p = await b.newPage();
for (const [file, size, pad] of out) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:#0B111B;display:grid;place-items:center;width:${size}px;height:${size}px"><div style="width:${size * (1 - 2 * pad)}px;height:${size * (1 - 2 * pad)}px">${svg.replace("<svg ", '<svg width="100%" height="100%" ')}</div></body>`);
  writeFileSync(file, await p.screenshot({ type: "png" }));
}
await b.close();
console.log("icons written:", out.length);
