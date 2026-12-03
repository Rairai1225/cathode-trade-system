import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildOutsourceReturnLinkPayload,
  convertQrWeightToReturnUnit,
  linkOutsourceReturnScanConfirmation,
  validateOutsourceReturnLinkContext,
} = require("./scan-outsource-return-link-service.js");

function createReturnItem(overrides = {}) {
  return {
    id: overrides.id || "return-1",
    outsourcingOrderId: "order-1",
    productItemId: overrides.productItemId || "product-1",
    returnQuantity: overrides.returnQuantity ?? 1000,
    unit: overrides.unit || "千克",
    inboundLocation: overrides.inboundLocation ?? "返还仓-A1",
    returnDate: overrides.returnDate ?? null,
    inventoryMovementId: overrides.inventoryMovementId || null,
    pendingDifferenceQuantity: overrides.pendingDifferenceQuantity ?? 0,
    deletedAt: null,
    ...overrides,
  };
}

function createIssueItem(overrides = {}) {
  return {
    id: overrides.id || "issue-1",
    materialId: overrides.materialId || "mat-1",
    inventoryMovementId: overrides.inventoryMovementId || "issue-movement-1",
    deletedAt: null,
    ...overrides,
  };
}

function createContext(overrides = {}) {
  const returnItems = overrides.returnItems || [createReturnItem()];
  return {
    confirmation: {
      id: "conf-1",
      confirmationCode: "SECONF-20260621-000001",
      scanEventId: "scan-1",
      qrCodeId: "qr-1",
      qrCode: "SIM-QQT-20260620-000001",
      actionCode: "outsource_return",
      actionName: "返还入库",
      confirmationStatus: "已确认",
      confirmationResult: "confirmed",
      inventoryMovementId: null,
      businessModule: "outsourcing",
      businessRecordId: "order-1",
      ...overrides.confirmation,
    },
    scanEvent: {
      id: "scan-1",
      qrCodeId: "qr-1",
      qrCode: "SIM-QQT-20260620-000001",
      actionCode: "outsource_return",
      actionName: "返还入库",
      ruleMatched: true,
      inventoryMovementId: null,
      outsourcingOrderId: "order-1",
      productItemId: "product-1",
      manualId: "manual-1",
      ...overrides.scanEvent,
    },
    qrCode: {
      id: "qr-1",
      qrCode: "SIM-QQT-20260620-000001",
      objectTypeCode: "QQT",
      objectTypeName: "前驱体",
      status: "已生成",
      productItemId: "product-1",
      materialId: null,
      manualId: "manual-1",
      netWeight: 1000,
      weightUnit: "kg",
      currentLocation: "返还仓-A1",
      ...overrides.qrCode,
    },
    outsourcingOrder: {
      id: "order-1",
      outsourcingNo: "OUT-202606-RETURN",
      manualId: "manual-1",
      status: "已外发",
      remark: "原备注",
      issueItems: [createIssueItem()],
      returnItems,
      ...overrides.outsourcingOrder,
    },
    rule: {
      id: "rule-1",
      ruleCode: "STATE-QQT-RETURN-001",
      fromStatus: "已生成",
      toStatus: "已返还",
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
    order: context.outsourcingOrder,
    rule: context.rule,
    existingLinkedConfirmation: context.existingLinkedConfirmation,
    movements: [],
    returnUpdates: [],
    orderUpdates: [],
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
    outsourcingOrder: {
      async findFirst() {
        return state.order;
      },
      async update({ data }) {
        Object.assign(state.order, data);
        state.orderUpdates.push(data);
        return state.order;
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
    outsourcingReturnItem: {
      async update({ where, data }) {
        const item = state.order.returnItems.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing return item ${where.id}`);
        Object.assign(item, data);
        state.returnUpdates.push({ where, data });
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

test("convertQrWeightToReturnUnit supports kg and ton conversion", () => {
  assert.equal(convertQrWeightToReturnUnit(1000, "kg", "千克"), 1000);
  assert.equal(convertQrWeightToReturnUnit(1.5, "吨", "千克"), 1500);
  assert.equal(convertQrWeightToReturnUnit(2500, "kg", "吨"), 2.5);
  assert.throws(() => convertQrWeightToReturnUnit(null, "kg", "千克"), /净重/);
  assert.throws(() => convertQrWeightToReturnUnit(0, "kg", "千克"), /净重/);
});

test("validateOutsourceReturnLinkContext accepts confirmed QQT return records and rejects unsafe boundaries", () => {
  assert.doesNotThrow(() => validateOutsourceReturnLinkContext(createContext()));
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ confirmation: { confirmationStatus: "待确认" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ scanEvent: { actionCode: "outsource_issue" } })),
    /只能联动 outsource_return/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ qrCode: { objectTypeCode: "YL" } })),
    /QQT 前驱体\/中间品二维码/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ qrCode: { objectTypeCode: "TP" } })),
    /托盘\/吨袋容器码/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ qrCode: { objectTypeCode: "CP" } })),
    /CP 成品码第一版不支持返还入库联动/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ qrCode: { objectTypeCode: "BHG" } })),
    /第一版只支持 QQT/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ qrCode: { status: "已返还" } })),
    /必须为已生成/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ qrCode: { status: "冻结" } })),
    /必须为已生成/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ confirmation: { inventoryMovementId: "movement-1" } })),
    /已关联库存流水/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ scanEvent: { inventoryMovementId: "movement-1" } })),
    /扫码事件已关联库存流水/,
  );
  assert.throws(
    () => validateOutsourceReturnLinkContext(createContext({ existingLinkedConfirmation: { id: "conf-existing" } })),
    /已有返还入库联动记录/,
  );
});

test("buildOutsourceReturnLinkPayload requires an explicit return item when one product has multiple return rows", () => {
  const context = createContext({
    returnItems: [
      createReturnItem({ id: "return-1", returnQuantity: 1000 }),
      createReturnItem({ id: "return-2", returnQuantity: 1000 }),
    ],
  });

  assert.throws(
    () => buildOutsourceReturnLinkPayload(context, {}),
    /returnItemId/,
  );

  const payload = buildOutsourceReturnLinkPayload(context, { returnItemId: "return-2" });
  assert.equal(payload.returnItem.id, "return-2");
});

test("buildOutsourceReturnLinkPayload rejects wrong or already-linked return items before stock changes", () => {
  assert.throws(
    () => buildOutsourceReturnLinkPayload(createContext(), { returnItemId: "return-missing" }),
    /returnItemId/,
  );
  assert.throws(
    () =>
      buildOutsourceReturnLinkPayload(
        createContext({ returnItems: [createReturnItem({ id: "return-1", inventoryMovementId: "movement-existing" })] }),
        { returnItemId: "return-1" },
      ),
    /已关联库存流水/,
  );
  assert.throws(
    () =>
      buildOutsourceReturnLinkPayload(
        createContext({ returnItems: [createReturnItem({ id: "return-1", productItemId: "product-2" })] }),
        { returnItemId: "return-1" },
      ),
    /没有匹配该二维码/,
  );
});

test("buildOutsourceReturnLinkPayload rejects product, manual and scan mismatches before stock changes", () => {
  assert.throws(
    () =>
      validateOutsourceReturnLinkContext(
        createContext({
          scanEvent: { productItemId: "product-2" },
        }),
      ),
    /扫码事件返还物料与二维码不一致/,
  );
  assert.throws(
    () =>
      validateOutsourceReturnLinkContext(
        createContext({
          scanEvent: { manualId: "manual-2" },
        }),
      ),
    /扫码事件手册与二维码不一致/,
  );
  assert.throws(
    () =>
      validateOutsourceReturnLinkContext(
        createContext({
          outsourcingOrder: { manualId: "manual-2" },
        }),
      ),
    /外发单手册与二维码手册不一致/,
  );
  assert.throws(
    () =>
      buildOutsourceReturnLinkPayload(
        createContext({
          returnItems: [
            createReturnItem({ id: "return-1", productItemId: "product-1", returnQuantity: 1000 }),
            createReturnItem({ id: "return-2", productItemId: "product-2", returnQuantity: 1000 }),
          ],
        }),
        { returnItemId: "return-2" },
      ),
    /returnItemId 对应的返还明细不存在，或返还物料与二维码不一致/,
  );
});

test("buildOutsourceReturnLinkPayload rejects partial QR quantities until return rows are split by QR", () => {
  assert.throws(
    () =>
      buildOutsourceReturnLinkPayload(
        createContext({ qrCode: { netWeight: 500 }, returnItems: [createReturnItem({ returnQuantity: 1000 })] }),
        {},
      ),
    /请先拆分返还明细/,
  );
});

test("validateOutsourceReturnLinkContext rejects return before issue inventory fact exists", () => {
  assert.throws(
    () =>
      validateOutsourceReturnLinkContext(
        createContext({
          outsourcingOrder: {
            status: "待外发",
            issueItems: [createIssueItem({ inventoryMovementId: null })],
          },
        }),
      ),
    /尚未完成外发出库/,
  );
});

test("linkOutsourceReturnScanConfirmation creates one movement for the selected return item only", async () => {
  const context = createContext({
    returnItems: [
      createReturnItem({ id: "return-1", returnQuantity: 1000 }),
      createReturnItem({ id: "return-2", productItemId: "product-2", returnQuantity: 500 }),
    ],
  });
  const db = createMockDb(context);
  let recalculateArgs = null;

  const result = await linkOutsourceReturnScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { inboundLocation: "返还仓 B 区", remark: "扫码确认后联动返还入库" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async (manualId, tx) => {
      recalculateArgs = { manualId, tx };
      return { recalculated: true };
    },
  });

  assert.equal(result.inventoryMovement.movementNo, "MOV-RETURN-OUT-202606-RETURN-return-1");
  assert.equal(result.inventoryMovement.movementType, "外发返还入库");
  assert.equal(result.inventoryMovement.direction, "增加");
  assert.equal(result.inventoryMovement.quantity, 1000);
  assert.equal(db.state.movements.length, 1);
  assert.equal(db.state.returnUpdates.length, 1);
  assert.equal(db.state.returnUpdates[0].where.id, "return-1");
  assert.equal(db.state.order.returnItems[1].inventoryMovementId, null);
  assert.equal(db.state.qrCode.status, "已返还");
  assert.equal(db.state.confirmation.inventoryMovementId, "movement-1");
  assert.equal(db.state.scanEvent.inventoryMovementId, "movement-1");
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
});

test("linkOutsourceReturnScanConfirmation only links the selected return row when product has multiple return rows", async () => {
  const context = createContext({
    returnItems: [
      createReturnItem({ id: "return-1", returnQuantity: 1000 }),
      createReturnItem({ id: "return-2", returnQuantity: 1000 }),
    ],
  });
  const db = createMockDb(context);

  const result = await linkOutsourceReturnScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { returnItemId: "return-2", inboundLocation: "返还仓 B 区" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.returnItem.id, "return-2");
  assert.equal(result.inventoryMovement.movementNo, "MOV-RETURN-OUT-202606-RETURN-return-2");
  assert.equal(db.state.movements.length, 1);
  assert.equal(db.state.returnUpdates.length, 1);
  assert.equal(db.state.returnUpdates[0].where.id, "return-2");
  assert.equal(db.state.order.returnItems.find((item) => item.id === "return-1").inventoryMovementId, null);
  assert.equal(db.state.order.returnItems.find((item) => item.id === "return-2").inventoryMovementId, "movement-1");
});

test("linkOutsourceReturnScanConfirmation does not return success when balance recalculation fails", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkOutsourceReturnScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: { inboundLocation: "返还仓 B 区" },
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
