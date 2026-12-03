import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildProductionInputLinkPayload,
  convertQrWeightToInputUnit,
  linkProductionInputScanConfirmation,
  validateProductionInputLinkContext,
} = require("./scan-production-input-link-service.js");

function createInputItem(overrides = {}) {
  const itemKind = overrides.itemKind || "material";
  return {
    id: overrides.id || "input-1",
    productionRecordId: "production-1",
    itemKind,
    materialId: itemKind === "material" ? overrides.materialId || "mat-1" : null,
    productItemId: itemKind === "product_item" ? overrides.productItemId || "product-1" : null,
    inputQuantity: overrides.inputQuantity ?? 1000,
    unit: overrides.unit || "千克",
    sourceStockLocation: overrides.sourceStockLocation ?? "投料仓-A1",
    inventoryMovementId: overrides.inventoryMovementId || null,
    deletedAt: null,
    ...overrides,
  };
}

function createOutputItem(overrides = {}) {
  return {
    id: overrides.id || "output-1",
    productionRecordId: "production-1",
    productItemId: overrides.productItemId || "output-product-1",
    outputQuantity: overrides.outputQuantity ?? 900,
    unit: overrides.unit || "千克",
    inboundLocation: overrides.inboundLocation ?? "成品仓-A1",
    inventoryMovementId: overrides.inventoryMovementId || null,
    deletedAt: null,
    ...overrides,
  };
}

function createContext(overrides = {}) {
  const qrObjectType = overrides.qrCode?.objectTypeCode || "YL";
  const inputItems = overrides.inputItems || [
    qrObjectType === "QQT"
      ? createInputItem({ itemKind: "product_item", materialId: null, productItemId: "product-1" })
      : createInputItem({ itemKind: "material", materialId: "mat-1", productItemId: null }),
  ];
  const qrCode = {
    id: "qr-1",
    qrCode: qrObjectType === "QQT" ? "SIM-QQT-20260620-000001" : "SIM-YL-20260620-000001",
    objectTypeCode: qrObjectType,
    objectTypeName: qrObjectType === "QQT" ? "前驱体" : "原料",
    status: qrObjectType === "QQT" ? "已返还" : "已入库",
    materialId: qrObjectType === "YL" ? "mat-1" : null,
    productItemId: qrObjectType === "QQT" ? "product-1" : null,
    manualId: "manual-1",
    netWeight: 1000,
    weightUnit: "kg",
    currentLocation: "投料仓-A1",
    ...overrides.qrCode,
  };
  const scanEvent = {
    id: "scan-1",
    qrCodeId: qrCode.id,
    qrCode: qrCode.qrCode,
    actionCode: "production_issue",
    actionName: "生产领用",
    ruleMatched: true,
    inventoryMovementId: null,
    productionRecordId: "production-1",
    materialId: qrCode.materialId,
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
      actionCode: "production_issue",
      actionName: "生产领用",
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
      inputItems,
      outputItems: overrides.outputItems || [createOutputItem()],
      ...overrides.productionRecord,
    },
    rule: {
      id: "rule-1",
      actionCode: "production_issue",
      fromStatus: qrCode.status,
      toStatus: "已投料",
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

test("convertQrWeightToInputUnit supports kg and ton conversion", () => {
  assert.equal(convertQrWeightToInputUnit(1000, "kg", "千克"), 1000);
  assert.equal(convertQrWeightToInputUnit(1.5, "吨", "千克"), 1500);
  assert.equal(convertQrWeightToInputUnit(2500, "kg", "吨"), 2.5);
  assert.throws(() => convertQrWeightToInputUnit(null, "kg", "千克"), /净重/);
  assert.throws(() => convertQrWeightToInputUnit(0, "kg", "千克"), /净重/);
});

test("validateProductionInputLinkContext accepts YL and QQT production issue records and rejects unsafe boundaries", () => {
  assert.doesNotThrow(() => validateProductionInputLinkContext(createContext()));
  assert.doesNotThrow(() => validateProductionInputLinkContext(createContext({ qrCode: { objectTypeCode: "QQT" } })));
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ confirmation: { confirmationStatus: "待确认" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ confirmation: { confirmationResult: "pending" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ scanEvent: { actionCode: "production_output" } })),
    /production_issue/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { objectTypeCode: "TP" } })),
    /托盘\/吨袋容器码/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { objectTypeCode: "CP" } })),
    /CP 成品码/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { objectTypeCode: "BHG" } })),
    /不合格品\/副产品码/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { objectTypeCode: "FCP" } })),
    /不合格品\/副产品码/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { objectTypeCode: "XYZ" } })),
    /只支持 YL 原料或 QQT 前驱体\/中间品二维码/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { status: "已投料" } })),
    /必须为已入库/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { status: "冻结" } })),
    /必须为已入库/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { status: "已作废" } })),
    /必须为已入库/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { objectTypeCode: "QQT", status: "已生成" } })),
    /必须为已返还/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ qrCode: { objectTypeCode: "QQT", status: "已入库" } })),
    /必须为已返还/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ confirmation: { inventoryMovementId: "movement-1" } })),
    /已关联库存流水/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ scanEvent: { inventoryMovementId: "movement-1" } })),
    /扫码事件已关联库存流水/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ existingLinkedConfirmation: { id: "conf-existing" } })),
    /已有生产领用联动记录/,
  );
  const missingProductionRecordContext = createContext();
  missingProductionRecordContext.productionRecord = null;
  assert.throws(() => validateProductionInputLinkContext(missingProductionRecordContext), /生产记录不存在/);
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ productionRecord: { status: "作废" } })),
    /生产记录已异常或作废/,
  );
});

test("buildProductionInputLinkPayload requires inputItemId when the same input object has multiple rows", () => {
  const context = createContext({
    inputItems: [
      createInputItem({ id: "input-1", inputQuantity: 1000 }),
      createInputItem({ id: "input-2", inputQuantity: 1000 }),
    ],
  });

  assert.throws(() => buildProductionInputLinkPayload(context, {}), /inputItemId/);
  const payload = buildProductionInputLinkPayload(context, { inputItemId: "input-2" });
  assert.equal(payload.inputItem.id, "input-2");
});

test("buildProductionInputLinkPayload rejects wrong, linked or mismatched input items before stock changes", () => {
  assert.throws(
    () => buildProductionInputLinkPayload(createContext(), { inputItemId: "missing-input" }),
    /inputItemId/,
  );
  assert.throws(
    () =>
      buildProductionInputLinkPayload(
        createContext({ inputItems: [createInputItem({ id: "input-1", inventoryMovementId: "movement-existing" })] }),
        { inputItemId: "input-1" },
      ),
    /已关联库存流水/,
  );
  assert.throws(
    () =>
      buildProductionInputLinkPayload(
        createContext({ inputItems: [createInputItem({ id: "input-1", materialId: "mat-2" })] }),
        { inputItemId: "input-1" },
      ),
    /没有匹配该二维码/,
  );
  assert.throws(
    () =>
      buildProductionInputLinkPayload(
        createContext({
          qrCode: { objectTypeCode: "QQT" },
          inputItems: [createInputItem({ id: "input-1", itemKind: "material", materialId: "mat-1" })],
        }),
        { inputItemId: "input-1" },
      ),
    /没有匹配该二维码/,
  );
});

test("validateProductionInputLinkContext rejects material, product and manual mismatches before stock changes", () => {
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ scanEvent: { materialId: "mat-2" } })),
    /扫码事件料件与二维码不一致/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ scanEvent: { manualId: "manual-2" } })),
    /扫码事件手册与二维码不一致/,
  );
  assert.throws(
    () => validateProductionInputLinkContext(createContext({ productionRecord: { manualId: "manual-2" } })),
    /生产记录手册与二维码手册不一致/,
  );
});

test("buildProductionInputLinkPayload rejects partial QR quantities until input rows are split by QR", () => {
  assert.throws(
    () =>
      buildProductionInputLinkPayload(
        createContext({ qrCode: { netWeight: 500 }, inputItems: [createInputItem({ inputQuantity: 1000 })] }),
        {},
      ),
    /请先拆分投入明细/,
  );
});

test("linkProductionInputScanConfirmation creates one input movement for YL material input only", async () => {
  const context = createContext({
    inputItems: [
      createInputItem({ id: "input-1", inputQuantity: 1000 }),
      createInputItem({ id: "input-2", materialId: "mat-2", inputQuantity: 500 }),
    ],
  });
  const db = createMockDb(context);
  let recalculateArgs = null;

  const result = await linkProductionInputScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { sourceStockLocation: "投料仓 B 区", remark: "扫码确认后联动生产领用" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async (manualId, tx) => {
      recalculateArgs = { manualId, tx };
      return { recalculated: true };
    },
  });

  assert.equal(result.inventoryMovement.movementNo, "MOV-PROD-IN-PROD-202606-LINK-input-1");
  assert.equal(result.inventoryMovement.movementType, "生产领用出库");
  assert.equal(result.inventoryMovement.direction, "减少");
  assert.equal(db.state.movements.length, 1);
  assert.deepEqual(db.state.movements.map((movement) => [movement.movementType, movement.direction]), [["生产领用出库", "减少"]]);
  assert.equal(db.state.outputUpdates.length, 0);
  assert.equal(db.state.recordUpdates.length, 0);
  assert.equal(db.state.productionRecord.status, "待关务确认");
  assert.equal(db.state.productionRecord.customsConfirmedById, undefined);
  assert.equal(db.state.productionRecord.inputItems.find((item) => item.id === "input-2").inventoryMovementId, null);
  assert.equal(db.state.productionRecord.outputItems[0].inventoryMovementId, null);
  assert.equal(db.state.qrCode.status, "已投料");
  assert.equal(db.state.confirmation.inventoryMovementId, "movement-1");
  assert.equal(db.state.scanEvent.inventoryMovementId, "movement-1");
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
});

test("linkProductionInputScanConfirmation supports QQT product item input without using YL material matching", async () => {
  const context = createContext({
    qrCode: { objectTypeCode: "QQT" },
    inputItems: [
      createInputItem({ id: "input-1", itemKind: "product_item", materialId: null, productItemId: "product-1", inputQuantity: 1000 }),
      createInputItem({ id: "input-2", itemKind: "product_item", materialId: null, productItemId: "product-1", inputQuantity: 1000 }),
    ],
  });
  const db = createMockDb(context);

  const result = await linkProductionInputScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { inputItemId: "input-2", sourceStockLocation: "中间品投料仓" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.inputItem.id, "input-2");
  assert.equal(result.inventoryMovement.productItemId, "product-1");
  assert.equal(result.inventoryMovement.materialId, null);
  assert.equal(result.inventoryMovement.movementType, "生产领用出库");
  assert.equal(result.inventoryMovement.direction, "减少");
  assert.equal(db.state.movements.length, 1);
  assert.equal(db.state.outputUpdates.length, 0);
  assert.equal(db.state.recordUpdates.length, 0);
  assert.equal(db.state.inputUpdates.length, 1);
  assert.equal(db.state.inputUpdates[0].where.id, "input-2");
  assert.equal(db.state.productionRecord.inputItems.find((item) => item.id === "input-1").inventoryMovementId, null);
  assert.equal(db.state.qrCode.status, "已投料");
  assert.equal(db.state.confirmation.afterQrStatus, "已投料");
});

test("linkProductionInputScanConfirmation asks the shared service for one input item and no output or record confirmation", async () => {
  const context = createContext();
  const db = createMockDb(context);
  let serviceArgs = null;

  const result = await linkProductionInputScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { sourceStockLocation: "投料仓 B 区" },
    currentUserId: "user-1",
    confirmProductionCustomsWithInventoryFn: async (args) => {
      serviceArgs = args;
      return {
        productionRecord: context.productionRecord,
        generatedMovements: [
          {
            id: "movement-from-service",
            movementNo: "MOV-PROD-IN-PROD-202606-LINK-input-1",
            movementType: "生产领用出库",
            direction: "减少",
            quantity: 1000,
          },
        ],
        balanceRecalculation: { recalculated: true },
      };
    },
  });

  assert.deepEqual(serviceArgs.targetInputItemIds, ["input-1"]);
  assert.deepEqual(serviceArgs.targetOutputItemIds, []);
  assert.equal(serviceArgs.updateProductionRecord, false);
  assert.equal(result.inventoryMovement.id, "movement-from-service");
  assert.equal(db.state.recordUpdates.length, 0);
  assert.equal(db.state.outputUpdates.length, 0);
  assert.equal(db.state.confirmation.inventoryMovementId, "movement-from-service");
  assert.equal(db.state.scanEvent.inventoryMovementId, "movement-from-service");
  assert.equal(db.state.qrCode.status, "已投料");
});

test("linkProductionInputScanConfirmation does not return success when balance recalculation fails", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkProductionInputScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: { sourceStockLocation: "投料仓 B 区" },
        currentUserId: "user-1",
        recalculateManualBalancesFn: async () => {
          throw new Error("余额重算失败");
        },
      }),
    /余额重算失败/,
  );
  assert.equal(db.state.qrCode.status, "已入库");
  assert.equal(db.state.confirmation.inventoryMovementId, null);
  assert.equal(db.state.scanEvent.inventoryMovementId, null);
  assert.equal(db.state.qrUpdates.length, 0);
  assert.equal(db.state.confirmationUpdates.length, 0);
  assert.equal(db.state.scanEventUpdates.length, 0);
});
