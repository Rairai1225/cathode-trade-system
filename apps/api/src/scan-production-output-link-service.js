const {
  confirmProductionCustomsWithInventory,
  findProductionRecordForCustoms,
} = require("./p1-production-customs-confirm-service");
const {
  decimalToNumber,
  optionalDate,
} = require("./p1-quantity-utils");

const PRODUCTION_OUTPUT_ACTION_CODE = "production_output";
const TARGET_OUTPUT_STATUS = "已成品入库";
const CLOSED_PRODUCTION_STATUSES = new Set(["异常", "作废"]);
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

function convertQrWeightToOutputUnit(weight, fromUnit, toUnit) {
  const number = toNumber(weight);
  if (!number || number <= 0) {
    throw makeError(400, "INVALID_QR_WEIGHT", "二维码净重必须大于 0，不能把空重量当作 0 生产产出入库");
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
    throw makeError(400, "YL_NOT_SUPPORTED", "YL 原料码不能作为生产产出二维码，请使用 CP 成品二维码");
  }
  if (qrCode.objectTypeCode === "QQT") {
    throw makeError(400, "QQT_NOT_SUPPORTED", "QQT 前驱体/中间品码第一版不参与生产产出联动，请使用 CP 成品二维码");
  }
  if (qrCode.objectTypeCode === "TP") {
    throw makeError(400, "TP_NOT_SUPPORTED", "托盘/吨袋容器码暂不支持直接触发生产产出入库，请使用 CP 成品二维码");
  }
  if (["BHG", "FCP"].includes(qrCode.objectTypeCode)) {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "不合格品/副产品码第一版不参与生产产出联动");
  }
  if (qrCode.objectTypeCode !== "CP") {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "生产产出联动第一版只支持 CP 成品二维码");
  }
  if (qrCode.status !== "已生成") {
    throw makeError(409, "QR_STATUS_NOT_ALLOWED", "CP 成品二维码当前状态必须为已生成，才能生产产出入库联动");
  }
  if (!rule || rule.toStatus !== TARGET_OUTPUT_STATUS) {
    throw makeError(409, "STATE_RULE_NOT_MATCHED", "二维码当前状态未匹配启用的生产产出状态流转规则");
  }
}

function validateProductionOutputLinkContext(context) {
  const { confirmation, scanEvent, qrCode, productionRecord, rule, existingLinkedConfirmation } = context;
  if (!confirmation) throw makeError(404, "NOT_FOUND", "扫码确认记录不存在");
  if (confirmation.confirmationStatus !== "已确认" || confirmation.confirmationResult !== "confirmed") {
    throw makeError(409, "CONFIRMATION_NOT_CONFIRMED", "扫码确认记录必须已人工确认后才能联动生产产出入库");
  }
  if (confirmation.inventoryMovementId) {
    throw makeError(409, "CONFIRMATION_ALREADY_LINKED", "该扫码确认记录已关联库存流水，不能重复联动");
  }
  if (!scanEvent) throw makeError(404, "SCAN_EVENT_NOT_FOUND", "扫码事件不存在");
  if (confirmation.actionCode !== PRODUCTION_OUTPUT_ACTION_CODE || scanEvent.actionCode !== PRODUCTION_OUTPUT_ACTION_CODE) {
    throw makeError(400, "ACTION_NOT_PRODUCTION_OUTPUT", "生产产出联动只能联动 production_output 扫码动作");
  }
  if (scanEvent.inventoryMovementId) {
    throw makeError(409, "SCAN_EVENT_ALREADY_LINKED", "该扫码事件已关联库存流水，不能重复联动");
  }
  if (!qrCode) throw makeError(404, "QR_CODE_NOT_FOUND", "未找到内部二维码台账记录");
  validateObjectTypeAndStatus(qrCode, rule);
  if (!qrCode.productItemId) {
    throw makeError(400, "MISSING_PRODUCT_ITEM", "CP 二维码缺少关联成品，不能联动生产产出入库");
  }
  if (!qrCode.manualId) {
    throw makeError(400, "MISSING_MANUAL", "二维码缺少关联手册，不能联动生产产出入库");
  }
  if (!productionRecord) throw makeError(404, "PRODUCTION_RECORD_NOT_FOUND", "生产记录不存在");
  if (CLOSED_PRODUCTION_STATUSES.has(productionRecord.status)) {
    throw makeError(409, "PRODUCTION_RECORD_CLOSED", "生产记录已异常或作废，不能联动生产产出入库");
  }

  assertSameField(scanEvent.qrCodeId, qrCode.id, "SCAN_QR_MISMATCH", "扫码事件关联二维码与确认记录不一致");
  assertSameField(confirmation.qrCodeId, qrCode.id, "CONFIRMATION_QR_MISMATCH", "扫码确认关联二维码与台账不一致");
  assertSameField(scanEvent.productItemId, qrCode.productItemId, "SCAN_PRODUCT_ITEM_MISMATCH", "扫码事件产出产品与二维码不一致");
  assertSameField(scanEvent.manualId, qrCode.manualId, "SCAN_MANUAL_MISMATCH", "扫码事件手册与二维码不一致");
  assertSameField(productionRecord.manualId, qrCode.manualId, "PRODUCTION_MANUAL_MISMATCH", "生产记录手册与二维码手册不一致");
  assertSameField(scanEvent.productionRecordId, productionRecord.id, "SCAN_PRODUCTION_RECORD_MISMATCH", "扫码事件关联生产记录与本次联动生产记录不一致");
  if (confirmation.businessModule === "production") {
    assertSameField(confirmation.businessRecordId, productionRecord.id, "CONFIRMATION_PRODUCTION_RECORD_MISMATCH", "扫码确认关联生产记录与本次联动生产记录不一致");
  }
  if (existingLinkedConfirmation) {
    throw makeError(409, "QR_ALREADY_LINKED_PRODUCTION_OUTPUT", "该二维码已有生产产出联动记录，不能重复成品入库");
  }
}

function assertHasConfirmedInputMovement(productionRecord) {
  const hasInputMovement = (productionRecord.inputItems || []).some((item) => !item.deletedAt && item.inventoryMovementId);
  if (!hasInputMovement) {
    throw makeError(409, "PRODUCTION_INPUT_NOT_CONFIRMED", "生产记录尚无生产领用出库事实，不能直接联动生产产出入库");
  }
}

function findMatchingOutputItem(context, body = {}) {
  const outputItemId = nullableText(body.outputItemId);
  const candidates = (context.productionRecord.outputItems || []).filter(
    (item) => !item.deletedAt && item.productItemId === context.qrCode.productItemId,
  );
  if (!candidates.length) {
    throw makeError(400, "NO_MATCHED_OUTPUT_ITEM", "生产产出明细中没有匹配该二维码成品的明细");
  }
  if (outputItemId) {
    const selected = candidates.find((item) => item.id === outputItemId);
    if (!selected) {
      throw makeError(400, "OUTPUT_ITEM_NOT_MATCHED", "所选 outputItemId 对应的生产产出明细不存在，或产出产品与二维码不一致");
    }
    return selected;
  }
  if (candidates.length > 1) {
    throw makeError(400, "OUTPUT_ITEM_REQUIRED", "生产记录中同一产出产品存在多条明细，请填写 outputItemId 选择具体生产产出明细");
  }
  return candidates[0];
}

function validateSelectedOutputItem(context, outputItem) {
  if (outputItem.inventoryMovementId) {
    throw makeError(409, "OUTPUT_ITEM_ALREADY_LINKED", "该生产产出明细已关联库存流水，不能重复生产产出入库");
  }
  const outputQuantity = decimalToNumber(outputItem.outputQuantity);
  if (!outputQuantity || outputQuantity <= 0) {
    throw makeError(400, "INVALID_OUTPUT_QUANTITY", "生产产出明细数量必须大于 0");
  }
  const qrQuantity = convertQrWeightToOutputUnit(context.qrCode.netWeight, context.qrCode.weightUnit, outputItem.unit);
  if (Math.abs(qrQuantity - outputQuantity) > QUANTITY_EPSILON) {
    throw makeError(409, "QR_QUANTITY_NOT_MATCHED", "二维码净重必须等于所选生产产出明细数量；如为部分产出，请先拆分产出明细");
  }
  return {
    outputQuantity,
    qrQuantity,
  };
}

function buildProductionOutputLinkPayload(context, body = {}) {
  validateProductionOutputLinkContext(context);
  assertHasConfirmedInputMovement(context.productionRecord);
  const outputItem = findMatchingOutputItem(context, body);
  const { outputQuantity } = validateSelectedOutputItem(context, outputItem);
  const inboundLocation =
    nullableText(body.inboundLocation) ||
    nullableText(body.stockLocation) ||
    nullableText(context.qrCode.currentLocation) ||
    nullableText(outputItem.inboundLocation);
  if (!inboundLocation) {
    throw makeError(400, "MISSING_INBOUND_LOCATION", "请填写产出入库地点，或先维护二维码当前库位 / 产出明细入库地点");
  }
  return {
    outputItem,
    outputQuantity,
    inboundLocation,
    outputMovementAt: optionalDate(body, "outputMovementAt", "生产产出入库日期") || context.productionRecord.productionDate || new Date(),
    remark: nullableText(body.remark) || `由扫码确认 ${context.confirmation.confirmationCode || context.confirmation.id} 联动生产产出入库。`,
  };
}

async function findProductionOutputLinkContext(db, confirmationId, body = {}) {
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

  const productionRecordId =
    nullableText(body.productionRecordId) ||
    nullableText(scanEvent?.productionRecordId) ||
    (confirmation?.businessModule === "production" ? nullableText(confirmation.businessRecordId) : null);
  const productionRecord = productionRecordId ? await findProductionRecordForCustoms(db, productionRecordId) : null;
  const rule = qrCode
    ? await db.objectStateRule.findFirst({
        where: {
          objectTypeCode: qrCode.objectTypeCode,
          actionCode: PRODUCTION_OUTPUT_ACTION_CODE,
          fromStatus: qrCode.status,
          toStatus: TARGET_OUTPUT_STATUS,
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
          scanEvent: { actionCode: PRODUCTION_OUTPUT_ACTION_CODE },
        },
      })
    : null;

  return {
    confirmation,
    scanEvent,
    qrCode,
    productionRecord,
    rule,
    existingLinkedConfirmation,
  };
}

async function updateProductionOutputLinkResult(db, context, payload, inventoryMovement, reviewDepartment) {
  const afterQrStatus = context.rule.toStatus || TARGET_OUTPUT_STATUS;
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
      businessModule: "production",
      businessRecordId: context.productionRecord.id,
      businessRecordNoSnapshot: context.productionRecord.productionNo,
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

async function markProductionOutputLinkFailure(db, confirmationId, message) {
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

function getSingleProductionOutputMovement(result) {
  const generatedMovements = result.generatedMovements || [];
  if (generatedMovements.length > 1) {
    throw makeError(409, "PRODUCTION_OUTPUT_LINK_SCOPE_EXCEEDED", "生产产出扫码联动一次只能生成一条生产产出入库库存流水，请检查 outputItemId 和目标产出明细范围");
  }
  const inventoryMovement = generatedMovements[0];
  if (!inventoryMovement) {
    throw makeError(409, "OUTPUT_ITEM_ALREADY_CONFIRMED", "该生产产出明细已确认成品入库，不能重复联动");
  }
  if (inventoryMovement.movementType !== "生产产出入库" || inventoryMovement.direction !== "增加") {
    throw makeError(409, "PRODUCTION_OUTPUT_MOVEMENT_INVALID", "生产产出联动只能关联生产产出入库库存流水，不能关联生产领用或其他库存动作");
  }
  return inventoryMovement;
}

async function linkProductionOutputScanConfirmation({
  db,
  confirmationId,
  body = {},
  currentUserId,
  confirmProductionCustomsWithInventoryFn = confirmProductionCustomsWithInventory,
  recalculateManualBalancesFn,
}) {
  const context = await findProductionOutputLinkContext(db, confirmationId, body);
  validateProductionOutputLinkContext(context);
  const payload = buildProductionOutputLinkPayload(context, body);
  const result = await confirmProductionCustomsWithInventoryFn({
    db,
    productionRecordId: context.productionRecord.id,
    body: {
      ...body,
      inboundLocation: payload.inboundLocation,
      outputMovementAt: payload.outputMovementAt,
      remark: payload.remark,
    },
    currentUserId,
    targetInputItemIds: [],
    targetOutputItemIds: [payload.outputItem.id],
    updateProductionRecord: false,
    recalculateManualBalancesFn,
  });
  const inventoryMovement = getSingleProductionOutputMovement(result);
  await updateProductionOutputLinkResult(db, context, payload, inventoryMovement, body.reviewDepartment);

  return {
    confirmation: {
      ...context.confirmation,
      inventoryMovementId: inventoryMovement.id,
      inventoryMovementNo: inventoryMovement.movementNo,
      beforeQrStatus: context.qrCode.status,
      afterQrStatus: context.rule.toStatus || TARGET_OUTPUT_STATUS,
      businessModule: "production",
      businessRecordId: context.productionRecord.id,
      businessRecordNoSnapshot: context.productionRecord.productionNo,
    },
    inventoryMovement,
    productionRecord: result.productionRecord || context.productionRecord,
    outputItem: {
      ...payload.outputItem,
      inventoryMovementId: inventoryMovement.id,
    },
    qrCode: {
      ...context.qrCode,
      status: context.rule.toStatus || TARGET_OUTPUT_STATUS,
    },
    balanceRecalculation: result.balanceRecalculation,
  };
}

module.exports = {
  buildProductionOutputLinkPayload,
  convertQrWeightToOutputUnit,
  findProductionOutputLinkContext,
  linkProductionOutputScanConfirmation,
  markProductionOutputLinkFailure,
  validateProductionOutputLinkContext,
};
