import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildInboundLinkPayload,
  convertQrWeightToImportUnit,
  linkInboundScanConfirmation,
  markInboundLinkFailure,
  validateInboundLinkContext,
} = require("./scan-inbound-link-service.js");

function createContext(overrides = {}) {
  return {
    confirmation: {
      id: "conf-1",
      scanEventId: "scan-1",
      qrCodeId: "qr-1",
      qrCode: "SIM-YL-20260620-000001",
      actionCode: "inbound",
      actionName: "入库",
      confirmationStatus: "已确认",
      confirmationResult: "confirmed",
      inventoryMovementId: null,
      beforeQrStatus: "已生成",
      afterQrStatus: "已入库",
      businessModule: "import",
      businessRecordId: "batch-1",
    },
    scanEvent: {
      id: "scan-1",
      qrCodeId: "qr-1",
      qrCode: "SIM-YL-20260620-000001",
      actionCode: "inbound",
      actionName: "入库",
      ruleMatched: true,
      inventoryMovementId: null,
      importBatchId: "batch-1",
      materialId: "material-1",
      manualId: "manual-1",
    },
    qrCode: {
      id: "qr-1",
      qrCode: "SIM-YL-20260620-000001",
      objectTypeCode: "YL",
      objectTypeName: "原料",
      status: "已生成",
      importBatchId: "batch-1",
      materialId: "material-1",
      manualId: "manual-1",
      netWeight: 1000,
      weightUnit: "kg",
      currentLocation: "原料仓",
    },
    importBatch: {
      id: "batch-1",
      importBatchNo: "IMP-202606-001",
      manualId: "manual-1",
      materialId: "material-1",
      declaredQuantity: 5000,
      plannedQuantity: 6000,
      inboundQuantity: 1000,
      unit: "千克",
      status: "已报关",
      inboundStatus: "部分入库",
      warehouseOwnerId: "warehouse-1",
    },
    rule: {
      id: "rule-1",
      ruleCode: "STATE-YL-INBOUND-001",
      fromStatus: "已生成",
      toStatus: "已入库",
    },
    existingLinkedConfirmation: null,
    ...overrides,
  };
}

function createMockDb(context) {
  const calls = [];
  const db = {
    $queryRawUnsafe: async (sql, ...params) => {
      calls.push(["query", sql, params]);
      if (sql.includes('FROM "scan_event_confirmations"') && sql.includes('"inventoryMovementId" IS NOT NULL')) {
        return [context.existingLinkedConfirmation].filter(Boolean);
      }
      if (sql.includes('FROM "scan_event_confirmations" c')) return [context.confirmation].filter(Boolean);
      if (sql.includes('FROM "scan_event_confirmations"') && sql.includes('"id" = ? LIMIT 1')) {
        return [context.confirmation].filter(Boolean);
      }
      if (sql.includes('FROM "scan_events"')) return [context.scanEvent].filter(Boolean);
      if (sql.includes('FROM "internal_qr_codes"')) return [context.qrCode].filter(Boolean);
      if (sql.includes('FROM "import_batches"')) return [context.importBatch].filter(Boolean);
      if (sql.includes('FROM "object_state_rules"')) return [context.rule].filter(Boolean);
      return [];
    },
    $executeRawUnsafe: async (sql, ...params) => {
      calls.push(["execute", sql, params]);
      return 1;
    },
  };
  return { db, calls };
}

test("convertQrWeightToImportUnit supports kg and ton units without treating empty weight as zero", () => {
  assert.equal(convertQrWeightToImportUnit(1000, "kg", "千克"), 1000);
  assert.equal(convertQrWeightToImportUnit(1.5, "吨", "千克"), 1500);
  assert.equal(convertQrWeightToImportUnit(2500, "kg", "吨"), 2.5);
  assert.throws(() => convertQrWeightToImportUnit(null, "kg", "千克"), /净重/);
  assert.throws(() => convertQrWeightToImportUnit(0, "kg", "千克"), /净重/);
});

test("validateInboundLinkContext accepts confirmed YL inbound records and rejects unsafe boundaries", () => {
  assert.doesNotThrow(() => validateInboundLinkContext(createContext()));
  assert.throws(
    () => validateInboundLinkContext(createContext({ confirmation: { ...createContext().confirmation, confirmationStatus: "待确认" } })),
    /已人工确认/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ scanEvent: { ...createContext().scanEvent, actionCode: "query" } })),
    /只能联动 inbound/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ qrCode: { ...createContext().qrCode, objectTypeCode: "TP" } })),
    /托盘\/吨袋容器码/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ qrCode: { ...createContext().qrCode, objectTypeCode: "CP" } })),
    /只支持 YL/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ qrCode: { ...createContext().qrCode, status: "已入库" } })),
    /二维码当前状态不允许入库联动/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ rule: null })),
    /状态流转规则/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ qrCode: { ...createContext().qrCode, importBatchId: null } })),
    /关联进口批次/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ qrCode: { ...createContext().qrCode, materialId: null } })),
    /关联料件/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ qrCode: { ...createContext().qrCode, manualId: null } })),
    /关联手册/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ confirmation: { ...createContext().confirmation, inventoryMovementId: "movement-1" } })),
    /已关联库存流水/,
  );
  assert.throws(
    () => validateInboundLinkContext(createContext({ existingLinkedConfirmation: { id: "conf-existing" } })),
    /已有入库联动记录/,
  );
});

test("buildInboundLinkPayload uses cumulative import batch quantity and QR net weight", () => {
  const payload = buildInboundLinkPayload(createContext(), {
    stockLocation: "",
    inboundAt: "2026-06-21",
    remark: "扫码确认后联动进口入库",
  });

  assert.equal(payload.inboundQuantity, 2000);
  assert.equal(payload.stockLocation, "原料仓");
  assert.equal(payload.inboundAt, "2026-06-21");
  assert.match(payload.remark, /扫码确认后联动进口入库/);
});

test("buildInboundLinkPayload blocks cumulative inbound quantity over declared quantity", () => {
  assert.throws(
    () => buildInboundLinkPayload(createContext({ importBatch: { ...createContext().importBatch, inboundQuantity: 4500 } }), {}),
    /超过进口批次可入库数量/,
  );
});

test("linkInboundScanConfirmation updates QR, confirmation and scan event after shared import inbound service succeeds", async () => {
  const context = createContext();
  const { db, calls } = createMockDb(context);
  const result = await linkInboundScanConfirmation({
    db,
    confirmationId: "conf-1",
    body: { remark: "扫码确认后联动进口入库" },
    currentUserId: "user-1",
    confirmImportInboundWithInventoryFn: async ({ db: tx, importBatchId, body, currentUserId }) => {
      assert.equal(tx, db);
      assert.equal(importBatchId, "batch-1");
      assert.equal(body.inboundQuantity, 2000);
      assert.equal(body.stockLocation, "原料仓");
      assert.equal(currentUserId, "user-1");
      return {
        importBatch: { id: "batch-1", importBatchNo: "IMP-202606-001" },
        inventoryMovement: { id: "movement-1", movementNo: "MOV-202606-001" },
      };
    },
  });

  assert.equal(result.inventoryMovement.id, "movement-1");
  assert.equal(result.qrCode.status, "已入库");
  assert.equal(
    calls.some(([type, sql]) => type === "execute" && sql.includes('UPDATE "internal_qr_codes" SET "status" = ?')),
    true,
  );
  assert.equal(
    calls.some(([type, sql]) => type === "execute" && sql.includes('UPDATE "scan_event_confirmations" SET')),
    true,
  );
  assert.equal(
    calls.some(([type, sql]) => type === "execute" && sql.includes('UPDATE "scan_events" SET')),
    true,
  );
});

test("markInboundLinkFailure records failed confirmation and scan summary without inventory links", async () => {
  const { db, calls } = createMockDb(createContext());

  await markInboundLinkFailure(db, "conf-1", "库存流水生成失败");

  assert.equal(
    calls.some(([type, sql]) => type === "execute" && sql.includes('UPDATE "scan_event_confirmations" SET')),
    true,
  );
  assert.equal(
    calls.some(([type, sql]) => type === "execute" && sql.includes('UPDATE "scan_events" SET "confirmationStatus" = ?')),
    true,
  );
});
