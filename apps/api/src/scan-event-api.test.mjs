import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  SCAN_EVENT_SEED_ITEMS,
  buildScanEventCode,
  buildScanEventSqlWhere,
  evaluateScanEventResult,
  serializeScanEvent,
  validateScanEventPayload,
  validateScanEventRequestPayload,
} = require("./scan-event-api.js");

const sampleQr = {
  id: "qr-1",
  qrCode: "SIM-YL-20260620-000001",
  objectTypeCode: "YL",
  objectTypeName: "原料",
  objectCategory: "物料对象",
  status: "已生成",
  importBatchId: "imp-1",
  materialId: "mat-1",
  productItemId: null,
  manualId: "manual-1",
};

const sampleRule = {
  id: "rule-1",
  ruleCode: "STATE-YL-INBOUND-001",
  actionCode: "inbound",
  actionName: "入库",
  fromStatus: "已生成",
  toStatus: "已入库",
  isInventoryImpact: 1,
  isPdaEnabled: 1,
  isReadOnly: 0,
  requiresConfirmation: 1,
  requiresRemark: 0,
};

test("buildScanEventCode formats daily scan event numbers", () => {
  assert.equal(buildScanEventCode("2026-06-20", 1), "SCAN-20260620-000001");
  assert.equal(buildScanEventCode(new Date("2026-06-20T08:00:00.000Z"), 28), "SCAN-20260620-000028");
  assert.throws(() => buildScanEventCode("not-date", 1), /扫码日期/);
  assert.throws(() => buildScanEventCode("2026-06-20", 0), /流水号/);
});

test("validateScanEventRequestPayload requires QR code and action code", () => {
  assert.throws(() => validateScanEventRequestPayload({ qrCode: "", actionCode: "query" }), /请填写扫码内容/);
  assert.throws(() => validateScanEventRequestPayload({ qrCode: "SIM-YL-20260620-000001", actionCode: "" }), /请选择扫码动作/);

  assert.deepEqual(
    validateScanEventRequestPayload({
      qrCode: " sim-yl-20260620-000001 ",
      actionCode: " InBound ",
      sourceModule: "",
      businessNode: " 原料入库 ",
      location: " 原料仓 A-01 ",
      deviceCode: " PDA-001 ",
      deviceName: " 仓库手持终端 ",
      appVersion: " 1.0.0 ",
      remark: " 等待仓库复核 ",
    }),
    {
      qrCode: "SIM-YL-20260620-000001",
      actionCode: "inbound",
      sourceModule: "web",
      businessNode: "原料入库",
      location: "原料仓 A-01",
      deviceCode: "PDA-001",
      deviceName: "仓库手持终端",
      appVersion: "1.0.0",
      remark: "等待仓库复核",
      scannedAt: undefined,
    },
  );
});

test("evaluateScanEventResult records missing QR codes as failed scan facts", () => {
  const evaluated = evaluateScanEventResult({
    qrRecord: null,
    rule: null,
    request: { qrCode: "UNKNOWN", actionCode: "inbound", sourceModule: "web" },
  });

  assert.equal(evaluated.resultStatus, "failed");
  assert.equal(evaluated.ruleMatched, false);
  assert.equal(evaluated.confirmationStatus, "无需确认");
  assert.equal(evaluated.qrCode, "UNKNOWN");
  assert.match(evaluated.resultMessage, /未找到内部二维码/);
});

test("evaluateScanEventResult turns inventory-impact rules into pending confirmation without stock movement", () => {
  const evaluated = evaluateScanEventResult({
    qrRecord: sampleQr,
    rule: sampleRule,
    request: { qrCode: sampleQr.qrCode, actionCode: "inbound", sourceModule: "web" },
  });

  assert.equal(evaluated.qrCodeId, "qr-1");
  assert.equal(evaluated.ruleId, "rule-1");
  assert.equal(evaluated.ruleCode, "STATE-YL-INBOUND-001");
  assert.equal(evaluated.beforeStatus, "已生成");
  assert.equal(evaluated.afterStatus, "已入库");
  assert.equal(evaluated.ruleMatched, true);
  assert.equal(evaluated.resultStatus, "pending_confirmation");
  assert.equal(evaluated.isInventoryImpact, true);
  assert.equal(evaluated.requiresConfirmation, true);
  assert.equal(evaluated.confirmationStatus, "待确认");
  assert.equal(evaluated.inventoryMovementId, null);
  assert.match(evaluated.resultMessage, /只记录扫码流水/);
});

test("evaluateScanEventResult keeps query scan read-only and successful", () => {
  const evaluated = evaluateScanEventResult({
    qrRecord: { ...sampleQr, status: "已入库" },
    rule: {
      id: "rule-query",
      ruleCode: "STATE-YL-QUERY-001",
      actionCode: "query",
      actionName: "查询",
      fromStatus: "已入库",
      toStatus: "已入库",
      isInventoryImpact: 0,
      isPdaEnabled: 1,
      isReadOnly: 1,
      requiresConfirmation: 0,
    },
    request: { qrCode: sampleQr.qrCode, actionCode: "query", sourceModule: "web" },
  });

  assert.equal(evaluated.resultStatus, "success");
  assert.equal(evaluated.confirmationStatus, "无需确认");
  assert.equal(evaluated.isInventoryImpact, false);
  assert.equal(evaluated.requiresConfirmation, false);
});

test("evaluateScanEventResult warns when PDA uses a non-PDA rule", () => {
  const evaluated = evaluateScanEventResult({
    qrRecord: { ...sampleQr, status: "已入库" },
    rule: {
      ...sampleRule,
      id: "rule-freeze",
      ruleCode: "STATE-YL-FREEZE-001",
      actionCode: "freeze",
      actionName: "冻结",
      fromStatus: "已入库",
      toStatus: "冻结",
      isInventoryImpact: 0,
      isPdaEnabled: 0,
      requiresConfirmation: 1,
    },
    request: { qrCode: sampleQr.qrCode, actionCode: "freeze", sourceModule: "pda" },
  });

  assert.equal(evaluated.resultStatus, "warning");
  assert.equal(evaluated.confirmationStatus, "待确认");
  assert.match(evaluated.resultMessage, /不建议在 PDA 直接执行/);
});

test("validateScanEventPayload keeps event snapshots and blocks inventory side effects", () => {
  const payload = validateScanEventPayload({
    eventCode: "scan-20260620-000001",
    qrCodeId: "qr-1",
    qrCode: " sim-yl-20260620-000001 ",
    objectTypeCode: " yl ",
    objectTypeName: " 原料 ",
    objectCategory: "物料对象",
    actionCode: " InBound ",
    actionName: " 入库 ",
    beforeStatus: "已生成",
    afterStatus: "已入库",
    ruleId: "rule-1",
    ruleCode: " STATE-YL-INBOUND-001 ",
    ruleMatched: "true",
    resultStatus: "pending_confirmation",
    resultMessage: "等待仓库确认",
    isInventoryImpact: "是",
    inventoryMovementId: "mov-should-be-ignored",
    requiresConfirmation: true,
    confirmationStatus: "待确认",
    sourceModule: "web",
    businessNode: "原料入库",
    importBatchId: "imp-1",
    materialId: "mat-1",
    manualId: "manual-1",
    location: "原料仓",
    operatorId: "user-1",
    operatorNameSnapshot: "管理员",
    scannedAt: "2026-06-20T08:00:00.000Z",
    remark: "复核",
  });

  assert.equal(payload.eventCode, "SCAN-20260620-000001");
  assert.equal(payload.qrCode, "SIM-YL-20260620-000001");
  assert.equal(payload.objectTypeCode, "YL");
  assert.equal(payload.actionCode, "inbound");
  assert.equal(payload.ruleMatched, true);
  assert.equal(payload.resultStatus, "pending_confirmation");
  assert.equal(payload.isInventoryImpact, true);
  assert.equal(payload.inventoryMovementId, null);
  assert.equal(payload.scannedAt.toISOString(), "2026-06-20T08:00:00.000Z");
});

test("buildScanEventSqlWhere supports scan ledger filters", () => {
  const where = buildScanEventSqlWhere(
    new URL(
      "http://127.0.0.1/api/v1/scan-events?keyword=YL&qrCode=SIM-YL-20260620-000001&objectTypeCode=YL&actionCode=inbound&resultStatus=pending_confirmation&confirmationStatus=待确认&ruleMatched=true&isInventoryImpact=true&sourceModule=pda&businessNode=原料入库&importBatchId=imp-1&materialId=mat-1&manualId=manual-1&location=原料仓&deviceCode=PDA-001&operatorId=user-1&scannedAtFrom=2026-06-01&scannedAtTo=2026-06-30",
    ),
  );

  assert.match(where.sql, /s\."qrCode" = \?/);
  assert.match(where.sql, /s\."objectTypeCode" = \?/);
  assert.match(where.sql, /s\."actionCode" = \?/);
  assert.match(where.sql, /s\."resultStatus" = \?/);
  assert.match(where.sql, /s\."confirmationStatus" = \?/);
  assert.match(where.sql, /s\."ruleMatched" = \?/);
  assert.match(where.sql, /s\."isInventoryImpact" = \?/);
  assert.match(where.sql, /s\."scannedAt" >= \?/);
  assert.match(where.sql, /s\."scannedAt" <= \?/);
  assert.ok(where.params.includes("%YL%"));
  assert.ok(where.params.includes("SIM-YL-20260620-000001"));
  assert.ok(where.params.includes("inbound"));
  assert.ok(where.params.includes(1));
});

test("serializeScanEvent exposes linked summaries and scan-only boundaries", () => {
  const serialized = serializeScanEvent({
    id: "scan-1",
    eventCode: "SCAN-20260620-000001",
    qrCodeId: "qr-1",
    qrCode: "SIM-YL-20260620-000001",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    objectCategory: "物料对象",
    actionCode: "inbound",
    actionName: "入库",
    beforeStatus: "已生成",
    afterStatus: "已入库",
    ruleId: "rule-1",
    ruleCode: "STATE-YL-INBOUND-001",
    ruleMatched: 1,
    resultStatus: "pending_confirmation",
    resultMessage: "等待仓库确认，本接口只记录扫码流水。",
    isInventoryImpact: 1,
    inventoryMovementId: null,
    requiresConfirmation: 1,
    confirmationStatus: "待确认",
    sourceModule: "web",
    businessNode: "原料入库",
    importBatchId: "imp-1",
    outsourcingOrderId: null,
    productionRecordId: null,
    exportBatchId: null,
    materialId: "mat-1",
    productItemId: null,
    manualId: "manual-1",
    location: "原料仓",
    deviceCode: "PDA-001",
    deviceName: "仓库手持终端",
    appVersion: "1.0.0",
    operatorId: "user-1",
    operatorNameSnapshot: "管理员",
    scannedAt: new Date("2026-06-20T08:00:00.000Z"),
    remark: "复核",
    createdAt: new Date("2026-06-20T08:00:01.000Z"),
    updatedAt: new Date("2026-06-20T08:00:02.000Z"),
    importBatchNo: "IMP-202606-001",
    materialCode: "DEMO-RAW-01",
    materialName: "演示前驱原料甲",
    manualNo: "E123456789",
    operatorName: "管理员",
  });

  assert.equal(serialized.value, "scan-1");
  assert.equal(serialized.label, "SCAN-20260620-000001 / SIM-YL-20260620-000001 / 入库");
  assert.equal(serialized.ruleMatched, true);
  assert.equal(serialized.isInventoryImpact, true);
  assert.equal(serialized.inventoryMovementId, null);
  assert.deepEqual(serialized.importBatch, { id: "imp-1", importBatchNo: "IMP-202606-001" });
  assert.deepEqual(serialized.material, { id: "mat-1", code: "DEMO-RAW-01", name: "演示前驱原料甲" });
  assert.equal(serialized.boundaryNote.includes("不生成库存流水"), true);
});

test("seed scan events keep demo facts separate from inventory and QR status mutation", () => {
  assert.deepEqual(
    SCAN_EVENT_SEED_ITEMS.map((item) => item.eventCode),
    ["SCAN-20260620-000001", "SCAN-20260620-000002", "SCAN-20260620-000003"],
  );
  assert.ok(SCAN_EVENT_SEED_ITEMS.some((item) => item.resultStatus === "success"));
  assert.ok(SCAN_EVENT_SEED_ITEMS.some((item) => item.resultStatus === "pending_confirmation"));
  assert.ok(SCAN_EVENT_SEED_ITEMS.some((item) => item.resultStatus === "failed"));
  assert.ok(SCAN_EVENT_SEED_ITEMS.every((item) => !item.inventoryMovementId));
  assert.ok(SCAN_EVENT_SEED_ITEMS.every((item) => !item.mutatesQrStatus && !item.mutatesBusinessStatus));
});
