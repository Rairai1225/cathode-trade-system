const {
  confirmProductionCustomsWithInventory,
  findProductionRecordForCustoms,
} = require("./p1-production-customs-confirm-service");
const {
  decimalToNumber,
  optionalDate,
} = require("./p1-quantity-utils");

const PRODUCTION_INPUT_ACTION_CODE = "production_issue";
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

function convertQrWeightToInputUnit(weight, fromUnit, toUnit) {
  const number = toNumber(weight);
  if (!number || number <= 0) {
    throw makeError(400, "INVALID_QR_WEIGHT", "二维码净重必须大于 0，不能把空重量当作 0 生产领用");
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

function getQrInputKind(qrCode) {
  if (qrCode.objectTypeCode === "YL") {
    return {
      itemKind: "material",
      field: "materialId",
      value: qrCode.materialId,
      missingMessage: "二维码缺少关联料件，不能联动生产领用",
    };
  }
  if (qrCode.objectTypeCode === "QQT") {
    return {
      itemKind: "product_item",
      field: "productItemId",
      value: qrCode.productItemId,
      missingMessage: "二维码缺少关联前驱体/中间品，不能联动生产领用",
    };
  }
  return null;
}

function validateObjectTypeAndStatus(qrCode, rule) {
  if (qrCode.objectTypeCode === "TP") {
    throw makeError(400, "TP_NOT_SUPPORTED", "托盘/吨袋容器码暂不支持直接触发生产领用，请使用 YL 原料二维码或 QQT 前驱体/中间品二维码");
  }
  if (qrCode.objectTypeCode === "CP") {
    throw makeError(400, "CP_NOT_SUPPORTED", "CP 成品码第一版不支持生产领用联动，不能作为生产投入二维码");
  }
  if (["BHG", "FCP"].includes(qrCode.objectTypeCode)) {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "不合格品/副产品码第一版不参与生产领用联动");
  }
  if (!["YL", "QQT"].includes(qrCode.objectTypeCode)) {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "生产领用联动第一版只支持 YL 原料或 QQT 前驱体/中间品二维码");
  }
  if (qrCode.objectTypeCode === "YL" && qrCode.status !== "已入库") {
    throw makeError(409, "QR_STATUS_NOT_ALLOWED", "YL 原料二维码当前状态必须为已入库，才能生产领用联动");
  }
  if (qrCode.objectTypeCode === "QQT" && qrCode.status !== "已返还") {
    throw makeError(409, "QR_STATUS_NOT_ALLOWED", "QQT 前驱体/中间品二维码当前状态必须为已返还，才能生产领用联动");
  }
  if (!rule || rule.toStatus !== "已投料") {
    throw makeError(409, "STATE_RULE_NOT_MATCHED", "二维码当前状态未匹配启用的生产领用状态流转规则");
  }
}

function validateProductionInputLinkContext(context) {
  const { confirmation, scanEvent, qrCode, productionRecord, rule, existingLinkedConfirmation } = context;
  if (!confirmation) throw makeError(404, "NOT_FOUND", "扫码确认记录不存在");
  if (confirmation.confirmationStatus !== "已确认" || confirmation.confirmationResult !== "confirmed") {
    throw makeError(409, "CONFIRMATION_NOT_CONFIRMED", "扫码确认记录必须已人工确认后才能联动生产领用");
  }
  if (confirmation.inventoryMovementId) {
    throw makeError(409, "CONFIRMATION_ALREADY_LINKED", "该扫码确认记录已关联库存流水，不能重复联动");
  }
  if (!scanEvent) throw makeError(404, "SCAN_EVENT_NOT_FOUND", "扫码事件不存在");
  if (confirmation.actionCode !== PRODUCTION_INPUT_ACTION_CODE || scanEvent.actionCode !== PRODUCTION_INPUT_ACTION_CODE) {
    throw makeError(400, "ACTION_NOT_PRODUCTION_INPUT", "生产领用联动只能联动 production_issue 扫码动作");
  }
  if (scanEvent.inventoryMovementId) {
    throw makeError(409, "SCAN_EVENT_ALREADY_LINKED", "该扫码事件已关联库存流水，不能重复联动");
  }
  if (!qrCode) throw makeError(404, "QR_CODE_NOT_FOUND", "未找到内部二维码台账记录");
  validateObjectTypeAndStatus(qrCode, rule);
  const inputKind = getQrInputKind(qrCode);
  if (!inputKind?.value) throw makeError(400, "MISSING_INPUT_REFERENCE", inputKind?.missingMessage || "二维码缺少生产投入物料关联，不能联动生产领用");
  if (!qrCode.manualId) throw makeError(400, "MISSING_MANUAL", "二维码缺少关联手册，不能联动生产领用");
  if (!productionRecord) throw makeError(404, "PRODUCTION_RECORD_NOT_FOUND", "生产记录不存在");
  if (CLOSED_PRODUCTION_STATUSES.has(productionRecord.status)) {
    throw makeError(409, "PRODUCTION_RECORD_CLOSED", "生产记录已异常或作废，不能联动生产领用");
  }

  assertSameField(scanEvent.qrCodeId, qrCode.id, "SCAN_QR_MISMATCH", "扫码事件关联二维码与确认记录不一致");
  assertSameField(confirmation.qrCodeId, qrCode.id, "CONFIRMATION_QR_MISMATCH", "扫码确认关联二维码与台账不一致");
  if (inputKind.field === "materialId") {
    assertSameField(scanEvent.materialId, qrCode.materialId, "SCAN_MATERIAL_MISMATCH", "扫码事件料件与二维码不一致");
  }
  if (inputKind.field === "productItemId") {
    assertSameField(scanEvent.productItemId, qrCode.productItemId, "SCAN_PRODUCT_ITEM_MISMATCH", "扫码事件投入物料与二维码不一致");
  }
  assertSameField(scanEvent.manualId, qrCode.manualId, "SCAN_MANUAL_MISMATCH", "扫码事件手册与二维码不一致");
  assertSameField(productionRecord.manualId, qrCode.manualId, "PRODUCTION_MANUAL_MISMATCH", "生产记录手册与二维码手册不一致");
  assertSameField(scanEvent.productionRecordId, productionRecord.id, "SCAN_PRODUCTION_RECORD_MISMATCH", "扫码事件关联生产记录与本次联动生产记录不一致");
  if (confirmation.businessModule === "production") {
    assertSameField(confirmation.businessRecordId, productionRecord.id, "CONFIRMATION_PRODUCTION_RECORD_MISMATCH", "扫码确认关联生产记录与本次联动生产记录不一致");
  }
  if (existingLinkedConfirmation) {
    throw makeError(409, "QR_ALREADY_LINKED_PRODUCTION_INPUT", "该二维码已有生产领用联动记录，不能重复投料");
  }
}

function findMatchingInputItem(context, body = {}) {
  const inputItemId = nullableText(body.inputItemId);
  const inputKind = getQrInputKind(context.qrCode);
  const candidates = (context.productionRecord.inputItems || []).filter(
    (item) => !item.deletedAt && item.itemKind === inputKind.itemKind && item[inputKind.field] === inputKind.value,
  );
  if (!candidates.length) {
    throw makeError(400, "NO_MATCHED_INPUT_ITEM", "生产投入明细中没有匹配该二维码投入物料的明细");
  }
  if (inputItemId) {
    const selected = candidates.find((item) => item.id === inputItemId);
    if (!selected) {
      throw makeError(400, "INPUT_ITEM_NOT_MATCHED", "所选 inputItemId 对应的生产投入明细不存在，或投入物料与二维码不一致");
    }
    return selected;
  }
  if (candidates.length > 1) {
    throw makeError(400, "INPUT_ITEM_REQUIRED", "生产记录中同一投入物料存在多条明细，请填写 inputItemId 选择具体生产投入明细");
  }
  return candidates[0];
}

function validateSelectedInputItem(context, inputItem) {
  if (inputItem.inventoryMovementId) {
    throw makeError(409, "INPUT_ITEM_ALREADY_LINKED", "该生产投入明细已关联库存流水，不能重复生产领用");
  }
  const inputQuantity = decimalToNumber(inputItem.inputQuantity);
  if (!inputQuantity || inputQuantity <= 0) {
    throw makeError(400, "INVALID_INPUT_QUANTITY", "生产投入明细数量必须大于 0");
  }
  const qrQuantity = convertQrWeightToInputUnit(context.qrCode.netWeight, context.qrCode.weightUnit, inputItem.unit);
  if (Math.abs(qrQuantity - inputQuantity) > QUANTITY_EPSILON) {
    throw makeError(409, "QR_QUANTITY_NOT_MATCHED", "二维码净重必须等于所选生产投入明细数量；如为部分领用，请先拆分投入明细");
  }
  return {
    inputQuantity,
    qrQuantity,
  };
}

function buildProductionInputLinkPayload(context, body = {}) {
  validateProductionInputLinkContext(context);
  const inputItem = findMatchingInputItem(context, body);
  const { inputQuantity } = validateSelectedInputItem(context, inputItem);
  const sourceStockLocation =
    nullableText(body.sourceStockLocation) ||
    nullableText(body.stockLocation) ||
    nullableText(context.qrCode.currentLocation) ||
    nullableText(inputItem.sourceStockLocation);
  if (!sourceStockLocation) {
    throw makeError(400, "MISSING_SOURCE_STOCK_LOCATION", "请填写来源库存地点，或先维护二维码当前库位 / 投入明细来源库存地点");
  }
  return {
    inputItem,
    inputQuantity,
    sourceStockLocation,
    inputMovementAt: optionalDate(body, "inputMovementAt", "生产领用日期") || context.productionRecord.productionDate || new Date(),
    remark: nullableText(body.remark) || `由扫码确认 ${context.confirmation.confirmationCode || context.confirmation.id} 联动生产领用。`,
  };
}

async function findProductionInputLinkContext(db, confirmationId, body = {}) {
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
          actionCode: PRODUCTION_INPUT_ACTION_CODE,
          fromStatus: qrCode.status,
          toStatus: "已投料",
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
          scanEvent: { actionCode: PRODUCTION_INPUT_ACTION_CODE },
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

async function updateProductionInputLinkResult(db, context, payload, inventoryMovement, reviewDepartment) {
  const afterQrStatus = context.rule.toStatus || "已投料";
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

async function markProductionInputLinkFailure(db, confirmationId, message) {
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

async function linkProductionInputScanConfirmation({
  db,
  confirmationId,
  body = {},
  currentUserId,
  confirmProductionCustomsWithInventoryFn = confirmProductionCustomsWithInventory,
  recalculateManualBalancesFn,
}) {
  const context = await findProductionInputLinkContext(db, confirmationId, body);
  validateProductionInputLinkContext(context);
  const payload = buildProductionInputLinkPayload(context, body);
  const result = await confirmProductionCustomsWithInventoryFn({
    db,
    productionRecordId: context.productionRecord.id,
    body: {
      ...body,
      sourceStockLocation: payload.sourceStockLocation,
      inputMovementAt: payload.inputMovementAt,
      remark: payload.remark,
    },
    currentUserId,
    targetInputItemIds: [payload.inputItem.id],
    targetOutputItemIds: [],
    updateProductionRecord: false,
    recalculateManualBalancesFn,
  });
  const inventoryMovement = result.generatedMovements[0];
  if (!inventoryMovement) {
    throw makeError(409, "INPUT_ITEM_ALREADY_CONFIRMED", "该生产投入明细已确认生产领用，不能重复联动");
  }
  await updateProductionInputLinkResult(db, context, payload, inventoryMovement, body.reviewDepartment);

  return {
    confirmation: {
      ...context.confirmation,
      inventoryMovementId: inventoryMovement.id,
      inventoryMovementNo: inventoryMovement.movementNo,
      beforeQrStatus: context.qrCode.status,
      afterQrStatus: context.rule.toStatus || "已投料",
      businessModule: "production",
      businessRecordId: context.productionRecord.id,
      businessRecordNoSnapshot: context.productionRecord.productionNo,
    },
    inventoryMovement,
    productionRecord: result.productionRecord || context.productionRecord,
    inputItem: {
      ...payload.inputItem,
      inventoryMovementId: inventoryMovement.id,
    },
    qrCode: {
      ...context.qrCode,
      status: context.rule.toStatus || "已投料",
    },
    balanceRecalculation: result.balanceRecalculation,
  };
}

module.exports = {
  buildProductionInputLinkPayload,
  convertQrWeightToInputUnit,
  findProductionInputLinkContext,
  linkProductionInputScanConfirmation,
  markProductionInputLinkFailure,
  validateProductionInputLinkContext,
};
