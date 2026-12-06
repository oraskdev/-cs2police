import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

const local = "/opt/pw-browsers/chromium";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 2,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_ORIGIN ?? "http://localhost:3000",
    trace: "off",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH ?? (existsSync(local) ? local : undefined) },
  },
});
