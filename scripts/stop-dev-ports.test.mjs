import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deviceConnectionGuide } from "./dev-network-utils.mjs";
import { isProjectListener, stopProjectListeners } from "./stop-dev-ports.mjs";

const root = "/private/tmp/test-space/公开 版";
const api = { pid: 101, port: 3001, command: "node" };
const web = { pid: 202, port: 3000, command: "node" };
const apiInfo = { cwd: root + "/apps/api", command: "node src/server.js", started: "Mon Nov 30 10:11:12 2026" };
const webInfo = {
  cwd: root + "/apps/web",
  command: "node " + root + "/node_modules/.bin/vite --host 127.0.0.1 --port 3000 --strictPort",
  started: apiInfo.started,
};
const state = rows => ({ lsofUnavailable: false, results: [{ rows }] });

test("recognizes only the documented API and Vite commands in this checkout", () => {
  assert.ok(isProjectListener(root, api, apiInfo));
  assert.ok(isProjectListener(root, web, webInfo));
  for (const cwd of ["/another/apps/api", root + "-copy/apps/api"]) {
    assert.equal(isProjectListener(root, api, { ...apiInfo, cwd }), false);
  }
  assert.equal(isProjectListener(root, api, { ...apiInfo, command: "node src/other.js" }), false);
  assert.equal(isProjectListener(root, { ...api, command: "python" }, apiInfo), false);
  assert.equal(isProjectListener(root, web, { ...webInfo, command: webInfo.command + " --config /other.js" }), false);
  assert.equal(isProjectListener(root, web, { ...webInfo, command: "node /another/node_modules/.bin/vite" }), false);
});

test("recognizes Vite from either supported cwd without claiming a second checkout", () => {
  const bin = "node node_modules/vite/bin/vite.js";
  assert.ok(isProjectListener(root, web, { ...webInfo, cwd: root, command: bin + " preview apps/web --host 127.0.0.1 --port 3000 --strictPort" }));
  assert.ok(isProjectListener(root, web, { ...webInfo, cwd: root, command: bin + " " + root + "/apps/web --host localhost" }));
  assert.ok(isProjectListener(root, web, { ...webInfo, command: "node ../../node_modules/.bin/vite --host localhost" }));
  for (const command of [bin, bin + " preview ../other/apps/web", bin + " preview apps/web --port 3070"]) {
    assert.equal(isProjectListener(root, web, { ...webInfo, cwd: root, command }), false);
  }
  assert.equal(isProjectListener(root, web, { ...webInfo, cwd: root + "-copy/apps/web" }), false);
  assert.equal(isProjectListener(root, web, { ...webInfo, command: webInfo.command.replace(root, root + "-copy") }), false);
});

async function simulate({ before = state([api]), after = state([]), listeners = () => ({ rows: [api] }),
  inspect = () => apiInfo, signalError } = {}) {
  const scans = [before, after];
  const calls = [];
  const messages = [];
  const code = await stopProjectListeners({
    root, scan: () => scans.shift(), listeners, inspect,
    signal(pid) { calls.push(pid); if (signalError) throw signalError; },
    pause: async () => {}, log: value => messages.push(value),
  });
  return { code, calls, output: messages.join("\n") };
}

test("verifies the process twice and signals it only once", async () => {
  const result = await simulate({ before: state([api, api]) });
  assert.deepEqual(result.calls, [101]);
  assert.equal(result.code, 0);
});

test("does not signal a different project or a reused PID", async () => {
  for (const replacement of [{ ...apiInfo, cwd: root + "-copy/apps/api" }, { ...apiInfo, started: "later" }]) {
    const versions = [apiInfo, replacement];
    const result = await simulate({ inspect: () => versions.shift(), after: state([api]) });
    assert.deepEqual(result.calls, []);
    assert.equal(result.code, 1);
    assert.match(result.output, /仍被占用/);
  }
  const result = await simulate({ inspect: () => null, after: state([api]) });
  assert.deepEqual(result.calls, []);
  assert.equal(result.code, 1);
});

test("does not signal a process that has released its port", async () => {
  const result = await simulate({ listeners: () => ({ rows: [] }) });
  assert.deepEqual(result.calls, []);
  assert.equal(result.code, 0);
});

test("reports inspection and stop failures with a nonzero status", async () => {
  const unavailable = { lsofUnavailable: true, results: [] };
  assert.equal((await simulate({ before: unavailable })).code, 1);
  assert.equal((await simulate({ after: unavailable })).code, 1);
  assert.equal((await simulate({ signalError: Error("access denied") })).code, 1);
  assert.equal((await simulate({ after: state([api]) })).code, 1);
});

test("both legacy commands point to the simulator and USB instructions", () => {
  for (const [path, expected] of [
    ["../package.json", "node scripts/dev-lan.mjs"], ["../apps/web/package.json", "node ../../scripts/dev-lan.mjs"],
  ]) {
    const pkg = JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
    assert.equal(pkg.scripts["dev:lan"], expected);
  }
  for (const instruction of ["http://10.0.2.2:3001", "adb reverse tcp:3001 tcp:3001", "adb reverse --remove tcp:3001"]) {
    assert.ok(deviceConnectionGuide.includes(instruction));
  }
});
