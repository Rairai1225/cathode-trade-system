import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildPdaApprovalConfirmationRemark,
  findOrConfirmScanEventConfirmationForPdaWorkRequest,
  buildConfirmationActionUpdate,
  buildScanEventConfirmationCode,
  buildScanEventConfirmationSnapshot,
  buildScanEventConfirmationSqlWhere,
  matchScanEventConfirmationRoute,
  serializeScanEventConfirmation,
  validateConfirmationActionAllowed,
  validateConfirmationActionPayload,
  validateScanEventConfirmationCreatePayload,
} = require("./scan-event-confirmation-api.js");

const sampleScanEvent = {
  id: "scan-1",
  eventCode: "SCAN-20260620-000002",
  qrCodeId: "qr-1",
  qrCode: "SIM-YL-20260620-000001",
  actionCode: "inbound",
  actionName: "入库",
  beforeStatus: "已生成",
  afterStatus: "已入库",
  importBatchId: "imp-1",
  outsourcingOrderId: null,
  productionRecordId: null,
  exportBatchId: null,
  materialId: "mat-1",
  productItemId: null,
  manualId: "manual-1",
};

const sampleUser = {
  id: "user-1",
  name: "管理员",
  department: "仓库",
};

test("buildScanEventConfirmationCode formats daily confirmation numbers", () => {
  assert.equal(buildScanEventConfirmationCode("2026-06-20", 1), "SECONF-20260620-000001");
  assert.equal(buildScanEventConfirmationCode(new Date("2026-06-20T08:00:00.000Z"), 28), "SECONF-20260620-000028");
  assert.throws(() => buildScanEventConfirmationCode("not-date", 1), /确认日期/);
  assert.throws(() => buildScanEventConfirmationCode("2026-06-20", 0), /流水号/);
});

test("matchScanEventConfirmationRoute routes inbound inventory link explicitly", () => {
  assert.deepEqual(
    matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-inbound", "/api/v1"),
    { type: "link-inbound", id: "conf-1" },
  );
  assert.deepEqual(
    matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-outsource-issue", "/api/v1"),
    { type: "link-outsource-issue", id: "conf-1" },
  );
  assert.deepEqual(
    matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-outsource-return", "/api/v1"),
    { type: "link-outsource-return", id: "conf-1" },
  );
  assert.deepEqual(
    matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-production-input", "/api/v1"),
    { type: "link-production-input", id: "conf-1" },
  );
  assert.deepEqual(
    matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-production-output", "/api/v1"),
    { type: "link-production-output", id: "conf-1" },
  );
  assert.deepEqual(
    matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-export-outbound", "/api/v1"),
    { type: "link-export-outbound", id: "conf-1" },
  );
  assert.deepEqual(
    matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/confirm", "/api/v1"),
    { type: "action", id: "conf-1", action: "confirm" },
  );
  assert.deepEqual(
    matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1", "/api/v1"),
    { type: "detail", id: "conf-1" },
  );
  assert.equal(matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-export-declared", "/api/v1"), null);
  assert.equal(matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-export-completed", "/api/v1"), null);
  assert.equal(matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-export-declaration", "/api/v1"), null);
  assert.equal(matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-export-documents", "/api/v1"), null);
  assert.equal(matchScanEventConfirmationRoute("/api/v1/scan-event-confirmations/conf-1/link-export-invoice", "/api/v1"), null);
});

test("validateScanEventConfirmationCreatePayload requires scan event and keeps pending defaults", () => {
  assert.throws(() => validateScanEventConfirmationCreatePayload({ scanEventId: "" }), /扫码事件/);

  assert.deepEqual(
    validateScanEventConfirmationCreatePayload({
      scanEventId: " scan-1 ",
      reviewDepartment: " 仓库 ",
      businessModule: " import ",
      businessRecordId: " imp-1 ",
      businessRecordNoSnapshot: " IMP-202606-001 ",
      afterQrStatus: " 已入库 ",
      remark: " 等待复核 ",
    }),
    {
      scanEventId: "scan-1",
      reviewDepartment: "仓库",
      businessModule: "import",
      businessRecordId: "imp-1",
      businessRecordNoSnapshot: "IMP-202606-001",
      afterQrStatus: "已入库",
      remark: "等待复核",
    },
  );
});

test("buildScanEventConfirmationSnapshot copies scan and business snapshots without stock effects", () => {
  const payload = validateScanEventConfirmationCreatePayload({
    scanEventId: "scan-1",
    reviewDepartment: "关务",
    remark: "只建确认记录",
  });
  const snapshot = buildScanEventConfirmationSnapshot(sampleScanEvent, payload);

  assert.equal(snapshot.scanEventId, "scan-1");
  assert.equal(snapshot.qrCodeId, "qr-1");
  assert.equal(snapshot.qrCode, "SIM-YL-20260620-000001");
  assert.equal(snapshot.actionCode, "inbound");
  assert.equal(snapshot.actionName, "入库");
  assert.equal(snapshot.confirmationStatus, "待确认");
  assert.equal(snapshot.confirmationResult, "pending");
  assert.equal(snapshot.reviewDepartment, "关务");
  assert.equal(snapshot.beforeQrStatus, "已生成");
  assert.equal(snapshot.afterQrStatus, "已入库");
  assert.equal(snapshot.businessModule, "import");
  assert.equal(snapshot.businessRecordId, "imp-1");
  assert.equal(snapshot.inventoryMovementId, null);
  assert.equal(snapshot.inventoryMovementNo, null);
});

test("buildScanEventConfirmationSqlWhere supports confirmation filters", () => {
  const where = buildScanEventConfirmationSqlWhere(
    new URL(
      "http://127.0.0.1/api/v1/scan-event-confirmations?keyword=YL&scanEventId=scan-1&qrCode=SIM-YL-20260620-000001&qrCodeId=qr-1&actionCode=inbound&confirmationStatus=待确认&confirmationResult=pending&reviewDepartment=仓库&confirmedById=user-1&businessModule=import&businessRecordId=imp-1&createdAtFrom=2026-06-01&createdAtTo=2026-06-30",
    ),
  );

  assert.match(where.sql, /c\."scanEventId" = \?/);
  assert.match(where.sql, /c\."qrCode" = \?/);
  assert.match(where.sql, /c\."actionCode" = \?/);
  assert.match(where.sql, /c\."confirmationStatus" = \?/);
  assert.match(where.sql, /c\."confirmationResult" = \?/);
  assert.match(where.sql, /c\."reviewDepartment" = \?/);
  assert.match(where.sql, /c\."createdAt" >= \?/);
  assert.match(where.sql, /c\."createdAt" <= \?/);
  assert.ok(where.params.includes("%YL%"));
  assert.ok(where.params.includes("SIM-YL-20260620-000001"));
  assert.ok(where.params.includes("pending"));
});

test("buildConfirmationActionUpdate confirms pending records and keeps inventory untouched", () => {
  const update = buildConfirmationActionUpdate({
    existing: {
      id: "conf-1",
      confirmationStatus: "待确认",
      confirmationResult: "pending",
      reviewDepartment: "仓库",
      beforeQrStatus: "已生成",
      afterQrStatus: "已入库",
    },
    action: "confirm",
    body: { remark: "复核通过" },
    user: sampleUser,
    now: new Date("2026-06-20T09:00:00.000Z"),
  });

  assert.equal(update.confirmationStatus, "已确认");
  assert.equal(update.confirmationResult, "confirmed");
  assert.equal(update.scanEventConfirmationStatus, "已确认");
  assert.equal(update.confirmedById, "user-1");
  assert.equal(update.confirmedByNameSnapshot, "管理员");
  assert.equal(update.reviewDepartment, "仓库");
  assert.equal(update.confirmedAt.toISOString(), "2026-06-20T09:00:00.000Z");
  assert.equal(update.remark, "复核通过");
  assert.equal(Object.hasOwn(update, "inventoryMovementId"), false);
});

test("findOrConfirmScanEventConfirmationForPdaWorkRequest confirms pending records from PDA approval", async () => {
  const updates = [];
  const db = {
    async $queryRawUnsafe(sql, ...params) {
      if (sql.includes('FROM "scan_event_confirmations"') && sql.includes('"scanEventId"')) {
        return [
          {
            id: "conf-1",
            scanEventId: params[0],
            confirmationStatus: "待确认",
            confirmationResult: "pending",
            reviewDepartment: "仓库",
          },
        ];
      }
      throw new Error(`unexpected query: ${sql}`);
    },
    async $executeRawUnsafe(sql, ...params) {
      updates.push({ sql, params });
    },
  };

  const id = await findOrConfirmScanEventConfirmationForPdaWorkRequest({
    db,
    scanEventId: "scan-1",
    requestCode: "PDAREQ-20260629-000006",
    reviewDepartment: "关务",
    reviewComment: "72Q-2 测试审核通过",
    user: sampleUser,
    now: new Date("2026-06-29T08:00:00.000Z"),
  });

  assert.equal(id, "conf-1");
  assert.equal(updates.length, 2);
  assert.match(updates[0].sql, /UPDATE "scan_event_confirmations"/);
  assert.equal(updates[0].params[0], "已确认");
  assert.equal(updates[0].params[1], "confirmed");
  assert.equal(updates[0].params[5], "2026-06-29T08:00:00.000Z");
  assert.equal(updates[0].params[6].includes("PDAREQ-20260629-000006"), true);
  assert.equal(updates[0].params[6].includes("72Q-2 测试审核通过"), true);
  assert.match(updates[1].sql, /UPDATE "scan_events"/);
  assert.equal(updates[1].params[0], "已确认");
});

test("findOrConfirmScanEventConfirmationForPdaWorkRequest creates confirmed records when missing", async () => {
  const writes = [];
  const db = {
    async $queryRawUnsafe(sql, ...params) {
      if (sql.includes('FROM "scan_event_confirmations"') && sql.includes('"scanEventId"')) return [];
      if (sql.includes('FROM "scan_events"')) return [{ ...sampleScanEvent, id: params[0], currentQrStatus: "已生成" }];
      if (sql.includes('MAX(CAST(substr("confirmationCode"')) return [{ maxSequenceNo: 0 }];
      throw new Error(`unexpected query: ${sql}`);
    },
    async $executeRawUnsafe(sql, ...params) {
      writes.push({ sql, params });
    },
  };

  const id = await findOrConfirmScanEventConfirmationForPdaWorkRequest({
    db,
    scanEventId: "scan-1",
    requestCode: "PDAREQ-20260629-000007",
    reviewDepartment: "关务",
    reviewComment: "创建确认",
    user: sampleUser,
    now: new Date("2026-06-29T09:00:00.000Z"),
  });

  assert.equal(typeof id, "string");
  assert.equal(writes.length, 2);
  assert.match(writes[0].sql, /INSERT INTO "scan_event_confirmations"/);
  assert.equal(writes[0].params[7], "已确认");
  assert.equal(writes[0].params[8], "confirmed");
  assert.equal(writes[0].params[10], "user-1");
  assert.equal(writes[0].params[12], "2026-06-29T09:00:00.000Z");
  assert.equal(writes[0].params[23].includes("PDAREQ-20260629-000007"), true);
  assert.match(writes[1].sql, /UPDATE "scan_events"/);
  assert.equal(writes[1].params[0], "已确认");
});

test("PDA approval confirmation bridge rejects non-confirmable records and formats source remark", async () => {
  assert.equal(
    buildPdaApprovalConfirmationRemark({
      requestCode: "PDAREQ-20260629-000008",
      reviewComment: "现场资料已复核",
    }),
    "由 PDA 作业申请 PDAREQ-20260629-000008 审核通过并执行时自动确认。现场资料已复核",
  );

  const db = {
    async $queryRawUnsafe(sql, ...params) {
      if (sql.includes('FROM "scan_event_confirmations"') && sql.includes('"scanEventId"')) {
        return [
          {
            id: "conf-1",
            scanEventId: params[0],
            confirmationStatus: "已驳回",
            confirmationResult: "rejected",
            reviewDepartment: "仓库",
          },
        ];
      }
      throw new Error(`unexpected query: ${sql}`);
    },
    async $executeRawUnsafe() {
      throw new Error("should not write");
    },
  };

  await assert.rejects(
    () =>
      findOrConfirmScanEventConfirmationForPdaWorkRequest({
        db,
        scanEventId: "scan-1",
        requestCode: "PDAREQ-20260629-000008",
        user: sampleUser,
      }),
    /扫码确认记录已驳回或不可确认/,
  );
});

test("reject, fail and cancel require reasons and map to audit statuses", () => {
  const pending = { id: "conf-1", confirmationStatus: "待确认", confirmationResult: "pending", reviewDepartment: "关务" };
  assert.throws(
    () => validateConfirmationActionPayload("reject", {}),
    /请填写驳回原因/,
  );
  assert.throws(
    () => validateConfirmationActionPayload("fail", {}),
    /请填写确认失败原因/,
  );
  assert.throws(
    () => validateConfirmationActionPayload("cancel", {}),
    /请填写取消原因/,
  );

  const rejected = buildConfirmationActionUpdate({
    existing: pending,
    action: "reject",
    body: { rejectReason: "状态不匹配" },
    user: sampleUser,
    now: new Date("2026-06-20T09:10:00.000Z"),
  });
  assert.equal(rejected.confirmationStatus, "已驳回");
  assert.equal(rejected.confirmationResult, "rejected");
  assert.equal(rejected.rejectReason, "状态不匹配");

  const failed = buildConfirmationActionUpdate({
    existing: { ...pending, confirmationStatus: "已确认", confirmationResult: "confirmed" },
    action: "fail",
    body: { failureReason: "库存联动失败" },
    user: sampleUser,
    now: new Date("2026-06-20T09:20:00.000Z"),
  });
  assert.equal(failed.confirmationStatus, "确认失败");
  assert.equal(failed.confirmationResult, "failed");
  assert.equal(failed.failureReason, "库存联动失败");

  const cancelled = buildConfirmationActionUpdate({
    existing: pending,
    action: "cancel",
    body: { cancelReason: "误建确认记录" },
    user: sampleUser,
    now: new Date("2026-06-20T09:30:00.000Z"),
  });
  assert.equal(cancelled.confirmationStatus, "已取消");
  assert.equal(cancelled.confirmationResult, "cancelled");
  assert.equal(cancelled.remark, "误建确认记录");
});

test("validateConfirmationActionAllowed blocks repeated terminal operations", () => {
  assert.doesNotThrow(() => validateConfirmationActionAllowed({ confirmationStatus: "待确认" }, "confirm"));
  assert.doesNotThrow(() => validateConfirmationActionAllowed({ confirmationStatus: "已确认" }, "fail"));
  assert.throws(() => validateConfirmationActionAllowed({ confirmationStatus: "已确认" }, "confirm"), /只能处理待确认/);
  assert.throws(() => validateConfirmationActionAllowed({ confirmationStatus: "已驳回" }, "fail"), /不能再次处理/);
  assert.throws(() => validateConfirmationActionAllowed({ confirmationStatus: "已取消" }, "cancel"), /不能再次处理/);
});

test("serializeScanEventConfirmation exposes summaries and confirmation-only boundary", () => {
  const serialized = serializeScanEventConfirmation({
    id: "conf-1",
    confirmationCode: "SECONF-20260620-000001",
    scanEventId: "scan-1",
    qrCodeId: "qr-1",
    qrCode: "SIM-YL-20260620-000001",
    actionCode: "inbound",
    actionName: "入库",
    confirmationStatus: "待确认",
    confirmationResult: "pending",
    reviewDepartment: "仓库",
    confirmedById: null,
    confirmedByNameSnapshot: null,
    confirmedAt: null,
    beforeQrStatus: "已生成",
    afterQrStatus: "已入库",
    inventoryMovementId: null,
    inventoryMovementNo: null,
    businessModule: "import",
    businessRecordId: "imp-1",
    businessRecordNoSnapshot: "IMP-202606-001",
    failureReason: null,
    rejectReason: null,
    rollbackNote: null,
    remark: "等待复核",
    createdAt: new Date("2026-06-20T08:00:00.000Z"),
    updatedAt: new Date("2026-06-20T08:10:00.000Z"),
    eventCode: "SCAN-20260620-000002",
    scanResultStatus: "pending_confirmation",
    scanConfirmationStatus: "待确认",
    linkedQrCode: "SIM-YL-20260620-000001",
    confirmedByName: null,
  });

  assert.equal(serialized.value, "conf-1");
  assert.equal(serialized.label, "SECONF-20260620-000001 / SIM-YL-20260620-000001 / 入库");
  assert.deepEqual(serialized.scanEvent, { id: "scan-1", eventCode: "SCAN-20260620-000002", resultStatus: "pending_confirmation", confirmationStatus: "待确认" });
  assert.deepEqual(serialized.qrCodeLedger, { id: "qr-1", qrCode: "SIM-YL-20260620-000001" });
  assert.equal(serialized.inventoryMovementId, null);
  assert.equal(serialized.boundaryNote.includes("不生成库存流水"), true);
  assert.equal(serialized.boundaryNote.includes("不更新二维码状态"), true);
});
