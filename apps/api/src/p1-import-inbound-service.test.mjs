import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  confirmImportInboundWithInventory,
  getBatchStatusAfterInbound,
  getInboundStatus,
  movementNoFromImportBatchNo,
} = require("./p1-import-inbound-service.js");

function createMockClient({ existingMovement = null } = {}) {
  const calls = [];
  const batch = {
    id: "batch-1",
    importBatchNo: "IMP-202606-009",
    manualId: "manual-1",
    materialId: "material-1",
    declaredQuantity: 1000,
    plannedQuantity: 1200,
    inboundQuantity: 300,
    inboundAt: null,
    status: "已报关",
    inboundStatus: "部分入库",
    unit: "千克",
    warehouseOwnerId: "warehouse-1",
  };
  const updatedBatch = {
    ...batch,
    inboundQuantity: 900,
    inboundStatus: "部分入库",
    status: "部分入库",
    inboundAt: new Date("2026-06-21T00:00:00.000Z"),
  };
  const movement = {
    id: existingMovement?.id || "movement-1",
    movementNo: existingMovement?.movementNo || "MOV-202606-009",
  };

  return {
    calls,
    client: {
      importBatch: {
        findFirst: async (args) => {
          calls.push(["importBatch.findFirst", args]);
          return batch;
        },
        update: async (args) => {
          calls.push(["importBatch.update", args]);
          return updatedBatch;
        },
      },
      inventoryMovement: {
        findFirst: async (args) => {
          calls.push(["inventoryMovement.findFirst", args]);
          if (args.where.movementNo?.startsWith) return null;
          return existingMovement;
        },
        create: async (args) => {
          calls.push(["inventoryMovement.create", args]);
          return movement;
        },
        update: async (args) => {
          calls.push(["inventoryMovement.update", args]);
          return movement;
        },
      },
    },
    updatedBatch,
    movement,
  };
}

test("import inbound status helpers preserve current business wording", () => {
  assert.equal(getInboundStatus(0, 100), "待入库");
  assert.equal(getInboundStatus(50, 100), "部分入库");
  assert.equal(getInboundStatus(100, 100), "已入库");
  assert.equal(getBatchStatusAfterInbound("已报关", "待入库"), "已报关");
  assert.equal(getBatchStatusAfterInbound("计划中", "待入库"), "待入库");
  assert.equal(getBatchStatusAfterInbound("已报关", "部分入库"), "部分入库");
  assert.equal(getBatchStatusAfterInbound("已报关", "已入库"), "已入库");
  assert.equal(movementNoFromImportBatchNo("IMP-202606-009"), "MOV-202606-009");
});

test("confirmImportInboundWithInventory creates import inbound movement and recalculates with the same client", async () => {
  const { client, calls } = createMockClient();
  const recalculations = [];

  const result = await confirmImportInboundWithInventory({
    db: client,
    importBatchId: "batch-1",
    body: {
      inboundQuantity: 900,
      inboundAt: "2026-06-21",
      stockLocation: "运营工厂保税仓",
      remark: "扫码入库联动前置重构保持现有入库口径",
    },
    currentUserId: "current-user-1",
    recalculateManualBalancesFn: async (manualId, db) => {
      recalculations.push({ manualId, db });
      return { total: 1 };
    },
  });

  assert.equal(result.importBatch.inboundQuantity, 900);
  assert.equal(result.inventoryMovement.movementNo, "MOV-202606-009");
  assert.deepEqual(recalculations, [{ manualId: "manual-1", db: client }]);
  assert.equal(calls.some(([name]) => name === "inventoryMovement.create"), true);
  assert.equal(calls.some(([name]) => name === "inventoryMovement.update"), false);
  const createCall = calls.find(([name]) => name === "inventoryMovement.create")[1];
  assert.equal(createCall.data.quantity, 900);
  assert.equal(createCall.data.sourceModule, "import_batches");
  assert.equal(createCall.data.sourceId, "batch-1");
  assert.equal(createCall.data.status, "已确认");
});

test("confirmImportInboundWithInventory updates existing import inbound movement instead of creating duplicates", async () => {
  const { client, calls } = createMockClient({
    existingMovement: { id: "movement-existing", movementNo: "MOV-202606-009" },
  });

  const result = await confirmImportInboundWithInventory({
    db: client,
    importBatchId: "batch-1",
    body: {
      inboundQuantity: 900,
      stockLocation: "运营工厂保税仓",
    },
    currentUserId: "current-user-1",
    recalculateManualBalancesFn: async () => ({ total: 1 }),
  });

  assert.equal(result.inventoryMovement.id, "movement-existing");
  assert.equal(calls.some(([name]) => name === "inventoryMovement.create"), false);
  assert.equal(calls.some(([name]) => name === "inventoryMovement.update"), true);
  const updateCall = calls.find(([name]) => name === "inventoryMovement.update")[1];
  assert.deepEqual(updateCall.where, { id: "movement-existing" });
});
