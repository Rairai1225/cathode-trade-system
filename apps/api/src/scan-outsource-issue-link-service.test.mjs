import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildOutsourceIssueLinkPayload,
  convertQrWeightToIssueUnit,
  linkOutsourceIssueScanConfirmation,
  validateOutsourceIssueLinkContext,
} = require("./scan-outsource-issue-link-service.js");

function createIssueItem(overrides = {}) {
  return {
    id: overrides.id || "issue-1",
    outsourcingOrderId: "order-1",
    materialId: overrides.materialId || "mat-1",
    issueQuantity: overrides.issueQuantity ?? 1000,
    unit: overrides.unit || "千克",
    stockLocation: overrides.stockLocation ?? "原料仓-A1",
    inventoryMovementId: overrides.inventoryMovementId || null,
    deletedAt: null,
    ...overrides,
  };
}

function createContext(overrides = {}) {
  const issueItems = overrides.issueItems || [createIssueItem()];
  return {
    confirmation: {
      id: "conf-1",
      confirmationCode: "SECONF-20260621-000001",
      scanEventId: "scan-1",
      qrCodeId: "qr-1",
      qrCode: "SIM-YL-20260620-000001",
      actionCode: "outsource_issue",
      actionName: "外发出库",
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
      qrCode: "SIM-YL-20260620-000001",
      actionCode: "outsource_issue",
      actionName: "外发出库",
      ruleMatched: true,
      inventoryMovementId: null,
      outsourcingOrderId: "order-1",
      materialId: "mat-1",
      manualId: "manual-1",
      ...overrides.scanEvent,
    },
    qrCode: {
      id: "qr-1",
      qrCode: "SIM-YL-20260620-000001",
      objectTypeCode: "YL",
      objectTypeName: "原料",
      status: "已入库",
      materialId: "mat-1",
      manualId: "manual-1",
      netWeight: 1000,
      weightUnit: "kg",
      currentLocation: "原料仓-A1",
      ...overrides.qrCode,
    },
    outsourcingOrder: {
      id: "order-1",
      outsourcingNo: "OUT-202606-TEST",
      manualId: "manual-1",
      status: "待外发",
      issueDate: null,
      remark: "原备注",
      issueItems,
      ...overrides.outsourcingOrder,
    },
    selectedIssueItem: overrides.selectedIssueItem || issueItems[0],
    rule: {
      id: "rule-1",
      ruleCode: "STATE-YL-OUTSOURCE-001",
      fromStatus: "已入库",
      toStatus: "已外发",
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
    issueUpdates: [],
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
    outsourcingIssueItem: {
      async update({ where, data }) {
        const item = state.order.issueItems.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing issue item ${where.id}`);
        Object.assign(item, data);
        state.issueUpdates.push({ where, data });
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

test("convertQrWeightToIssueUnit supports kg and ton conversion", () => {
  assert.equal(convertQrWeightToIssueUnit(1000, "kg", "千克"), 1000);
  assert.equal(convertQrWeightToIssueUnit(1.5, "吨", "千克"), 1500);
  assert.equal(convertQrWeightToIssueUnit(2500, "kg", "吨"), 2.5);
  assert.throws(() => convertQrWeightToIssueUnit(null, "kg", "千克"), /净重/);
  assert.throws(() => convertQrWeightToIssueUnit(0, "kg", "千克"), /净重/);
});

test("validateOutsourceIssueLinkContext accepts confirmed YL outsource issue records and rejects unsafe boundaries", () => {
  assert.doesNotThrow(() => validateOutsourceIssueLinkContext(createContext()));
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ confirmation: { confirmationStatus: "待确认" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ scanEvent: { actionCode: "inbound" } })),
    /只能联动 outsource_issue/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ qrCode: { objectTypeCode: "TP" } })),
    /托盘\/吨袋容器码/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ qrCode: { objectTypeCode: "CP" } })),
    /只支持 YL/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ qrCode: { status: "已生成" } })),
    /必须为已入库/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ qrCode: { status: "已外发" } })),
    /必须为已入库/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ qrCode: { status: "冻结" } })),
    /必须为已入库/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ qrCode: { status: "已作废" } })),
    /必须为已入库/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ confirmation: { inventoryMovementId: "movement-1" } })),
    /已关联库存流水/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ scanEvent: { inventoryMovementId: "movement-1" } })),
    /扫码事件已关联库存流水/,
  );
  assert.throws(
    () => validateOutsourceIssueLinkContext(createContext({ existingLinkedConfirmation: { id: "conf-existing" } })),
    /已有外发出库联动记录/,
  );
});

test("buildOutsourceIssueLinkPayload requires an explicit issue item when one material has multiple issue rows", () => {
  const context = createContext({
    issueItems: [
      createIssueItem({ id: "issue-1", issueQuantity: 1000 }),
      createIssueItem({ id: "issue-2", issueQuantity: 1000 }),
    ],
    selectedIssueItem: null,
  });

  assert.throws(
    () => buildOutsourceIssueLinkPayload(context, {}),
    /issueItemId/,
  );

  const payload = buildOutsourceIssueLinkPayload(context, { issueItemId: "issue-2" });
  assert.equal(payload.issueItem.id, "issue-2");
});

test("buildOutsourceIssueLinkPayload rejects wrong or already-linked issue items before stock changes", () => {
  assert.throws(
    () => buildOutsourceIssueLinkPayload(createContext(), { issueItemId: "issue-missing" }),
    /issueItemId/,
  );
  assert.throws(
    () =>
      buildOutsourceIssueLinkPayload(
        createContext({ issueItems: [createIssueItem({ id: "issue-1", inventoryMovementId: "movement-existing" })] }),
        { issueItemId: "issue-1" },
      ),
    /已关联库存流水/,
  );
});

test("buildOutsourceIssueLinkPayload rejects partial QR quantities until issue rows are split by QR", () => {
  assert.throws(
    () =>
      buildOutsourceIssueLinkPayload(
        createContext({ qrCode: { netWeight: 500 }, issueItems: [createIssueItem({ issueQuantity: 1000 })] }),
        {},
      ),
    /请先按二维码/,
  );
});

test("linkOutsourceIssueScanConfirmation creates one movement for the selected issue item only", async () => {
  const context = createContext({
    issueItems: [
      createIssueItem({ id: "issue-1", issueQuantity: 1000 }),
      createIssueItem({ id: "issue-2", materialId: "mat-2", issueQuantity: 500 }),
    ],
  });
  const db = createMockDb(context);
  let recalculateArgs = null;

  const result = await linkOutsourceIssueScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { stockLocation: "保税仓 B 区", remark: "扫码确认后联动外发出库" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async (manualId, tx) => {
      recalculateArgs = { manualId, tx };
      return { recalculated: true };
    },
  });

  assert.equal(result.inventoryMovement.movementNo, "MOV-ISSUE-OUT-202606-TEST-issue-1");
  assert.equal(result.inventoryMovement.movementType, "外发出库");
  assert.equal(result.inventoryMovement.direction, "减少");
  assert.equal(result.inventoryMovement.quantity, 1000);
  assert.equal(db.state.movements.length, 1);
  assert.equal(db.state.issueUpdates.length, 1);
  assert.equal(db.state.issueUpdates[0].where.id, "issue-1");
  assert.equal(db.state.order.issueItems[1].inventoryMovementId, null);
  assert.equal(db.state.qrCode.status, "已外发");
  assert.equal(db.state.confirmation.inventoryMovementId, "movement-1");
  assert.equal(db.state.scanEvent.inventoryMovementId, "movement-1");
  assert.equal(db.state.order.status, "待外发");
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
});

test("linkOutsourceIssueScanConfirmation does not return success when balance recalculation fails", async () => {
  const context = createContext();
  const db = createMockDb(context);

  await assert.rejects(
    () =>
      linkOutsourceIssueScanConfirmation({
        db,
        confirmationId: "conf-1",
        body: { stockLocation: "保税仓 B 区" },
        currentUserId: "user-1",
        recalculateManualBalancesFn: async () => {
          throw new Error("余额重算失败");
        },
      }),
    /余额重算失败/,
  );
});

test("linkOutsourceIssueScanConfirmation updates outsourcing order status only when all issue items are linked", async () => {
  const context = createContext({ issueItems: [createIssueItem({ id: "issue-1", issueQuantity: 1000 })] });
  const db = createMockDb(context);

  await linkOutsourceIssueScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { stockLocation: "保税仓 B 区" },
    currentUserId: "user-1",
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(db.state.order.status, "已外发");
  assert.equal(db.state.orderUpdates.length, 1);
});
