const { confirmImportInboundWithInventory } = require("./p1-import-inbound-service");

const FINAL_QR_STATUSES = new Set(["已入库", "已外发", "已投料", "已出口", "已作废", "冻结"]);

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function makeError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeUnit(unit) {
  const value = cleanText(unit).toLowerCase();
  if (["kg", "千克", "公斤"].includes(value)) return "kg";
  if (["t", "ton", "tons", "吨"].includes(value)) return "ton";
  return value;
}

function convertQrWeightToImportUnit(weight, fromUnit, toUnit) {
  const number = toNumber(weight);
  if (!number || number <= 0) {
    throw makeError(400, "INVALID_QR_WEIGHT", "二维码净重必须大于 0，不能把空重量当作 0 入库");
  }

  const from = normalizeUnit(fromUnit || "kg");
  const to = normalizeUnit(toUnit || "kg");
  if (from === to) return number;
  if (from === "ton" && to === "kg") return number * 1000;
  if (from === "kg" && to === "ton") return number / 1000;
  throw makeError(400, "UNSUPPORTED_WEIGHT_UNIT", `暂不支持从 ${fromUnit || "kg"} 换算到 ${toUnit || "kg"}`);
}

function getTargetQuantity(importBatch) {
  const declaredQuantity = toNumber(importBatch?.declaredQuantity) || 0;
  const plannedQuantity = toNumber(importBatch?.plannedQuantity) || 0;
  return declaredQuantity > 0 ? declaredQuantity : plannedQuantity;
}

function assertSameField(left, right, code, message) {
  if (left && right && left !== right) {
    throw makeError(409, code, message);
  }
}

function validateInboundLinkContext(context) {
  const { confirmation, scanEvent, qrCode, importBatch, rule, existingLinkedConfirmation } = context;
  if (!confirmation) throw makeError(404, "NOT_FOUND", "扫码确认记录不存在");
  if (confirmation.confirmationStatus !== "已确认" || confirmation.confirmationResult !== "confirmed") {
    throw makeError(409, "CONFIRMATION_NOT_CONFIRMED", "扫码确认记录必须已人工确认后才能联动入库");
  }
  if (confirmation.inventoryMovementId) {
    throw makeError(409, "CONFIRMATION_ALREADY_LINKED", "该扫码确认记录已关联库存流水，不能重复联动");
  }
  if (!scanEvent) throw makeError(404, "SCAN_EVENT_NOT_FOUND", "扫码事件不存在");
  if (confirmation.actionCode !== "inbound" || scanEvent.actionCode !== "inbound") {
    throw makeError(400, "ACTION_NOT_INBOUND", "原料入库联动只能联动 inbound 扫码动作");
  }
  if (scanEvent.inventoryMovementId) {
    throw makeError(409, "SCAN_EVENT_ALREADY_LINKED", "该扫码事件已关联库存流水，不能重复联动");
  }
  if (!qrCode) throw makeError(404, "QR_CODE_NOT_FOUND", "未找到内部二维码台账记录");
  if (qrCode.objectTypeCode === "TP") {
    throw makeError(400, "TP_NOT_SUPPORTED", "托盘/吨袋容器码与原料库存对象粒度未绑定，暂不允许直接触发进口入库");
  }
  if (qrCode.objectTypeCode !== "YL") {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "原料入库联动第一版只支持 YL 原料二维码");
  }
  if (FINAL_QR_STATUSES.has(qrCode.status)) {
    throw makeError(409, "QR_STATUS_NOT_ALLOWED", "二维码当前状态不允许入库联动");
  }
  if (!rule || rule.toStatus !== "已入库") {
    throw makeError(409, "STATE_RULE_NOT_MATCHED", "二维码当前状态未匹配启用的入库状态流转规则");
  }
  if (!qrCode.importBatchId) throw makeError(400, "MISSING_IMPORT_BATCH", "二维码缺少关联进口批次，不能联动入库");
  if (!qrCode.materialId) throw makeError(400, "MISSING_MATERIAL", "二维码缺少关联料件，不能联动入库");
  if (!qrCode.manualId) throw makeError(400, "MISSING_MANUAL", "二维码缺少关联手册，不能联动入库");
  if (!importBatch) throw makeError(404, "IMPORT_BATCH_NOT_FOUND", "进口批次不存在");
  assertSameField(qrCode.importBatchId, importBatch.id, "IMPORT_BATCH_MISMATCH", "二维码关联进口批次与入库批次不一致");
  assertSameField(scanEvent.importBatchId, qrCode.importBatchId, "SCAN_IMPORT_BATCH_MISMATCH", "扫码事件关联进口批次与二维码不一致");
  assertSameField(qrCode.materialId, importBatch.materialId, "MATERIAL_MISMATCH", "二维码料件与进口批次料件不一致");
  assertSameField(scanEvent.materialId, qrCode.materialId, "SCAN_MATERIAL_MISMATCH", "扫码事件料件与二维码不一致");
  assertSameField(qrCode.manualId, importBatch.manualId, "MANUAL_MISMATCH", "二维码手册与进口批次手册不一致");
  assertSameField(scanEvent.manualId, qrCode.manualId, "SCAN_MANUAL_MISMATCH", "扫码事件手册与二维码不一致");
  if (existingLinkedConfirmation) {
    throw makeError(409, "QR_ALREADY_LINKED_INBOUND", "该二维码已有入库联动记录，不能重复入库");
  }
}

function buildInboundLinkPayload(context, body = {}) {
  validateInboundLinkContext(context);
  const qrWeight = convertQrWeightToImportUnit(context.qrCode.netWeight, context.qrCode.weightUnit, context.importBatch.unit);
  const currentInboundQuantity = toNumber(context.importBatch.inboundQuantity) || 0;
  const inboundQuantity = currentInboundQuantity + qrWeight;
  const targetQuantity = getTargetQuantity(context.importBatch);
  if (!targetQuantity || targetQuantity <= 0) {
    throw makeError(400, "MISSING_TARGET_QUANTITY", "进口批次缺少报关数量或计划数量，不能联动入库");
  }
  if (inboundQuantity > targetQuantity + 0.000001) {
    throw makeError(409, "INBOUND_QUANTITY_EXCEEDED", "本次扫码入库后会超过进口批次可入库数量");
  }
  const stockLocation = nullableText(body.stockLocation) || nullableText(context.qrCode.currentLocation);
  if (!stockLocation) {
    throw makeError(400, "MISSING_STOCK_LOCATION", "请填写库存地点，或先维护二维码当前库位");
  }

  return {
    inboundQuantity,
    inboundAt: body.inboundAt,
    stockLocation,
    remark: nullableText(body.remark) || `由扫码确认 ${context.confirmation.confirmationCode || context.confirmation.id} 联动进口入库。`,
  };
}

async function findInboundLinkContext(db, confirmationId) {
  const confirmationRows = await db.$queryRawUnsafe(
    'SELECT * FROM "scan_event_confirmations" WHERE "id" = ? LIMIT 1',
    confirmationId,
  );
  const confirmation = confirmationRows[0] || null;
  const scanEventRows = confirmation
    ? await db.$queryRawUnsafe('SELECT * FROM "scan_events" WHERE "id" = ? LIMIT 1', confirmation.scanEventId)
    : [];
  const scanEvent = scanEventRows[0] || null;
  const qrCodeId = confirmation?.qrCodeId || scanEvent?.qrCodeId || null;
  const qrCodeValue = confirmation?.qrCode || scanEvent?.qrCode || null;
  const qrRows = qrCodeId
    ? await db.$queryRawUnsafe('SELECT * FROM "internal_qr_codes" WHERE "id" = ? LIMIT 1', qrCodeId)
    : qrCodeValue
      ? await db.$queryRawUnsafe('SELECT * FROM "internal_qr_codes" WHERE "qrCode" = ? LIMIT 1', qrCodeValue)
      : [];
  const qrCode = qrRows[0] || null;
  const importBatchRows = qrCode?.importBatchId
    ? await db.$queryRawUnsafe('SELECT * FROM "import_batches" WHERE "id" = ? AND "deletedAt" IS NULL LIMIT 1', qrCode.importBatchId)
    : [];
  const importBatch = importBatchRows[0] || null;
  const ruleRows = qrCode
    ? await db.$queryRawUnsafe(
        `SELECT * FROM "object_state_rules"
         WHERE "objectTypeCode" = ? AND "actionCode" = ? AND "fromStatus" = ? AND "toStatus" = ? AND "isActive" = 1
         ORDER BY "sortOrder" ASC LIMIT 1`,
        qrCode.objectTypeCode,
        "inbound",
        qrCode.status,
        "已入库",
      )
    : [];
  const duplicateRows = qrCode
    ? await db.$queryRawUnsafe(
        `SELECT c."id" FROM "scan_event_confirmations" c
         JOIN "scan_events" s ON s."id" = c."scanEventId"
         WHERE c."qrCodeId" = ? AND c."inventoryMovementId" IS NOT NULL AND s."actionCode" = ? AND c."id" <> ?
         LIMIT 1`,
        qrCode.id,
        "inbound",
        confirmationId,
      )
    : [];

  return {
    confirmation,
    scanEvent,
    qrCode,
    importBatch,
    rule: ruleRows[0] || null,
    existingLinkedConfirmation: duplicateRows[0] || null,
  };
}

async function updateInboundLinkResult(db, { confirmation, scanEvent, qrCode, importBatch, rule }, inventoryMovement, reviewDepartment) {
  const now = new Date().toISOString();
  const afterQrStatus = rule.toStatus || "已入库";
  await db.$executeRawUnsafe(
    'UPDATE "internal_qr_codes" SET "status" = ?, "updatedAt" = ? WHERE "id" = ?',
    afterQrStatus,
    now,
    qrCode.id,
  );
  await db.$executeRawUnsafe(
    `UPDATE "scan_event_confirmations" SET
      "inventoryMovementId" = ?, "inventoryMovementNo" = ?, "beforeQrStatus" = ?, "afterQrStatus" = ?,
      "businessModule" = ?, "businessRecordId" = ?, "businessRecordNoSnapshot" = ?,
      "reviewDepartment" = COALESCE(?, "reviewDepartment"), "updatedAt" = ?
     WHERE "id" = ?`,
    inventoryMovement.id,
    inventoryMovement.movementNo,
    qrCode.status,
    afterQrStatus,
    "import",
    importBatch.id,
    importBatch.importBatchNo,
    nullableText(reviewDepartment),
    now,
    confirmation.id,
  );
  await db.$executeRawUnsafe(
    'UPDATE "scan_events" SET "inventoryMovementId" = ?, "confirmationStatus" = ?, "updatedAt" = ? WHERE "id" = ?',
    inventoryMovement.id,
    "已确认",
    now,
    scanEvent.id,
  );
}

async function markInboundLinkFailure(db, confirmationId, message) {
  const now = new Date().toISOString();
  await db.$executeRawUnsafe(
    'UPDATE "scan_event_confirmations" SET "confirmationStatus" = ?, "confirmationResult" = ?, "failureReason" = ?, "updatedAt" = ? WHERE "id" = ?',
    "确认失败",
    "failed",
    message,
    now,
    confirmationId,
  );
  await db.$executeRawUnsafe(
    `UPDATE "scan_events" SET "confirmationStatus" = ?, "updatedAt" = ?
     WHERE "id" = (SELECT "scanEventId" FROM "scan_event_confirmations" WHERE "id" = ?)`,
    "确认失败",
    now,
    confirmationId,
  );
}

async function linkInboundScanConfirmation({
  db,
  confirmationId,
  body = {},
  currentUserId,
  confirmImportInboundWithInventoryFn = confirmImportInboundWithInventory,
}) {
  const context = await findInboundLinkContext(db, confirmationId);
  validateInboundLinkContext(context);
  const inboundPayload = buildInboundLinkPayload(context, body);
  const { importBatch, inventoryMovement } = await confirmImportInboundWithInventoryFn({
    db,
    importBatchId: context.qrCode.importBatchId,
    body: inboundPayload,
    currentUserId,
  });
  await updateInboundLinkResult(db, context, inventoryMovement, body.reviewDepartment);

  return {
    confirmation: {
      ...context.confirmation,
      inventoryMovementId: inventoryMovement.id,
      inventoryMovementNo: inventoryMovement.movementNo,
      beforeQrStatus: context.qrCode.status,
      afterQrStatus: context.rule.toStatus || "已入库",
      businessModule: "import",
      businessRecordId: context.importBatch.id,
      businessRecordNoSnapshot: context.importBatch.importBatchNo,
    },
    importBatch,
    inventoryMovement,
    qrCode: {
      ...context.qrCode,
      status: context.rule.toStatus || "已入库",
    },
  };
}

module.exports = {
  buildInboundLinkPayload,
  convertQrWeightToImportUnit,
  findInboundLinkContext,
  linkInboundScanConfirmation,
  markInboundLinkFailure,
  validateInboundLinkContext,
};
