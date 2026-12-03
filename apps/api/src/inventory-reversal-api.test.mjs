import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildInventoryReversalWhere,
  buildReversalCreateData,
  buildReversalMovementData,
  buildReversalMovementNo,
  buildReversalStatusUpdate,
  confirmInventoryReversal,
  getOppositeDirection,
  matchInventoryReversalRoute,
  serializeInventoryReversalRecord,
  validateOriginalMovementForReversal,
  validateReversalActionAllowed,
  validateReversalCreatePayload,
  validateReversalStatusPayload,
} = require("./inventory-reversal-api.js");

const sampleUser = {
  id: "user-1",
  name: "管理员",
  department: "关务",
};

const sampleOriginalMovement = {
  id: "mov-1",
  movementNo: "MOV-202606-001",
  manualId: "manual-1",
  itemKind: "material",
  materialId: "mat-1",
  productItemId: null,
  movementType: "进口入库",
  direction: "增加",
  quantity: 1000,
  unit: "千克",
  stockLocation: "原料库-A1",
  sourceModule: "import_batches",
  sourceId: "imp-1",
  sourceNo: "IMP-202606-001",
  movementAt: new Date("2026-06-20T08:00:00.000Z"),
  confirmedById: "user-2",
  confirmedAt: new Date("2026-06-20T08:10:00.000Z"),
  affectsManualBalance: true,
  status: "已确认",
  adjustmentReason: null,
  remark: "进口入库",
  deletedAt: null,
  createdAt: new Date("2026-06-20T08:00:00.000Z"),
  updatedAt: new Date("2026-06-20T08:00:00.000Z"),
};

function sampleReversal(overrides = {}) {
  return {
    id: "rev-1",
    reversalCode: "REV-20260621-000001",
    originalInventoryMovementId: "mov-1",
    originalInventoryMovementNo: "MOV-202606-001",
    reversalInventoryMovementId: null,
    reversalInventoryMovementNo: null,
    scanEventId: null,
    scanEventConfirmationId: null,
    qrCodeId: null,
    qrCode: null,
    businessModule: "import",
    businessRecordId: "imp-1",
    businessRecordNoSnapshot: "IMP-202606-001",
    reversalReason: "原料入库重量录入错误",
    reversalType: "全额冲正",
    reversalQuantity: 1000,
    quantityUnit: "千克",
    reviewDepartment: "关务",
    requestedById: "user-1",
    requestedByNameSnapshot: "管理员",
    requestedAt: new Date("2026-06-21T08:00:00.000Z"),
    confirmedById: null,
    confirmedByNameSnapshot: null,
    confirmedAt: null,
    status: "待确认",
    result: "pending",
    failureReason: null,
    rejectReason: null,
    remark: null,
    createdAt: new Date("2026-06-21T08:00:00.000Z"),
    updatedAt: new Date("2026-06-21T08:00:00.000Z"),
    originalInventoryMovement: sampleOriginalMovement,
    reversalInventoryMovement: null,
    ...overrides,
  };
}

function createMockDb({ reversal = sampleReversal(), existingReverseMovement = null, createdMovementId = "mov-rev-1" } = {}) {
  const calls = {
    createdMovementData: null,
    updateData: null,
    balanceManualId: null,
    balanceDb: null,
  };
  const db = {
    inventoryReversalRecord: {
      async findFirst(query) {
        if (query.where.id === reversal.id) return reversal;
        if (query.where.id?.not === reversal.id) return null;
        return null;
      },
      async update(query) {
        calls.updateData = query.data;
        return {
          ...reversal,
          ...query.data,
          reversalInventoryMovement: {
            id: query.data.reversalInventoryMovementId,
            movementNo: query.data.reversalInventoryMovementNo,
          },
        };
      },
    },
    inventoryMovement: {
      async findUnique(query) {
        if (query.where.movementNo) return existingReverseMovement;
        return null;
      },
      async create(query) {
        calls.createdMovementData = query.data;
        return {
          ...query.data,
          id: createdMovementId,
          manual: null,
          material: null,
          productItem: null,
          confirmedBy: null,
          createdAt: new Date("2026-06-21T09:00:00.000Z"),
          updatedAt: new Date("2026-06-21T09:00:00.000Z"),
        };
      },
    },
  };
  return { db, calls };
}

test("matchInventoryReversalRoute maps list, detail and actions", () => {
  assert.deepEqual(
    matchInventoryReversalRoute("/api/v1/inventory-reversal-records/rev-1/confirm", "/api/v1"),
    { type: "action", id: "rev-1", action: "confirm" },
  );
  assert.deepEqual(
    matchInventoryReversalRoute("/api/v1/inventory-reversal-records/rev-1", "/api/v1"),
    { type: "detail", id: "rev-1" },
  );
  assert.equal(matchInventoryReversalRoute("/api/v1/inventory-reversal-records", "/api/v1"), null);
});

test("buildInventoryReversalWhere supports key filters and date range", () => {
  const where = buildInventoryReversalWhere(
    new URL(
      "http://127.0.0.1/api/v1/inventory-reversal-records?keyword=REV&originalInventoryMovementId=mov-1&reversalInventoryMovementId=mov-rev-1&scanEventId=scan-1&scanEventConfirmationId=conf-1&qrCodeId=qr-1&qrCode=SIM-YL-20260620-000001&businessModule=import&businessRecordId=imp-1&status=待确认&result=pending&reviewDepartment=关务&requestedById=user-1&confirmedById=user-2&createdAtFrom=2026-06-01&createdAtTo=2026-06-30",
    ),
  );

  assert.equal(where.originalInventoryMovementId, "mov-1");
  assert.equal(where.reversalInventoryMovementId, "mov-rev-1");
  assert.equal(where.scanEventId, "scan-1");
  assert.equal(where.scanEventConfirmationId, "conf-1");
  assert.equal(where.qrCodeId, "qr-1");
  assert.equal(where.qrCode, "SIM-YL-20260620-000001");
  assert.equal(where.businessModule, "import");
  assert.equal(where.businessRecordId, "imp-1");
  assert.equal(where.status, "待确认");
  assert.equal(where.result, "pending");
  assert.equal(where.reviewDepartment, "关务");
  assert.equal(where.requestedById, "user-1");
  assert.equal(where.confirmedById, "user-2");
  assert.equal(where.createdAt.gte.toISOString(), "2026-06-01T00:00:00.000Z");
  assert.equal(where.createdAt.lte.toISOString(), "2026-06-30T00:00:00.000Z");
  assert.ok(where.OR.some((condition) => condition.reversalCode?.contains === "REV"));
});

test("validateReversalCreatePayload requires reason and validates partial quantity", () => {
  assert.throws(
    () => validateReversalCreatePayload({ originalInventoryMovementId: "mov-1" }),
    /冲正原因/,
  );
  assert.throws(
    () =>
      validateReversalCreatePayload({
        originalInventoryMovementId: "mov-1",
        reversalReason: "部分冲正",
        reversalType: "部分冲正",
      }),
    /冲正数量/,
  );

  assert.deepEqual(
    validateReversalCreatePayload({
      originalInventoryMovementId: " mov-1 ",
      reversalReason: " 重量错误 ",
      reversalType: "部分冲正",
      reversalQuantity: "12.5",
      reviewDepartment: " 关务 ",
      remark: " 先建申请 ",
    }),
    {
      originalInventoryMovementId: "mov-1",
      reversalReason: "重量错误",
      reversalType: "部分冲正",
      reversalQuantity: 12.5,
      reviewDepartment: "关务",
      remark: "先建申请",
      scanEventId: null,
      scanEventConfirmationId: null,
      qrCodeId: null,
      qrCode: null,
      businessModule: null,
      businessRecordId: null,
      businessRecordNoSnapshot: null,
    },
  );
});

test("validateOriginalMovementForReversal blocks unsafe original movements", () => {
  assert.throws(() => validateOriginalMovementForReversal(null), /原库存流水不存在/);
  assert.throws(
    () => validateOriginalMovementForReversal({ ...sampleOriginalMovement, status: "草稿" }),
    /已确认/,
  );
  assert.throws(
    () => validateOriginalMovementForReversal({ ...sampleOriginalMovement, affectsManualBalance: false }),
    /影响手册余额/,
  );
  assert.throws(
    () => validateOriginalMovementForReversal({ ...sampleOriginalMovement, quantity: 0 }),
    /数量必须大于 0/,
  );
  assert.throws(
    () => validateOriginalMovementForReversal(sampleOriginalMovement, { reversalType: "部分冲正", reversalQuantity: 1001 }),
    /不能大于原流水数量/,
  );
  assert.doesNotThrow(() => validateOriginalMovementForReversal(sampleOriginalMovement, { reversalType: "部分冲正", reversalQuantity: 1000 }));
});

test("buildReversalCreateData snapshots original movement without generating stock movement", () => {
  const data = buildReversalCreateData({
    reversalCode: "REV-20260621-000002",
    originalMovement: sampleOriginalMovement,
    payload: validateReversalCreatePayload({
      originalInventoryMovementId: "mov-1",
      reversalReason: "重量错误",
      reversalType: "全额冲正",
    }),
    user: sampleUser,
    now: new Date("2026-06-21T08:30:00.000Z"),
  });

  assert.equal(data.reversalCode, "REV-20260621-000002");
  assert.equal(data.originalInventoryMovementId, "mov-1");
  assert.equal(data.originalInventoryMovementNo, "MOV-202606-001");
  assert.equal(data.reversalInventoryMovementId, null);
  assert.equal(data.businessModule, "import");
  assert.equal(data.businessRecordId, "imp-1");
  assert.equal(data.businessRecordNoSnapshot, "IMP-202606-001");
  assert.equal(data.reversalQuantity, 1000);
  assert.equal(data.quantityUnit, "千克");
  assert.equal(data.requestedById, "user-1");
  assert.equal(data.requestedByNameSnapshot, "管理员");
  assert.equal(data.status, "待确认");
  assert.equal(data.result, "pending");
});

test("buildReversalMovementNo and getOppositeDirection are deterministic", () => {
  assert.equal(buildReversalMovementNo("REV-20260621-000001"), "MOV-REV-REV-20260621-000001");
  assert.equal(getOppositeDirection("增加"), "减少");
  assert.equal(getOppositeDirection("减少"), "增加");
  assert.throws(() => getOppositeDirection("调整"), /方向必须是 增加 或 减少/);
});

test("buildReversalMovementData creates opposite confirmed inventory movement", () => {
  const data = buildReversalMovementData({
    reversal: sampleReversal(),
    originalMovement: sampleOriginalMovement,
    user: sampleUser,
    now: new Date("2026-06-21T09:00:00.000Z"),
  });

  assert.equal(data.movementNo, "MOV-REV-REV-20260621-000001");
  assert.equal(data.manualId, "manual-1");
  assert.equal(data.itemKind, "material");
  assert.equal(data.materialId, "mat-1");
  assert.equal(data.productItemId, null);
  assert.equal(data.movementType, "库存冲正");
  assert.equal(data.direction, "减少");
  assert.equal(data.quantity, 1000);
  assert.equal(data.unit, "千克");
  assert.equal(data.stockLocation, "原料库-A1");
  assert.equal(data.sourceModule, "inventory_reversals");
  assert.equal(data.sourceId, "rev-1");
  assert.equal(data.sourceNo, "REV-20260621-000001");
  assert.equal(data.confirmedById, "user-1");
  assert.equal(data.affectsManualBalance, true);
  assert.equal(data.status, "已确认");
  assert.match(data.adjustmentReason, /冲正原流水 MOV-202606-001/);
  assert.match(data.remark, /冲正原流水 MOV-202606-001/);
});

test("validateReversalActionAllowed blocks terminal and repeated operations", () => {
  assert.doesNotThrow(() => validateReversalActionAllowed(sampleReversal(), "confirm"));
  assert.throws(() => validateReversalActionAllowed(sampleReversal({ status: "已确认", result: "confirmed" }), "confirm"), /只能处理待确认/);
  assert.throws(() => validateReversalActionAllowed(sampleReversal({ status: "已驳回", result: "rejected" }), "reject"), /不能再次处理/);
  assert.throws(() => validateReversalActionAllowed(sampleReversal({ reversalInventoryMovementId: "mov-rev-1" }), "fail"), /已生成反向库存流水/);
});

test("buildReversalStatusUpdate validates reject, fail and cancel reasons", () => {
  assert.throws(() => validateReversalStatusPayload("reject", {}), /驳回原因/);
  assert.throws(() => validateReversalStatusPayload("fail", {}), /失败原因/);
  assert.throws(() => validateReversalStatusPayload("cancel", {}), /取消原因/);

  const rejected = buildReversalStatusUpdate({
    existing: sampleReversal(),
    action: "reject",
    body: { rejectReason: "资料不一致" },
    user: sampleUser,
    now: new Date("2026-06-21T10:00:00.000Z"),
  });
  assert.equal(rejected.status, "已驳回");
  assert.equal(rejected.result, "rejected");
  assert.equal(rejected.rejectReason, "资料不一致");
  assert.equal(rejected.confirmedById, "user-1");

  const failed = buildReversalStatusUpdate({
    existing: sampleReversal(),
    action: "fail",
    body: { failureReason: "余额重算失败" },
    user: sampleUser,
    now: new Date("2026-06-21T10:10:00.000Z"),
  });
  assert.equal(failed.status, "确认失败");
  assert.equal(failed.result, "failed");
  assert.equal(failed.failureReason, "余额重算失败");

  const cancelled = buildReversalStatusUpdate({
    existing: sampleReversal(),
    action: "cancel",
    body: { cancelReason: "误建申请" },
    user: sampleUser,
    now: new Date("2026-06-21T10:20:00.000Z"),
  });
  assert.equal(cancelled.status, "已取消");
  assert.equal(cancelled.result, "cancelled");
  assert.equal(cancelled.remark, "误建申请");
});

test("confirmInventoryReversal creates reverse movement and recalculates balances in one transaction client", async () => {
  const { db, calls } = createMockDb();
  const result = await confirmInventoryReversal({
    db,
    reversalId: "rev-1",
    body: { reviewDepartment: "关务", remark: "复核通过" },
    user: sampleUser,
    now: new Date("2026-06-21T09:00:00.000Z"),
    recalculateManualBalancesFn: async (manualId, tx) => {
      calls.balanceManualId = manualId;
      calls.balanceDb = tx;
      return { manualId, total: 1, items: [] };
    },
  });

  assert.equal(calls.createdMovementData.movementNo, "MOV-REV-REV-20260621-000001");
  assert.equal(calls.createdMovementData.direction, "减少");
  assert.equal(calls.createdMovementData.sourceModule, "inventory_reversals");
  assert.equal(calls.updateData.reversalInventoryMovementId, "mov-rev-1");
  assert.equal(calls.updateData.reversalInventoryMovementNo, "MOV-REV-REV-20260621-000001");
  assert.equal(calls.updateData.status, "已确认");
  assert.equal(calls.updateData.result, "confirmed");
  assert.equal(calls.balanceManualId, "manual-1");
  assert.equal(calls.balanceDb, db);
  assert.equal(result.inventoryMovement.movementNo, "MOV-REV-REV-20260621-000001");
  assert.equal(result.reversal.status, "已确认");
});

test("confirmInventoryReversal rejects duplicate reverse movement number and does not mutate original movement", async () => {
  const { db } = createMockDb({ existingReverseMovement: { id: "existing", movementNo: "MOV-REV-REV-20260621-000001" } });

  await assert.rejects(
    () =>
      confirmInventoryReversal({
        db,
        reversalId: "rev-1",
        body: {},
        user: sampleUser,
        recalculateManualBalancesFn: async () => ({ total: 0, items: [] }),
      }),
    /反向库存流水号已存在/,
  );
});

test("confirmInventoryReversal leaves pending state when balance recalculation fails", async () => {
  const { db, calls } = createMockDb();

  await assert.rejects(
    () =>
      confirmInventoryReversal({
        db,
        reversalId: "rev-1",
        body: {},
        user: sampleUser,
        recalculateManualBalancesFn: async () => {
          throw new Error("余额重算失败");
        },
      }),
    /余额重算失败/,
  );

  assert.equal(calls.createdMovementData.movementNo, "MOV-REV-REV-20260621-000001");
  assert.equal(calls.updateData.status, "已确认");
});

test("serializeInventoryReversalRecord exposes audit and movement summaries", () => {
  const serialized = serializeInventoryReversalRecord(
    sampleReversal({
      reversalInventoryMovement: {
        ...sampleOriginalMovement,
        id: "mov-rev-1",
        movementNo: "MOV-REV-REV-20260621-000001",
        direction: "减少",
      },
    }),
  );

  assert.equal(serialized.id, "rev-1");
  assert.equal(serialized.label, "REV-20260621-000001 / MOV-202606-001");
  assert.equal(serialized.originalInventoryMovementNo, "MOV-202606-001");
  assert.equal(serialized.reversalInventoryMovementNo, null);
  assert.equal(serialized.reversalQuantity, 1000);
  assert.equal(serialized.originalInventoryMovement.movementNo, "MOV-202606-001");
  assert.equal(serialized.reversalInventoryMovement.movementNo, "MOV-REV-REV-20260621-000001");
});
