import { existsSync } from "node:fs";
import { chromium } from "playwright";

const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || chromium.executablePath();
if (existsSync(executable)) {
  console.log("Chromium 已安装。");
} else {
  console.error("未找到 Chromium。可运行 npx playwright install chromium，或设置 PLAYWRIGHT_CHROMIUM_EXECUTABLE。");
  process.exitCode = 1;
}
