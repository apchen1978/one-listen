import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: [["line"]],
  use: { browserName: "chromium", headless: true },
});
