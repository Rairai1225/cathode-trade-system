import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { cwd } from "node:process";

import { formatPortRows, readAllDevPortProcesses } from "./dev-port-utils.mjs";
import { API_PORT, WEB_PORT, buildLanAccessInfo, getPreferredLanIp } from "./dev-network-utils.mjs";

function check(label, ok, passMessage, failMessage) {
  const mark = ok ? "OK" : "WARN";
  console.log(`[${mark}] ${label}: ${ok ? passMessage : failMessage}`);
}

function commandVersion(command, args) {
  try {
    return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch {
    return "";
  }
}

const root = cwd();
const nodeVersion = process.version;
const npmVersion = commandVersion("npm", ["--version"]);
const packageJsonPath = join(root, "package.json");
const schemaPath = join(root, "apps/api/prisma/schema.prisma");
const sqlitePath = join(root, "apps/api/prisma/dev.db");
const viteConfigPath = join(root, "apps/web/vite.config.js");
const webEnvPath = join(root, "apps/web/.env");
const prismaClientPaths = [
  join(root, "node_modules/.prisma/client"),
  join(root, "apps/api/node_modules/.prisma/client"),
];

console.log("本地开发健康检查");
console.log("================");
console.log(`[INFO] Node: ${nodeVersion}`);
console.log(`[INFO] npm: ${npmVersion || "无法读取"}`);

check("项目 package.json", existsSync(packageJsonPath), "存在", "未找到，请确认在项目根目录执行");
check("Prisma schema", existsSync(schemaPath), "存在", "未找到 apps/api/prisma/schema.prisma");
check("SQLite dev.db", existsSync(sqlitePath), "存在", "未找到，可执行 npm run db:migrate 和 npm run db:seed");
check("Vite 配置", existsSync(viteConfigPath), "存在", "未找到 apps/web/vite.config.js");
check("网页端 .env", existsSync(webEnvPath), "存在", "未找到；如未配置，网页端将使用默认 API 地址");
check("Prisma Client", prismaClientPaths.some((targetPath) => existsSync(targetPath)), "已生成", "未确认生成状态，可执行 npm run db:generate");

console.log("");
console.log("PDA / 局域网访问");
console.log("----------------");
const lanIp = getPreferredLanIp();
const lanInfo = buildLanAccessInfo(lanIp);
console.log(`[INFO] 前端端口: ${WEB_PORT}`);
console.log(`[INFO] 后端端口: ${API_PORT}`);
if (lanInfo) {
  console.log(`[INFO] 本机局域网 IP: ${lanInfo.ipAddress}`);
  console.log(`[INFO] PDA 测试地址: ${lanInfo.pdaTestUrl}`);
  console.log(`[INFO] API 健康检查地址: ${lanInfo.apiHealthUrl}`);
} else {
  console.log("[WARN] 本机局域网 IP: 未检测到");
  console.log("[WARN] 无法生成 PDA 测试地址；请确认电脑已连接 Wi-Fi 或有线网络，且 PDA 与电脑在同一网段。");
}

console.log("");
console.log("端口占用");
console.log("--------");

const { lsofUnavailable, results } = readAllDevPortProcesses();

if (lsofUnavailable) {
  console.log("未找到 lsof，无法读取端口占用。");
} else {
  for (const result of results) {
    if (result.rows.length === 0) {
      console.log(`${result.port} (${result.name}): 未占用`);
      continue;
    }

    console.log(`${result.port} (${result.name}): 已占用`);
    console.log(formatPortRows(result.rows));
  }
}

console.log("");
console.log("本脚本只做检查，不会修改文件、启动服务或停止进程。");
