import assert from "node:assert/strict";
import { test } from "node:test";

import { confirmExportOutboundWithInventory } from "./p1-export-outbound-service.js";

function createExportItem(overrides = {}) {
  return {
    id: overrides.id || "export-item-1",
    exportBatchId: "export-batch-1",
    productItemId: overrides.productItemId === undefined ? "product-1" : overrides.productItemId,
    exportQuantity: overrides.exportQuantity ?? 100,
    unit: overrides.unit || "千克",
    stockLocation: overrides.stockLocation ?? "运营工厂成品仓",
    inventoryMovementId: overrides.inventoryMovementId || null,
    inventoryMovement: overrides.inventoryMovement || null,
    deletedAt: null,
    ...overrides,
  };
}

function createBatch(overrides = {}) {
  return {
    id: "export-batch-1",
    exportBatchNo: "EXP-202606-SERVICE",
    manualId: "manual-1",
    exportStatus: "待出库",
    outboundDate: null,
    stockLocation: "运营工厂成品仓",
    remark: "原备注",
    deletedAt: null,
    items: [
      createExportItem({ id: "export-item-1", exportQuantity: 120 }),
      createExportItem({ id: "export-item-2", productItemId: "product-2", exportQuantity: 30, stockLocation: "运营工厂成品仓 B 区" }),
    ],
    ...overrides,
  };
}

function createMockDb(batch) {
  const state = {
    batch,
    movements: [],
    itemUpdates: [],
    batchUpdates: [],
  };

  const db = {
    state,
    exportBatch: {
      async findFirst() {
        return state.batch;
      },
      async update({ data }) {
        Object.assign(state.batch, data);
        state.batchUpdates.push(data);
        return state.batch;
      },
    },
    exportBatchItem: {
      async update({ where, data }) {
        const item = state.batch.items.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing export item ${where.id}`);
        Object.assign(item, data);
        item.inventoryMovement =
          state.movements.find((movement) => movement.id === data.inventoryMovementId) || item.inventoryMovement;
        state.itemUpdates.push({ where, data });
        return item;
      },
    },
    inventoryMovement: {
      async create({ data }) {
        const movement = {
          id: `movement-${state.movements.length + 1}`,
          ...data,
        };
        state.movements.push(movement);
        return movement;
      },
    },
  };

  return db;
}

test("confirmExportOutboundWithInventory confirms multiple export items in one transaction client", async () => {
  const batch = createBatch();
  const db = createMockDb(batch);
  let recalculateArgs = null;

  const result = await confirmExportOutboundWithInventory({
    db,
    exportBatchId: batch.id,
    body: {
      stockLocation: "统一出库仓",
      outboundDate: "2026-06-24",
      remark: "出口出库确认",
    },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async (manualId, tx) => {
      recalculateArgs = { manualId, tx };
      return { recalculated: true };
    },
  });

  assert.equal(result.generatedMovements.length, 2);
  assert.deepEqual(
    result.generatedMovements.map((movement) => movement.movementNo),
    [
      "MOV-EXP-OUT-EXP-202606-SERVICE-export-item-1",
      "MOV-EXP-OUT-EXP-202606-SERVICE-export-item-2",
    ],
  );
  assert.deepEqual(
    result.generatedMovements.map((movement) => [movement.movementType, movement.direction, movement.itemKind]),
    [
      ["出口出库", "减少", "product_item"],
      ["出口出库", "减少", "product_item"],
    ],
  );
  assert.equal(result.generatedMovements[0].stockLocation, "运营工厂成品仓");
  assert.equal(result.generatedMovements[1].stockLocation, "运营工厂成品仓 B 区");
  assert.equal(db.state.itemUpdates.length, 2);
  assert.equal(result.exportBatch.exportStatus, "已出库");
  assert.equal(result.exportBatch.remark, "出口出库确认");
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
  assert.deepEqual(result.balanceRecalculation, { recalculated: true });
});

test("confirmExportOutboundWithInventory only confirms targeted export items", async () => {
  const batch = createBatch();
  const db = createMockDb(batch);

  const result = await confirmExportOutboundWithInventory({
    db,
    exportBatchId: batch.id,
    body: { stockLocation: "统一出库仓" },
    currentUserId: "user-1",
    targetExportBatchItemIds: ["export-item-2"],
    updateExportBatchStatus: false,
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.generatedMovements.length, 1);
  assert.equal(result.generatedMovements[0].movementNo, "MOV-EXP-OUT-EXP-202606-SERVICE-export-item-2");
  assert.equal(batch.items.find((item) => item.id === "export-item-1").inventoryMovementId, null);
  assert.equal(batch.items.find((item) => item.id === "export-item-2").inventoryMovementId, "movement-1");
  assert.equal(db.state.batchUpdates.length, 0);
  assert.equal(result.exportBatch.exportStatus, "待出库");
});

test("confirmExportOutboundWithInventory can update batch status only after all export rows are confirmed", async () => {
  const partialBatch = createBatch();
  const partialDb = createMockDb(partialBatch);

  await confirmExportOutboundWithInventory({
    db: partialDb,
    exportBatchId: partialBatch.id,
    body: { stockLocation: "统一出库仓" },
    currentUserId: "user-1",
    targetExportBatchItemIds: ["export-item-1"],
    updateExportBatchStatus: "whenAllConfirmed",
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(partialDb.state.batchUpdates.length, 0);
  assert.equal(partialBatch.exportStatus, "待出库");

  const finalBatch = createBatch({
    items: [
      createExportItem({ id: "export-item-1", inventoryMovementId: "movement-existing" }),
      createExportItem({ id: "export-item-2", productItemId: "product-2", inventoryMovementId: null }),
    ],
  });
  const finalDb = createMockDb(finalBatch);

  await confirmExportOutboundWithInventory({
    db: finalDb,
    exportBatchId: finalBatch.id,
    body: { stockLocation: "统一出库仓" },
    currentUserId: "user-1",
    targetExportBatchItemIds: ["export-item-2"],
    updateExportBatchStatus: "whenAllConfirmed",
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(finalDb.state.batchUpdates.length, 1);
  assert.equal(finalBatch.exportStatus, "已出库");
});

test("confirmExportOutboundWithInventory does not duplicate movements for confirmed export items", async () => {
  const batch = createBatch({
    items: [
      createExportItem({ id: "export-item-1", inventoryMovementId: "movement-1" }),
      createExportItem({ id: "export-item-2", inventoryMovementId: "movement-2" }),
    ],
  });
  const db = createMockDb(batch);
  let recalculateCalled = false;

  const result = await confirmExportOutboundWithInventory({
    db,
    exportBatchId: batch.id,
    body: { stockLocation: "统一出库仓" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async () => {
      recalculateCalled = true;
    },
  });

  assert.deepEqual(result.generatedMovements, []);
  assert.equal(db.state.movements.length, 0);
  assert.equal(db.state.batchUpdates.length, 0);
  assert.equal(recalculateCalled, false);
});

test("confirmExportOutboundWithInventory returns friendly validation errors", async () => {
  await assert.rejects(
    () =>
      confirmExportOutboundWithInventory({
        db: createMockDb(null),
        exportBatchId: "missing",
        body: {},
        currentUserId: "user-1",
      }),
    /出口批次不存在/,
  );

  await assert.rejects(
    () =>
      confirmExportOutboundWithInventory({
        db: createMockDb(createBatch({ exportStatus: "作废" })),
        exportBatchId: "export-batch-1",
        body: {},
        currentUserId: "user-1",
      }),
    /出口批次已异常或作废，不能继续操作/,
  );

  await assert.rejects(
    () =>
      confirmExportOutboundWithInventory({
        db: createMockDb(createBatch({ items: [] })),
        exportBatchId: "export-batch-1",
        body: {},
        currentUserId: "user-1",
      }),
    /确认出口出库前请至少维护一条出口明细/,
  );

  await assert.rejects(
    () =>
      confirmExportOutboundWithInventory({
        db: createMockDb(createBatch({ items: [createExportItem({ productItemId: null })] })),
        exportBatchId: "export-batch-1",
        body: {},
        currentUserId: "user-1",
      }),
    /请选择出口产品/,
  );

  await assert.rejects(
    () =>
      confirmExportOutboundWithInventory({
        db: createMockDb(createBatch({ items: [createExportItem({ exportQuantity: 0 })] })),
        exportBatchId: "export-batch-1",
        body: {},
        currentUserId: "user-1",
      }),
    /出口数量必须大于 0/,
  );

  await assert.rejects(
    () =>
      confirmExportOutboundWithInventory({
        db: createMockDb(createBatch({ stockLocation: null, items: [createExportItem({ stockLocation: null })] })),
        exportBatchId: "export-batch-1",
        body: {},
        currentUserId: "user-1",
      }),
    /缺少出库库存地点，无法生成出口出库流水/,
  );
});

test("confirmExportOutboundWithInventory propagates manual balance recalculation failure", async () => {
  const db = createMockDb(createBatch());

  await assert.rejects(
    () =>
      confirmExportOutboundWithInventory({
        db,
        exportBatchId: "export-batch-1",
        body: { stockLocation: "统一出库仓" },
        currentUserId: "user-1",
        recalculateManualBalancesFn: async () => {
          throw new Error("手册余额重算失败");
        },
      }),
    /手册余额重算失败/,
  );
});
