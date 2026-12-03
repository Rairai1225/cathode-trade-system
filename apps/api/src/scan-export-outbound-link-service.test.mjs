import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildExportOutboundLinkPayload,
  convertQrWeightToExportUnit,
  linkExportOutboundScanConfirmation,
  validateExportOutboundLinkContext,
} = require("./scan-export-outbound-link-service.js");

function createExportBatchItem(overrides = {}) {
  return {
    id: overrides.id || "export-item-1",
    exportBatchId: "export-batch-1",
    productItemId: overrides.productItemId || "product-1",
    exportQuantity: overrides.exportQuantity ?? 1000,
    unit: overrides.unit || "千克",
    stockLocation: overrides.stockLocation ?? "成品仓-A1",
    inventoryMovementId: overrides.inventoryMovementId || null,
    inventoryMovement: overrides.inventoryMovement || null,
    deletedAt: null,
    ...overrides,
  };
}

function createContext(overrides = {}) {
  const qrCode = {
    id: "qr-1",
    qrCode: "SIM-CP-20260624-000001",
    objectTypeCode: "CP",
    objectTypeName: "成品",
    status: "已成品入库",
    materialId: null,
    productItemId: "product-1",
    manualId: "manual-1",
    netWeight: 1000,
    weightUnit: "kg",
    currentLocation: "成品仓-A1",
    ...overrides.qrCode,
  };
  const scanEvent = {
    id: "scan-1",
    qrCodeId: qrCode.id,
    qrCode: qrCode.qrCode,
    actionCode: "export_outbound",
    actionName: "出口出库",
    ruleMatched: true,
    inventoryMovementId: null,
    exportBatchId: "export-batch-1",
    materialId: null,
    productItemId: qrCode.productItemId,
    manualId: qrCode.manualId,
    ...overrides.scanEvent,
  };

  return {
    confirmation: {
      id: "conf-1",
      confirmationCode: "SECONF-20260624-000001",
      scanEventId: scanEvent.id,
      qrCodeId: qrCode.id,
      qrCode: qrCode.qrCode,
      actionCode: "export_outbound",
      actionName: "出口出库",
      confirmationStatus: "已确认",
      confirmationResult: "confirmed",
      inventoryMovementId: null,
      businessModule: "export",
      businessRecordId: "export-batch-1",
      ...overrides.confirmation,
    },
    scanEvent,
    qrCode,
    exportBatch: {
      id: "export-batch-1",
      exportBatchNo: "EXP-202606-LINK",
      manualId: "manual-1",
      exportStatus: "待出库",
      outboundDate: null,
      stockLocation: "成品仓-A1",
      customsDeclarationStatus: "待报关",
      documentStatus: "待整理",
      actualExportDate: null,
      logisticsNo: null,
      transportMode: null,
      items: overrides.items || [createExportBatchItem()],
      ...overrides.exportBatch,
    },
    rule: {
      id: "rule-1",
      actionCode: "export_outbound",
      fromStatus: qrCode.status,
      toStatus: "已出口",
      ...overrides.rule,
    },
    existingLinkedConfirmation: overrides.existingLinkedConfirmation || null,
  };
}

function createMockDb(context) {
  const state = {
    confirmation: context.confirmation,
    scanEvent: context.scanEvent,
    qrCode: context.qrCode,
    exportBatch: context.exportBatch,
    rule: context.rule,
    existingLinkedConfirmation: context.existingLinkedConfirmation,
    movements: [],
    itemUpdates: [],
    batchUpdates: [],
    qrUpdates: [],
    confirmationUpdates: [],
    scanEventUpdates: [],
  };

  const db = {
    state,
    scanEventConfirmation: {
      async findUnique({ where }) {
        return where.id === state.confirmation.id
          ? { ...state.confirmation, scanEvent: state.scanEvent, qrCodeLedger: state.qrCode }
          : null;
      },
      async findFirst() {
        return state.existingLinkedConfirmation;
      },
      async update({ data }) {
        Object.assign(state.confirmation, data);
        state.confirmationUpdates.push(data);
        return state.confirmation;
      },
    },
    internalQrCode: {
      async findFirst() {
        return state.qrCode;
      },
      async update({ data }) {
        Object.assign(state.qrCode, data);
        state.qrUpdates.push(data);
        return state.qrCode;
      },
    },
    exportBatch: {
      async findFirst() {
        return state.exportBatch;
      },
      async update({ data }) {
        Object.assign(state.exportBatch, data);
        state.batchUpdates.push(data);
        return state.exportBatch;
      },
    },
    objectStateRule: {
      async findFirst() {
        return state.rule;
      },
    },
    inventoryMovement: {
      async create({ data }) {
        const movement = { id: `movement-${state.movements.length + 1}`, ...data };
        state.movements.push(movement);
        return movement;
      },
    },
    exportBatchItem: {
      async update({ where, data }) {
        const item = state.exportBatch.items.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing export batch item ${where.id}`);
        Object.assign(item, data);
        item.inventoryMovement = state.movements.find((movement) => movement.id === data.inventoryMovementId) || item.inventoryMovement;
        state.itemUpdates.push({ where, data });
        return item;
      },
    },
    scanEvent: {
      async update({ data }) {
        Object.assign(state.scanEvent, data);
        state.scanEventUpdates.push(data);
        return state.scanEvent;
      },
    },
  };

  return db;
}

test("convertQrWeightToExportUnit supports kg and ton conversion", () => {
  assert.equal(convertQrWeightToExportUnit(1000, "kg", "千克"), 1000);
  assert.equal(convertQrWeightToExportUnit(1.5, "吨", "千克"), 1500);
  assert.equal(convertQrWeightToExportUnit(2500, "kg", "吨"), 2.5);
  assert.throws(() => convertQrWeightToExportUnit(null, "kg", "千克"), /净重/);
  assert.throws(() => convertQrWeightToExportUnit(0, "kg", "千克"), /净重/);
});

test("validateExportOutboundLinkContext accepts CP outbound and rejects unsafe boundaries", () => {
  assert.doesNotThrow(() => validateExportOutboundLinkContext(createContext()));
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ confirmation: { confirmationStatus: "待确认" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ confirmation: { confirmationResult: "pending" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ scanEvent: { actionCode: "production_output" } })),
    /export_outbound/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "YL" } })),
    /YL 原料码不能作为出口成品出库对象/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "QQT" } })),
    /QQT 前驱体\/中间品码不能直接作为最终出口成品/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "TP" } })),
    /托盘\/吨袋容器码/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "BHG" } })),
    /不合格品\/副产品码/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "FCP" } })),
    /不合格品\/副产品码/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "CP", status: "已生成" } })),
    /必须为已成品入库/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "CP", status: "已出口" } })),
    /必须为已成品入库/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "CP", status: "冻结" } })),
    /必须为已成品入库/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ qrCode: { objectTypeCode: "CP", status: "已作废" } })),
    /必须为已成品入库/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ confirmation: { inventoryMovementId: "movement-1" } })),
    /已关联库存流水/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ scanEvent: { inventoryMovementId: "movement-1" } })),
    /扫码事件已关联库存流水/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ existingLinkedConfirmation: { id: "conf-existing" } })),
    /已有出口出库联动记录/,
  );
  const missingBatchContext = createContext();
  missingBatchContext.exportBatch = null;
  assert.throws(() => validateExportOutboundLinkContext(missingBatchContext), /出口批次不存在/);
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ exportBatch: { exportStatus: "作废" } })),
    /出口批次已异常或作废/,
  );
});

test("buildExportOutboundLinkPayload requires exportBatchItemId when the same product has multiple rows", () => {
  const context = createContext({
    items: [
      createExportBatchItem({ id: "export-item-1", exportQuantity: 1000 }),
      createExportBatchItem({ id: "export-item-2", exportQuantity: 1000 }),
    ],
  });

  assert.throws(() => buildExportOutboundLinkPayload(context, {}), /exportBatchItemId/);
  const payload = buildExportOutboundLinkPayload(context, { exportBatchItemId: "export-item-2" });
  assert.equal(payload.exportBatchItem.id, "export-item-2");
});

test("buildExportOutboundLinkPayload rejects wrong, linked or mismatched export items before stock changes", () => {
  assert.throws(
    () => buildExportOutboundLinkPayload(createContext(), { exportBatchItemId: "missing-item" }),
    /exportBatchItemId/,
  );
  assert.throws(
    () =>
      buildExportOutboundLinkPayload(
        createContext({ items: [createExportBatchItem({ id: "export-item-1", inventoryMovementId: "movement-existing" })] }),
        { exportBatchItemId: "export-item-1" },
      ),
    /已关联库存流水/,
  );
  assert.throws(
    () =>
      buildExportOutboundLinkPayload(
        createContext({ items: [createExportBatchItem({ id: "export-item-1", productItemId: "product-2" })] }),
        { exportBatchItemId: "export-item-1" },
      ),
    /没有匹配该二维码/,
  );
});

test("validateExportOutboundLinkContext rejects product and manual mismatches before stock changes", () => {
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ scanEvent: { productItemId: "product-2" } })),
    /扫码事件出口产品与二维码不一致/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ scanEvent: { manualId: "manual-2" } })),
    /扫码事件手册与二维码不一致/,
  );
  assert.throws(
    () => validateExportOutboundLinkContext(createContext({ exportBatch: { manualId: "manual-2" } })),
    /出口批次手册与二维码手册不一致/,
  );
});

test("buildExportOutboundLinkPayload rejects partial QR quantities until export rows are split by QR", () => {
  assert.throws(
    () =>
      buildExportOutboundLinkPayload(
        createContext({ qrCode: { netWeight: 500 }, items: [createExportBatchItem({ exportQuantity: 1000 })] }),
        {},
      ),
    /请先拆分出口明细/,
  );
  assert.throws(
    () =>
      buildExportOutboundLinkPayload(
        createContext({ qrCode: { netWeight: null }, items: [createExportBatchItem({ exportQuantity: 1000 })] }),
        {},
      ),
    /二维码净重必须大于 0/,
  );
  assert.throws(
    () =>
      buildExportOutboundLinkPayload(
        createContext({ qrCode: { netWeight: 0 }, items: [createExportBatchItem({ exportQuantity: 1000 })] }),
        {},
      ),
    /二维码净重必须大于 0/,
  );
});

test("linkExportOutboundScanConfirmation creates one export outbound movement for CP only", async () => {
  const context = createContext({
    items: [
      createExportBatchItem({ id: "export-item-1", exportQuantity: 1000 }),
      createExportBatchItem({ id: "export-item-2", productItemId: "product-2", exportQuantity: 500 }),
    ],
  });
  const db = createMockDb(context);
  let recalculateArgs = null;

  const result = await linkExportOutboundScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { remark: "扫码确认后联动出口出库" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async (manualId, tx) => {
      recalculateArgs = { manualId, tx };
      return { recalculated: true };
    },
  });

  assert.equal(result.inventoryMovement.movementNo, "MOV-EXP-OUT-EXP-202606-LINK-export-item-1");
  assert.equal(result.inventoryMovement.movementType, "出口出库");
  assert.equal(result.inventoryMovement.direction, "减少");
  assert.deepEqual(db.state.movements.map((movement) => [movement.movementType, movement.direction]), [["出口出库", "减少"]]);
  assert.equal(db.state.movements.some((movement) => movement.movementType === "生产领用出库"), false);
  assert.equal(db.state.movements.some((movement) => String(movement.movementType).includes("报关")), false);
  assert.equal(db.state.itemUpdates.length, 1);
  assert.equal(db.state.batchUpdates.length, 0);
  assert.equal(db.state.exportBatch.exportStatus, "待出库");
  assert.equal(db.state.exportBatch.customsDeclarationStatus, "待报关");
  assert.equal(db.state.exportBatch.documentStatus, "待整理");
  assert.equal(db.state.exportBatch.actualExportDate, null);
  assert.equal(db.state.exportBatch.logisticsNo, null);
  assert.equal(db.state.exportBatch.transportMode, null);
  assert.equal(db.state.exportBatch.items.find((item) => item.id === "export-item-2").inventoryMovementId, null);
  assert.equal(db.state.qrCode.status, "已出口");
  assert.equal(db.state.confirmation.inventoryMovementId, "movement-1");
  assert.equal(db.state.scanEvent.inventoryMovementId, "movement-1");
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
});

test("linkExportOutboundScanConfirmation uses exportBatchItemId to avoid whole-batch outbound confirmation", async () => {
  const context = createContext({
    items: [
      createExportBatchItem({ id: "export-item-1", productItemId: "product-1", exportQuantity: 1000 }),
      createExportBatchItem({ id: "export-item-2", productItemId: "product-1", exportQuantity: 1000 }),
      createExportBatchItem({ id: "export-item-3", productItemId: "product-2", exportQuantity: 500 }),
    ],
  });
  const db = createMockDb(context);

  const result = await linkExportOutboundScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { exportBatchItemId: "export-item-2" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.inventoryMovement.movementNo, "MOV-EXP-OUT-EXP-202606-LINK-export-item-2");
  assert.equal(db.state.movements.length, 1);
  assert.equal(db.state.itemUpdates.length, 1);
  assert.equal(db.state.exportBatch.items.find((item) => item.id === "export-item-1").inventoryMovementId, null);
  assert.equal(db.state.exportBatch.items.find((item) => item.id === "export-item-2").inventoryMovementId, "movement-1");
  assert.equal(db.state.exportBatch.items.find((item) => item.id === "export-item-3").inventoryMovementId, null);
  assert.equal(db.state.batchUpdates.length, 0);
});

test("linkExportOutboundScanConfirmation asks the shared service for one export item and safe batch status update", async () => {
  const context = createContext();
  const db = createMockDb(context);
  let serviceArgs = null;

  const result = await linkExportOutboundScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { remark: "扫码确认后联动出口出库" },
    currentUserId: "user-1",
    confirmExportOutboundWithInventoryFn: async (args) => {
      serviceArgs = args;
      return {
        exportBatch: context.exportBatch,
        generatedMovements: [
          {
            id: "movement-from-service",
            movementNo: "MOV-EXP-OUT-EXP-202606-LINK-export-item-1",
            movementType: "出口出库",
            direction: "减少",
            quantity: 1000,
          },
        ],
        balanceRecalculation: { recalculated: true },
      };
    },
  });

  assert.deepEqual(serviceArgs.targetExportBatchItemIds, ["export-item-1"]);
  assert.equal(serviceArgs.updateExportBatchStatus, "whenAllConfirmed");
  assert.equal(result.inventoryMovement.id, "movement-from-service");
  assert.equal(db.state.confirmation.inventoryMovementId, "movement-from-service");
  assert.equal(db.state.scanEvent.inventoryMovementId, "movement-from-service");
  assert.equal(db.state.qrCode.status, "已出口");
});

test("linkExportOutboundScanConfirmation rejects unexpected multi-movement service results", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkExportOutboundScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: {},
        currentUserId: "user-1",
        confirmExportOutboundWithInventoryFn: async () => ({
          exportBatch: context.exportBatch,
          generatedMovements: [
            { id: "movement-1", movementNo: "MOV-EXP-OUT-EXP-202606-LINK-export-item-1", movementType: "出口出库", direction: "减少" },
            { id: "movement-2", movementNo: "MOV-EXP-OUT-EXP-202606-LINK-export-item-2", movementType: "出口出库", direction: "减少" },
          ],
          balanceRecalculation: { recalculated: true },
        }),
      }),
    /只能生成一条出口出库库存流水/,
  );
  assert.equal(db.state.qrCode.status, "已成品入库");
  assert.equal(db.state.confirmation.inventoryMovementId, null);
  assert.equal(db.state.scanEvent.inventoryMovementId, null);
  assert.equal(db.state.qrUpdates.length, 0);
  assert.equal(db.state.confirmationUpdates.length, 0);
  assert.equal(db.state.scanEventUpdates.length, 0);
});

test("linkExportOutboundScanConfirmation rejects non-export movements from shared service", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkExportOutboundScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: {},
        currentUserId: "user-1",
        confirmExportOutboundWithInventoryFn: async () => ({
          exportBatch: context.exportBatch,
          generatedMovements: [
            {
              id: "movement-production-output",
              movementNo: "MOV-PROD-OUT-PROD-202606-LINK-output-1",
              movementType: "生产产出入库",
              direction: "增加",
              quantity: 1000,
            },
          ],
          balanceRecalculation: { recalculated: true },
        }),
      }),
    /出口出库联动只能关联出口出库库存流水/,
  );
  assert.equal(db.state.qrCode.status, "已成品入库");
  assert.equal(db.state.confirmation.inventoryMovementId, null);
  assert.equal(db.state.scanEvent.inventoryMovementId, null);
});

test("linkExportOutboundScanConfirmation does not return success when balance recalculation fails", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkExportOutboundScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: {},
        currentUserId: "user-1",
        recalculateManualBalancesFn: async () => {
          throw new Error("余额重算失败");
        },
      }),
    /余额重算失败/,
  );
  assert.equal(db.state.qrCode.status, "已成品入库");
  assert.equal(db.state.confirmation.inventoryMovementId, null);
  assert.equal(db.state.scanEvent.inventoryMovementId, null);
  assert.equal(db.state.qrUpdates.length, 0);
  assert.equal(db.state.confirmationUpdates.length, 0);
  assert.equal(db.state.scanEventUpdates.length, 0);
});
