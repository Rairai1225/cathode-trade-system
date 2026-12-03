import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_CODE,
  LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_VERSION,
  buildLabelPrintBusinessLogPayload,
  buildLabelPrintRecordInsertData,
  buildLabelPrintRecordNo,
  buildLabelPrintRecordReprintData,
  buildLabelPrintRecordSqlWhere,
  buildLabelPrintRecordStateUpdate,
  buildLabelPrintRecordVoidUpdate,
  buildEffectiveLabelPrintRecordPayload,
  ensureLabelPrintClientRequestMatches,
  ensureLabelPrintPrepareLedgerAllowed,
  ensureLabelPrintReprintClientRequestMatches,
  ensureLabelPrintRequestMatchesLedger,
  matchLabelPrintRecordRoute,
  serializeLabelPrintRecord,
  validateLabelPrintPreparePayload,
  validateLabelPrintReprintPayload,
  validateLabelPrintVoidPayload,
} = require("./label-print-record-api.js");

const sampleMaterialLedger = {
  id: "qr-yl-1",
  qrCode: "SIM-YL-20260620-000001",
  objectTypeCode: "YL",
  objectTypeName: "原料",
  status: "已生成",
  printStatus: "未打印",
  printCount: 0,
  lastPrintedAt: null,
  materialCode: "DEMO-RAW-01",
  materialName: "演示前驱原料甲",
  productItemCode: null,
  productItemName: null,
  importBatchNo: "IMP-202606-001",
  exportBatchNo: null,
  itemNameSnapshot: "演示前驱原料甲",
  batchNoSnapshot: "IMP-202606-001",
  manualNo: "E123456789",
  manualNoSnapshot: null,
  currentLocation: "原料仓",
  netWeight: "1000",
  weightUnit: "kg",
};

const sampleProductLedger = {
  ...sampleMaterialLedger,
  id: "qr-cp-1",
  qrCode: "SIM-CP-20260620-000001",
  objectTypeCode: "CP",
  objectTypeName: "成品",
  materialCode: null,
  materialName: null,
  productItemCode: "CP-NCM-D01",
  productItemName: "NCM-D01 三元正极材料",
  itemNameSnapshot: "NCM-D01 三元正极材料",
};

const sampleSuccessPrintRecord = {
  id: "lpr-1",
  recordNo: "LPR-20260707-000001",
  internalQrCodeId: "qr-yl-1",
  qrCode: "SIM-YL-20260620-000001",
  objectTypeCode: "YL",
  objectTypeName: "原料",
  objectCode: "DEMO-RAW-01",
  itemNameSnapshot: "演示前驱原料甲",
  batchNoSnapshot: "IMP-202606-001",
  manualNoSnapshot: "E123456789",
  locationSnapshot: "原料仓",
  netWeightSnapshot: "1000",
  unitSnapshot: "kg",
  templateCode: LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_CODE,
  templateVersion: LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_VERSION,
  printMode: "PDA",
  printerType: "K319",
  printerDeviceName: "K319-A",
  printerMacAddress: "AA:BB",
  printCopyNo: 1,
  printResult: "success",
  failureReason: null,
  printedById: "user-1",
  printedAt: new Date("2026-07-07T11:01:00.000Z"),
  clientRequestId: "req-original",
  deviceSessionId: "session-1",
  isReprint: 0,
  reprintReasonCode: null,
  reprintReasonText: null,
  reprintOfRecordId: null,
  reprintApprovedById: null,
  reprintApprovedAt: null,
  voidStatus: "none",
  voidReasonCode: null,
  voidReasonText: null,
  voidedById: null,
  voidedAt: null,
  voidApprovedById: null,
  voidApprovedAt: null,
  createdAt: new Date("2026-07-07T11:00:00.000Z"),
  createdById: "user-1",
  updatedAt: new Date("2026-07-07T11:01:00.000Z"),
  updatedById: "user-1",
  auditTraceId: null,
  remark: "首次打印",
};

test("matchLabelPrintRecordRoute maps collection, detail and state actions", () => {
  assert.deepEqual(matchLabelPrintRecordRoute("/api/v1/label-print-records", "/api/v1"), { type: "collection" });
  assert.deepEqual(matchLabelPrintRecordRoute("/api/v1/label-print-records/prepare", "/api/v1"), { type: "prepare" });
  assert.deepEqual(
    matchLabelPrintRecordRoute("/api/v1/label-print-records/effective/SIM-YL-20260620-000001", "/api/v1"),
    { type: "effective", qrCode: "SIM-YL-20260620-000001" },
  );
  assert.deepEqual(matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1", "/api/v1"), { type: "detail", id: "lpr-1" });
  assert.deepEqual(
    matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1/mark-printing", "/api/v1"),
    { type: "action", id: "lpr-1", action: "mark-printing" },
  );
  assert.deepEqual(
    matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1/complete", "/api/v1"),
    { type: "action", id: "lpr-1", action: "complete" },
  );
  assert.deepEqual(
    matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1/fail", "/api/v1"),
    { type: "action", id: "lpr-1", action: "fail" },
  );
  assert.deepEqual(
    matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1/cancel", "/api/v1"),
    { type: "action", id: "lpr-1", action: "cancel" },
  );
  assert.deepEqual(
    matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1/reprint", "/api/v1"),
    { type: "action", id: "lpr-1", action: "reprint" },
  );
  assert.deepEqual(
    matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1/void", "/api/v1"),
    { type: "action", id: "lpr-1", action: "void" },
  );
  assert.equal(matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1/reprint-request", "/api/v1"), null);
  assert.equal(matchLabelPrintRecordRoute("/api/v1/label-print-records/lpr-1/void-request", "/api/v1"), null);
});

test("validateLabelPrintPreparePayload requires controlled print facts", () => {
  assert.throws(() => validateLabelPrintPreparePayload({}), /请提供内部二维码/);
  assert.throws(
    () => validateLabelPrintPreparePayload({ qrCode: "SIM-YL-20260620-000001", printMode: "PDA", printerType: "K319" }),
    /clientRequestId/,
  );
  assert.throws(
    () => validateLabelPrintPreparePayload({ qrCode: "SIM-YL-20260620-000001", clientRequestId: "req-1", printMode: "mobile", printerType: "K319" }),
    /PDA 或 WEB/,
  );
  assert.throws(
    () => validateLabelPrintPreparePayload({ qrCode: "SIM-YL-20260620-000001", clientRequestId: "req-1", printMode: "PDA", printerType: "ZPL" }),
    /K319/,
  );

  assert.deepEqual(
    validateLabelPrintPreparePayload({
      qrCode: " sim-yl-20260620-000001 ",
      clientRequestId: " req-1 ",
      printMode: "pda",
      printerType: " k319 ",
      printerDeviceName: " K319-A ",
      printerMacAddress: " AA:BB ",
      deviceSessionId: " session-1 ",
      remark: " 首次正式记录准备 ",
    }),
    {
      internalQrCodeId: null,
      qrCode: "SIM-YL-20260620-000001",
      clientRequestId: "req-1",
      printMode: "PDA",
      printerType: "K319",
      templateCode: LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_CODE,
      templateVersion: LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_VERSION,
      printerDeviceName: "K319-A",
      printerMacAddress: "AA:BB",
      deviceSessionId: "session-1",
      remark: "首次正式记录准备",
    },
  );
});

test("ensureLabelPrintPrepareLedgerAllowed only allows first-phase material labels", () => {
  assert.doesNotThrow(() => ensureLabelPrintPrepareLedgerAllowed(sampleMaterialLedger));
  assert.throws(() => ensureLabelPrintPrepareLedgerAllowed(null), /二维码台账记录不存在/);
  assert.throws(() => ensureLabelPrintPrepareLedgerAllowed(sampleProductLedger), /第一阶段仅开放原料标签正式打印记录准备/);
  assert.throws(() => ensureLabelPrintPrepareLedgerAllowed({ ...sampleMaterialLedger, status: "已作废" }), /已作废/);
});

test("buildLabelPrintRecordNo formats daily sequence numbers", () => {
  assert.equal(buildLabelPrintRecordNo("2026-07-07T11:00:00.000Z", 1), "LPR-20260707-000001");
  assert.equal(buildLabelPrintRecordNo(new Date("2026-07-07T11:00:00.000Z"), 28), "LPR-20260707-000028");
  assert.throws(() => buildLabelPrintRecordNo("not-date", 1), /打印日期/);
  assert.throws(() => buildLabelPrintRecordNo("2026-07-07T11:00:00.000Z", 0), /流水号/);
});

test("buildLabelPrintRecordInsertData copies ledger snapshots without QR or inventory side effects", () => {
  const payload = validateLabelPrintPreparePayload({
    qrCode: "SIM-YL-20260620-000001",
    clientRequestId: "req-1",
    printMode: "PDA",
    printerType: "K319",
  });
  const data = buildLabelPrintRecordInsertData({
    id: "lpr-1",
    recordNo: "LPR-20260707-000001",
    payload,
    ledger: sampleMaterialLedger,
    user: { id: "user-1" },
    now: new Date("2026-07-07T11:00:00.000Z"),
  });

  assert.equal(data.id, "lpr-1");
  assert.equal(data.recordNo, "LPR-20260707-000001");
  assert.equal(data.internalQrCodeId, "qr-yl-1");
  assert.equal(data.qrCode, "SIM-YL-20260620-000001");
  assert.equal(data.objectTypeCode, "YL");
  assert.equal(data.objectCode, "DEMO-RAW-01");
  assert.equal(data.itemNameSnapshot, "演示前驱原料甲");
  assert.equal(data.batchNoSnapshot, "IMP-202606-001");
  assert.equal(data.manualNoSnapshot, "E123456789");
  assert.equal(data.locationSnapshot, "原料仓");
  assert.equal(data.netWeightSnapshot, "1000");
  assert.equal(data.unitSnapshot, "kg");
  assert.equal(data.printResult, "pending");
  assert.equal(data.printCopyNo, 1);
  assert.equal(data.isReprint, false);
  assert.equal(data.voidStatus, "none");
  assert.equal(data.createdById, "user-1");
  assert.equal(data.printedAt, null);
  assert.equal(Object.hasOwn(data, "printStatus"), false);
  assert.equal(Object.hasOwn(data, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(data, "scanEventId"), false);
  assert.equal(Object.hasOwn(data, "pdaWorkRequestId"), false);
});

test("ensureLabelPrintClientRequestMatches protects idempotent request ids", () => {
  const existing = {
    clientRequestId: "req-1",
    internalQrCodeId: "qr-yl-1",
    qrCode: "SIM-YL-20260620-000001",
  };
  assert.doesNotThrow(() => ensureLabelPrintClientRequestMatches(existing, { internalQrCodeId: "qr-yl-1", qrCode: "SIM-YL-20260620-000001" }));
  assert.throws(
    () => ensureLabelPrintClientRequestMatches(existing, { internalQrCodeId: "qr-yl-2", qrCode: "SIM-YL-20260620-000002" }),
    /clientRequestId 已被其他二维码使用/,
  );
});

test("validateLabelPrintReprintPayload requires controlled reprint facts", () => {
  assert.throws(() => validateLabelPrintReprintPayload({}), /clientRequestId/);
  assert.throws(
    () => validateLabelPrintReprintPayload({ clientRequestId: "req-r1", printerType: "K319" }),
    /补打原因/,
  );
  assert.throws(
    () => validateLabelPrintReprintPayload({ clientRequestId: "req-r1", printerType: "ZPL", reasonCode: "unclear" }),
    /K319/,
  );
  assert.throws(
    () => validateLabelPrintReprintPayload({ clientRequestId: "req-r1", printerType: "K319", reasonCode: "bad_reason" }),
    /补打原因不在允许范围/,
  );
  assert.throws(
    () => validateLabelPrintReprintPayload({ clientRequestId: "req-r1", printerType: "K319", reasonCode: "other" }),
    /请填写补打原因说明/,
  );

  assert.deepEqual(
    validateLabelPrintReprintPayload({
      clientRequestId: " req-r1 ",
      printerType: " k319 ",
      reasonCode: " unclear ",
      reasonText: " 纸面模糊 ",
      printerDeviceName: " K319-A ",
      printerMacAddress: " AA:BB ",
      deviceSessionId: " session-r1 ",
      remark: " 补贴一张 ",
    }),
    {
      clientRequestId: "req-r1",
      printerType: "K319",
      reasonCode: "unclear",
      reasonText: "纸面模糊",
      printerDeviceName: "K319-A",
      printerMacAddress: "AA:BB",
      deviceSessionId: "session-r1",
      remark: "补贴一张",
    },
  );
});

test("buildLabelPrintRecordReprintData copies snapshots without QR or inventory side effects", () => {
  const payload = validateLabelPrintReprintPayload({
    clientRequestId: "req-r1",
    printerType: "K319",
    reasonCode: "unclear",
    reasonText: "纸面模糊",
    printerDeviceName: "K319-B",
    printerMacAddress: "CC:DD",
    deviceSessionId: "session-r1",
    remark: "补打",
  });
  const data = buildLabelPrintRecordReprintData({
    id: "lpr-r1",
    recordNo: "LPR-20260707-000002",
    sourceRecord: sampleSuccessPrintRecord,
    payload,
    nextPrintCopyNo: 2,
    user: { id: "user-2" },
    now: new Date("2026-07-07T12:00:00.000Z"),
  });

  assert.equal(data.id, "lpr-r1");
  assert.equal(data.internalQrCodeId, sampleSuccessPrintRecord.internalQrCodeId);
  assert.equal(data.qrCode, sampleSuccessPrintRecord.qrCode);
  assert.equal(data.itemNameSnapshot, sampleSuccessPrintRecord.itemNameSnapshot);
  assert.equal(data.templateCode, sampleSuccessPrintRecord.templateCode);
  assert.equal(data.templateVersion, sampleSuccessPrintRecord.templateVersion);
  assert.equal(data.printResult, "pending");
  assert.equal(data.printCopyNo, 2);
  assert.equal(data.isReprint, true);
  assert.equal(data.reprintOfRecordId, "lpr-1");
  assert.equal(data.reprintReasonCode, "unclear");
  assert.equal(data.reprintReasonText, "纸面模糊");
  assert.equal(data.reprintApprovedById, "user-2");
  assert.equal(data.reprintApprovedAt.toISOString(), "2026-07-07T12:00:00.000Z");
  assert.equal(data.voidStatus, "none");
  assert.equal(data.printedAt, null);
  assert.equal(data.clientRequestId, "req-r1");
  assert.equal(data.printerDeviceName, "K319-B");
  assert.equal(Object.hasOwn(data, "printStatus"), false);
  assert.equal(Object.hasOwn(data, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(data, "scanEventId"), false);
  assert.equal(Object.hasOwn(data, "pdaWorkRequestId"), false);
});

test("ensureLabelPrintReprintClientRequestMatches protects reprint idempotency", () => {
  const existing = {
    clientRequestId: "req-r1",
    isReprint: 1,
    reprintOfRecordId: "lpr-1",
  };
  assert.doesNotThrow(() => ensureLabelPrintReprintClientRequestMatches(existing, "lpr-1"));
  assert.throws(
    () => ensureLabelPrintReprintClientRequestMatches(existing, "lpr-2"),
    /clientRequestId 已被其他补打记录使用/,
  );
  assert.throws(
    () => ensureLabelPrintReprintClientRequestMatches({ ...existing, isReprint: 0 }, "lpr-1"),
    /clientRequestId 已被其他补打记录使用/,
  );
});

test("ensureLabelPrintRequestMatchesLedger rejects mismatched id and QR inputs", () => {
  assert.doesNotThrow(() => ensureLabelPrintRequestMatchesLedger(sampleMaterialLedger, { qrCode: "SIM-YL-20260620-000001" }));
  assert.doesNotThrow(() => ensureLabelPrintRequestMatchesLedger(sampleMaterialLedger, { qrCode: null }));
  assert.throws(
    () => ensureLabelPrintRequestMatchesLedger(sampleMaterialLedger, { qrCode: "SIM-YL-20260620-000002" }),
    /二维码编码与台账记录不一致/,
  );
});

test("buildLabelPrintRecordStateUpdate enforces one-way print result transitions", () => {
  const printing = buildLabelPrintRecordStateUpdate({
    record: { id: "lpr-1", printResult: "pending" },
    action: "mark-printing",
    body: {},
    user: { id: "user-1" },
    now: new Date("2026-07-07T11:00:00.000Z"),
  });
  assert.equal(printing.printResult, "printing");
  assert.equal(printing.updatedById, "user-1");
  assert.equal(Object.hasOwn(printing, "printedAt"), false);

  const success = buildLabelPrintRecordStateUpdate({
    record: { id: "lpr-1", printResult: "printing", printedById: null },
    action: "complete",
    body: { printerDeviceName: "K319-A", printerMacAddress: "AA:BB", deviceSessionId: "session-1" },
    user: { id: "user-1" },
    now: new Date("2026-07-07T11:01:00.000Z"),
  });
  assert.equal(success.printResult, "success");
  assert.equal(success.printedAt.toISOString(), "2026-07-07T11:01:00.000Z");
  assert.equal(success.printedById, "user-1");
  assert.equal(success.printerDeviceName, "K319-A");

  const failed = buildLabelPrintRecordStateUpdate({
    record: { id: "lpr-1", printResult: "pending" },
    action: "fail",
    body: { failureReason: "蓝牙断开" },
    user: { id: "user-1" },
    now: new Date("2026-07-07T11:02:00.000Z"),
  });
  assert.equal(failed.printResult, "failed");
  assert.equal(failed.failureReason, "蓝牙断开");

  const cancelled = buildLabelPrintRecordStateUpdate({
    record: { id: "lpr-1", printResult: "pending" },
    action: "cancel",
    body: {},
    user: { id: "user-1" },
    now: new Date("2026-07-07T11:03:00.000Z"),
  });
  assert.equal(cancelled.printResult, "cancelled");

  assert.deepEqual(
    buildLabelPrintRecordStateUpdate({
      record: { id: "lpr-1", printResult: "printing" },
      action: "mark-printing",
      body: {},
      user: { id: "user-1" },
      now: new Date("2026-07-07T11:04:00.000Z"),
    }),
    null,
  );
  assert.deepEqual(
    buildLabelPrintRecordStateUpdate({
      record: { id: "lpr-1", printResult: "success" },
      action: "complete",
      body: {},
      user: { id: "user-1" },
      now: new Date("2026-07-07T11:04:00.000Z"),
    }),
    null,
  );
  assert.throws(
    () => buildLabelPrintRecordStateUpdate({ record: { id: "lpr-1", printResult: "success" }, action: "fail", body: { failureReason: "补记失败" }, user: null }),
    /已完成打印的记录不能改为失败/,
  );
  assert.throws(
    () => buildLabelPrintRecordStateUpdate({ record: { id: "lpr-1", printResult: "cancelled" }, action: "complete", body: {}, user: null }),
    /已取消的记录不能改为打印成功/,
  );
  assert.throws(
    () => buildLabelPrintRecordStateUpdate({ record: { id: "lpr-1", printResult: "pending" }, action: "fail", body: {}, user: null }),
    /请填写打印失败原因/,
  );
});

test("validateLabelPrintVoidPayload requires controlled void facts", () => {
  assert.throws(() => validateLabelPrintVoidPayload({}), /作废原因/);
  assert.throws(
    () => validateLabelPrintVoidPayload({ reasonCode: "bad_reason" }),
    /作废原因不在允许范围/,
  );
  assert.throws(
    () => validateLabelPrintVoidPayload({ reasonCode: "other" }),
    /请填写作废原因说明/,
  );

  assert.deepEqual(
    validateLabelPrintVoidPayload({
      reasonCode: " wrong_paste ",
      reasonText: " 标签贴错实物 ",
      remark: " 已取下 ",
    }),
    {
      reasonCode: "wrong_paste",
      reasonText: "标签贴错实物",
      remark: "已取下",
    },
  );
});

test("buildLabelPrintRecordVoidUpdate voids label use state without rewriting print result", () => {
  const update = buildLabelPrintRecordVoidUpdate({
    record: sampleSuccessPrintRecord,
    payload: validateLabelPrintVoidPayload({
      reasonCode: "wrong_paste",
      reasonText: "标签贴错实物",
      remark: "已取下",
    }),
    user: { id: "user-2" },
    now: new Date("2026-07-07T12:30:00.000Z"),
  });

  assert.equal(update.voidStatus, "voided");
  assert.equal(update.voidReasonCode, "wrong_paste");
  assert.equal(update.voidReasonText, "标签贴错实物");
  assert.equal(update.voidedById, "user-2");
  assert.equal(update.voidedAt.toISOString(), "2026-07-07T12:30:00.000Z");
  assert.equal(update.voidApprovedById, "user-2");
  assert.equal(update.voidApprovedAt.toISOString(), "2026-07-07T12:30:00.000Z");
  assert.equal(update.remark, "已取下");
  assert.equal(Object.hasOwn(update, "printResult"), false);
  assert.equal(Object.hasOwn(update, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(update, "scanEventId"), false);
  assert.equal(Object.hasOwn(update, "pdaWorkRequestId"), false);

  assert.deepEqual(
    buildLabelPrintRecordVoidUpdate({
      record: { ...sampleSuccessPrintRecord, voidStatus: "voided" },
      payload: validateLabelPrintVoidPayload({ reasonCode: "damaged" }),
      user: { id: "user-2" },
      now: new Date("2026-07-07T12:31:00.000Z"),
    }),
    null,
  );
  assert.throws(
    () => buildLabelPrintRecordVoidUpdate({
      record: { ...sampleSuccessPrintRecord, printResult: "pending" },
      payload: validateLabelPrintVoidPayload({ reasonCode: "damaged" }),
      user: { id: "user-2" },
      now: new Date("2026-07-07T12:31:00.000Z"),
    }),
    /待打印或打印中记录请先取消或标记失败/,
  );
  assert.throws(
    () => buildLabelPrintRecordVoidUpdate({
      record: { ...sampleSuccessPrintRecord, printResult: "printing" },
      payload: validateLabelPrintVoidPayload({ reasonCode: "damaged" }),
      user: { id: "user-2" },
      now: new Date("2026-07-07T12:31:00.000Z"),
    }),
    /待打印或打印中记录请先取消或标记失败/,
  );
});

test("buildEffectiveLabelPrintRecordPayload reports current effective record and multiple-label risk", () => {
  const empty = buildEffectiveLabelPrintRecordPayload("SIM-YL-20260620-000001", []);
  assert.equal(empty.qrCode, "SIM-YL-20260620-000001");
  assert.equal(empty.currentEffectiveRecord, null);
  assert.equal(empty.effectiveCount, 0);
  assert.equal(empty.hasMultipleEffectiveRecords, false);

  const single = buildEffectiveLabelPrintRecordPayload("SIM-YL-20260620-000001", [sampleSuccessPrintRecord]);
  assert.equal(single.currentEffectiveRecord.id, "lpr-1");
  assert.equal(single.effectiveCount, 1);
  assert.equal(single.hasMultipleEffectiveRecords, false);

  const newerReprint = {
    ...sampleSuccessPrintRecord,
    id: "lpr-r1",
    recordNo: "LPR-20260707-000002",
    printCopyNo: 2,
    isReprint: 1,
    printedAt: new Date("2026-07-07T12:00:00.000Z"),
    createdAt: new Date("2026-07-07T11:59:00.000Z"),
  };
  const multiple = buildEffectiveLabelPrintRecordPayload("SIM-YL-20260620-000001", [newerReprint, sampleSuccessPrintRecord]);
  assert.equal(multiple.currentEffectiveRecord.id, "lpr-r1");
  assert.equal(multiple.effectiveCount, 2);
  assert.equal(multiple.hasMultipleEffectiveRecords, true);
  assert.equal(Object.hasOwn(multiple, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(multiple, "scanEventId"), false);
  assert.equal(Object.hasOwn(multiple, "pdaWorkRequestId"), false);
});

test("buildLabelPrintBusinessLogPayload maps print lifecycle events to business logs", () => {
  const pendingRecord = {
    ...sampleSuccessPrintRecord,
    printResult: "pending",
    printedAt: null,
    failureReason: null,
  };
  const printingRecord = {
    ...pendingRecord,
    printResult: "printing",
    updatedAt: new Date("2026-07-07T11:00:30.000Z"),
  };
  const successRecord = {
    ...sampleSuccessPrintRecord,
    updatedAt: new Date("2026-07-07T11:01:00.000Z"),
  };

  const requested = buildLabelPrintBusinessLogPayload({
    event: "label.print.requested",
    user: { id: "user-1", name: "仓库用户", email: "warehouse@example.com", roleCode: "warehouse" },
    afterRecord: pendingRecord,
  });
  assert.equal(requested.module, "label-print");
  assert.equal(requested.businessEventType, "正式标签打印");
  assert.equal(requested.actionCode, "label.print.requested");
  assert.equal(requested.actionName, "正式标签打印记录准备");
  assert.equal(requested.targetType, "LabelPrintRecord");
  assert.equal(requested.targetId, "lpr-1");
  assert.equal(requested.targetCode, "LPR-20260707-000001");
  assert.equal(requested.result, "成功");
  assert.equal(requested.beforeSnapshot, null);
  assert.equal(requested.afterSnapshot.labelPrintRecord.printResult, "pending");
  assert.match(requested.remark, /不代表库存动作/);

  const started = buildLabelPrintBusinessLogPayload({
    event: "label.print.started",
    user: { id: "user-1", roleCode: "warehouse" },
    beforeRecord: pendingRecord,
    afterRecord: printingRecord,
  });
  assert.equal(started.actionCode, "label.print.started");
  assert.equal(started.actionName, "正式标签打印开始");
  assert.equal(started.beforeSnapshot.labelPrintRecord.printResult, "pending");
  assert.equal(started.afterSnapshot.labelPrintRecord.printResult, "printing");

  const succeeded = buildLabelPrintBusinessLogPayload({
    event: "label.print.succeeded",
    user: { id: "user-1", roleCode: "warehouse" },
    beforeRecord: printingRecord,
    afterRecord: successRecord,
  });
  assert.equal(succeeded.actionCode, "label.print.succeeded");
  assert.equal(succeeded.actionName, "正式标签打印成功");
  assert.equal(succeeded.afterSnapshot.labelPrintRecord.printResult, "success");
});

test("buildLabelPrintBusinessLogPayload records failed, reprint and void facts without inventory effects", () => {
  const failedRecord = {
    ...sampleSuccessPrintRecord,
    printResult: "failed",
    failureReason: "蓝牙断开",
    printedAt: new Date("2026-07-07T11:02:00.000Z"),
  };
  const failed = buildLabelPrintBusinessLogPayload({
    event: "label.print.failed",
    user: { id: "user-1", roleCode: "warehouse" },
    beforeRecord: { ...sampleSuccessPrintRecord, printResult: "printing" },
    afterRecord: failedRecord,
    failureReason: "蓝牙断开",
  });
  assert.equal(failed.actionCode, "label.print.failed");
  assert.equal(failed.result, "成功");
  assert.equal(failed.failureReason, "蓝牙断开");
  assert.equal(failed.afterSnapshot.labelPrintRecord.failureReason, "蓝牙断开");

  const reprintRecord = {
    ...sampleSuccessPrintRecord,
    id: "lpr-r1",
    recordNo: "LPR-20260707-000002",
    printResult: "pending",
    printCopyNo: 2,
    isReprint: 1,
    reprintOfRecordId: "lpr-1",
    reprintReasonCode: "unclear",
    reprintReasonText: "纸面模糊",
  };
  const reprint = buildLabelPrintBusinessLogPayload({
    event: "label.reprint.requested",
    user: { id: "user-2", roleCode: "warehouse" },
    beforeRecord: sampleSuccessPrintRecord,
    afterRecord: reprintRecord,
    details: {
      sourceRecordId: "lpr-1",
      reprintReasonCode: "unclear",
      reprintReasonText: "纸面模糊",
    },
  });
  assert.equal(reprint.businessEventType, "正式标签补打");
  assert.equal(reprint.actionCode, "label.reprint.requested");
  assert.equal(reprint.afterSnapshot.labelPrintRecord.isReprint, true);
  assert.equal(reprint.afterSnapshot.reprintReasonCode, "unclear");
  assert.equal(Object.hasOwn(reprint.afterSnapshot, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(reprint.afterSnapshot, "scanEventId"), false);
  assert.equal(Object.hasOwn(reprint.afterSnapshot, "pdaWorkRequestId"), false);

  const voidedRecord = {
    ...sampleSuccessPrintRecord,
    voidStatus: "voided",
    voidReasonCode: "wrong_paste",
    voidReasonText: "标签贴错实物",
  };
  const voided = buildLabelPrintBusinessLogPayload({
    event: "label.void.completed",
    user: { id: "user-2", roleCode: "warehouse" },
    beforeRecord: sampleSuccessPrintRecord,
    afterRecord: voidedRecord,
    details: {
      voidReasonCode: "wrong_paste",
      voidReasonText: "标签贴错实物",
    },
  });
  assert.equal(voided.businessEventType, "正式标签作废");
  assert.equal(voided.actionCode, "label.void.completed");
  assert.equal(voided.beforeSnapshot.labelPrintRecord.voidStatus, "none");
  assert.equal(voided.afterSnapshot.labelPrintRecord.voidStatus, "voided");
  assert.equal(voided.afterSnapshot.voidReasonCode, "wrong_paste");
  assert.equal(Object.hasOwn(voided.afterSnapshot, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(voided.afterSnapshot, "scanEventId"), false);
  assert.equal(Object.hasOwn(voided.afterSnapshot, "pdaWorkRequestId"), false);
});

test("buildLabelPrintRecordSqlWhere supports safe list filters", () => {
  const where = buildLabelPrintRecordSqlWhere(
    new URL(
      "http://127.0.0.1/api/v1/label-print-records?qrCode=SIM-YL&internalQrCodeId=qr-1&printResult=success&objectTypeCode=yl&printedById=user-1&dateFrom=2026-07-01&dateTo=2026-07-31",
    ),
  );

  assert.match(where.sql, /r\."qrCode" LIKE \?/);
  assert.match(where.sql, /r\."internalQrCodeId" = \?/);
  assert.match(where.sql, /r\."printResult" = \?/);
  assert.match(where.sql, /r\."objectTypeCode" = \?/);
  assert.match(where.sql, /r\."printedById" = \?/);
  assert.match(where.sql, /r\."createdAt" >= \?/);
  assert.match(where.sql, /r\."createdAt" <= \?/);
  assert.ok(where.params.includes("%SIM-YL%"));
  assert.ok(where.params.includes("YL"));
});

test("serializeLabelPrintRecord keeps print facts separate from inventory data", () => {
  const serialized = serializeLabelPrintRecord({
    id: "lpr-1",
    recordNo: "LPR-20260707-000001",
    internalQrCodeId: "qr-yl-1",
    qrCode: "SIM-YL-20260620-000001",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    objectCode: "DEMO-RAW-01",
    itemNameSnapshot: "演示前驱原料甲",
    batchNoSnapshot: "IMP-202606-001",
    manualNoSnapshot: "E123456789",
    locationSnapshot: "原料仓",
    netWeightSnapshot: "1000",
    unitSnapshot: "kg",
    templateCode: LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_CODE,
    templateVersion: LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_VERSION,
    printMode: "PDA",
    printerType: "K319",
    printerDeviceName: "K319-A",
    printerMacAddress: "AA:BB",
    printCopyNo: 1,
    printResult: "success",
    failureReason: null,
    printedById: "user-1",
    printedAt: new Date("2026-07-07T11:01:00.000Z"),
    clientRequestId: "req-1",
    deviceSessionId: "session-1",
    isReprint: 0,
    voidStatus: "none",
    createdAt: new Date("2026-07-07T11:00:00.000Z"),
    createdById: "user-1",
    updatedAt: new Date("2026-07-07T11:01:00.000Z"),
    updatedById: "user-1",
    auditTraceId: null,
    remark: "正式打印记录准备",
  });

  assert.equal(serialized.id, "lpr-1");
  assert.equal(serialized.netWeightSnapshot, "1000");
  assert.equal(serialized.isReprint, false);
  assert.equal(serialized.printedAt, "2026-07-07T11:01:00.000Z");
  assert.equal(Object.hasOwn(serialized, "inventoryMovementId"), false);
  assert.equal(Object.hasOwn(serialized, "scanEventId"), false);
  assert.equal(Object.hasOwn(serialized, "pdaWorkRequestId"), false);
});
