// One browser origin serves the built website and the real API of a fresh synthetic case.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.BROWSER_DEMO_PORT || 3000);
const loopback = "127.0.0.1";
const localUrl = `http://${loopback}:${port}/`;
const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env;
const forwardedHost = CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
  ? `${CODESPACE_NAME}-${port}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}`.toLowerCase()
  : null;
const authorities = new Set([loopback, "localhost", "[::1]"].flatMap(host => [host, `${host}:${port}`]));
if (forwardedHost) {
  for (const authority of [forwardedHost, `${forwardedHost}:443`, `${forwardedHost}:${port}`]) authorities.add(authority);
}
const require = createRequire(import.meta.url);
let scratch;
let currentCommand;
let interrupted = false;

function stop() {
  interrupted = true;
  if (currentCommand?.pid) {
    // The background group belongs to this command and includes its build subprocesses.
    if (process.platform === "win32") currentCommand.kill();
    else {
      try { process.kill(-currentCommand.pid, "SIGTERM"); }
      catch (error) { if (error.code !== "ESRCH") throw error; }
    }
  } else {
    process.exit(0);
  }
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
if (process.platform !== "win32") process.on("SIGHUP", stop);
process.on("exit", () => {
  if (scratch) {
    try { rmSync(scratch, { recursive: true, force: true, maxRetries: 3 }); }
    catch { console.error("Temporary demo files:", scratch); }
  }
});

async function runNode(args) {
  const child = spawn(process.execPath, args, {
    cwd: root, stdio: "inherit", detached: process.platform !== "win32",
  });
  currentCommand = child;
  try {
    const [code, signal] = await once(child, "exit");
    if (interrupted) process.exit(0);
    if (code !== 0) throw Error(`Command failed (${signal || code}): ${args[0]}`);
  } finally {
    currentCommand = null;
  }
}

async function start() {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error("Invalid BROWSER_DEMO_PORT.");
  if (Number(process.versions.node.split(".")[0]) < 24) throw Error("Node.js 24 or later is required.");
  delete process.env.PORTFOLIO_EDITOR_PASSWORD;
  delete process.env.DATABASE_URL;

  // Keep concurrent starts on the same port out of the install/build step.
  // Codespaces and other readiness probes may connect before the build is ready.
  const reservation = createServer((_req, res) => {
    res.writeHead(503, { Connection: "close", "Retry-After": "2", "Cache-Control": "no-store" });
    res.end("Preparing the demo. Please refresh in a moment.");
  });
  reservation.listen(port, loopback);
  await once(reservation, "listening");
  const dependencies = ["vite/package.json", "prisma/package.json", "@prisma/client/package.json"];
  if (!dependencies.every(file => existsSync(join(root, "node_modules", file)))) {
    if (!process.env.npm_execpath) throw Error("Start with npm run demo:browser.");
    await runNode([process.env.npm_execpath, "ci", "--registry=https://registry.npmjs.org"]);
  }
  scratch = mkdtempSync(join(tmpdir(), "cathode-browser-"));
  const rehearsal = join(scratch, "case");
  await runNode([join(root, "scripts/prepare-manual-case.mjs"), rehearsal, "--same-origin"]);

  const { preview } = await import("vite");
  const { createPortfolioServer } = require(join(rehearsal, "apps/api/src/server.js"));
  const api = createPortfolioServer(); // Dispatch to the API without opening a second port.
  await new Promise(resolve => {
    reservation.close(resolve);
    reservation.closeAllConnections();
  });
  await preview({
    configFile: false, root: rehearsal, publicDir: false, build: { outDir: "site" },
    preview: {
      host: loopback, port, strictPort: true, cors: false,
      allowedHosts: forwardedHost ? [forwardedHost] : [],
    },
    plugins: [{
      name: "synthetic-case-api",
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!authorities.has(req.headers.host?.toLowerCase())) {
            res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("Unknown preview host.");
            return;
          }
          if (req.url?.startsWith("/api/")) api.emit("request", req, res);
          else next();
        });
      },
    }],
  });
  const browserUrl = forwardedHost ? `https://${forwardedHost}/` : localUrl;
  console.log(`Local: ${localUrl}`);
  if (forwardedHost) console.log(`GitHub Codespaces: ${browserUrl}`);
  console.log(`CASE-F01: ${browserUrl}#/manual-overview?manualId=case-f01-manual`);
  console.log("Read-only: viewer@example.test  /  portfolio-demo");
  console.log("Ctrl+C to stop. In GitHub Codespaces, also stop the codespace when finished.");
}

try {
  await start();
} catch (error) {
  console.error(error.code === "EADDRINUSE" ? `Port ${port} is already in use.` : error.message);
  process.exit(1);
}
