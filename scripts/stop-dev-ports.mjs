import { setTimeout as wait } from "node:timers/promises";

import { formatPortRows, readAllDevPortProcesses } from "./dev-port-utils.mjs";

function uniqueRows(results) {
  const seen = new Set();
  const rows = [];

  for (const result of results) {
    for (const row of result.rows) {
      const key = `${row.pid}:${row.port}`;
      if (!seen.has(key)) {
        seen.add(key);
        rows.push(row);
      }
    }
  }

  return rows;
}

const { lsofUnavailable, results } = readAllDevPortProcesses();

console.log("安全停止本地开发端口");
console.log("====================");

if (lsofUnavailable) {
  console.log("未找到 lsof，无法定位端口进程。未停止任何进程。");
  process.exit(0);
}

const rows = uniqueRows(results);

if (rows.length === 0) {
  console.log("3000、3001、3002、3100 均未被监听。");
  process.exit(0);
}

console.log("将尝试停止以下监听进程：");
console.log(formatPortRows(rows));
console.log("");

for (const row of rows) {
  try {
    process.kill(row.pid, "SIGTERM");
    console.log(`已发送停止信号：PID ${row.pid} (${row.command})，端口 ${row.port}`);
  } catch (error) {
    console.log(`无法停止 PID ${row.pid} (${row.command})，端口 ${row.port}：${error.message}`);
    console.log(`如确认这是旧开发服务，请手动执行：sudo kill -9 ${row.pid}`);
  }
}

await wait(800);

const after = readAllDevPortProcesses();
const remainingRows = uniqueRows(after.results);

if (remainingRows.length === 0) {
  console.log("");
  console.log("项目相关开发端口已全部释放。");
} else {
  console.log("");
  console.log("仍有端口未释放：");
  console.log(formatPortRows(remainingRows));
  console.log("如仍无法停止，请重启终端、退出 Codex，必要时重启电脑。");
}
