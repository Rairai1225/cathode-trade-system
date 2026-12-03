// Run from a prepared rehearsal directory; the public demo account is read-only.
import { spawn } from "node:child_process";
import { mkdir, open, readFile, realpath } from "node:fs/promises";
import { createConnection } from "node:net";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
const root = await realpath(resolve(process.argv[2] || "."));
await readFile(join(root, ".synthetic-manual-case"));
const { apiPort, manualId } = JSON.parse(
  await readFile(join(root, "case-runtime.json")),
);
const webPort = Number(process.env.CASE_WEB_PORT || 3026);
if (
  !Number.isInteger(webPort) ||
  webPort < 1024 ||
  webPort > 65535 ||
  webPort === apiPort
)
  throw Error("网页端口无效");
const base = (n) => "http://127.0.0.1:" + n;
const home =
  base(webPort) + "/#/manual-overview?manualId=" + encodeURIComponent(manualId);
const html = await readFile(join(root, "site/index.html"), "utf8");
const env = { ...process.env, HOST: "127.0.0.1", PORT: String(apiPort) };
delete env.PORTFOLIO_EDITOR_PASSWORD;
delete env.DATABASE_URL;
await mkdir(join(root, "logs"), { recursive: true, mode: 0o700 });
async function ready(port) {
  try {
    if (port === webPort)
      return (
        (await (
          await fetch(base(port) + "/", { signal: AbortSignal.timeout(1500) })
        ).text()) === html
      );
    const login = await fetch(base(port) + "/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "viewer@example.test",
        password: "portfolio-demo",
      }),
      signal: AbortSignal.timeout(1500),
    });
    const auth = (await login.json()).data;
    if (!auth?.token || auth.canWriteBusiness !== false) return false;
    const r = await fetch(
      base(port) + "/api/v1/manuals/" + encodeURIComponent(manualId),
      {
        headers: { Authorization: "Bearer " + auth.token },
        signal: AbortSignal.timeout(1500),
      },
    );
    return r.ok && (await r.json()).data?.manualNo === "CASE-F01";
  } catch {
    return false;
  }
}
async function occupied(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}
async function start(port, label, command, args) {
  if (await ready(port)) return;
  if (await occupied(port))
    throw Error("端口已被占用，请核对现有服务：" + port);
  const log = await open(join(root, "logs", label + ".log"), "a", 0o600);
  const child = spawn(command, args, {
    cwd: root,
    env,
    detached: true,
    stdio: ["ignore", log.fd, log.fd],
  });
  await new Promise((ok, fail) => {
    child.once("spawn", ok);
    child.once("error", fail);
  });
  child.unref();
  await log.close();
  for (let i = 0; i < 50; i++) {
    if (await ready(port)) return;
    await delay(150);
  }
  throw Error("演练服务未就绪，请查看 logs/" + label + ".log");
}
await start(apiPort, "api", process.execPath, [
  join(root, "apps/api/src/server.js"),
]);
await start(webPort, "web", "python3", [
  "-m",
  "http.server",
  String(webPort),
  "--bind",
  "127.0.0.1",
  "--directory",
  join(root, "site"),
]);
console.log(home);
if (process.argv.includes("--open") && process.platform === "darwin")
  spawn("/usr/bin/open", [home], { stdio: "ignore", detached: true }).unref();
