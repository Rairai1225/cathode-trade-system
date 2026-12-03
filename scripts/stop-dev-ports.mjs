import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join, relative } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { readAllDevPortProcesses, readListeningProcesses } from "./dev-port-utils.mjs";

const projectRoot = realpathSync(fileURLToPath(new URL("../", import.meta.url)));

function inspectProcess(pid) {
  const id = String(pid);
  const options = { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
  try {
    const cwdRecord = execFileSync("lsof", ["-a", "-p", id, "-d", "cwd", "-Fn"], options)
      .split("\n").find(line => line.startsWith("n/"));
    if (!cwdRecord) return null;
    const cwd = realpathSync(cwdRecord.slice(1));
    const started = execFileSync("ps", ["-p", id, "-o", "lstart="], options).trim();
    const command = execFileSync("ps", ["-ww", "-p", id, "-o", "command="], options).trim();
    return started && command ? { cwd, started, command } : null;
  } catch {
    // A process may exit or deny inspection between the port scan and this check.
    return null;
  }
}

function isProjectVite(root, cwd, args, port) {
  const web = join(root, "apps/web");
  if (cwd !== root && cwd !== web) return false;
  const absoluteBins = [root, web].flatMap(base => [
    join(base, "node_modules/.bin/vite"), join(base, "node_modules/vite/bin/vite.js"),
  ]);
  const bins = absoluteBins.flatMap(path => [path, relative(cwd, path)]);
  const vite = bins.find(path => args === path || args.startsWith(path + " "));
  if (!vite) return false;
  const viteArgs = args.slice(vite.length).trimStart();
  // A command run in the repository root must explicitly select this web app.
  const directories = cwd === root ? ["apps/web", web] : ["", ".", web];
  const modes = ["", "dev", "serve", "preview"];
  const allowedFlags = new RegExp("^(?: --host (?:127[.]0[.]0[.]1|localhost)| --port " + port + "| --strictPort)*$");
  return modes.some(mode => directories.some(directory => {
    const prefix = [mode, directory].filter(Boolean).join(" ");
    if (!prefix) return allowedFlags.test(viteArgs ? " " + viteArgs : "");
    return (viteArgs === prefix || viteArgs.startsWith(prefix + " ")) &&
      allowedFlags.test(viteArgs.slice(prefix.length));
  }));
}

export function isProjectListener(root, row, info) {
  if (!info || !info.started || row.command !== "node") return false;
  const runtime = ["node", process.execPath].find(value => info.command.startsWith(value + " "));
  if (!runtime) return false;
  const args = info.command.slice(runtime.length + 1);
  const api = join(root, "apps/api");
  if (row.port === 3001 || row.port === 3100) {
    if (info.cwd !== root && info.cwd !== api) return false;
    return args === join(api, "src/server.js") ||
      args === (info.cwd === api ? "src/server.js" : "apps/api/src/server.js");
  }
  return (row.port === 3000 || row.port === 3002) && isProjectVite(root, info.cwd, args, row.port);
}

export async function stopProjectListeners({
  root = projectRoot,
  scan = readAllDevPortProcesses,
  listeners = readListeningProcesses,
  inspect = inspectProcess,
  signal = pid => process.kill(pid, "SIGTERM"),
  pause = wait,
  log = console.log,
} = {}) {
  const before = scan();
  if (before.lsofUnavailable) {
    log("无法读取端口信息。请在运行服务的终端按 Ctrl+C 停止。");
    return 1;
  }
  const seen = new Set();
  let sent = false;
  let failed = false;
  for (const row of before.results.flatMap(result => result.rows)) {
    if (seen.has(row.pid)) continue;
    const info = inspect(row.pid);
    if (!isProjectListener(root, row, info)) {
      log(`跳过端口 ${row.port} 的进程 ${row.pid}：无法确认它是本项目的服务。`);
      continue;
    }
    const current = listeners(row.port);
    const currentRow = current.rows.find(item => item.pid === row.pid);
    const now = inspect(row.pid);
    if (current.unavailable || !currentRow || !isProjectListener(root, currentRow, now) ||
        now.started !== info.started || now.command !== info.command || now.cwd !== info.cwd) {
      log(`跳过进程 ${row.pid}：监听状态或进程信息已变化。`);
      continue;
    }
    seen.add(row.pid);
    try {
      signal(row.pid);
      sent = true;
      log(`已请求停止本项目的服务：端口 ${row.port}，进程 ${row.pid}。`);
    } catch (error) {
      if (error.code !== "ESRCH") {
        failed = true;
        log(`未能停止进程 ${row.pid}：${error.message}`);
      }
    }
  }

  if (sent) await pause(800);
  const after = scan();
  if (after.lsofUnavailable) {
    log("无法核对停止后的端口状态。");
    return 1;
  }
  const busy = after.results.flatMap(result => result.rows);
  if (busy.length) {
    for (const row of busy) log(`端口 ${row.port} 仍被占用：${row.command}（进程 ${row.pid}）。`);
    return 1;
  }
  log("已检查的开发端口目前均未被占用。");
  return failed ? 1 : 0;
}

if (import.meta.main) {
  process.exitCode = await stopProjectListeners();
}
