import { formatPortRows, readAllDevPortProcesses } from "./dev-port-utils.mjs";

const { lsofUnavailable, results } = readAllDevPortProcesses();

console.log("本地开发端口检查");
console.log("================");

if (lsofUnavailable) {
  console.log("未找到 lsof，无法读取端口占用。请在 macOS 终端中确认 lsof 是否可用。");
  process.exit(0);
}

for (const result of results) {
  const title = `${result.port} (${result.name})`;
  if (result.rows.length === 0) {
    console.log(`${title}: 未占用`);
    continue;
  }

  console.log(`${title}: 已占用`);
  console.log(formatPortRows(result.rows));
}

console.log("");
console.log("本脚本只检查端口，不会停止任何进程。");
