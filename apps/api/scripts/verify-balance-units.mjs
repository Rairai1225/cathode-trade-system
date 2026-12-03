// Exercise production writes against a disposable copy of the seeded SQLite database.
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import database from "../src/db.js";

const directory = await mkdtemp(join(tmpdir(), "manual-balance-units-"));
const path = join(directory, "units.db");
const original = database.prisma;
let server;
const db = new PrismaClient({ datasourceUrl: "file:" + path });
try {
  await original.$executeRawUnsafe("VACUUM INTO ?", path);
  database.prisma = db;
  const { default: service } = await import("../src/p1-quantity-utils.js");
  const { recalculateManualBalances, saveBalanceSource } = service;
  const source = await db.importBatch.findUniqueOrThrow({ where: { importBatchNo: "DEMO-IN-CO-01" } });
  const move = await db.inventoryMovement.findUniqueOrThrow({ where: { movementNo: "DEMO-MOVE-CO-01-IN" } });
  const where = { manualId: source.manualId, materialId: source.materialId, deletedAt: null };
  const ledger = () => db.manualBalanceItem.findFirstOrThrow({ where });
  assert.equal((await ledger()).registeredUnit, "kg");

  // Store original units on their source records. Their magnitudes must never be rewritten as kg.
  await saveBalanceSource("importBatch", { where: { id: source.id },
    data: { unit: "吨", declaredQuantity: "0.021", inboundQuantity: "0.021" } });
  await saveBalanceSource("inventoryMovement", { where: { id: move.id },
    data: { unit: "g", quantity: "21000" } });
  let balance = await ledger();
  assert.equal(Number(balance.importedQuantity), 37);
  assert.equal(Number(balance.inboundQuantity), 37);
  assert.equal(Number(balance.currentStockQuantity), 0);
  const before = await db.inventoryMovement.findUniqueOrThrow({ where: { id: move.id } });
  assert.equal(before.unit, "g");
  assert.equal(Number(before.quantity), 21000);
  // Incompatible sources must roll back with the attempted edit and all balance writes.
  const oldTimestamp = balance.lastCalculatedAt.getTime();
  await assert.rejects(saveBalanceSource("inventoryMovement", { where: { id: move.id },
    data: { unit: "袋" } }), { code: "BALANCE_RECONCILIATION_REQUIRED" });
  assert.equal((await db.inventoryMovement.findUniqueOrThrow({ where: { id: move.id } })).unit, "g");
  assert.equal((await ledger()).lastCalculatedAt.getTime(), oldTimestamp);
  await assert.rejects(saveBalanceSource("importBatch", { where: { id: source.id }, data: { unit: "" } }),
    { code: "BALANCE_RECONCILIATION_REQUIRED" });
  assert.equal((await db.importBatch.findUniqueOrThrow({ where: { id: source.id } })).unit, "吨");

  // A catalog edit must not redefine the registered unit; exports deduct declared exports.
  await db.material.update({ where: { id: source.materialId }, data: { unit: "袋" } });
  const result = await recalculateManualBalances(source.manualId);
  balance = await ledger();
  assert.equal(balance.registeredUnit, "kg");
  assert.equal(Number(balance.importedQuantity), 37);
  const exported = result.items.find((row) => row.declaredExportQuantity > 0);
  assert.equal(exported.remainingQuantity, exported.registeredQuantity - exported.declaredExportQuantity);
  // Verify the editor uses the same rollback path through the ordinary HTTP route.
  process.env.PORTFOLIO_EDITOR_PASSWORD = randomBytes(24).toString("hex");
  const { default: module } = await import("../src/server.js");
  server = module.createPortfolioServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  async function request(method, route, body, token) {
    const response = await fetch(base + route, { method, body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) } });
    return { status: response.status, body: await response.json() };
  }
  const login = await request("POST", "/auth/login", {
    email: "editor@example.test", password: process.env.PORTFOLIO_EDITOR_PASSWORD,
  });
  assert.equal(login.status, 200);
  const token = login.body.data.token;
  // Set up an original tonne receipt in the isolated fixture, then read the unmodified HTTP summary.
  const tonnesReceipt = await db.inventoryMovement.findUniqueOrThrow({ where: { movementNo: "DEMO-MOVE-CO-02-IN" } });
  await saveBalanceSource("inventoryMovement", { where: { id: tonnesReceipt.id }, data: { unit: "t", quantity: 0.016 } });
  const summary = await request("GET", "/p1/inventory-movements/summary/by-item?manualId=" + source.manualId, undefined, token);
  assert.equal(summary.status, 200);
  const rawRows = summary.body.data.items.filter((row) => row.materialId === source.materialId);
  assert.deepEqual(rawRows.map((row) => [row.unit, row.increaseQuantity, row.decreaseQuantity, row.balanceQuantity])
    .sort(([a], [b]) => a.localeCompare(b)), [
    ["g", 21000, 0, 21000], ["kg", 0, 37, -37], ["t", 0.016, 0, 0.016],
  ]);
  assert.equal(Number((await ledger()).currentStockQuantity), 0);
  const failed = await request("PATCH", "/p1/inventory-movements/" + move.id, { unit: "袋" }, token);
  assert.equal(failed.status, 409);
  assert.equal(failed.body.error.code, "CONFIRMED_MOVEMENT_LOCKED");
  const invalidCreate = await request("POST", "/p1/inventory-movements", {
    manualId: source.manualId, materialId: source.materialId, itemKind: "material",
    movementNo: "DEMO-TEST-UNIT-INVALID", movementType: "调整", direction: "增加",
    unit: "袋", quantity: 1, movementAt: before.movementAt, stockLocation: before.stockLocation,
    adjustmentReason: "仅核验不可比计量拒绝",
  }, token);
  assert.equal(invalidCreate.status, 409, JSON.stringify(invalidCreate.body.error));
  assert.equal(invalidCreate.body.error.code, "BALANCE_RECONCILIATION_REQUIRED");
  assert.equal(await db.inventoryMovement.count({ where: { movementNo: "DEMO-TEST-UNIT-INVALID" } }), 0);
  assert.equal((await db.inventoryMovement.findUniqueOrThrow({ where: { id: move.id } })).unit, "g");
  const locked = await request("PATCH", "/p1/manual-balances/" + balance.id, { registeredUnit: "吨" }, token);
  assert.equal(locked.status, 409);
  assert.equal(locked.body.error.code, "REGISTERED_UNIT_LOCKED");
  // Changing only the magnitude inside the original unit is applied exactly once.
  await saveBalanceSource("inventoryMovement", { where: { id: move.id }, data: { quantity: "21025" } });
  assert.equal(Number((await ledger()).currentStockQuantity), 0.025);
  console.log("通过：原单单位保留、原单位库存汇总分列、吨克折算、登记单位冻结、出口备案余量、无法换算时整笔回滚。");
} finally {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await db.$disconnect();
  await original.$disconnect();
  await rm(directory, { recursive: true, force: true });
}
