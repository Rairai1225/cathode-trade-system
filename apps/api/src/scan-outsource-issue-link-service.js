const {
  buildOutsourcingMovementNo,
  findOutsourcingOrderForIssue,
} = require("./p1-outsourcing-issue-service");
const {
  decimalToNumber,
  inventoryMovementInclude,
  optionalDate,
  recalculateManualBalances,
} = require("./p1-quantity-utils");

const BLOCKED_QR_STATUSES = new Set(["已外发", "已投料", "已出口", "已作废", "冻结"]);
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

function convertQrWeightToIssueUnit(weight, fromUnit, toUnit) {
  const number = toNumber(weight);
  if (!number || number <= 0) {
    throw makeError(400, "INVALID_QR_WEIGHT", "二维码净重必须大于 0，不能把空重量当作 0 外发");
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

function validateOutsourceIssueLinkContext(context) {
  const { confirmation, scanEvent, qrCode, outsourcingOrder, rule, existingLinkedConfirmation } = context;
  if (!confirmation) throw makeError(404, "NOT_FOUND", "扫码确认记录不存在");
  if (confirmation.confirmationStatus !== "已确认" || confirmation.confirmationResult !== "confirmed") {
    throw makeError(409, "CONFIRMATION_NOT_CONFIRMED", "扫码确认记录必须已人工确认后才能联动外发出库");
  }
  if (confirmation.inventoryMovementId) {
    throw makeError(409, "CONFIRMATION_ALREADY_LINKED", "该扫码确认记录已关联库存流水，不能重复联动");
  }
  if (!scanEvent) throw makeError(404, "SCAN_EVENT_NOT_FOUND", "扫码事件不存在");
  if (confirmation.actionCode !== "outsource_issue" || scanEvent.actionCode !== "outsource_issue") {
    throw makeError(400, "ACTION_NOT_OUTSOURCE_ISSUE", "外发出库联动只能联动 outsource_issue 扫码动作");
  }
  if (scanEvent.inventoryMovementId) {
    throw makeError(409, "SCAN_EVENT_ALREADY_LINKED", "该扫码事件已关联库存流水，不能重复联动");
  }
  if (!qrCode) throw makeError(404, "QR_CODE_NOT_FOUND", "未找到内部二维码台账记录");
  if (qrCode.objectTypeCode === "TP") {
    throw makeError(400, "TP_NOT_SUPPORTED", "托盘/吨袋容器码暂不支持直接触发外发出库，请使用 YL 原料二维码");
  }
  if (qrCode.objectTypeCode !== "YL") {
    throw makeError(400, "UNSUPPORTED_OBJECT_TYPE", "外发出库联动第一版只支持 YL 原料二维码");
  }
  if (qrCode.status !== "已入库") {
    const code = BLOCKED_QR_STATUSES.has(qrCode.status) ? "QR_STATUS_BLOCKED" : "QR_STATUS_NOT_INBOUND";
    throw makeError(409, code, "二维码当前状态必须为已入库，才能外发出库联动");
  }
  if (!rule || rule.toStatus !== "已外发") {
    throw makeError(409, "STATE_RULE_NOT_MATCHED", "二维码当前状态未匹配启用的外发出库状态流转规则");
  }
  if (!qrCode.materialId) throw makeError(400, "MISSING_MATERIAL", "二维码缺少关联料件，不能联动外发出库");
  if (!qrCode.manualId) throw makeError(400, "MISSING_MANUAL", "二维码缺少关联手册，不能联动外发出库");
  if (!outsourcingOrder) throw makeError(404, "OUTSOURCING_ORDER_NOT_FOUND", "外发加工单不存在");
  if (OUTSOURCING_TERMINAL_STATUSES.has(outsourcingOrder.status)) {
    throw makeError(409, "OUTSOURCING_ORDER_CLOSED", "外发加工单已异常关闭或作废，不能联动外发出库");
  }
  assertSameField(scanEvent.qrCodeId, qrCode.id, "SCAN_QR_MISMATCH", "扫码事件关联二维码与确认记录不一致");
  assertSameField(confirmation.qrCodeId, qrCode.id, "CONFIRMATION_QR_MISMATCH", "扫码确认关联二维码与台账不一致");
  assertSameField(scanEvent.materialId, qrCode.materialId, "SCAN_MATERIAL_MISMATCH", "扫码事件料件与二维码不一致");
  assertSameField(scanEvent.manualId, qrCode.manualId, "SCAN_MANUAL_MISMATCH", "扫码事件手册与二维码不一致");
  assertSameField(outsourcingOrder.manualId, qrCode.manualId, "OUTSOURCING_MANUAL_MISMATCH", "外发单手册与二维码手册不一致");
  assertSameField(scanEvent.outsourcingOrderId, outsourcingOrder.id, "SCAN_OUTSOURCING_ORDER_MISMATCH", "扫码事件关联外发单与本次联动外发单不一致");
  if (confirmation.businessModule === "outsourcing") {
    assertSameField(confirmation.businessRecordId, outsourcingOrder.id, "CONFIRMATION_OUTSOURCING_ORDER_MISMATCH", "扫码确认关联外发单与本次联动外发单不一致");
  }
  if (existingLinkedConfirmation) {
    throw makeError(409, "QR_ALREADY_LINKED_OUTSOURCE_ISSUE", "该二维码已有外发出库联动记录，不能重复外发");
  }
}

function findMatchingIssueItem(context, body = {}) {
  const issueItemId = nullableText(body.issueItemId);
  const candidates = (context.outsourcingOrder.issueItems || []).filter(
    (item) => !item.deletedAt && item.materialId === context.qrCode.materialId,
  );
  if (!candidates.length) {
    throw makeError(400, "NO_MATCHED_ISSUE_ITEM", "外发单明细中没有匹配该二维码料件的外发料件");
  }
  if (issueItemId) {
    const selected = candidates.find((item) => item.id === issueItemId);
    if (!selected) {
      throw makeError(400, "ISSUE_ITEM_NOT_MATCHED", "所选 issueItemId 对应的外发明细不存在，或料件与二维码不一致");
    }
    return selected;
  }
  if (candidates.length > 1) {
    throw makeError(400, "ISSUE_ITEM_REQUIRED", "外发单中同一料件存在多条明细，请填写 issueItemId 选择具体外发明细");
  }
  return candidates[0];
}

function validateSelectedIssueItem(context, issueItem) {
  if (issueItem.inventoryMovementId) {
    throw makeError(409, "ISSUE_ITEM_ALREADY_LINKED", "该外发明细已关联库存流水，不能重复外发");
  }
  const issueQuantity = decimalToNumber(issueItem.issueQuantity);
  if (!issueQuantity || issueQuantity <= 0) {
    throw makeError(400, "INVALID_ISSUE_QUANTITY", "外发明细数量必须大于 0");
  }
  const qrQuantity = convertQrWeightToIssueUnit(context.qrCode.netWeight, context.qrCode.weightUnit, issueItem.unit);
  if (Math.abs(qrQuantity - issueQuantity) > QUANTITY_EPSILON) {
    throw makeError(409, "QR_QUANTITY_NOT_MATCHED", "二维码净重必须等于所选外发明细数量；如为部分外发，请先按二维码/托袋拆分外发明细");
  }
  return {
    issueQuantity,
    qrQuantity,
  };
}

function buildOutsourceIssueLinkPayload(context, body = {}) {
  validateOutsourceIssueLinkContext(context);
  const issueItem = findMatchingIssueItem(context, body);
  const { issueQuantity } = validateSelectedIssueItem(context, issueItem);
  const stockLocation = nullableText(body.stockLocation) || nullableText(context.qrCode.currentLocation) || nullableText(issueItem.stockLocation);
  if (!stockLocation) {
    throw makeError(400, "MISSING_STOCK_LOCATION", "请填写库存地点，或先维护二维码当前库位 / 外发明细库存地点");
  }
  return {
    issueItem,
    issueQuantity,
    stockLocation,
    issueDate: optionalDate(body, "issueDate", "外发日期") || context.outsourcingOrder.issueDate || new Date(),
    remark: nullableText(body.remark) || `由扫码确认 ${context.confirmation.confirmationCode || context.confirmation.id} 联动外发出库。`,
  };
}

async function findOutsourceIssueLinkContext(db, confirmationId, body = {}) {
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
  const outsourcingOrder = outsourcingOrderId ? await findOutsourcingOrderForIssue(db, outsourcingOrderId) : null;
  const rule = qrCode
    ? await db.objectStateRule.findFirst({
        where: {
          objectTypeCode: qrCode.objectTypeCode,
          actionCode: "outsource_issue",
          fromStatus: qrCode.status,
          toStatus: "已外发",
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
          scanEvent: { actionCode: "outsource_issue" },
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

function allIssueItemsLinkedAfterSelection(order, selectedIssueItemId) {
  return (order.issueItems || [])
    .filter((item) => !item.deletedAt)
    .every((item) => item.id === selectedIssueItemId || item.inventoryMovementId);
}

async function updateOutsourceIssueLinkResult(db, context, payload, inventoryMovement, reviewDepartment) {
  const afterQrStatus = context.rule.toStatus || "已外发";
  await db.outsourcingIssueItem.update({
    where: { id: payload.issueItem.id },
    data: {
      inventoryMovementId: inventoryMovement.id,
      stockLocation: payload.stockLocation,
    },
  });
  if (allIssueItemsLinkedAfterSelection(context.outsourcingOrder, payload.issueItem.id)) {
    await db.outsourcingOrder.update({
      where: { id: context.outsourcingOrder.id },
      data: {
        issueDate: payload.issueDate,
        status: "已外发",
        ...(payload.remark ? { remark: payload.remark } : {}),
      },
    });
  }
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

async function markOutsourceIssueLinkFailure(db, confirmationId, message) {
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

async function linkOutsourceIssueScanConfirmation({
  db,
  confirmationId,
  body = {},
  currentUserId,
  recalculateManualBalancesFn = recalculateManualBalances,
}) {
  const context = await findOutsourceIssueLinkContext(db, confirmationId, body);
  validateOutsourceIssueLinkContext(context);
  const payload = buildOutsourceIssueLinkPayload(context, body);
  const movementNo = buildOutsourcingMovementNo("issue", context.outsourcingOrder.outsourcingNo, payload.issueItem.id);
  const movement = await db.inventoryMovement.create({
    data: {
      movementNo,
      manualId: context.outsourcingOrder.manualId,
      itemKind: "material",
      materialId: payload.issueItem.materialId,
      productItemId: null,
      movementType: "外发出库",
      direction: "减少",
      quantity: payload.issueQuantity,
      unit: payload.issueItem.unit,
      stockLocation: payload.stockLocation,
      sourceModule: "outsourcing_orders",
      sourceId: context.outsourcingOrder.id,
      sourceNo: context.outsourcingOrder.outsourcingNo,
      movementAt: payload.issueDate,
      confirmedById: currentUserId || null,
      confirmedAt: new Date(),
      affectsManualBalance: true,
      status: "已确认",
      remark: payload.remark,
    },
    include: inventoryMovementInclude(),
  });
  await updateOutsourceIssueLinkResult(db, context, payload, movement, body.reviewDepartment);
  const balanceRecalculation = await recalculateManualBalancesFn(context.outsourcingOrder.manualId, db);

  return {
    confirmation: {
      ...context.confirmation,
      inventoryMovementId: movement.id,
      inventoryMovementNo: movement.movementNo,
      beforeQrStatus: context.qrCode.status,
      afterQrStatus: context.rule.toStatus || "已外发",
      businessModule: "outsourcing",
      businessRecordId: context.outsourcingOrder.id,
      businessRecordNoSnapshot: context.outsourcingOrder.outsourcingNo,
    },
    inventoryMovement: movement,
    outsourcingOrder: context.outsourcingOrder,
    issueItem: payload.issueItem,
    qrCode: {
      ...context.qrCode,
      status: context.rule.toStatus || "已外发",
    },
    balanceRecalculation,
  };
}

module.exports = {
  buildOutsourceIssueLinkPayload,
  convertQrWeightToIssueUnit,
  findOutsourceIssueLinkContext,
  linkOutsourceIssueScanConfirmation,
  markOutsourceIssueLinkFailure,
  validateOutsourceIssueLinkContext,
};
