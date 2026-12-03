import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { cp, mkdir, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const apiRoot = fileURLToPath(new URL("../", import.meta.url));
const defaults = {
  prefix: "DEMO-CASE",
  manualNo: "DEMO-MAN-01",
  materialCode: "DEMO-RAW-02",
  productCode: "NCM-D01",
  location: "DEMO-BIN-01",
  inboundKg: 15,
  inputKg: 10,
  outputKg: 8,
  exportKg: 6,
};

function validateCase(settings) {
  for (const key of ["inboundKg", "inputKg", "outputKg", "exportKg"]) {
    assert.ok(Number.isFinite(settings[key]) && settings[key] > 0, key + " must be positive kg");
  }
  assert.ok(settings.inputKg <= settings.inboundKg && settings.exportKg <= settings.outputKg);
  assert.match(settings.prefix, /^[A-Za-z0-9][A-Za-z0-9_-]{0,64}$/);
}

function localBase(value) {
  const url = new URL(value);
  assert.ok(url.protocol === "http:" && url.hostname === "127.0.0.1" && url.pathname === "/api/v1");
  assert.ok(url.port && !["3010", "3013", "3014"].includes(url.port), "Use a dedicated loopback test service");
  assert.ok(!url.username && !url.password && !url.search && !url.hash);
  return url;
}

// For callers that own an isolated, disposable seeded API. The CLI below always creates one.
export async function verifyManualCaseOperations({ base, editorPassword, ...overrides }) {
  localBase(base);
  assert.ok(editorPassword, "An isolated test editor password is required");
  const scenario = { ...defaults, ...overrides };
  validateCase(scenario);
  const { prefix, manualNo, materialCode, productCode, location, inboundKg, inputKg, outputKg, exportKg } = scenario;
  const checks = [];
  let readCount = 0;
  let postCount = 0;
  async function request(method, route, token, body, expected = 200) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(base + route, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (method === "GET") readCount++;
    else postCount++;
    const envelope = await response.json();
    assert.equal(response.status, expected, method + " " + route + " " + envelope.message);
    assert.equal(envelope.success, expected === 200);
    return expected === 200 ? envelope.data : envelope;
  }
  const login = (email, password) => request("POST", "/auth/login", "", { email, password });
  const viewer = (await login("viewer@example.test", "portfolio-demo")).token;
  const editor = (await login("editor@example.test", editorPassword)).token;
  const get = (route) => request("GET", route, viewer);
  const post = (route, body = {}) => request("POST", route, editor, body);
  assert.equal((await get("/auth/me")).user.roleCode, "readonly");
  assert.equal((await request("GET", "/auth/me", editor)).user.roleCode, "admin");
  async function lookup(route, field, value) {
    const list = await get(route + "?" + new URLSearchParams({ keyword: value, pageSize: "100" }));
    const matches = list.items.filter(row => row[field] === value);
    assert.equal(matches.length, 1, field + " " + value);
    return matches[0];
  }
  const manual = await lookup("/manuals", "manualNo", manualNo);
  const material = await lookup("/materials", "code", materialCode);
  const product = await lookup("/product-items", "code", productCode);
  assert.equal(material.unit, "kg");
  assert.equal(product.unit, "kg");
  const manualId = manual.id;
  async function stock() {
    const { items } = await get("/p1/manual-balances?" + new URLSearchParams({ manualId, pageSize: "100" }));
    function current(key, value) {
      const rows = items.filter(row => row[key] === value);
      assert.equal(rows.length, 1, "registered balance for " + key);
      assert.equal(rows[0].registeredUnit, "kg");
      assert.notEqual(rows[0].currentStockQuantity, null);
      assert.ok(Number.isFinite(Number(rows[0].currentStockQuantity)));
      return Number(rows[0].currentStockQuantity);
    }
    return { materialKg: current("materialId", material.id), productKg: current("productItemId", product.id) };
  }
  async function movements(sourceNo) {
    const { items, total } = await get("/p1/inventory-movements?" + new URLSearchParams({ manualId, sourceNo, pageSize: "100" }));
    assert.ok(total <= 100);
    return items.filter(x => x.sourceNo === sourceNo);
  }
  function sameKg(actual, expected, label) {
    assert.ok(Math.abs(actual - expected) < 0.000001, label + ": " + actual + " vs " + expected);
  }
  async function verifyMovements(sourceNo, id, expected) {
    const items = await movements(sourceNo);
    assert.equal(items.length, expected.length, sourceNo + " movement count");
    for (const [type, direction, kg, field, value] of expected) {
      const matching = items.filter(x => x.movementType === type);
      assert.equal(matching.length, 1);
      const row = matching[0];
      assert.equal(row.manualId, manualId);
      assert.equal(row.sourceId, id);
      assert.equal(row[field], value);
      assert.equal(row.unit, "kg");
      assert.equal(row.direction, direction);
      assert.equal(row.status, "已确认");
      sameKg(Number(row.quantity), kg, type);
    }
    return items.map(x => x.id).sort();
  }
  // The sandbox database starts with pre-existing movements; compare against its starting balances.
  const before = await stock();
  const importNo = prefix + "-IMP";
  const imp = await post("/p1/import-batches", { importBatchNo: importNo, manualId, materialId: material.id,
    supplierName: "虚构来料供方", unit: "kg", plannedQuantity: inboundKg });
  const impPath = "/p1/import-batches/" + imp.id;
  const inbound = { inboundQuantity: inboundKg, stockLocation: location };
  await request("POST", impPath + "/confirm-inbound", viewer, inbound, 403);
  assert.equal((await get(impPath)).inboundStatus, "待入库");
  await verifyMovements(importNo, imp.id, []);
  checks.push("只读账号不能确认进口入库");
  const declared = await post(impPath + "/confirm-declared", { declarationNo: prefix + "-DECL", declaredQuantity: inboundKg });
  assert.equal(declared.status, "已报关");
  await verifyMovements(importNo, imp.id, []);
  sameKg((await stock()).materialKg, before.materialKg, "报关前后实物库存");
  checks.push("进口确认报关后实物库存未变");
  const incoming = await post(impPath + "/confirm-inbound", inbound);
  assert.equal(incoming.importBatch.inboundStatus, "已入库");
  const incomingRows = [["进口入库", "增加", inboundKg, "materialId", material.id]];
  const firstImportIds = await verifyMovements(importNo, imp.id, incomingRows);
  await post(impPath + "/confirm-inbound", inbound);
  assert.deepEqual(await verifyMovements(importNo, imp.id, incomingRows), firstImportIds);
  sameKg((await stock()).materialKg - before.materialKg, inboundKg, "进口入库");
  checks.push("进口重复确认仅一条增加流水");

  const productionNo = prefix + "-PROD";
  const productionData = { manualId, productionStage: "正极材料生产", status: "待工艺确认" };
  const prod = await post("/p1/production-records", { ...productionData, productionNo });
  const prodPath = "/p1/production-records/" + prod.id;
  await post(prodPath + "/input-items", { itemKind: "material", materialId: material.id, inputQuantity: inputKg, unit: "kg", sourceStockLocation: location });
  await post(prodPath + "/output-items", { productItemId: product.id, outputQuantity: outputKg, unit: "kg", inboundLocation: location, isFinalExportProduct: true });
  const process = await post(prodPath + "/confirm-process");
  assert.equal(process.processConfirmStatus, "已确认");
  await verifyMovements(productionNo, prod.id, []);
  checks.push("生产工艺复核没有生成库存流水");
  await post(prodPath + "/confirm-customs");
  const productionRows = [["生产领用出库", "减少", inputKg, "materialId", material.id], ["生产产出入库", "增加", outputKg, "productItemId", product.id]];
  const productionIds = await verifyMovements(productionNo, prod.id, productionRows);
  await post(prodPath + "/confirm-customs");
  assert.deepEqual(await verifyMovements(productionNo, prod.id, productionRows), productionIds);
  const afterProduction = await stock();
  sameKg(afterProduction.materialKg - before.materialKg, inboundKg - inputKg, "生产投料后料件余额");
  sameKg(afterProduction.productKg - before.productKg, outputKg, "产出后成品余额");
  checks.push("关务确认生成一笔领用与一笔产出，复核余额和重复确认");

  const exportNo = prefix + "-EXP";
  const batch = await post("/p1/export-batches", { exportBatchNo: exportNo, manualId, stockLocation: location });
  const expPath = "/p1/export-batches/" + batch.id;
  await request("POST", expPath + "/confirm-outbound", editor, {}, 400);
  await verifyMovements(exportNo, batch.id, []);
  checks.push("缺出口明细时拒绝出库，未生成流水");
  await post(expPath + "/items", { productItemId: product.id, exportQuantity: exportKg, unit: "kg", stockLocation: location });
  await post(expPath + "/confirm-outbound");
  const exportedRows = [["出口出库", "减少", exportKg, "productItemId", product.id]];
  const exportIds = await verifyMovements(exportNo, batch.id, exportedRows);
  await post(expPath + "/confirm-outbound");
  assert.deepEqual(await verifyMovements(exportNo, batch.id, exportedRows), exportIds);
  await post(expPath + "/confirm-declared", { declarationNo: prefix + "-EXP-DECL" });
  await post(expPath + "/confirm-exported");
  const shipped = await get(expPath);
  assert.equal(shipped.customsDeclarationStatus, "已报关");
  assert.equal(shipped.exportStatus, "已出口");
  assert.deepEqual(await verifyMovements(exportNo, batch.id, exportedRows), exportIds);
  checks.push("出口出库、报关及出口确认只扣一笔库存");

  const closedNo = prefix + "-HOLD";
  const held = await post("/p1/production-records", { ...productionData, productionNo: closedNo });
  const heldPath = "/p1/production-records/" + held.id;
  const reason = "虚构样本待补工艺凭据";
  const closed = await post(heldPath + "/abnormal-close", { reason });
  assert.equal(closed.status, "异常");
  assert.equal(closed.lossReason, reason);
  await request("POST", heldPath + "/confirm-customs", editor, {}, 409);
  await verifyMovements(closedNo, held.id, []);
  checks.push("异常关闭保留原因并阻止后续库存确认");
  const after = await stock();
  sameKg(after.materialKg - before.materialKg, inboundKg - inputKg, "料件净变化");
  sameKg(after.productKg - before.productKg, outputKg - exportKg, "成品净变化");
  return { case: scenario, checks, counts: { readRequests: readCount, postRequests: postCount,
    confirmedMovements: firstImportIds.length + productionIds.length + exportIds.length }, before, after };
}

// Copy a transaction-consistent snapshot, including committed WAL pages, without opening it for writes.
async function copySyntheticSnapshot(sourcePath, target, scenario) {
  const { DatabaseSync, backup } = await import("node:sqlite");
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    const viewer = source.prepare("SELECT roleCode FROM users WHERE email = ?").get("viewer@example.test");
    const editor = source.prepare("SELECT roleCode FROM users WHERE email = ?").get("editor@example.test");
    assert.equal(viewer?.roleCode, "readonly", "Missing synthetic read-only seed");
    assert.equal(editor?.roleCode, "admin", "Missing synthetic editor seed");
    assert.ok(source.prepare("SELECT 1 FROM processing_manuals WHERE manualNo = ? AND deletedAt IS NULL").get(scenario.manualNo), "Missing scenario manual");
    await backup(source, target);
  } finally {
    source.close();
  }
}

async function runIsolated() {
  const { values } = parseArgs({ options: { case: { type: "string" }, snapshot: { type: "string" }, prefix: { type: "string" },
    base: { type: "string", default: "http://127.0.0.1:0/api/v1" } } });
  const options = values.case ? JSON.parse(await readFile(values.case, "utf8")) : {};
  assert.ok(options && typeof options === "object" && !Array.isArray(options));
  assert.ok(Object.keys(options).every(k => Object.hasOwn(defaults, k)), "Unsupported case fields");
  if (values.prefix) options.prefix = values.prefix;
  const result = await withIsolatedCaseApi({ options, snapshot: values.snapshot, listenAt: values.base }, verifyManualCaseOperations);
  console.log(JSON.stringify(result, null, 2));
}

export async function withIsolatedCaseApi({ options = {}, snapshot, listenAt = "http://127.0.0.1:0/api/v1" }, verify) {
  const scenario = { ...defaults, ...options };
  validateCase(scenario);
  const endpoint = localBase(listenAt);
  const root = await mkdtemp(join(tmpdir(), "cathode-case-operations-"));
  const sandbox = join(root, "apps/api");
  let server, prisma;
  const priorAuth = { PORTFOLIO_EDITOR_PASSWORD: process.env.PORTFOLIO_EDITOR_PASSWORD, JWT_SECRET: process.env.JWT_SECRET };
  try {
    await mkdir(sandbox, { recursive: true });
    for (const name of ["src", "package.json", "prisma"]) {
      await cp(join(apiRoot, name), join(sandbox, name), { recursive: true,
        filter: source => !/\.(db|sqlite)(-|$)/i.test(basename(source)) });
    }
    const workspace = resolve(apiRoot, "../..");
    await cp(join(workspace, "packages/shared"), join(root, "packages/shared"), { recursive: true });
    await symlink(join(workspace, "node_modules"), join(root, "node_modules"), "dir");
    if (snapshot) {
      await copySyntheticSnapshot(resolve(snapshot), join(sandbox, "prisma/dev.db"), scenario);
    }
    // An earlier prepared case may predate models required by today's API.
    // Apply pending migrations to its temporary copy. Only a new database needs seed data.
    const setupScripts = snapshot ? ["migrate.mjs"] : ["migrate.mjs", "seed.mjs"];
    const setupEnv = { ...process.env, PORTFOLIO_DEMO_DATE: "2026-12-01" };
    for (const script of setupScripts) {
      execFileSync(process.execPath, ["prisma/" + script], { cwd: sandbox, env: setupEnv, stdio: ["ignore", "pipe", "pipe"] });
    }
    const password = randomBytes(24).toString("hex");
    process.env.PORTFOLIO_EDITOR_PASSWORD = password;
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    const isolatedRequire = createRequire(join(sandbox, "package.json"));
    ({ prisma } = isolatedRequire("./src/db.js"));
    server = isolatedRequire("./src/server.js").createPortfolioServer();
    server.listen(Number(endpoint.port), "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port + "/api/v1";
    return await verify({ ...options, base, editorPassword: password });
  } finally {
    if (server?.listening) {
      server.closeIdleConnections();
      await new Promise(resolveClose => server.close(resolveClose));
    }
    if (prisma) await prisma.$disconnect();
    for (const [key, previous] of Object.entries(priorAuth)) {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
    await rm(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  runIsolated().catch(error => { console.error(error.message); process.exitCode = 1; });
}
