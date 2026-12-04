import { defineConfig, devices } from "@playwright/test";

// Runs against a running stack: `docker compose up` (default http://localhost:8080)
// or `next dev` + API (E2E_BASE_URL=http://localhost:3000).
// Serial on purpose: the whole suite shares one client IP, and the API rate-limits
// anonymous analysis per IP.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8080",
    locale: "en-US",
    trace: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1360, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
});
