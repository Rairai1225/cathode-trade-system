const {
  confirmExportOutboundWithInventory,
  findExportBatchForOutbound,
} = require("./p1-export-outbound-service");
const {
  decimalToNumber,
  optionalDate,
} = require("./p1-quantity-utils");

const EXPORT_OUTBOUND_ACTION_CODE = "export_outbound";
const TARGET_EXPORT_STATUS = "已出口";
const CLOSED_EXPORT_STATUSES = new Set(["异常", "作废"]);
const QUANTITY_EPSILON = 0.000001;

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

function convertQrWeightToExportUnit(weight, fromUnit, toUnit) {
  const number = toNumber(weight);
  if (!number || number <= 0) {
    throw makeError(400, "INVALID_QR_WEIGHT", "二维码净重必须大于 0，不能把空重量当作 0 出口出库");
  }

  const from = normalizeUnit(fromUnit || "kg");
  const to = normalizeUnit(toUnit || "kg");
  if (from === to) return number;
  if (from === "ton" && to === "kg") return number * 1000;
  if (from === "kg" && to === "ton") return number / 1000;
  throw makeError(400, "UNSUPPORTED_WEIGHT_UNIT", `暂不支持从 ${fromUnit || "kg"} 换算到 ${toUnit || "kg"}`);
}

function assertSameField(left, right, code, message) {
  if (left && right && left !== right) {
    throw makeError(409, code, message);
  }
}

function validateObjectTypeAndStatus(qrCode, rule) {
  if (qrCode.objectTypeCode === "YL") {
    throw makeError(400, "YL_NOT_SUPPORTED", "YL 原料码不能作为出口成品出库对象，请使用 CP 成品二维码");
  }
  if (qrCode.objectTypeCode === "QQT") {
    throw makeError(400, "QQT_NOT_SUPPORTED", "QQT 前驱体/中间品码不能直接作为最终出口成品，请使用 CP 成品二维码");
  }
  if (qrCode.objectTypeCode === "TP") {
    throw makeError(400, "TP_NOT_SUPPORTED", "托盘/吨袋容器码暂不支持直接触发出口出库，请使用 CP 成品二维码");
  }
  if (["BHG", "FCP"].includes(qrCode.objectTypeCode)) {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "不合格品/副产品码第一版不参与出口出库联动");
  }
  if (qrCode.objectTypeCode !== "CP") {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "出口出库联动第一版只支持 CP 成品二维码");
  }
  if (qrCode.status !== "已成品入库") {
    throw makeError(409, "QR_STATUS_NOT_ALLOWED", "CP 成品二维码当前状态必须为已成品入库，才能出口出库联动");
  }
  if (!rule || rule.toStatus !== TARGET_EXPORT_STATUS) {
    throw makeError(409, "STATE_RULE_NOT_MATCHED", "二维码当前状态未匹配启用的出口出库状态流转规则");
  }
}

function validateExportOutboundLinkContext(context) {
  const { confirmation, scanEvent, qrCode, exportBatch, rule, existingLinkedConfirmation } = context;
  if (!confirmation) throw makeError(404, "NOT_FOUND", "扫码确认记录不存在");
  if (confirmation.confirmationStatus !== "已确认" || confirmation.confirmationResult !== "confirmed") {
    throw makeError(409, "CONFIRMATION_NOT_CONFIRMED", "扫码确认记录必须已人工确认后才能联动出口出库");
  }
  if (confirmation.inventoryMovementId) {
    throw makeError(409, "CONFIRMATION_ALREADY_LINKED", "该扫码确认记录已关联库存流水，不能重复联动");
  }
  if (!scanEvent) throw makeError(404, "SCAN_EVENT_NOT_FOUND", "扫码事件不存在");
  if (confirmation.actionCode !== EXPORT_OUTBOUND_ACTION_CODE || scanEvent.actionCode !== EXPORT_OUTBOUND_ACTION_CODE) {
    throw makeError(400, "ACTION_NOT_EXPORT_OUTBOUND", "出口出库联动只能联动 export_outbound 扫码动作");
  }
  if (scanEvent.inventoryMovementId) {
    throw makeError(409, "SCAN_EVENT_ALREADY_LINKED", "该扫码事件已关联库存流水，不能重复联动");
  }
  if (!qrCode) throw makeError(404, "QR_CODE_NOT_FOUND", "未找到内部二维码台账记录");
  validateObjectTypeAndStatus(qrCode, rule);
  if (!qrCode.productItemId) {
    throw makeError(400, "MISSING_PRODUCT_ITEM", "CP 二维码缺少关联成品，不能联动出口出库");
  }
  if (!qrCode.manualId) {
    throw makeError(400, "MISSING_MANUAL", "二维码缺少关联手册，不能联动出口出库");
  }
  if (!exportBatch) throw makeError(404, "EXPORT_BATCH_NOT_FOUND", "出口批次不存在");
  if (CLOSED_EXPORT_STATUSES.has(exportBatch.exportStatus)) {
    throw makeError(409, "EXPORT_BATCH_CLOSED", "出口批次已异常或作废，不能联动出口出库");
  }

  assertSameField(scanEvent.qrCodeId, qrCode.id, "SCAN_QR_MISMATCH", "扫码事件关联二维码与确认记录不一致");
  assertSameField(confirmation.qrCodeId, qrCode.id, "CONFIRMATION_QR_MISMATCH", "扫码确认关联二维码与台账不一致");
  assertSameField(scanEvent.productItemId, qrCode.productItemId, "SCAN_PRODUCT_ITEM_MISMATCH", "扫码事件出口产品与二维码不一致");
  assertSameField(scanEvent.manualId, qrCode.manualId, "SCAN_MANUAL_MISMATCH", "扫码事件手册与二维码不一致");
  assertSameField(exportBatch.manualId, qrCode.manualId, "EXPORT_MANUAL_MISMATCH", "出口批次手册与二维码手册不一致");
  assertSameField(scanEvent.exportBatchId, exportBatch.id, "SCAN_EXPORT_BATCH_MISMATCH", "扫码事件关联出口批次与本次联动出口批次不一致");
  if (confirmation.businessModule === "export") {
    assertSameField(confirmation.businessRecordId, exportBatch.id, "CONFIRMATION_EXPORT_BATCH_MISMATCH", "扫码确认关联出口批次与本次联动出口批次不一致");
  }
  if (existingLinkedConfirmation) {
    throw makeError(409, "QR_ALREADY_LINKED_EXPORT_OUTBOUND", "该二维码已有出口出库联动记录，不能重复出口");
  }
}

function findMatchingExportBatchItem(context, body = {}) {
  const exportBatchItemId = nullableText(body.exportBatchItemId);
  const candidates = (context.exportBatch.items || []).filter(
    (item) => !item.deletedAt && item.productItemId === context.qrCode.productItemId,
  );
  if (!candidates.length) {
    throw makeError(400, "NO_MATCHED_EXPORT_ITEM", "出口明细中没有匹配该二维码成品的明细");
  }
  if (exportBatchItemId) {
    const selected = candidates.find((item) => item.id === exportBatchItemId);
    if (!selected) {
      throw makeError(400, "EXPORT_ITEM_NOT_MATCHED", "所选 exportBatchItemId 对应的出口明细不存在，或出口产品与二维码不一致");
    }
    return selected;
  }
  if (candidates.length > 1) {
    throw makeError(400, "EXPORT_ITEM_REQUIRED", "出口批次中同一产品存在多条出口明细，请填写 exportBatchItemId 选择具体出口明细");
  }
  return candidates[0];
}

function validateSelectedExportBatchItem(context, exportBatchItem) {
  if (exportBatchItem.inventoryMovementId) {
    throw makeError(409, "EXPORT_ITEM_ALREADY_LINKED", "该出口明细已关联库存流水，不能重复出口出库");
  }
  const exportQuantity = decimalToNumber(exportBatchItem.exportQuantity);
  if (!exportQuantity || exportQuantity <= 0) {
    throw makeError(400, "INVALID_EXPORT_QUANTITY", "出口明细数量必须大于 0");
  }
  const qrQuantity = convertQrWeightToExportUnit(context.qrCode.netWeight, context.qrCode.weightUnit, exportBatchItem.unit);
  if (Math.abs(qrQuantity - exportQuantity) > QUANTITY_EPSILON) {
    throw makeError(409, "QR_QUANTITY_NOT_MATCHED", "二维码净重必须等于所选出口明细数量；如为部分出口，请先拆分出口明细");
  }
  return {
    exportQuantity,
    qrQuantity,
  };
}

function buildExportOutboundLinkPayload(context, body = {}) {
  validateExportOutboundLinkContext(context);
  const exportBatchItem = findMatchingExportBatchItem(context, body);
  const { exportQuantity } = validateSelectedExportBatchItem(context, exportBatchItem);
  const stockLocation =
    nullableText(body.stockLocation) ||
    nullableText(context.qrCode.currentLocation) ||
    nullableText(exportBatchItem.stockLocation) ||
    nullableText(context.exportBatch.stockLocation);
  if (!stockLocation) {
    throw makeError(400, "MISSING_STOCK_LOCATION", "请填写出口出库地点，或先维护二维码当前库位 / 出口明细出库地点");
  }
  return {
    exportBatchItem,
    exportQuantity,
    stockLocation,
    outboundDate: optionalDate(body, "outboundDate", "出口出库日期") || context.exportBatch.outboundDate || new Date(),
    remark: nullableText(body.remark) || `由扫码确认 ${context.confirmation.confirmationCode || context.confirmation.id} 联动出口出库。`,
  };
}

async function findExportOutboundLinkContext(db, confirmationId, body = {}) {
  const confirmation = await db.scanEventConfirmation.findUnique({
    where: { id: confirmationId },
    include: { scanEvent: true, qrCodeLedger: true },
  });
  const scanEvent = confirmation?.scanEvent || null;
  let qrCode = confirmation?.qrCodeLedger || null;
  if (!qrCode && (confirmation?.qrCode || scanEvent?.qrCode)) {
    qrCode = await db.internalQrCode.findFirst({
      where: { qrCode: confirmation?.qrCode || scanEvent?.qrCode },
    });
  }

  const exportBatchId =
    nullableText(body.exportBatchId) ||
    nullableText(scanEvent?.exportBatchId) ||
    (confirmation?.businessModule === "export" ? nullableText(confirmation.businessRecordId) : null);
  const exportBatch = exportBatchId ? await findExportBatchForOutbound(db, exportBatchId) : null;
  const rule = qrCode
    ? await db.objectStateRule.findFirst({
        where: {
          objectTypeCode: qrCode.objectTypeCode,
          actionCode: EXPORT_OUTBOUND_ACTION_CODE,
          fromStatus: qrCode.status,
          toStatus: TARGET_EXPORT_STATUS,
          isActive: true,
        },
        orderBy: { sortOrder: "asc" },
      })
    : null;
  const existingLinkedConfirmation = qrCode
    ? await db.scanEventConfirmation.findFirst({
        where: {
          qrCodeId: qrCode.id,
          id: { not: confirmationId },
          inventoryMovementId: { not: null },
          scanEvent: { actionCode: EXPORT_OUTBOUND_ACTION_CODE },
        },
      })
    : null;

  return {
    confirmation,
    scanEvent,
    qrCode,
    exportBatch,
    rule,
    existingLinkedConfirmation,
  };
}

async function updateExportOutboundLinkResult(db, context, payload, inventoryMovement, reviewDepartment) {
  const afterQrStatus = context.rule.toStatus || TARGET_EXPORT_STATUS;
  await db.internalQrCode.update({
    where: { id: context.qrCode.id },
    data: { status: afterQrStatus },
  });
  await db.scanEventConfirmation.update({
    where: { id: context.confirmation.id },
    data: {
      inventoryMovementId: inventoryMovement.id,
      inventoryMovementNo: inventoryMovement.movementNo,
      beforeQrStatus: context.qrCode.status,
      afterQrStatus,
      businessModule: "export",
      businessRecordId: context.exportBatch.id,
      businessRecordNoSnapshot: context.exportBatch.exportBatchNo,
      ...(nullableText(reviewDepartment) ? { reviewDepartment: nullableText(reviewDepartment) } : {}),
    },
  });
  await db.scanEvent.update({
    where: { id: context.scanEvent.id },
    data: {
      inventoryMovementId: inventoryMovement.id,
      confirmationStatus: "已确认",
    },
  });
}

async function markExportOutboundLinkFailure(db, confirmationId, message) {
  const confirmation = await db.scanEventConfirmation.update({
    where: { id: confirmationId },
    data: {
      confirmationStatus: "确认失败",
      confirmationResult: "failed",
      failureReason: message,
    },
  });
  await db.scanEvent.update({
    where: { id: confirmation.scanEventId },
    data: { confirmationStatus: "确认失败" },
  });
}

function getSingleExportOutboundMovement(result) {
  const generatedMovements = result.generatedMovements || [];
  if (generatedMovements.length > 1) {
    throw makeError(409, "EXPORT_OUTBOUND_LINK_SCOPE_EXCEEDED", "出口出库扫码联动一次只能生成一条出口出库库存流水，请检查 exportBatchItemId 和目标出口明细范围");
  }
  const inventoryMovement = generatedMovements[0];
  if (!inventoryMovement) {
    throw makeError(409, "EXPORT_ITEM_ALREADY_CONFIRMED", "该出口明细已确认出口出库，不能重复联动");
  }
  if (inventoryMovement.movementType !== "出口出库" || inventoryMovement.direction !== "减少") {
    throw makeError(409, "EXPORT_OUTBOUND_MOVEMENT_INVALID", "出口出库联动只能关联出口出库库存流水，不能关联生产、报关或其他库存动作");
  }
  return inventoryMovement;
}

async function linkExportOutboundScanConfirmation({
  db,
  confirmationId,
  body = {},
  currentUserId,
  confirmExportOutboundWithInventoryFn = confirmExportOutboundWithInventory,
  recalculateManualBalancesFn,
}) {
  const context = await findExportOutboundLinkContext(db, confirmationId, body);
  validateExportOutboundLinkContext(context);
  const payload = buildExportOutboundLinkPayload(context, body);
  const result = await confirmExportOutboundWithInventoryFn({
    db,
    exportBatchId: context.exportBatch.id,
    body: {
      ...body,
      stockLocation: payload.stockLocation,
      outboundDate: payload.outboundDate,
      remark: payload.remark,
    },
    currentUserId,
    targetExportBatchItemIds: [payload.exportBatchItem.id],
    updateExportBatchStatus: "whenAllConfirmed",
    recalculateManualBalancesFn,
  });
  const inventoryMovement = getSingleExportOutboundMovement(result);
  await updateExportOutboundLinkResult(db, context, payload, inventoryMovement, body.reviewDepartment);

  return {
    confirmation: {
      ...context.confirmation,
      inventoryMovementId: inventoryMovement.id,
      inventoryMovementNo: inventoryMovement.movementNo,
      beforeQrStatus: context.qrCode.status,
      afterQrStatus: context.rule.toStatus || TARGET_EXPORT_STATUS,
      businessModule: "export",
      businessRecordId: context.exportBatch.id,
      businessRecordNoSnapshot: context.exportBatch.exportBatchNo,
    },
    inventoryMovement,
    exportBatch: result.exportBatch || context.exportBatch,
    exportBatchItem: {
      ...payload.exportBatchItem,
      inventoryMovementId: inventoryMovement.id,
    },
    qrCode: {
      ...context.qrCode,
      status: context.rule.toStatus || TARGET_EXPORT_STATUS,
    },
    balanceRecalculation: result.balanceRecalculation,
  };
}

module.exports = {
  buildExportOutboundLinkPayload,
  convertQrWeightToExportUnit,
  findExportOutboundLinkContext,
  linkExportOutboundScanConfirmation,
  markExportOutboundLinkFailure,
  validateExportOutboundLinkContext,
};
