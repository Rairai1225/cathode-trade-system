import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  BUSINESS_MODULES,
  OBJECT_TYPE_CODES,
  QR_STATUS_CHANGE_RESULTS,
  QR_STATUS_CHANGE_STATUSES,
  QR_STATUS_CHANGE_TYPES,
  REVIEW_DEPARTMENTS,
  buildQrStatusChangeCreateData,
  buildQrStatusChangeStatusUpdate,
  buildQrStatusChangeWhere,
  confirmQrStatusChange,
  ensureNoPendingQrStatusChange,
  getNextQrStatusChangeCode,
  matchQrStatusChangeRoute,
  serializeQrStatusChangeRecord,
  validateQrCodeForChangeCreate,
  validateQrStatusChangeActionAllowed,
  validateQrStatusChangeCreatePayload,
  validateQrStatusChangeStatusPayload,
} = require("./qr-status-change-api.js");

const sampleUser = {
  id: "user-1",
  name: "管理员",
  department: "关务",
};

const sampleQrCode = {
  id: "qr-1",
  qrCode: "SIM-YL-20260620-000001",
  objectTypeCode: "YL",
  objectTypeName: "原料",
  objectCategory: "material",
  status: "已生成",
  currentLocation: "原料仓",
  createdAt: new Date("2026-06-20T08:00:00.000Z"),
  updatedAt: new Date("2026-06-20T08:00:00.000Z"),
};

function sampleChange(overrides = {}) {
  return {
    id: "qsc-1",
    changeCode: "QSC-20260621-000001",
    qrCodeId: "qr-1",
    qrCode: "SIM-YL-20260620-000001",
    objectTypeCode: "YL",
    fromStatus: "已生成",
    toStatus: "异常",
    changeType: "状态纠正",
    changeReason: "扫码联动后发现二维码状态需人工复核",
    relatedInventoryReversalRecordId: null,
    relatedInventoryMovementId: null,
    scanEventId: null,
    scanEventConfirmationId: null,
    businessModule: "inventory",
    businessRecordId: null,
    businessRecordNoSnapshot: null,
    reviewDepartment: "关务",
    changedById: "user-1",
    changedByNameSnapshot: "管理员",
    changedAt: new Date("2026-06-21T08:00:00.000Z"),
    status: "待确认",
    result: "pending",
    confirmedById: null,
    confirmedByNameSnapshot: null,
    confirmedAt: null,
    rejectReason: null,
    failureReason: null,
    remark: null,
    createdAt: new Date("2026-06-21T08:00:00.000Z"),
    updatedAt: new Date("2026-06-21T08:00:00.000Z"),
    qrCodeLedger: sampleQrCode,
    relatedInventoryReversalRecord: null,
    relatedInventoryMovement: null,
    scanEvent: null,
    scanEventConfirmation: null,
    changedBy: sampleUser,
    confirmedBy: null,
    ...overrides,
  };
}

function createMockDb({ change = sampleChange(), currentQrCode = sampleQrCode } = {}) {
  const calls = {
    qrUpdateData: null,
    recordUpdateData: null,
  };
  const db = {
    qrStatusChangeRecord: {
      async findFirst(query) {
        if (query.where.id === change.id) return change;
        return null;
      },
      async update(query) {
        calls.recordUpdateData = query.data;
        return {
          ...change,
          ...query.data,
          qrCodeLedger: {
            ...currentQrCode,
            status: query.data.status === "已确认" ? change.toStatus : currentQrCode.status,
          },
          confirmedBy: sampleUser,
        };
      },
    },
    internalQrCode: {
      async findUnique(query) {
        if (query.where.id === currentQrCode?.id) return currentQrCode;
        return null;
      },
      async update(query) {
        calls.qrUpdateData = query.data;
        return {
          ...currentQrCode,
          ...query.data,
        };
      },
    },
  };
  return { db, calls };
}

test("matchQrStatusChangeRoute maps detail and actions", () => {
  assert.deepEqual(
    matchQrStatusChangeRoute("/api/v1/qr-status-change-records/qsc-1/confirm", "/api/v1"),
    { type: "action", id: "qsc-1", action: "confirm" },
  );
  assert.deepEqual(
    matchQrStatusChangeRoute("/api/v1/qr-status-change-records/qsc-1", "/api/v1"),
    { type: "detail", id: "qsc-1" },
  );
  assert.equal(matchQrStatusChangeRoute("/api/v1/qr-status-change-records", "/api/v1"), null);
});

test("options constants expose statuses, results, types, departments and modules", () => {
  assert.ok(QR_STATUS_CHANGE_STATUSES.includes("待确认"));
  assert.ok(QR_STATUS_CHANGE_RESULTS.includes("confirmed"));
  assert.ok(QR_STATUS_CHANGE_TYPES.includes("冻结"));
  assert.ok(REVIEW_DEPARTMENTS.includes("关务"));
  assert.ok(OBJECT_TYPE_CODES.includes("YL"));
  assert.ok(BUSINESS_MODULES.includes("inventory"));
});

test("getNextQrStatusChangeCode increments daily sequence", async () => {
  const db = {
    qrStatusChangeRecord: {
      async findFirst(query) {
        assert.equal(query.where.changeCode.startsWith, "QSC-20260621-");
        return { changeCode: "QSC-20260621-000009" };
      },
    },
  };
  const code = await getNextQrStatusChangeCode(db, new Date("2026-06-21T09:00:00.000Z"));
  assert.equal(code, "QSC-20260621-000010");
});

test("buildQrStatusChangeWhere supports key filters and date range", () => {
  const where = buildQrStatusChangeWhere(
    new URL(
      "http://127.0.0.1/api/v1/qr-status-change-records?keyword=QSC&qrCodeId=qr-1&qrCode=SIM-YL-20260620-000001&objectTypeCode=YL&fromStatus=已生成&toStatus=异常&changeType=状态纠正&status=待确认&result=pending&relatedInventoryReversalRecordId=rev-1&relatedInventoryMovementId=mov-1&scanEventId=scan-1&scanEventConfirmationId=conf-1&businessModule=inventory&businessRecordId=biz-1&reviewDepartment=关务&changedById=user-1&confirmedById=user-2&createdAtFrom=2026-06-01&createdAtTo=2026-06-30",
    ),
  );

  assert.equal(where.qrCodeId, "qr-1");
  assert.equal(where.qrCode, "SIM-YL-20260620-000001");
  assert.equal(where.objectTypeCode, "YL");
  assert.equal(where.fromStatus, "已生成");
  assert.equal(where.toStatus, "异常");
  assert.equal(where.changeType, "状态纠正");
  assert.equal(where.status, "待确认");
  assert.equal(where.result, "pending");
  assert.equal(where.relatedInventoryReversalRecordId, "rev-1");
  assert.equal(where.relatedInventoryMovementId, "mov-1");
  assert.equal(where.scanEventId, "scan-1");
  assert.equal(where.scanEventConfirmationId, "conf-1");
  assert.equal(where.businessModule, "inventory");
  assert.equal(where.businessRecordId, "biz-1");
  assert.equal(where.reviewDepartment, "关务");
  assert.equal(where.changedById, "user-1");
  assert.equal(where.confirmedById, "user-2");
  assert.equal(where.createdAt.gte.toISOString(), "2026-06-01T00:00:00.000Z");
  assert.equal(where.createdAt.lte.toISOString(), "2026-06-30T00:00:00.000Z");
  assert.ok(where.OR.some((condition) => condition.changeCode?.contains === "QSC"));
});

test("validateQrStatusChangeCreatePayload requires QR reference, statuses and reason", () => {
  assert.throws(
    () => validateQrStatusChangeCreatePayload({ fromStatus: "已生成", toStatus: "异常", changeType: "状态纠正", changeReason: "原因" }),
    /二维码/,
  );
  assert.throws(
    () => validateQrStatusChangeCreatePayload({ qrCode: "SIM-YL-20260620-000001", fromStatus: "已生成", toStatus: "异常", changeType: "状态纠正" }),
    /变更原因/,
  );
  assert.throws(
    () => validateQrStatusChangeCreatePayload({ qrCode: "SIM-YL-20260620-000001", fromStatus: "已生成", toStatus: "已生成", changeType: "状态纠正", changeReason: "原因" }),
    /不能相同/,
  );

  assert.deepEqual(
    validateQrStatusChangeCreatePayload({
      qrCode: " SIM-YL-20260620-000001 ",
      fromStatus: " 已生成 ",
      toStatus: " 异常 ",
      changeType: " 状态纠正 ",
      changeReason: " 现场复核 ",
      reviewDepartment: " 关务 ",
      remark: " 待处理 ",
    }),
    {
      qrCodeId: null,
      qrCode: "SIM-YL-20260620-000001",
      fromStatus: "已生成",
      toStatus: "异常",
      changeType: "状态纠正",
      changeReason: "现场复核",
      relatedInventoryReversalRecordId: null,
      relatedInventoryMovementId: null,
      scanEventId: null,
      scanEventConfirmationId: null,
      businessModule: null,
      businessRecordId: null,
      businessRecordNoSnapshot: null,
      reviewDepartment: "关务",
      remark: "待处理",
    },
  );
});

test("validateQrCodeForChangeCreate blocks missing or stale QR status", () => {
  const payload = validateQrStatusChangeCreatePayload({
    qrCode: "SIM-YL-20260620-000001",
    fromStatus: "已生成",
    toStatus: "异常",
    changeType: "状态纠正",
    changeReason: "状态需复核",
  });

  assert.throws(() => validateQrCodeForChangeCreate(null, payload), /二维码不存在/);
  assert.throws(
    () => validateQrCodeForChangeCreate({ ...sampleQrCode, status: "已入库" }, payload),
    /当前状态为 已入库/,
  );
  assert.doesNotThrow(() => validateQrCodeForChangeCreate(sampleQrCode, payload));
});

test("ensureNoPendingQrStatusChange blocks concurrent pending change for same QR", async () => {
  const openDb = {
    qrStatusChangeRecord: {
      async findFirst(query) {
        assert.equal(query.where.qrCodeId, "qr-1");
        return sampleChange();
      },
    },
  };
  await assert.rejects(() => ensureNoPendingQrStatusChange(openDb, "qr-1"), /已有待确认/);

  const emptyDb = {
    qrStatusChangeRecord: {
      async findFirst() {
        return null;
      },
    },
  };
  await assert.doesNotReject(() => ensureNoPendingQrStatusChange(emptyDb, "qr-1"));
});

test("buildQrStatusChangeCreateData snapshots QR and does not change status", () => {
  const payload = validateQrStatusChangeCreatePayload({
    qrCodeId: "qr-1",
    fromStatus: "已生成",
    toStatus: "异常",
    changeType: "异常标记",
    changeReason: "扫码后发现状态需复核",
  });
  const data = buildQrStatusChangeCreateData({
    changeCode: "QSC-20260621-000002",
    qrCode: sampleQrCode,
    payload,
    user: sampleUser,
    now: new Date("2026-06-21T08:30:00.000Z"),
  });

  assert.equal(data.changeCode, "QSC-20260621-000002");
  assert.equal(data.qrCodeId, "qr-1");
  assert.equal(data.qrCode, "SIM-YL-20260620-000001");
  assert.equal(data.objectTypeCode, "YL");
  assert.equal(data.fromStatus, "已生成");
  assert.equal(data.toStatus, "异常");
  assert.equal(data.changedById, "user-1");
  assert.equal(data.status, "待确认");
  assert.equal(data.result, "pending");
});

test("validateQrStatusChangeActionAllowed blocks terminal and repeated operations", () => {
  assert.doesNotThrow(() => validateQrStatusChangeActionAllowed(sampleChange(), "confirm"));
  assert.throws(
    () => validateQrStatusChangeActionAllowed(sampleChange({ status: "已确认", result: "confirmed" }), "confirm"),
    /只能处理待确认/,
  );
  assert.throws(
    () => validateQrStatusChangeActionAllowed(sampleChange({ status: "已驳回", result: "rejected" }), "reject"),
    /不能再次处理/,
  );
});

test("buildQrStatusChangeStatusUpdate validates reject, fail and cancel reasons", () => {
  assert.throws(() => validateQrStatusChangeStatusPayload("reject", {}), /驳回原因/);
  assert.throws(() => validateQrStatusChangeStatusPayload("fail", {}), /失败原因/);
  assert.throws(() => validateQrStatusChangeStatusPayload("cancel", {}), /取消原因/);

  const rejected = buildQrStatusChangeStatusUpdate({
    existing: sampleChange(),
    action: "reject",
    body: { rejectReason: "资料不一致" },
    user: sampleUser,
    now: new Date("2026-06-21T09:00:00.000Z"),
  });
  assert.equal(rejected.status, "已驳回");
  assert.equal(rejected.result, "rejected");
  assert.equal(rejected.rejectReason, "资料不一致");
  assert.equal(rejected.confirmedById, "user-1");

  const failed = buildQrStatusChangeStatusUpdate({
    existing: sampleChange(),
    action: "fail",
    body: { failureReason: "二维码状态更新失败" },
    user: sampleUser,
    now: new Date("2026-06-21T09:10:00.000Z"),
  });
  assert.equal(failed.status, "确认失败");
  assert.equal(failed.result, "failed");
  assert.equal(failed.failureReason, "二维码状态更新失败");

  const cancelled = buildQrStatusChangeStatusUpdate({
    existing: sampleChange(),
    action: "cancel",
    body: { cancelReason: "误建申请" },
    user: sampleUser,
    now: new Date("2026-06-21T09:20:00.000Z"),
  });
  assert.equal(cancelled.status, "已取消");
  assert.equal(cancelled.result, "cancelled");
  assert.equal(cancelled.remark, "误建申请");
});

test("confirmQrStatusChange updates QR status and record in one transaction client", async () => {
  const { db, calls } = createMockDb();
  const result = await confirmQrStatusChange({
    db,
    changeId: "qsc-1",
    body: { reviewDepartment: "关务", remark: "复核通过" },
    user: sampleUser,
    now: new Date("2026-06-21T09:00:00.000Z"),
  });

  assert.deepEqual(calls.qrUpdateData, { status: "异常" });
  assert.equal(calls.recordUpdateData.status, "已确认");
  assert.equal(calls.recordUpdateData.result, "confirmed");
  assert.equal(calls.recordUpdateData.confirmedById, "user-1");
  assert.equal(calls.recordUpdateData.reviewDepartment, "关务");
  assert.equal(result.qrCode.status, "异常");
  assert.equal(result.change.status, "已确认");
});

test("confirmQrStatusChange rejects stale current QR status and leaves record pending", async () => {
  const { db, calls } = createMockDb({ currentQrCode: { ...sampleQrCode, status: "已入库" } });

  await assert.rejects(
    () =>
      confirmQrStatusChange({
        db,
        changeId: "qsc-1",
        body: {},
        user: sampleUser,
      }),
    /当前状态为 已入库/,
  );

  assert.equal(calls.qrUpdateData, null);
  assert.equal(calls.recordUpdateData, null);
});

test("serializeQrStatusChangeRecord exposes audit and QR summaries", () => {
  const serialized = serializeQrStatusChangeRecord(sampleChange());

  assert.equal(serialized.id, "qsc-1");
  assert.equal(serialized.label, "QSC-20260621-000001 / SIM-YL-20260620-000001");
  assert.equal(serialized.qrCode, "SIM-YL-20260620-000001");
  assert.equal(serialized.fromStatus, "已生成");
  assert.equal(serialized.toStatus, "异常");
  assert.equal(serialized.qrCodeLedger.status, "已生成");
  assert.equal(serialized.changedBy.name, "管理员");
});
