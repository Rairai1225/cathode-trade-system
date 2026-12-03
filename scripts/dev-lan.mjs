import { spawn } from "node:child_process";

import { buildLanAccessInfo, getPreferredLanIp } from "./dev-network-utils.mjs";

const lanInfo = buildLanAccessInfo(getPreferredLanIp());
const children = [];
let stopping = false;

console.log("PDA / LAN 开发模式");
console.log("==================");
console.log("前端监听：0.0.0.0:3000");
console.log("后端监听：0.0.0.0:3001");
if (lanInfo) {
  console.log(`PDA 测试地址：${lanInfo.pdaTestUrl}`);
  console.log(`API 健康检查：${lanInfo.apiHealthUrl}`);
} else {
  console.log("未检测到局域网 IP，请确认电脑已连接 Wi-Fi 或有线网络。");
}
console.log("");

function startProcess(name, args) {
  const child = spawn("npm", args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
  });

  children.push({ name, child });

  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.log(`${name} 进程已退出：${signal || code}`);
    stopAll(code || 0);
  });
}

function stopAll(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const { child } of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(exitCode), 600).unref();
}

process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));

startProcess("api", ["--workspace", "apps/api", "run", "dev:lan"]);
startProcess("web", ["--workspace", "apps/web", "run", "dev:lan"]);
