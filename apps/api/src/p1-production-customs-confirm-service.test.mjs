import assert from "node:assert/strict";
import { test } from "node:test";

import { confirmProductionCustomsWithInventory } from "./p1-production-customs-confirm-service.js";

function createInputItem(overrides = {}) {
  return {
    id: overrides.id || "input-1",
    productionRecordId: "production-1",
    itemKind: overrides.itemKind || "material",
    materialId: overrides.materialId === undefined ? "material-1" : overrides.materialId,
    productItemId: overrides.productItemId ?? null,
    inputQuantity: overrides.inputQuantity ?? 100,
    unit: overrides.unit || "千克",
    sourceStockLocation: overrides.sourceStockLocation ?? "运营工厂保税仓",
    inventoryMovementId: overrides.inventoryMovementId || null,
    inventoryMovement: overrides.inventoryMovement || null,
    deletedAt: null,
    ...overrides,
  };
}

function createOutputItem(overrides = {}) {
  return {
    id: overrides.id || "output-1",
    productionRecordId: "production-1",
    productItemId: overrides.productItemId || "product-1",
    outputQuantity: overrides.outputQuantity ?? 90,
    unit: overrides.unit || "千克",
    inboundLocation: overrides.inboundLocation ?? "运营工厂成品仓",
    isFinalExportProduct: overrides.isFinalExportProduct ?? false,
    inventoryMovementId: overrides.inventoryMovementId || null,
    inventoryMovement: overrides.inventoryMovement || null,
    deletedAt: null,
    ...overrides,
  };
}

function createRecord(overrides = {}) {
  return {
    id: "production-1",
    productionNo: "PROD-202606-SERVICE",
    manualId: "manual-1",
    productionStage: "运营工厂烧结",
    productionDate: new Date("2026-06-21T00:00:00.000Z"),
    status: "待关务确认",
    customsConfirmStatus: "待确认",
    customsConfirmedById: null,
    customsConfirmedAt: null,
    remark: "原备注",
    deletedAt: null,
    inputItems: [
      createInputItem({ id: "input-1", inputQuantity: 120 }),
      createInputItem({ id: "input-2", itemKind: "product_item", materialId: null, productItemId: "product-input-2", inputQuantity: 30, sourceStockLocation: "运营工厂中间品仓" }),
    ],
    outputItems: [
      createOutputItem({ id: "output-1", outputQuantity: 110 }),
      createOutputItem({ id: "output-2", productItemId: "product-2", outputQuantity: 35, inboundLocation: "运营工厂成品仓 B 区" }),
    ],
    ...overrides,
  };
}

function createMockDb(record) {
  const state = {
    record,
    movements: [],
    inputUpdates: [],
    outputUpdates: [],
    recordUpdates: [],
  };

  const db = {
    state,
    productionRecord: {
      async findFirst() {
        return state.record;
      },
      async update({ data }) {
        Object.assign(state.record, data);
        state.recordUpdates.push(data);
        return state.record;
      },
    },
    productionInputItem: {
      async update({ where, data }) {
        const item = state.record.inputItems.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing input item ${where.id}`);
        Object.assign(item, data);
        item.inventoryMovement =
          state.movements.find((movement) => movement.id === data.inventoryMovementId) || item.inventoryMovement;
        state.inputUpdates.push({ where, data });
        return item;
      },
    },
    productionOutputItem: {
      async update({ where, data }) {
        const item = state.record.outputItems.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing output item ${where.id}`);
        Object.assign(item, data);
        item.inventoryMovement =
          state.movements.find((movement) => movement.id === data.inventoryMovementId) || item.inventoryMovement;
        state.outputUpdates.push({ where, data });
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

test("confirmProductionCustomsWithInventory confirms input and output items in one transaction client", async () => {
  const record = createRecord();
  const db = createMockDb(record);
  let recalculateArgs = null;

  const result = await confirmProductionCustomsWithInventory({
    db,
    productionRecordId: record.id,
    body: {
      sourceStockLocation: "统一投料仓",
      inboundLocation: "统一成品仓",
      inputMovementAt: "2026-06-22",
      outputMovementAt: "2026-06-23",
      customsConfirmStatus: "已确认",
      remark: "生产关务确认",
    },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async (manualId, tx) => {
      recalculateArgs = { manualId, tx };
      return { recalculated: true };
    },
  });

  assert.equal(result.generatedMovements.length, 4);
  assert.deepEqual(
    result.generatedMovements.map((movement) => movement.movementNo),
    [
      "MOV-PROD-IN-PROD-202606-SERVICE-input-1",
      "MOV-PROD-IN-PROD-202606-SERVICE-input-2",
      "MOV-PROD-OUT-PROD-202606-SERVICE-output-1",
      "MOV-PROD-OUT-PROD-202606-SERVICE-output-2",
    ],
  );
  assert.deepEqual(
    result.generatedMovements.map((movement) => [movement.movementType, movement.direction]),
    [
      ["生产领用出库", "减少"],
      ["生产领用出库", "减少"],
      ["生产产出入库", "增加"],
      ["生产产出入库", "增加"],
    ],
  );
  assert.equal(db.state.inputUpdates.length, 2);
  assert.equal(db.state.outputUpdates.length, 2);
  assert.equal(result.productionRecord.status, "已确认");
  assert.equal(result.productionRecord.customsConfirmedById, "user-1");
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
  assert.deepEqual(result.balanceRecalculation, { recalculated: true });
});

test("confirmProductionCustomsWithInventory only confirms targeted input and output items", async () => {
  const record = createRecord();
  const db = createMockDb(record);

  const result = await confirmProductionCustomsWithInventory({
    db,
    productionRecordId: record.id,
    body: { sourceStockLocation: "统一投料仓", inboundLocation: "统一成品仓" },
    currentUserId: "user-1",
    targetInputItemIds: ["input-2"],
    targetOutputItemIds: ["output-2"],
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.generatedMovements.length, 2);
  assert.deepEqual(
    result.generatedMovements.map((movement) => movement.movementNo),
    [
      "MOV-PROD-IN-PROD-202606-SERVICE-input-2",
      "MOV-PROD-OUT-PROD-202606-SERVICE-output-2",
    ],
  );
  assert.equal(record.inputItems.find((item) => item.id === "input-1").inventoryMovementId, null);
  assert.equal(record.outputItems.find((item) => item.id === "output-1").inventoryMovementId, null);
  assert.equal(record.inputItems.find((item) => item.id === "input-2").inventoryMovementId, "movement-1");
  assert.equal(record.outputItems.find((item) => item.id === "output-2").inventoryMovementId, "movement-2");
});

test("confirmProductionCustomsWithInventory can skip production record status updates for scan links", async () => {
  const record = createRecord();
  const db = createMockDb(record);

  const result = await confirmProductionCustomsWithInventory({
    db,
    productionRecordId: record.id,
    body: { sourceStockLocation: "统一投料仓", remark: "扫码联动生产领用" },
    currentUserId: "user-1",
    targetInputItemIds: ["input-1"],
    targetOutputItemIds: [],
    updateProductionRecord: false,
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.generatedMovements.length, 1);
  assert.equal(result.generatedMovements[0].movementNo, "MOV-PROD-IN-PROD-202606-SERVICE-input-1");
  assert.equal(record.inputItems.find((item) => item.id === "input-1").inventoryMovementId, "movement-1");
  assert.equal(record.outputItems.find((item) => item.id === "output-1").inventoryMovementId, null);
  assert.equal(db.state.recordUpdates.length, 0);
  assert.equal(record.status, "待关务确认");
  assert.equal(record.customsConfirmedById, null);
});

test("confirmProductionCustomsWithInventory can confirm only a targeted output item for scan output links", async () => {
  const record = createRecord();
  const db = createMockDb(record);

  const result = await confirmProductionCustomsWithInventory({
    db,
    productionRecordId: record.id,
    body: { inboundLocation: "统一成品仓", remark: "扫码联动生产产出" },
    currentUserId: "user-1",
    targetInputItemIds: [],
    targetOutputItemIds: ["output-2"],
    updateProductionRecord: false,
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.generatedMovements.length, 1);
  assert.equal(result.generatedMovements[0].movementNo, "MOV-PROD-OUT-PROD-202606-SERVICE-output-2");
  assert.equal(result.generatedMovements[0].movementType, "生产产出入库");
  assert.equal(result.generatedMovements[0].direction, "增加");
  assert.equal(record.outputItems.find((item) => item.id === "output-1").inventoryMovementId, null);
  assert.equal(record.outputItems.find((item) => item.id === "output-2").inventoryMovementId, "movement-1");
  assert.equal(record.inputItems.find((item) => item.id === "input-1").inventoryMovementId, null);
  assert.equal(record.inputItems.find((item) => item.id === "input-2").inventoryMovementId, null);
  assert.equal(db.state.inputUpdates.length, 0);
  assert.equal(db.state.outputUpdates.length, 1);
  assert.equal(db.state.recordUpdates.length, 0);
  assert.equal(record.status, "待关务确认");
  assert.equal(record.customsConfirmedById, null);
});

test("confirmProductionCustomsWithInventory does not duplicate movements for confirmed items", async () => {
  const record = createRecord({
    inputItems: [
      createInputItem({ id: "input-1", inventoryMovementId: "movement-1" }),
    ],
    outputItems: [
      createOutputItem({ id: "output-1", inventoryMovementId: "movement-2" }),
    ],
  });
  const db = createMockDb(record);
  let recalculateCalled = false;

  const result = await confirmProductionCustomsWithInventory({
    db,
    productionRecordId: record.id,
    body: { sourceStockLocation: "统一投料仓", inboundLocation: "统一成品仓" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async () => {
      recalculateCalled = true;
    },
  });

  assert.deepEqual(result.generatedMovements, []);
  assert.equal(db.state.movements.length, 0);
  assert.equal(recalculateCalled, false);
});

test("confirmProductionCustomsWithInventory returns friendly validation errors", async () => {
  await assert.rejects(
    () =>
      confirmProductionCustomsWithInventory({
        db: createMockDb(null),
        productionRecordId: "missing",
        body: {},
        currentUserId: "user-1",
      }),
    /生产记录不存在/,
  );

  await assert.rejects(
    () =>
      confirmProductionCustomsWithInventory({
        db: createMockDb(createRecord({ status: "作废" })),
        productionRecordId: "production-1",
        body: {},
        currentUserId: "user-1",
      }),
    /生产记录已异常或作废，不能继续确认/,
  );

  await assert.rejects(
    () =>
      confirmProductionCustomsWithInventory({
        db: createMockDb(createRecord({ inputItems: [] })),
        productionRecordId: "production-1",
        body: {},
        currentUserId: "user-1",
      }),
    /关务确认前请至少维护一条投入明细和一条产出明细/,
  );

  await assert.rejects(
    () =>
      confirmProductionCustomsWithInventory({
        db: createMockDb(createRecord({ outputItems: [] })),
        productionRecordId: "production-1",
        body: {},
        currentUserId: "user-1",
      }),
    /关务确认前请至少维护一条投入明细和一条产出明细/,
  );

  await assert.rejects(
    () =>
      confirmProductionCustomsWithInventory({
        db: createMockDb(createRecord({ inputItems: [createInputItem({ sourceStockLocation: null })] })),
        productionRecordId: "production-1",
        body: {},
        currentUserId: "user-1",
      }),
    /缺少来源库存地点，无法生成生产领用出库流水/,
  );

  await assert.rejects(
    () =>
      confirmProductionCustomsWithInventory({
        db: createMockDb(createRecord({ outputItems: [createOutputItem({ inboundLocation: null })] })),
        productionRecordId: "production-1",
        body: {},
        currentUserId: "user-1",
      }),
    /缺少产出入库地点，无法生成生产产出入库流水/,
  );
});

test("confirmProductionCustomsWithInventory propagates manual balance recalculation failure", async () => {
  const db = createMockDb(createRecord());

  await assert.rejects(
    () =>
      confirmProductionCustomsWithInventory({
        db,
        productionRecordId: "production-1",
        body: { sourceStockLocation: "统一投料仓", inboundLocation: "统一成品仓" },
        currentUserId: "user-1",
        recalculateManualBalancesFn: async () => {
          throw new Error("手册余额重算失败");
        },
      }),
    /手册余额重算失败/,
  );
});
