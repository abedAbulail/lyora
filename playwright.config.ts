import { defineConfig } from "@playwright/test";
import process from "node:process";
process.loadEnvFile(".env");
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 120000,
  use: {
    baseURL: process.env.AUTH_URL ?? "http://localhost:3000",
    browserName: "chromium",
    channel: "msedge",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  outputDir: ".local/playwright-results",
  reporter: [
    ["list"],
    ["html", { outputFolder: ".local/playwright-report", open: "never" }],
  ],
});
