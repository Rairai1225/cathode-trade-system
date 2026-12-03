import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildProductionOutputLinkPayload,
  convertQrWeightToOutputUnit,
  linkProductionOutputScanConfirmation,
  validateProductionOutputLinkContext,
} = require("./scan-production-output-link-service.js");

function createInputItem(overrides = {}) {
  return {
    id: overrides.id || "input-1",
    productionRecordId: "production-1",
    itemKind: overrides.itemKind || "material",
    materialId: overrides.materialId === undefined ? "mat-1" : overrides.materialId,
    productItemId: overrides.productItemId ?? null,
    inputQuantity: overrides.inputQuantity ?? 1000,
    unit: overrides.unit || "千克",
    sourceStockLocation: overrides.sourceStockLocation ?? "投料仓-A1",
    inventoryMovementId: overrides.inventoryMovementId ?? "input-movement-1",
    deletedAt: null,
    ...overrides,
  };
}

function createOutputItem(overrides = {}) {
  return {
    id: overrides.id || "output-1",
    productionRecordId: "production-1",
    productItemId: overrides.productItemId || "product-1",
    outputQuantity: overrides.outputQuantity ?? 1000,
    unit: overrides.unit || "千克",
    inboundLocation: overrides.inboundLocation ?? "成品仓-A1",
    inventoryMovementId: overrides.inventoryMovementId || null,
    deletedAt: null,
    ...overrides,
  };
}

function createContext(overrides = {}) {
  const qrCode = {
    id: "qr-1",
    qrCode: "SIM-CP-20260620-000001",
    objectTypeCode: "CP",
    objectTypeName: "成品",
    status: "已生成",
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
    actionCode: "production_output",
    actionName: "成品入库",
    ruleMatched: true,
    inventoryMovementId: null,
    productionRecordId: "production-1",
    materialId: null,
    productItemId: qrCode.productItemId,
    manualId: qrCode.manualId,
    ...overrides.scanEvent,
  };

  return {
    confirmation: {
      id: "conf-1",
      confirmationCode: "SECONF-20260621-000001",
      scanEventId: scanEvent.id,
      qrCodeId: qrCode.id,
      qrCode: qrCode.qrCode,
      actionCode: "production_output",
      actionName: "成品入库",
      confirmationStatus: "已确认",
      confirmationResult: "confirmed",
      inventoryMovementId: null,
      businessModule: "production",
      businessRecordId: "production-1",
      ...overrides.confirmation,
    },
    scanEvent,
    qrCode,
    productionRecord: {
      id: "production-1",
      productionNo: "PROD-202606-LINK",
      manualId: "manual-1",
      status: "待关务确认",
      productionDate: new Date("2026-06-21T00:00:00.000Z"),
      inputItems: overrides.inputItems || [createInputItem()],
      outputItems: overrides.outputItems || [createOutputItem()],
      ...overrides.productionRecord,
    },
    rule: {
      id: "rule-1",
      actionCode: "production_output",
      fromStatus: qrCode.status,
      toStatus: "已成品入库",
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
    productionRecord: context.productionRecord,
    rule: context.rule,
    existingLinkedConfirmation: context.existingLinkedConfirmation,
    movements: [],
    inputUpdates: [],
    outputUpdates: [],
    recordUpdates: [],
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
    productionRecord: {
      async findFirst() {
        return state.productionRecord;
      },
      async update({ data }) {
        Object.assign(state.productionRecord, data);
        state.recordUpdates.push(data);
        return state.productionRecord;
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
    productionInputItem: {
      async update({ where, data }) {
        const item = state.productionRecord.inputItems.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing input item ${where.id}`);
        Object.assign(item, data);
        state.inputUpdates.push({ where, data });
        return item;
      },
    },
    productionOutputItem: {
      async update({ where, data }) {
        const item = state.productionRecord.outputItems.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing output item ${where.id}`);
        Object.assign(item, data);
        state.outputUpdates.push({ where, data });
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

test("convertQrWeightToOutputUnit supports kg and ton conversion", () => {
  assert.equal(convertQrWeightToOutputUnit(1000, "kg", "千克"), 1000);
  assert.equal(convertQrWeightToOutputUnit(1.5, "吨", "千克"), 1500);
  assert.equal(convertQrWeightToOutputUnit(2500, "kg", "吨"), 2.5);
  assert.throws(() => convertQrWeightToOutputUnit(null, "kg", "千克"), /净重/);
  assert.throws(() => convertQrWeightToOutputUnit(0, "kg", "千克"), /净重/);
});

test("validateProductionOutputLinkContext accepts CP production output and rejects unsafe boundaries", () => {
  assert.doesNotThrow(() => validateProductionOutputLinkContext(createContext()));
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ confirmation: { confirmationStatus: "待确认" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ confirmation: { confirmationResult: "pending" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ scanEvent: { actionCode: "production_issue" } })),
    /production_output/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "YL" } })),
    /YL 原料码不能作为生产产出二维码/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "QQT" } })),
    /QQT 前驱体\/中间品码第一版不参与生产产出联动/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "TP" } })),
    /托盘\/吨袋容器码/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "BHG" } })),
    /不合格品\/副产品码/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "FCP" } })),
    /不合格品\/副产品码/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "WFD" } })),
    /只支持 CP 成品二维码/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "CP", status: "已成品入库" } })),
    /必须为已生成/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "CP", status: "已出口" } })),
    /必须为已生成/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "CP", status: "已作废" } })),
    /必须为已生成/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ qrCode: { objectTypeCode: "CP", status: "冻结" } })),
    /必须为已生成/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ confirmation: { inventoryMovementId: "movement-1" } })),
    /已关联库存流水/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ scanEvent: { inventoryMovementId: "movement-1" } })),
    /扫码事件已关联库存流水/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ existingLinkedConfirmation: { id: "conf-existing" } })),
    /已有生产产出联动记录/,
  );
  const missingProductionRecordContext = createContext();
  missingProductionRecordContext.productionRecord = null;
  assert.throws(() => validateProductionOutputLinkContext(missingProductionRecordContext), /生产记录不存在/);
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ productionRecord: { status: "作废" } })),
    /生产记录已异常或作废/,
  );
});

test("buildProductionOutputLinkPayload requires existing production input movement before output inbound", () => {
  assert.throws(
    () =>
      buildProductionOutputLinkPayload(
        createContext({ inputItems: [createInputItem({ inventoryMovementId: null })] }),
        {},
      ),
    /生产领用出库事实/,
  );
});

test("buildProductionOutputLinkPayload requires outputItemId when the same product has multiple rows", () => {
  const context = createContext({
    outputItems: [
      createOutputItem({ id: "output-1", outputQuantity: 1000 }),
      createOutputItem({ id: "output-2", outputQuantity: 1000 }),
    ],
  });

  assert.throws(() => buildProductionOutputLinkPayload(context, {}), /outputItemId/);
  const payload = buildProductionOutputLinkPayload(context, { outputItemId: "output-2" });
  assert.equal(payload.outputItem.id, "output-2");
});

test("buildProductionOutputLinkPayload rejects wrong, linked or mismatched output items before stock changes", () => {
  assert.throws(
    () => buildProductionOutputLinkPayload(createContext(), { outputItemId: "missing-output" }),
    /outputItemId/,
  );
  assert.throws(
    () =>
      buildProductionOutputLinkPayload(
        createContext({ outputItems: [createOutputItem({ id: "output-1", inventoryMovementId: "movement-existing" })] }),
        { outputItemId: "output-1" },
      ),
    /已关联库存流水/,
  );
  assert.throws(
    () =>
      buildProductionOutputLinkPayload(
        createContext({ outputItems: [createOutputItem({ id: "output-1", productItemId: "product-2" })] }),
        { outputItemId: "output-1" },
      ),
    /没有匹配该二维码/,
  );
});

test("validateProductionOutputLinkContext rejects product and manual mismatches before stock changes", () => {
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ scanEvent: { productItemId: "product-2" } })),
    /扫码事件产出产品与二维码不一致/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ scanEvent: { manualId: "manual-2" } })),
    /扫码事件手册与二维码不一致/,
  );
  assert.throws(
    () => validateProductionOutputLinkContext(createContext({ productionRecord: { manualId: "manual-2" } })),
    /生产记录手册与二维码手册不一致/,
  );
});

test("buildProductionOutputLinkPayload rejects partial QR quantities until output rows are split by QR", () => {
  assert.throws(
    () =>
      buildProductionOutputLinkPayload(
        createContext({ qrCode: { netWeight: 500 }, outputItems: [createOutputItem({ outputQuantity: 1000 })] }),
        {},
      ),
    /请先拆分产出明细/,
  );
  assert.throws(
    () =>
      buildProductionOutputLinkPayload(
        createContext({ qrCode: { netWeight: null }, outputItems: [createOutputItem({ outputQuantity: 1000 })] }),
        {},
      ),
    /二维码净重必须大于 0/,
  );
  assert.throws(
    () =>
      buildProductionOutputLinkPayload(
        createContext({ qrCode: { netWeight: 0 }, outputItems: [createOutputItem({ outputQuantity: 1000 })] }),
        {},
      ),
    /二维码净重必须大于 0/,
  );
});

test("linkProductionOutputScanConfirmation creates one output movement for CP output only", async () => {
  const context = createContext({
    outputItems: [
      createOutputItem({ id: "output-1", outputQuantity: 1000 }),
      createOutputItem({ id: "output-2", productItemId: "product-2", outputQuantity: 500 }),
    ],
  });
  const db = createMockDb(context);
  let recalculateArgs = null;

  const result = await linkProductionOutputScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { inboundLocation: "成品仓 B 区", remark: "扫码确认后联动生产产出入库" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async (manualId, tx) => {
      recalculateArgs = { manualId, tx };
      return { recalculated: true };
    },
  });

  assert.equal(result.inventoryMovement.movementNo, "MOV-PROD-OUT-PROD-202606-LINK-output-1");
  assert.equal(result.inventoryMovement.movementType, "生产产出入库");
  assert.equal(result.inventoryMovement.direction, "增加");
  assert.deepEqual(db.state.movements.map((movement) => [movement.movementType, movement.direction]), [["生产产出入库", "增加"]]);
  assert.equal(db.state.movements.some((movement) => movement.movementType === "生产领用出库"), false);
  assert.equal(db.state.movements.some((movement) => String(movement.movementType).includes("出口")), false);
  assert.equal(db.state.inputUpdates.length, 0);
  assert.equal(db.state.outputUpdates.length, 1);
  assert.equal(db.state.recordUpdates.length, 0);
  assert.equal(db.state.productionRecord.status, "待关务确认");
  assert.equal(db.state.productionRecord.outputItems.find((item) => item.id === "output-2").inventoryMovementId, null);
  assert.equal(db.state.qrCode.status, "已成品入库");
  assert.equal(db.state.confirmation.inventoryMovementId, "movement-1");
  assert.equal(db.state.scanEvent.inventoryMovementId, "movement-1");
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
});

test("linkProductionOutputScanConfirmation uses outputItemId to avoid whole-record output confirmation", async () => {
  const context = createContext({
    outputItems: [
      createOutputItem({ id: "output-1", productItemId: "product-1", outputQuantity: 1000 }),
      createOutputItem({ id: "output-2", productItemId: "product-1", outputQuantity: 1000 }),
      createOutputItem({ id: "output-3", productItemId: "product-2", outputQuantity: 500 }),
    ],
  });
  const db = createMockDb(context);

  const result = await linkProductionOutputScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { outputItemId: "output-2", inboundLocation: "成品仓 B 区" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.inventoryMovement.movementNo, "MOV-PROD-OUT-PROD-202606-LINK-output-2");
  assert.equal(db.state.movements.length, 1);
  assert.equal(db.state.outputUpdates.length, 1);
  assert.equal(db.state.productionRecord.outputItems.find((item) => item.id === "output-1").inventoryMovementId, null);
  assert.equal(db.state.productionRecord.outputItems.find((item) => item.id === "output-2").inventoryMovementId, "movement-1");
  assert.equal(db.state.productionRecord.outputItems.find((item) => item.id === "output-3").inventoryMovementId, null);
  assert.equal(db.state.inputUpdates.length, 0);
  assert.equal(db.state.recordUpdates.length, 0);
});

test("linkProductionOutputScanConfirmation asks the shared service for one output item and no input or record confirmation", async () => {
  const context = createContext();
  const db = createMockDb(context);
  let serviceArgs = null;

  const result = await linkProductionOutputScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { inboundLocation: "成品仓 B 区" },
    currentUserId: "user-1",
    confirmProductionCustomsWithInventoryFn: async (args) => {
      serviceArgs = args;
      return {
        productionRecord: context.productionRecord,
        generatedMovements: [
          {
            id: "movement-from-service",
            movementNo: "MOV-PROD-OUT-PROD-202606-LINK-output-1",
            movementType: "生产产出入库",
            direction: "增加",
            quantity: 1000,
          },
        ],
        balanceRecalculation: { recalculated: true },
      };
    },
  });

  assert.deepEqual(serviceArgs.targetInputItemIds, []);
  assert.deepEqual(serviceArgs.targetOutputItemIds, ["output-1"]);
  assert.equal(serviceArgs.updateProductionRecord, false);
  assert.equal(result.inventoryMovement.id, "movement-from-service");
  assert.equal(db.state.inputUpdates.length, 0);
  assert.equal(db.state.recordUpdates.length, 0);
  assert.equal(db.state.confirmation.inventoryMovementId, "movement-from-service");
  assert.equal(db.state.scanEvent.inventoryMovementId, "movement-from-service");
  assert.equal(db.state.qrCode.status, "已成品入库");
});

test("linkProductionOutputScanConfirmation rejects unexpected multi-movement service results", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkProductionOutputScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: { inboundLocation: "成品仓 B 区" },
        currentUserId: "user-1",
        confirmProductionCustomsWithInventoryFn: async () => ({
          productionRecord: context.productionRecord,
          generatedMovements: [
            {
              id: "movement-output-1",
              movementNo: "MOV-PROD-OUT-PROD-202606-LINK-output-1",
              movementType: "生产产出入库",
              direction: "增加",
              quantity: 1000,
            },
            {
              id: "movement-output-2",
              movementNo: "MOV-PROD-OUT-PROD-202606-LINK-output-2",
              movementType: "生产产出入库",
              direction: "增加",
              quantity: 1000,
            },
          ],
          balanceRecalculation: { recalculated: true },
        }),
      }),
    /只能生成一条生产产出入库库存流水/,
  );
  assert.equal(db.state.qrCode.status, "已生成");
  assert.equal(db.state.confirmation.inventoryMovementId, null);
  assert.equal(db.state.scanEvent.inventoryMovementId, null);
  assert.equal(db.state.qrUpdates.length, 0);
  assert.equal(db.state.confirmationUpdates.length, 0);
  assert.equal(db.state.scanEventUpdates.length, 0);
});

test("linkProductionOutputScanConfirmation rejects production input movements from shared service", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkProductionOutputScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: { inboundLocation: "成品仓 B 区" },
        currentUserId: "user-1",
        confirmProductionCustomsWithInventoryFn: async () => ({
          productionRecord: context.productionRecord,
          generatedMovements: [
            {
              id: "movement-input-1",
              movementNo: "MOV-PROD-IN-PROD-202606-LINK-input-1",
              movementType: "生产领用出库",
              direction: "减少",
              quantity: 1000,
            },
          ],
          balanceRecalculation: { recalculated: true },
        }),
      }),
    /生产产出联动只能关联生产产出入库库存流水/,
  );
  assert.equal(db.state.qrCode.status, "已生成");
  assert.equal(db.state.confirmation.inventoryMovementId, null);
  assert.equal(db.state.scanEvent.inventoryMovementId, null);
});

test("linkProductionOutputScanConfirmation does not return success when balance recalculation fails", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkProductionOutputScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: { inboundLocation: "成品仓 B 区" },
        currentUserId: "user-1",
        recalculateManualBalancesFn: async () => {
          throw new Error("余额重算失败");
        },
      }),
    /余额重算失败/,
  );
  assert.equal(db.state.qrCode.status, "已生成");
  assert.equal(db.state.confirmation.inventoryMovementId, null);
  assert.equal(db.state.scanEvent.inventoryMovementId, null);
  assert.equal(db.state.qrUpdates.length, 0);
  assert.equal(db.state.confirmationUpdates.length, 0);
  assert.equal(db.state.scanEventUpdates.length, 0);
});
