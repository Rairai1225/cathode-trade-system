const {
  confirmOutsourcingReturnWithInventory,
  findOutsourcingOrderForReturn,
} = require("./p1-outsourcing-return-service");
const {
  decimalToNumber,
  optionalDate,
} = require("./p1-quantity-utils");

const OUTSOURCING_TERMINAL_STATUSES = new Set(["异常关闭", "作废"]);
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

function convertQrWeightToReturnUnit(weight, fromUnit, toUnit) {
  const number = toNumber(weight);
  if (!number || number <= 0) {
    throw makeError(400, "INVALID_QR_WEIGHT", "二维码净重必须大于 0，不能把空重量当作 0 返还入库");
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

function hasIssueInventoryFact(outsourcingOrder) {
  return (outsourcingOrder?.issueItems || []).some((item) => !item.deletedAt && item.inventoryMovementId);
}

function validateOutsourceReturnLinkContext(context) {
  const { confirmation, scanEvent, qrCode, outsourcingOrder, rule, existingLinkedConfirmation } = context;
  if (!confirmation) throw makeError(404, "NOT_FOUND", "扫码确认记录不存在");
  if (confirmation.confirmationStatus !== "已确认" || confirmation.confirmationResult !== "confirmed") {
    throw makeError(409, "CONFIRMATION_NOT_CONFIRMED", "扫码确认记录必须已人工确认后才能联动返还入库");
  }
  if (confirmation.inventoryMovementId) {
    throw makeError(409, "CONFIRMATION_ALREADY_LINKED", "该扫码确认记录已关联库存流水，不能重复联动");
  }
  if (!scanEvent) throw makeError(404, "SCAN_EVENT_NOT_FOUND", "扫码事件不存在");
  if (confirmation.actionCode !== "outsource_return" || scanEvent.actionCode !== "outsource_return") {
    throw makeError(400, "ACTION_NOT_OUTSOURCE_RETURN", "返还入库联动只能联动 outsource_return 扫码动作");
  }
  if (scanEvent.inventoryMovementId) {
    throw makeError(409, "SCAN_EVENT_ALREADY_LINKED", "该扫码事件已关联库存流水，不能重复联动");
  }
  if (!qrCode) throw makeError(404, "QR_CODE_NOT_FOUND", "未找到内部二维码台账记录");
  if (qrCode.objectTypeCode === "YL") {
    throw makeError(400, "YL_NOT_SUPPORTED", "返还入库第一版使用 QQT 前驱体/中间品二维码，不使用外发原料 YL 码");
  }
  if (qrCode.objectTypeCode === "TP") {
    throw makeError(400, "TP_NOT_SUPPORTED", "托盘/吨袋容器码暂不支持直接触发返还入库，请使用 QQT 前驱体/中间品二维码");
  }
  if (qrCode.objectTypeCode === "CP") {
    throw makeError(400, "CP_NOT_SUPPORTED", "CP 成品码第一版不支持返还入库联动，请使用 QQT 前驱体/中间品二维码");
  }
  if (qrCode.objectTypeCode !== "QQT") {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "返还入库联动第一版只支持 QQT 前驱体/中间品二维码");
  }
  if (qrCode.status !== "已生成") {
    throw makeError(409, "QR_STATUS_NOT_GENERATED", "二维码当前状态必须为已生成，才能返还入库联动");
  }
  if (!rule || rule.toStatus !== "已返还") {
    throw makeError(409, "STATE_RULE_NOT_MATCHED", "二维码当前状态未匹配启用的返还入库状态流转规则");
  }
  if (!qrCode.productItemId) throw makeError(400, "MISSING_PRODUCT_ITEM", "二维码缺少关联前驱体/中间品，不能联动返还入库");
  if (!qrCode.manualId) throw makeError(400, "MISSING_MANUAL", "二维码缺少关联手册，不能联动返还入库");
  if (!outsourcingOrder) throw makeError(404, "OUTSOURCING_ORDER_NOT_FOUND", "外发加工单不存在");
  if (OUTSOURCING_TERMINAL_STATUSES.has(outsourcingOrder.status)) {
    throw makeError(409, "OUTSOURCING_ORDER_CLOSED", "外发加工单已异常关闭或作废，不能联动返还入库");
  }
  if (!hasIssueInventoryFact(outsourcingOrder)) {
    throw makeError(409, "OUTSOURCING_NOT_ISSUED", "外发单尚未完成外发出库，不能联动返还入库");
  }
  assertSameField(scanEvent.qrCodeId, qrCode.id, "SCAN_QR_MISMATCH", "扫码事件关联二维码与确认记录不一致");
  assertSameField(confirmation.qrCodeId, qrCode.id, "CONFIRMATION_QR_MISMATCH", "扫码确认关联二维码与台账不一致");
  assertSameField(scanEvent.productItemId, qrCode.productItemId, "SCAN_PRODUCT_ITEM_MISMATCH", "扫码事件返还物料与二维码不一致");
  assertSameField(scanEvent.manualId, qrCode.manualId, "SCAN_MANUAL_MISMATCH", "扫码事件手册与二维码不一致");
  assertSameField(outsourcingOrder.manualId, qrCode.manualId, "OUTSOURCING_MANUAL_MISMATCH", "外发单手册与二维码手册不一致");
  assertSameField(scanEvent.outsourcingOrderId, outsourcingOrder.id, "SCAN_OUTSOURCING_ORDER_MISMATCH", "扫码事件关联外发单与本次联动外发单不一致");
  if (confirmation.businessModule === "outsourcing") {
    assertSameField(confirmation.businessRecordId, outsourcingOrder.id, "CONFIRMATION_OUTSOURCING_ORDER_MISMATCH", "扫码确认关联外发单与本次联动外发单不一致");
  }
  if (existingLinkedConfirmation) {
    throw makeError(409, "QR_ALREADY_LINKED_OUTSOURCE_RETURN", "该二维码已有返还入库联动记录，不能重复返还");
  }
}

function findMatchingReturnItem(context, body = {}) {
  const returnItemId = nullableText(body.returnItemId);
  const candidates = (context.outsourcingOrder.returnItems || []).filter(
    (item) => !item.deletedAt && item.productItemId === context.qrCode.productItemId,
  );
  if (!candidates.length) {
    throw makeError(400, "NO_MATCHED_RETURN_ITEM", "外发单返还明细中没有匹配该二维码前驱体/中间品的返还明细");
  }
  if (returnItemId) {
    const selected = candidates.find((item) => item.id === returnItemId);
    if (!selected) {
      throw makeError(400, "RETURN_ITEM_NOT_MATCHED", "所选 returnItemId 对应的返还明细不存在，或返还物料与二维码不一致");
    }
    return selected;
  }
  if (candidates.length > 1) {
    throw makeError(400, "RETURN_ITEM_REQUIRED", "外发单中同一返还物料存在多条明细，请填写 returnItemId 选择具体返还明细");
  }
  return candidates[0];
}

function validateSelectedReturnItem(context, returnItem) {
  if (returnItem.inventoryMovementId) {
    throw makeError(409, "RETURN_ITEM_ALREADY_LINKED", "该返还明细已关联库存流水，不能重复返还入库");
  }
  const returnQuantity = decimalToNumber(returnItem.returnQuantity);
  if (!returnQuantity || returnQuantity <= 0) {
    throw makeError(400, "INVALID_RETURN_QUANTITY", "返还明细数量必须大于 0");
  }
  const qrQuantity = convertQrWeightToReturnUnit(context.qrCode.netWeight, context.qrCode.weightUnit, returnItem.unit);
  if (Math.abs(qrQuantity - returnQuantity) > QUANTITY_EPSILON) {
    throw makeError(409, "QR_QUANTITY_NOT_MATCHED", "二维码净重必须等于所选返还明细数量；如为部分返还，请先拆分返还明细");
  }
  return {
    qrQuantity,
    returnQuantity,
  };
}

function buildOutsourceReturnLinkPayload(context, body = {}) {
  validateOutsourceReturnLinkContext(context);
  const returnItem = findMatchingReturnItem(context, body);
  const { returnQuantity } = validateSelectedReturnItem(context, returnItem);
  const inboundLocation =
    nullableText(body.inboundLocation) ||
    nullableText(body.stockLocation) ||
    nullableText(context.qrCode.currentLocation) ||
    nullableText(returnItem.inboundLocation);
  if (!inboundLocation) {
    throw makeError(400, "MISSING_INBOUND_LOCATION", "请填写入库地点，或先维护二维码当前库位 / 返还明细入库地点");
  }
  return {
    returnItem,
    returnQuantity,
    inboundLocation,
    returnDate: optionalDate(body, "returnDate", "返还日期") || returnItem.returnDate || new Date(),
    remark: nullableText(body.remark) || `由扫码确认 ${context.confirmation.confirmationCode || context.confirmation.id} 联动返还入库。`,
  };
}

async function findOutsourceReturnLinkContext(db, confirmationId, body = {}) {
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

  const outsourcingOrderId =
    nullableText(body.outsourcingOrderId) ||
    nullableText(scanEvent?.outsourcingOrderId) ||
    (confirmation?.businessModule === "outsourcing" ? nullableText(confirmation.businessRecordId) : null);
  const outsourcingOrder = outsourcingOrderId ? await findOutsourcingOrderForReturn(db, outsourcingOrderId) : null;
  const rule = qrCode
    ? await db.objectStateRule.findFirst({
        where: {
          objectTypeCode: qrCode.objectTypeCode,
          actionCode: "outsource_return",
          fromStatus: qrCode.status,
          toStatus: "已返还",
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
          scanEvent: { actionCode: "outsource_return" },
        },
      })
    : null;

  return {
    confirmation,
    scanEvent,
    qrCode,
    outsourcingOrder,
    rule,
    existingLinkedConfirmation,
  };
}

async function updateOutsourceReturnLinkResult(db, context, payload, inventoryMovement, reviewDepartment) {
  const afterQrStatus = context.rule.toStatus || "已返还";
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
      businessModule: "outsourcing",
      businessRecordId: context.outsourcingOrder.id,
      businessRecordNoSnapshot: context.outsourcingOrder.outsourcingNo,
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

async function markOutsourceReturnLinkFailure(db, confirmationId, message) {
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

async function linkOutsourceReturnScanConfirmation({
  db,
  confirmationId,
  body = {},
  currentUserId,
  confirmOutsourcingReturnWithInventoryFn = confirmOutsourcingReturnWithInventory,
  recalculateManualBalancesFn,
}) {
  const context = await findOutsourceReturnLinkContext(db, confirmationId, body);
  validateOutsourceReturnLinkContext(context);
  const payload = buildOutsourceReturnLinkPayload(context, body);
  const result = await confirmOutsourcingReturnWithInventoryFn({
    db,
    outsourcingOrderId: context.outsourcingOrder.id,
    body: {
      ...body,
      inboundLocation: payload.inboundLocation,
      returnDate: payload.returnDate,
      remark: payload.remark,
    },
    currentUserId,
    targetReturnItemIds: [payload.returnItem.id],
    recalculateManualBalancesFn,
  });
  const inventoryMovement = result.generatedMovements[0];
  if (!inventoryMovement) {
    throw makeError(409, "RETURN_ITEM_ALREADY_CONFIRMED", "该返还明细已确认返还入库，不能重复联动");
  }
  await updateOutsourceReturnLinkResult(db, context, payload, inventoryMovement, body.reviewDepartment);

  return {
    confirmation: {
      ...context.confirmation,
      inventoryMovementId: inventoryMovement.id,
      inventoryMovementNo: inventoryMovement.movementNo,
      beforeQrStatus: context.qrCode.status,
      afterQrStatus: context.rule.toStatus || "已返还",
      businessModule: "outsourcing",
      businessRecordId: context.outsourcingOrder.id,
      businessRecordNoSnapshot: context.outsourcingOrder.outsourcingNo,
    },
    inventoryMovement,
    outsourcingOrder: result.outsourcingOrder || context.outsourcingOrder,
    returnItem: {
      ...payload.returnItem,
      inventoryMovementId: inventoryMovement.id,
    },
    qrCode: {
      ...context.qrCode,
      status: context.rule.toStatus || "已返还",
    },
    balanceRecalculation: result.balanceRecalculation,
  };
}

module.exports = {
  buildOutsourceReturnLinkPayload,
  convertQrWeightToReturnUnit,
  findOutsourceReturnLinkContext,
  linkOutsourceReturnScanConfirmation,
  markOutsourceReturnLinkFailure,
  validateOutsourceReturnLinkContext,
};
