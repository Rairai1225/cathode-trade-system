import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { cwd } from "node:process";

const root = cwd();
const targets = [
  "apps/web/dist",
  "apps/web/node_modules/.vite",
  "apps/web/test-results",
  "test-results",
];

console.log("清理本地前端开发缓存");
console.log("====================");

for (const relativePath of targets) {
  const absolutePath = join(root, relativePath);
  if (!existsSync(absolutePath)) {
    console.log(`${relativePath}: 不存在，跳过`);
    continue;
  }

  rmSync(absolutePath, { recursive: true, force: true });
  console.log(`${relativePath}: 已清理`);
}

console.log("");
console.log("未删除 node_modules、.playwright-browsers、dev.db 或 package-lock.json。");
