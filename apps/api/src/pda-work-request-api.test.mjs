import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildPdaWorkRequestCode,
  buildPdaWorkRequestCreateData,
  buildPdaWorkRequestDuplicateOpenWhere,
  buildPdaWorkRequestSqlWhere,
  buildPdaWorkRequestSupplementUpdate,
  buildPdaWorkRequestReviewUpdate,
  buildPdaWorkRequestVoidUpdate,
  buildPdaWorkRequestExecutionFailureUpdate,
  buildPdaWorkRequestExecutionLinkPayload,
  buildPdaWorkRequestExecutionSuccessUpdate,
  buildPdaWorkRequestValidationFailureUpdate,
  isPdaWorkRequestValidationFailureError,
  matchPdaWorkRequestRoute,
  serializePdaWorkRequest,
  validatePdaWorkRequestCreatePayload,
  validatePdaWorkRequestExecutionAllowed,
} = require("./pda-work-request-api.js");

const sampleUser = {
  id: "user-1",
  name: "管理员",
  email: "editor@example.test",
  department: "关务",
};

const sampleScanEvent = {
  id: "scan-1",
  eventCode: "SCAN-20260627-000001",
  qrCodeId: "qr-1",
  qrCode: "SIM-CP-20260620-000001",
  materialId: null,
  productItemId: "product-1",
  manualId: "manual-1",
  importBatchId: null,
  outsourcingOrderId: null,
  productionRecordId: null,
  exportBatchId: "export-1",
};

test("matchPdaWorkRequestRoute maps list, detail and controlled actions", () => {
  assert.deepEqual(
    matchPdaWorkRequestRoute("/api/v1/pda-work-requests", "/api/v1"),
    { type: "collection" },
  );
  assert.deepEqual(
    matchPdaWorkRequestRoute("/api/v1/pda-work-requests/req-1", "/api/v1"),
    { type: "detail", id: "req-1" },
  );
  assert.deepEqual(
    matchPdaWorkRequestRoute("/api/v1/pda-work-requests/req-1/supplement", "/api/v1"),
    { type: "action", id: "req-1", action: "supplement" },
  );
  assert.deepEqual(
    matchPdaWorkRequestRoute("/api/v1/pda-work-requests/req-1/require-supplement", "/api/v1"),
    { type: "action", id: "req-1", action: "require-supplement" },
  );
  assert.deepEqual(
    matchPdaWorkRequestRoute("/api/v1/pda-work-requests/req-1/reject", "/api/v1"),
    { type: "action", id: "req-1", action: "reject" },
  );
  assert.deepEqual(
    matchPdaWorkRequestRoute("/api/v1/pda-work-requests/req-1/void", "/api/v1"),
    { type: "action", id: "req-1", action: "void" },
  );
  assert.deepEqual(
    matchPdaWorkRequestRoute("/api/v1/pda-work-requests/req-1/approve-and-execute", "/api/v1"),
    { type: "action", id: "req-1", action: "approve-and-execute" },
  );
  assert.equal(matchPdaWorkRequestRoute("/api/v1/pda-work-requests/req-1/approve", "/api/v1"), null);
  assert.equal(matchPdaWorkRequestRoute("/api/v1/pda-work-requests/req-1/execute", "/api/v1"), null);
});

test("buildPdaWorkRequestCode formats daily request numbers", () => {
  assert.equal(buildPdaWorkRequestCode("2026-06-28", 1), "PDAREQ-20260628-000001");
  assert.equal(buildPdaWorkRequestCode(new Date("2026-06-28T08:00:00.000Z"), 18), "PDAREQ-20260628-000018");
  assert.throws(() => buildPdaWorkRequestCode("not-date", 1), /申请日期/);
  assert.throws(() => buildPdaWorkRequestCode("2026-06-28", 0), /流水号/);
});

test("validatePdaWorkRequestCreatePayload accepts stock-impacting work and strips forbidden fields", () => {
  const payload = validatePdaWorkRequestCreatePayload({
    workType: " export_outbound ",
    scanEventId: " scan-1 ",
    rawScanContent: " SIM-CP-20260620-000001 ",
    internalQrCodeId: " qr-1 ",
    internalQrCode: " SIM-CP-20260620-000001 ",
    matchedKeyword: " SIM-CP-20260620-000001 ",
    parseSummary: " type=plain ",
    quantity: "12.5",
    unit: " kg ",
    warehouseLocation: " 成品仓 A-01 ",
    submittedDeviceCode: " PDA-001 ",
    submittedDeviceName: " 优博讯 i630C ",
    status: "approved",
    reviewedByName: "should-ignore",
    inventoryMovementId: "movement-should-ignore",
    executedAt: "2026-06-28T08:00:00.000Z",
  });

  assert.equal(payload.workType, "export_outbound");
  assert.equal(payload.status, undefined);
  assert.equal(payload.priority, "normal");
  assert.equal(payload.scanEventId, "scan-1");
  assert.equal(payload.rawScanContent, "SIM-CP-20260620-000001");
  assert.equal(payload.quantity, "12.5");
  assert.equal(payload.unit, "kg");
  assert.equal(payload.submittedDeviceName, "优博讯 i630C");
  assert.equal(Object.hasOwn(payload, "reviewedByName"), false);
  assert.equal(Object.hasOwn(payload, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(payload, "executedAt"), false);
});

test("validatePdaWorkRequestCreatePayload rejects query and missing scan evidence", () => {
  assert.throws(
    () => validatePdaWorkRequestCreatePayload({ workType: "query", rawScanContent: "SIM-CP-20260620-000001" }),
    /查询动作不创建作业申请/,
  );
  assert.throws(
    () => validatePdaWorkRequestCreatePayload({ workType: "inbound" }),
    /扫码流水或原始扫码内容/,
  );
  assert.throws(
    () => validatePdaWorkRequestCreatePayload({ workType: "freeze", rawScanContent: "SIM-YL-20260620-000001" }),
    /作业类型必须是/,
  );
});

test("buildPdaWorkRequestCreateData creates submitted audit data without inventory effects", () => {
  const payload = validatePdaWorkRequestCreatePayload({
    workType: "export_outbound",
    scanEventId: "scan-1",
    rawScanContent: "P,LB009,CA000000001061,YL-M904B-260605-1D02",
    internalQrCode: "SIM-CP-20260620-000001",
    matchedKeyword: "SIM-CP-20260620-000001",
    quantity: "3",
    unit: "箱",
    siteRemark: "现场申请出口出库",
  });
  const data = buildPdaWorkRequestCreateData({
    requestCode: "PDAREQ-20260628-000001",
    payload,
    user: sampleUser,
    scanEvent: sampleScanEvent,
    now: new Date("2026-06-28T09:00:00.000Z"),
  });

  assert.equal(data.requestCode, "PDAREQ-20260628-000001");
  assert.equal(data.workType, "export_outbound");
  assert.equal(data.status, "submitted");
  assert.equal(data.priority, "normal");
  assert.equal(data.scanEventId, "scan-1");
  assert.equal(data.internalQrCodeId, "qr-1");
  assert.equal(data.internalQrCode, "SIM-CP-20260620-000001");
  assert.equal(data.productItemId, "product-1");
  assert.equal(data.exportBatchId, "export-1");
  assert.equal(data.submittedByUserId, "user-1");
  assert.equal(data.submittedByEmail, "editor@example.test");
  assert.equal(data.submittedAt.toISOString(), "2026-06-28T09:00:00.000Z");
  assert.equal(Object.hasOwn(data, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(data, "reviewedAt"), false);
  assert.equal(Object.hasOwn(data, "executedAt"), false);
});

test("duplicate open work request filter matches the same scan event, scene and QR only for active requests", () => {
  const payload = validatePdaWorkRequestCreatePayload({
    workType: "inbound",
    scanEventId: "scan-1",
    rawScanContent: " SIM-YL-20260630-000123 ",
    internalQrCode: " SIM-YL-20260630-000123 ",
    quantity: "1",
    unit: "kg",
  });

  const where = buildPdaWorkRequestDuplicateOpenWhere(payload);

  assert.deepEqual(where.status, { in: ["draft", "submitted", "supplement_required"] });
  assert.equal(where.scanEventId, "scan-1");
  assert.equal(where.workType, "inbound");
  assert.deepEqual(where.OR, [
    { internalQrCode: "SIM-YL-20260630-000123" },
    { rawScanContent: "SIM-YL-20260630-000123" },
  ]);
});

test("duplicate open work request filter falls back to raw scan content when ledger QR is missing", () => {
  const payload = validatePdaWorkRequestCreatePayload({
    workType: "outsource_issue",
    scanEventId: "scan-2",
    rawScanContent: "RAW-ONLY-001",
    quantity: "1",
    unit: "kg",
  });

  const where = buildPdaWorkRequestDuplicateOpenWhere(payload);

  assert.equal(where.scanEventId, "scan-2");
  assert.equal(where.workType, "outsource_issue");
  assert.deepEqual(where.OR, [{ rawScanContent: "RAW-ONLY-001" }]);
});

test("buildPdaWorkRequestSqlWhere supports audit filters and submitted-first ordering", () => {
  const where = buildPdaWorkRequestSqlWhere(
    new URL(
      "http://127.0.0.1/api/v1/pda-work-requests?status=submitted&workType=inbound&submittedByName=仓库&submittedByEmail=warehouse@example.com&internalQrCode=SIM-YL-20260620-000001&requestCode=PDAREQ-20260628-000001&priority=high&executionStatus=failed&manualId=manual-1&importBatchId=imp-1&outsourcingOrderId=out-1&productionRecordId=prod-1&exportBatchId=exp-1",
    ),
  );

  assert.match(where.sql, /r\."status" = \?/);
  assert.match(where.sql, /r\."workType" = \?/);
  assert.match(where.sql, /r\."submittedByName" LIKE \?/);
  assert.match(where.sql, /r\."submittedByEmail" LIKE \?/);
  assert.match(where.sql, /r\."internalQrCode" LIKE \?/);
  assert.match(where.orderSql, /CASE WHEN r\."status" = 'submitted' THEN 0/);
  assert.ok(where.params.includes("submitted"));
  assert.ok(where.params.includes("inbound"));
  assert.ok(where.params.includes("%仓库%"));
  assert.ok(where.params.includes("%warehouse@example.com%"));
  assert.ok(where.params.includes("%SIM-YL-20260620-000001%"));
});

test("supplement updates allowed fields and moves supplement_required back to submitted", () => {
  const update = buildPdaWorkRequestSupplementUpdate(
    { id: "req-1", status: "supplement_required" },
    {
      siteRemark: "已补充现场说明",
      photoEvidenceJson: "[{\"path\":\"demo://photo.jpg\"}]",
      description: "补充说明",
      quantity: "5",
      warehouseLocation: "原料仓 B-01",
      inventoryMovementId: "should-ignore",
      executionStatus: "executed",
    },
  );

  assert.equal(update.status, "submitted");
  assert.equal(update.siteRemark, "已补充现场说明");
  assert.equal(update.quantity, "5");
  assert.equal(update.warehouseLocation, "原料仓 B-01");
  assert.equal(Object.hasOwn(update, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(update, "executionStatus"), false);
});

test("review actions require valid states and never include inventory side effects", () => {
  const reviewer = sampleUser;
  assert.throws(
    () => buildPdaWorkRequestReviewUpdate({ existing: { id: "req-1", status: "submitted" }, action: "require-supplement", body: {}, user: reviewer }),
    /请填写补充要求/,
  );
  assert.throws(
    () => buildPdaWorkRequestReviewUpdate({ existing: { id: "req-1", status: "submitted" }, action: "reject", body: {}, user: reviewer }),
    /请填写驳回原因/,
  );

  const requireSupplement = buildPdaWorkRequestReviewUpdate({
    existing: { id: "req-1", status: "submitted" },
    action: "require-supplement",
    body: { supplementRequest: "请补充库位照片", reviewComment: "待补充" },
    user: reviewer,
    now: new Date("2026-06-28T10:00:00.000Z"),
  });
  assert.equal(requireSupplement.status, "supplement_required");
  assert.equal(requireSupplement.reviewedByUserId, "user-1");
  assert.equal(requireSupplement.reviewedByName, "管理员");
  assert.equal(requireSupplement.reviewedAt.toISOString(), "2026-06-28T10:00:00.000Z");
  assert.equal(requireSupplement.supplementRequest, "请补充库位照片");
  assert.equal(Object.hasOwn(requireSupplement, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(requireSupplement, "manualBalanceItem"), false);
  assert.equal(Object.hasOwn(requireSupplement, "internalQrCodeStatus"), false);

  const rejected = buildPdaWorkRequestReviewUpdate({
    existing: { id: "req-1", status: "supplement_required" },
    action: "reject",
    body: { rejectReason: "二维码不匹配", reviewComment: "驳回" },
    user: reviewer,
    now: new Date("2026-06-28T10:10:00.000Z"),
  });
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.rejectReason, "二维码不匹配");
  assert.equal(Object.hasOwn(rejected, "executionStatus"), false);
  assert.equal(Object.hasOwn(rejected, "inventoryMovementId"), false);

  const validationFailedCanStillRequireSupplement = buildPdaWorkRequestReviewUpdate({
    existing: { id: "req-2", status: "submitted", executionStatus: "validation_failed" },
    action: "require-supplement",
    body: { supplementRequest: "请补齐扫码流水或业务关联", reviewComment: "执行前校验未通过后退回补充" },
    user: reviewer,
    now: new Date("2026-06-28T10:20:00.000Z"),
  });
  assert.equal(validationFailedCanStillRequireSupplement.status, "supplement_required");
  assert.equal(validationFailedCanStillRequireSupplement.supplementRequest, "请补齐扫码流水或业务关联");

  const validationFailedCanStillReject = buildPdaWorkRequestReviewUpdate({
    existing: { id: "req-3", status: "submitted", executionStatus: "validation_failed" },
    action: "reject",
    body: { rejectReason: "测试数据无法补齐", reviewComment: "执行前校验未通过后驳回" },
    user: reviewer,
    now: new Date("2026-06-28T10:30:00.000Z"),
  });
  assert.equal(validationFailedCanStillReject.status, "rejected");
  assert.equal(validationFailedCanStillReject.rejectReason, "测试数据无法补齐");

  assert.throws(
    () => buildPdaWorkRequestReviewUpdate({ existing: { id: "req-1", status: "executed" }, action: "reject", body: { rejectReason: "原因" }, user: reviewer }),
    /已进入终态/,
  );
  for (const status of ["rejected", "voided", "executed", "failed"]) {
    assert.throws(
      () =>
        buildPdaWorkRequestReviewUpdate({
          existing: { id: "req-terminal", status },
          action: "require-supplement",
          body: { supplementRequest: "补充" },
          user: reviewer,
        }),
      /已进入终态/,
    );
  }
});

test("void update only closes editable requests and does not restore terminal records", () => {
  assert.throws(
    () => buildPdaWorkRequestVoidUpdate({ id: "req-0", status: "submitted" }, {}),
    /请填写作废原因/,
  );

  const update = buildPdaWorkRequestVoidUpdate(
    { id: "req-1", status: "submitted" },
    { voidReason: "现场误提交", inventoryMovementId: "should-ignore" },
    new Date("2026-06-28T11:00:00.000Z"),
  );

  assert.equal(update.status, "voided");
  assert.equal(update.voidReason, "现场误提交");
  assert.equal(update.voidedAt.toISOString(), "2026-06-28T11:00:00.000Z");
  assert.equal(Object.hasOwn(update, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(update, "executionStatus"), false);

  const validationFailedCanStillVoid = buildPdaWorkRequestVoidUpdate(
    { id: "req-1", status: "submitted", executionStatus: "validation_failed" },
    { voidReason: "执行前条件不满足，作废" },
    new Date("2026-06-28T11:10:00.000Z"),
  );
  assert.equal(validationFailedCanStillVoid.status, "voided");
  assert.equal(validationFailedCanStillVoid.voidReason, "执行前条件不满足，作废");

  assert.throws(
    () => buildPdaWorkRequestVoidUpdate({ id: "req-2", status: "rejected" }, { voidReason: "原因" }),
    /已进入终态/,
  );
  for (const status of ["voided", "executed", "failed"]) {
    assert.throws(
      () => buildPdaWorkRequestVoidUpdate({ id: "req-terminal", status }, { voidReason: "原因" }),
      /已进入终态/,
    );
  }
});

test("serializePdaWorkRequest returns audit fields without implying inventory execution", () => {
  const serialized = serializePdaWorkRequest({
    id: "req-1",
    requestCode: "PDAREQ-20260628-000001",
    workType: "inbound",
    status: "submitted",
    priority: "normal",
    title: "原料入库申请",
    description: "待审核",
    scanEventId: "scan-1",
    rawScanContent: "SIM-YL-20260620-000001",
    internalQrCodeId: "qr-1",
    internalQrCode: "SIM-YL-20260620-000001",
    matchedKeyword: "SIM-YL-20260620-000001",
    parseSummary: "type=plain",
    manualId: "manual-1",
    materialId: "mat-1",
    productItemId: null,
    batchNo: "BATCH-1",
    quantity: "10.5",
    unit: "kg",
    warehouseLocation: "原料仓",
    packageInfo: "托盘",
    importBatchId: "imp-1",
    outsourcingOrderId: null,
    outsourcingIssueItemId: null,
    outsourcingReturnItemId: null,
    productionRecordId: null,
    productionInputItemId: null,
    productionOutputItemId: null,
    exportBatchId: null,
    exportBatchItemId: null,
    submittedByUserId: "user-1",
    submittedByName: "管理员",
    submittedByEmail: "editor@example.test",
    submittedDeviceCode: "PDA-001",
    submittedDeviceName: "优博讯 i630C",
    submittedAt: new Date("2026-06-28T09:00:00.000Z"),
    siteLocation: "原料仓",
    siteRemark: "现场提交",
    photoEvidenceJson: "[]",
    reviewedByUserId: null,
    reviewedByName: null,
    reviewedAt: null,
    reviewComment: null,
    rejectReason: null,
    supplementRequest: null,
    executedAt: null,
    executionStatus: null,
    executionResult: null,
    inventoryMovementId: null,
    relatedInventoryMovementIdsJson: null,
    createdAt: new Date("2026-06-28T09:00:01.000Z"),
    updatedAt: new Date("2026-06-28T09:00:02.000Z"),
    voidedAt: null,
    voidReason: null,
  });

  assert.equal(serialized.value, "req-1");
  assert.equal(serialized.label, "PDAREQ-20260628-000001 / 原料入库申请");
  assert.equal(serialized.inventoryMovementId, null);
  assert.equal(serialized.boundaryNote.includes("不生成库存流水"), true);
  assert.equal(serialized.submittedAt, "2026-06-28T09:00:00.000Z");
});

test("validatePdaWorkRequestExecutionAllowed protects states, scan event and quantity", () => {
  const executable = {
    id: "req-1",
    requestCode: "PDAREQ-20260628-000001",
    status: "submitted",
    workType: "export_outbound",
    scanEventId: "scan-1",
    quantity: "1",
    unit: "件",
    inventoryMovementId: null,
    executionStatus: null,
  };

  assert.doesNotThrow(() => validatePdaWorkRequestExecutionAllowed(executable, {}));
  assert.doesNotThrow(() =>
    validatePdaWorkRequestExecutionAllowed({ ...executable, status: "supplement_required" }, { confirmedQuantity: "2", confirmedUnit: "箱" }),
  );

  for (const status of ["rejected", "voided", "executed", "failed", "approved"]) {
    assert.throws(() => validatePdaWorkRequestExecutionAllowed({ ...executable, status }, {}), /不能执行库存联动|不可重复执行/);
  }
  assert.throws(() => validatePdaWorkRequestExecutionAllowed({ ...executable, workType: "query" }, {}), /查询动作不允许/);
  assert.throws(() => validatePdaWorkRequestExecutionAllowed({ ...executable, scanEventId: null }, {}), /未关联扫码流水/);
  assert.throws(() => validatePdaWorkRequestExecutionAllowed({ ...executable, quantity: null }, {}), /数量/);
  assert.throws(() => validatePdaWorkRequestExecutionAllowed({ ...executable, inventoryMovementId: "mov-1" }, {}), /不可重复执行/);
  assert.throws(() => validatePdaWorkRequestExecutionAllowed({ ...executable, executionStatus: "executed" }, {}), /不可重复执行/);
});

test("buildPdaWorkRequestExecutionLinkPayload maps work request fields to existing link services", () => {
  const request = {
    id: "req-1",
    requestCode: "PDAREQ-20260628-000001",
    status: "submitted",
    workType: "export_outbound",
    scanEventId: "scan-1",
    quantity: "1",
    unit: "件",
    warehouseLocation: "成品仓",
    exportBatchId: "export-1",
    exportBatchItemId: "export-item-1",
  };
  const payload = buildPdaWorkRequestExecutionLinkPayload({
    request,
    body: {
      reviewComment: "审核通过",
      executionRemark: "确认装车",
      confirmedWarehouseLocation: "装车区",
    },
    user: sampleUser,
  });

  assert.equal(payload.reviewDepartment, "关务");
  assert.equal(payload.stockLocation, "装车区");
  assert.equal(payload.remark.includes("PDAREQ-20260628-000001"), true);
  assert.equal(payload.remark.includes("确认装车"), true);
  assert.equal(payload.exportBatchId, "export-1");
  assert.equal(payload.exportBatchItemId, "export-item-1");
});

test("execution update helpers record success and failure without pretending success", () => {
  const request = {
    id: "req-1",
    requestCode: "PDAREQ-20260628-000001",
    status: "submitted",
    workType: "inbound",
  };
  const now = new Date("2026-06-28T12:00:00.000Z");
  const success = buildPdaWorkRequestExecutionSuccessUpdate({
    request,
    user: sampleUser,
    body: { reviewComment: "审核通过", confirmedQuantity: "1", confirmedUnit: "kg" },
    result: { inventoryMovement: { id: "mov-1", movementNo: "IM-1" } },
    now,
  });

  assert.equal(success.status, "executed");
  assert.equal(success.executionStatus, "success");
  assert.equal(success.inventoryMovementId, "mov-1");
  assert.deepEqual(JSON.parse(success.relatedInventoryMovementIdsJson), ["mov-1"]);
  assert.equal(success.reviewedByName, "管理员");
  assert.equal(success.reviewedAt.toISOString(), "2026-06-28T12:00:00.000Z");
  assert.equal(success.executedAt.toISOString(), "2026-06-28T12:00:00.000Z");

  const failure = buildPdaWorkRequestExecutionFailureUpdate({
    user: sampleUser,
    body: { reviewComment: "审核通过但执行失败" },
    error: new Error("二维码状态不允许当前动作"),
    now,
  });
  assert.equal(failure.status, "failed");
  assert.equal(failure.executionStatus, "failed");
  assert.equal(failure.executionResult.includes("二维码状态不允许当前动作"), true);
  assert.equal(Object.hasOwn(failure, "inventoryMovementId"), false);
});

test("validation failure update keeps executable requests reviewable", () => {
  const now = new Date("2026-06-29T10:00:00.000Z");
  const validationFailure = buildPdaWorkRequestValidationFailureUpdate({
    user: sampleUser,
    body: { reviewComment: "缺少扫码流水" },
    error: Object.assign(new Error("作业申请未关联扫码流水，不能执行库存联动"), {
      code: "PDA_WORK_REQUEST_SCAN_EVENT_REQUIRED",
      statusCode: 400,
    }),
    now,
  });

  assert.equal(Object.hasOwn(validationFailure, "status"), false);
  assert.equal(validationFailure.executionStatus, "validation_failed");
  assert.equal(validationFailure.executionResult.includes("未关联扫码流水"), true);
  assert.equal(validationFailure.reviewedByName, "管理员");
  assert.equal(validationFailure.reviewedAt.toISOString(), "2026-06-29T10:00:00.000Z");
  assert.equal(Object.hasOwn(validationFailure, "executedAt"), false);
  assert.equal(isPdaWorkRequestValidationFailureError({ code: "PDA_WORK_REQUEST_SCAN_EVENT_REQUIRED" }), true);
  assert.equal(isPdaWorkRequestValidationFailureError({ code: "PDA_WORK_REQUEST_ALREADY_EXECUTED" }), false);
});
