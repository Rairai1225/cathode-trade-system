const { defineConfig, devices } = require("@playwright/test");

const isCodexEnvironment = Boolean(process.env.CODEX_SANDBOX || process.env.CODEX_SHELL);

const chromiumExecutablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

const chromiumLaunchOptions = {
  args: isCodexEnvironment ? ["--single-process"] : [],
};

if (chromiumExecutablePath) {
  chromiumLaunchOptions.executablePath = chromiumExecutablePath;
}

module.exports = defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  workers: isCodexEnvironment ? 1 : undefined,
  expect: {
    timeout: 8_000,
  },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:3000",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: chromiumLaunchOptions,
      },
    },
  ],
});
