import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { cwd } from "node:process";

import { formatPortRows, readAllDevPortProcesses } from "./dev-port-utils.mjs";
import { deviceConnectionGuide } from "./dev-network-utils.mjs";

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

console.log("本机演示环境检查");
console.log("================");
console.log(`[INFO] Node: ${nodeVersion}`);
console.log(`[INFO] npm: ${npmVersion || "无法读取"}`);

check("项目 package.json", existsSync(packageJsonPath), "存在", "未找到，请确认在项目根目录执行");
check("Prisma schema", existsSync(schemaPath), "存在", "未找到 apps/api/prisma/schema.prisma");
check("项目依赖", existsSync(join(root, "node_modules/.bin/vite")), "已安装", "首次使用请按 README 在本目录执行 npm ci");
check("演示数据库", existsSync(sqlitePath), "已找到", "首次安装后，依次执行 npm run db:generate、npm run db:migrate、npm run db:seed");
check("Vite 配置", existsSync(viteConfigPath), "存在", "未找到 apps/web/vite.config.js");
console.log(existsSync(webEnvPath) ? "[INFO] 网页端使用本机 .env 配置。" : "[INFO] 网页端使用默认后端地址。");
check("Prisma Client", prismaClientPaths.some((targetPath) => existsSync(targetPath)), "已生成", "未确认生成状态，可执行 npm run db:generate");

console.log("");
console.log("完成首次安装后，可按以下步骤查看演示");
console.log(deviceConnectionGuide);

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
