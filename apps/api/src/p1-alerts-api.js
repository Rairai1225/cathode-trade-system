const { prisma } = require("./db");
const { reconciliation, returnPlanInclude, returnReversals } = require("./outsourcing-return-plans");
const { Prisma } = require("@prisma/client");
const { ok } = require("./response");
const { balanceAmount, parsePagination, requireLogin } = require("./p1-quantity-utils");

const ALERT_LEVELS = {
  high: "高",
  medium: "中",
  low: "低",
};

const ALERT_TYPES = {
  negativeBalance: "手册余额为负",
  overExport: "出口超备案/超余额",
  overConsumption: "数量倒挂",
  quantityReview: "计量依据待核",
  outsourcingPendingReturn: "外发未返还",
  productionDifference: "生产投入产出差异",
  documentPending: "出口单证/报关待补",
  timeRisk: "手册临期",
  documentMissing: "资料/附件缺失",
};

const LEVEL_ORDER = {
  [ALERT_LEVELS.high]: 1,
  [ALERT_LEVELS.medium]: 2,
  [ALERT_LEVELS.low]: 3,
};

const CLOSED_MANUAL_STATUSES = ["已核销", "已关闭", "关闭", "作废", "停用"];
const COMPLETED_DOCUMENT_STATUSES = ["已完成", "已提交", "已确认", "已齐全", "不适用"];
const COMPLETED_EXPORT_DOCUMENT_STATUSES = ["已齐全", "已提交", "不适用"];

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function daysBetween(from, to) {
  const fromDate = toDate(from);
  const toDateValue = toDate(to);
  if (!fromDate || !toDateValue) return 0;
  return Math.floor((toDateValue.getTime() - fromDate.getTime()) / 86400000);
}

function latestDate(...values) {
  const dates = values.map(toDate).filter(Boolean);
  if (!dates.length) return new Date();
  return new Date(Math.max(...dates.map((date) => date.getTime())));
}

function getManualNo(value) {
  return value?.manualNo || value?.manual?.manualNo || "";
}

function getRelatedItemName(item) {
  if (item?.material) return [item.material.code, item.material.name].filter(Boolean).join(" / ");
  if (item?.productItem) return [item.productItem.code, item.productItem.name].filter(Boolean).join(" / ");
  if (item?.documentName) return item.documentName;
  if (item?.fileName) return item.fileName;
  if (item?.productionNo) return item.productionNo;
  if (item?.outsourcingNo) return item.outsourcingNo;
  if (item?.exportBatchNo) return item.exportBatchNo;
  if (item?.manualNo) return item.manualNo;
  return item?.id || "-";
}

function getItemKey(itemKind, materialId, productItemId) {
  return `${itemKind}:${materialId || ""}:${productItemId || ""}`;
}

function buildAlertId(alertType, sourceModule, sourceId, relatedItemKind = "", relatedItemId = "") {
  return [alertType, sourceModule, sourceId, relatedItemKind, relatedItemId].map((part) => String(part || "")).join(":");
}

function createAlert({
  alertType,
  alertLevel,
  title,
  description,
  manualId,
  manualNo,
  relatedItemKind,
  relatedItemName,
  sourceModule,
  sourceId,
  sourceNo,
  quantityInfo,
  suggestion,
  detectedAt,
}) {
  return {
    id: buildAlertId(alertType, sourceModule, sourceId, relatedItemKind, relatedItemName),
    alertType,
    alertLevel,
    title,
    description,
    manualId: manualId || "",
    manualNo: manualNo || "",
    relatedItemKind: relatedItemKind || "",
    relatedItemName: relatedItemName || "",
    sourceModule,
    sourceId: sourceId || "",
    sourceNo: sourceNo || "",
    quantityInfo: quantityInfo || "",
    suggestion,
    status: "open",
    detectedAt: latestDate(detectedAt).toISOString(),
  };
}

function createNegativeBalanceAlerts(balanceItems = []) {
  return balanceItems
    .filter((item) => !item.deletedAt)
    .filter((item) => signedDecimal(item.remainingQuantity)?.lt(0) || signedDecimal(item.currentStockQuantity)?.lt(0))
    .map((item) => {
      const itemName = getRelatedItemName(item);
      return createAlert({
        alertType: ALERT_TYPES.negativeBalance,
        alertLevel: ALERT_LEVELS.high,
        title: `${item.manual?.manualNo || "手册"} ${itemName} 余额为负`,
        description: "当前手册下该物料余额为负，可能存在出口、生产领用或外发出库超过可用数量的情况。",
        manualId: item.manualId,
        manualNo: getManualNo(item),
        relatedItemKind: item.itemKind,
        relatedItemName: itemName,
        sourceModule: "manual_balance_items",
        sourceId: item.id,
        sourceNo: item.balanceStatus,
        quantityInfo: `余额 ${signedDecimal(item.remainingQuantity) ?? "待核"}，当前库存 ${signedDecimal(item.currentStockQuantity) ?? "待核"}，登记单位 ${item.registeredUnit || "待核"}`,
        suggestion: "请核对进口入库、外发、生产和出口流水，确认是否存在录入错误或需补充进口/入库记录。",
        detectedAt: item.updatedAt || item.lastCalculatedAt,
      });
    });
}

function addComparableQuantity(group, field, value, unit, reference) {
  if (group.review) return;
  try {
    group[field] = group[field].plus(balanceAmount(value, unit, group.unit, reference));
  } catch (error) {
    if (error.code !== "BALANCE_RECONCILIATION_REQUIRED") throw error;
    group.review = error.message;
  }
}

function quantityReview(context, reason) {
  return createAlert({
    ...context,
    alertType: ALERT_TYPES.quantityReview,
    alertLevel: ALERT_LEVELS.medium,
    title: `${context.manualNo} ${context.relatedItemName} 计量依据待核`,
    description: reason,
    quantityInfo: "依据不足，暂不计算差额。",
    suggestion: "请核对来源单据、计量单位与手册登记口径。",
  });
}

function signedDecimal(value) {
  if (value == null || !String(value).trim()) return null;
  try {
    const result = new Prisma.Decimal(value);
    return result.isFinite() ? result : null;
  } catch {
    return null;
  }
}

function createOverExportAlerts(exportBatchItems = [], balanceItems = []) {
  const balanceByKey = new Map();
  for (const balance of balanceItems || []) {
    if (!balance.deletedAt && balance.itemKind === "product_item") {
      balanceByKey.set(`${balance.manualId}:${balance.productItemId}`, balance);
    }
  }
  const groups = new Map();
  for (const item of exportBatchItems || []) {
    if (item.deletedAt || !item.inventoryMovementId) continue;
    const batch = item.exportBatch || {};
    const key = `${batch.manualId}:${item.productItemId}`;
    const balance = balanceByKey.get(key);
    const group = groups.get(key) || {
      manualId: batch.manualId, manualNo: getManualNo(batch),
      relatedItemKind: "product_item", relatedItemName: getRelatedItemName(item),
      sourceModule: "export_batch_items", sourceId: key, sourceIds: [],
      quantity: new Prisma.Decimal(0), unit: balance?.registeredUnit,
      review: balance ? "" : "未找到本手册、本成品的余额项。",
      detectedAt: item.updatedAt || item.createdAt,
    };
    const reference = batch.exportBatchNo || item.id || "出口明细";
    group.sourceIds.push(reference);
    addComparableQuantity(group, "quantity", item.exportQuantity, item.unit, reference);
    group.detectedAt = latestDate(group.detectedAt, item.updatedAt || item.createdAt);
    groups.set(key, group);
  }

  const alerts = [];
  for (const [key, group] of groups) {
    const context = { ...group, sourceNo: group.sourceIds.join("、") };
    const balance = balanceByKey.get(key);
    if (group.review) {
      alerts.push(quantityReview(context, group.review));
      continue;
    }
    const registered = signedDecimal(balance.registeredQuantity);
    const declared = signedDecimal(balance.declaredExportQuantity);
    const remaining = signedDecimal(balance.remainingQuantity);
    const stock = signedDecimal(balance.currentStockQuantity);
    if (!registered || !declared || !remaining || !stock || registered.lt(0) || declared.lt(0)) {
      alerts.push(quantityReview(context, "备案数量、已申报出口数量或账面余额缺失或无效。"));
      continue;
    }
    const overRegistered = registered.gt(0) && group.quantity.gt(registered);
    const overDeclared = declared.gt(0) && group.quantity.gt(declared);
    if (overRegistered || overDeclared || remaining.lt(0) || stock.lt(0)) {
      const unit = group.unit;
      alerts.push(createAlert({
        ...context,
        alertType: ALERT_TYPES.overExport, alertLevel: ALERT_LEVELS.high,
        title: `${group.manualNo} ${group.relatedItemName} 出口数量可能超量`,
        description: "出口出库数量超过本手册该成品的备案或申报数量，或账面余额为负。",
        quantityInfo: `出口 ${group.quantity} ${unit}，备案 ${registered} ${unit}，已申报出口 ${declared} ${unit}，余额 ${remaining} ${unit}，当前库存 ${stock} ${unit}`,
        suggestion: "请核对出口批次、生产产出入库和手册备案数量。",
      }));
    }
  }
  return alerts;
}

function createMovementOverConsumptionAlerts(movements = [], balanceItems = []) {
  const balanceUnits = new Map();
  for (const balance of balanceItems || []) {
    if (!balance.deletedAt) balanceUnits.set(`${balance.manualId}:${getItemKey(balance.itemKind, balance.materialId, balance.productItemId)}`, balance.registeredUnit);
  }
  const groups = new Map();
  for (const movement of movements || []) {
    if (movement.deletedAt || movement.status === "作废" || movement.affectsManualBalance === false) continue;
    const key = `${movement.manualId}:${getItemKey(movement.itemKind, movement.materialId, movement.productItemId)}`;
    const group = groups.get(key) || {
      manualId: movement.manualId, manualNo: getManualNo(movement),
      relatedItemKind: movement.itemKind, relatedItemName: getRelatedItemName(movement),
      sourceModule: "inventory_movements", sourceId: `${movement.manualId}:${movement.itemKind}:${movement.materialId || movement.productItemId}`,
      sourceNo: "库存流水累计", unit: balanceUnits.has(key) ? balanceUnits.get(key) : (movement.material?.unit || movement.productItem?.unit || movement.unit),
      increase: new Prisma.Decimal(0), decrease: new Prisma.Decimal(0),
      detectedAt: movement.updatedAt || movement.createdAt || movement.movementAt,
    };
    const reference = movement.movementNo || movement.id || "库存流水";
    const knownItem = movement.itemKind === "material" ? movement.materialId && !movement.productItemId
      : movement.itemKind === "product_item" && movement.productItemId && !movement.materialId;
    if (!movement.manualId || !knownItem) {
      group.review = `${reference} 的手册或物料对象不明确。`;
    } else if (!["增加", "减少"].includes(movement.direction)) {
      group.review = `${reference} 的库存方向待核对。`;
    } else {
      const field = movement.direction === "增加" ? "increase" : "decrease";
      addComparableQuantity(group, field, movement.quantity, movement.unit, reference);
    }
    group.detectedAt = latestDate(group.detectedAt, movement.updatedAt || movement.createdAt || movement.movementAt);
    groups.set(key, group);
  }

  const alerts = [];
  for (const group of groups.values()) {
    if (group.review) {
      alerts.push(quantityReview(group, group.review));
    } else if (group.decrease.gt(group.increase)) {
      const unit = group.unit;
      alerts.push(createAlert({
        ...group,
        alertType: ALERT_TYPES.overConsumption, alertLevel: ALERT_LEVELS.high,
        title: `${group.manualNo} ${group.relatedItemName} 减少数量大于增加数量`,
        description: "该物料减少方向流水累计数量大于增加方向流水累计数量，可能存在先耗用后入库或录入错误。",
        quantityInfo: `增加 ${group.increase} ${unit}，减少 ${group.decrease} ${unit}，差异 ${group.decrease.minus(group.increase)} ${unit}`,
        suggestion: "请核对进口入库、外发出库、生产领用、生产产出和出口出库流水。",
      }));
    }
  }
  return alerts;
}

function createOutsourcingPendingReturnAlerts(orders = [], now = new Date()) {
  const alerts = [];
  for (const order of orders || []) {
    const review = reconciliation(order, now);
    if (["closed", "complete"].includes(review.status)) continue;
    const issueDate = order.issueDate || order.createdAt;
    const daysSinceIssue = daysBetween(issueDate, now);
    const overdueDays = order.expectedReturnDate ? daysBetween(order.expectedReturnDate, now) : 0;
    if (order.expectedReturnDate ? !review.isDue : daysSinceIssue < 7) continue;
    const issued = (order.issueItems || []).some(item => !item.deletedAt && item.inventoryMovementId &&
      (!Object.hasOwn(item, "inventoryMovement") || (item.inventoryMovement?.status === "已确认" && !item.inventoryMovement.deletedAt)));
    if (!issued) continue;
    const quantities = review.rows.filter(row => row.status === "pending").map(row => {
      const label = row.productItem?.name || row.productItem?.code || row.productItemId;
      return `${label} 应返 ${row.expectedQuantity} ${row.unit}，已返 ${row.receivedQuantity} ${row.unit}，待返 ${row.pendingQuantity} ${row.unit}`;
    });
    const needsReview = review.status !== "pending";
    alerts.push(createAlert({
      alertType: ALERT_TYPES.outsourcingPendingReturn,
      alertLevel: daysSinceIssue >= 14 || overdueDays >= 14 ? ALERT_LEVELS.high : ALERT_LEVELS.medium,
      title: `${order.outsourcingNo} ${needsReview ? "应返依据待核" : (review.isDue ? "到期仍有待返" : "外发尚有待返")}`,
      description: needsReview ? review.issues.join(" ") : "按约定应返品逐项核对已确认的返还入库流水。",
      manualId: order.manualId, manualNo: getManualNo(order),
      relatedItemKind: "outsourcing_order", relatedItemName: order.outsourcingNo,
      sourceModule: "outsourcing_orders", sourceId: order.id, sourceNo: order.outsourcingNo,
      quantityInfo: [...quantities, ...review.issues].join("；"),
      suggestion: needsReview ? "请复核约定应返品、登记单位和入库凭据。" : "请跟进该品项余量，分次返厂后确认入库。",
      detectedAt: order.updatedAt || order.expectedReturnDate || order.issueDate,
    }));
  }
  return alerts;
}

function reviewProductionQuantities(record) {
  const units = new Set();
  const objects = new Set();
  const totals = {};
  for (const [items, field, label] of [
    [record.inputItems, "inputQuantity", "投入"],
    [record.outputItems, "outputQuantity", "产出"],
  ]) {
    const active = (items || []).filter((item) => !item.deletedAt);
    if (!active.length) return { reason: `缺少有效的${label}明细。`, missingData: true };
    let total = new Prisma.Decimal(0);
    for (const item of active) {
      let quantity;
      try {
        quantity = new Prisma.Decimal(item[field]);
      } catch {
        return { reason: `${label}明细缺少有效的正数数量。`, missingData: true };
      }
      if (!quantity.isFinite() || !quantity.gt(0)) {
        return { reason: `${label}明细缺少有效的正数数量。`, missingData: true };
      }
      const unit = String(item.unit || "").trim();
      if (!unit) return { reason: `${label}明细缺少计量单位。`, missingData: true };
      if (Boolean(item.materialId) === Boolean(item.productItemId)) {
        return { reason: `${label}明细未能确定唯一的料件或成品。`, missingData: true };
      }
      units.add(unit);
      objects.add(item.materialId ? `material:${item.materialId}` : `product:${item.productItemId}`);
      total = total.plus(quantity);
    }
    totals[field] = total;
  }
  if (units.size > 1) return { reason: "投入与产出明细含不同计量单位，请核对换算依据。" };
  if (objects.size > 1) return { reason: "投入与产出涉及不同料件或成品，请核对各自的计量口径及对应关系。" };
  const difference = totals.inputQuantity.minus(totals.outputQuantity);
  return { ...totals, unit: [...units][0], difference, ratio: difference.div(totals.inputQuantity) };
}

function createProductionDifferenceAlerts(records = []) {
  return (records || [])
    .filter((record) => !record.deletedAt)
    .map((record) => {
      const review = reviewProductionQuantities(record);
      const incomplete = !record.lossReason?.trim() || record.processConfirmStatus !== "已确认" || record.customsConfirmStatus !== "已确认";
      if (!incomplete && !review.missingData) return null;
      if (!review.reason && review.ratio.lte("0.05")) return null;

      return createAlert({
        alertType: ALERT_TYPES.productionDifference,
        alertLevel: ALERT_LEVELS.medium,
        title: `${record.productionNo} ${review.reason ? "投入产出计量资料待核对" : "投入产出数量差需复核"}`,
        description: review.reason || "同一物料、同一单位的投入与产出数量相差超过内部核对阈值，说明或确认状态尚待补全。",
        manualId: record.manualId,
        manualNo: getManualNo(record),
        relatedItemKind: "production_record",
        relatedItemName: record.productionNo,
        sourceModule: "production_records",
        sourceId: record.id,
        sourceNo: record.productionNo,
        quantityInfo: review.reason ? "暂不计算数量差及比例" : `投入 ${review.inputQuantity} ${review.unit}，产出 ${review.outputQuantity} ${review.unit}，数量差异 ${review.difference} ${review.unit}，占投入 ${review.ratio.times(100).toFixed(2)}%`,
        suggestion: "请工艺和关务核对原始明细、计量口径及说明。工艺损耗和备案单耗偏差需另行核实。",
        detectedAt: record.updatedAt || record.productionDate,
      });
    })
    .filter(Boolean);
}

function createExportDocumentPendingAlerts(batches = []) {
  return (batches || [])
    .filter((batch) => !batch.deletedAt)
    .filter((batch) => ["已出库", "已出口"].includes(batch.exportStatus))
    .filter((batch) => batch.customsDeclarationStatus !== "已报关" || !COMPLETED_EXPORT_DOCUMENT_STATUSES.includes(batch.documentStatus))
    .map((batch) =>
      createAlert({
        alertType: ALERT_TYPES.documentPending,
        alertLevel: ALERT_LEVELS.medium,
        title: `${batch.exportBatchNo} 报关或单证状态待补`,
        description: "出口批次已出库或已出口，但报关状态或单证状态尚未完成。",
        manualId: batch.manualId,
        manualNo: getManualNo(batch),
        relatedItemKind: "export_batch",
        relatedItemName: batch.exportBatchNo,
        sourceModule: "export_batches",
        sourceId: batch.id,
        sourceNo: batch.exportBatchNo,
        quantityInfo: `出口状态 ${batch.exportStatus}，报关状态 ${batch.customsDeclarationStatus}，单证状态 ${batch.documentStatus}`,
        suggestion: "请关务跟进报关单号、单证状态和资料归档情况。",
        detectedAt: batch.updatedAt || batch.outboundDate || batch.actualExportDate,
      }),
    );
}

function createManualExpiryAlerts(manuals = [], now = new Date()) {
  const alerts = [];
  for (const manual of manuals || []) {
    if (manual.deletedAt || CLOSED_MANUAL_STATUSES.includes(manual.status)) continue;
    const candidates = [
      { label: "手册有效期", date: manual.validTo },
      { label: "核销截止日期", date: manual.verificationDeadline },
    ]
      .map((item) => ({ ...item, date: toDate(item.date) }))
      .filter((item) => item.date);
    if (!candidates.length) continue;
    const nearest = candidates.sort((a, b) => a.date.getTime() - b.date.getTime())[0];
    const daysLeft = daysBetween(now, nearest.date);
    if (daysLeft < 0 || daysLeft > 30) continue;

    alerts.push(
      createAlert({
        alertType: ALERT_TYPES.timeRisk,
        alertLevel: daysLeft <= 15 ? ALERT_LEVELS.high : ALERT_LEVELS.medium,
        title: `${manual.manualNo} ${nearest.label}临近`,
        description: "该手册即将到期或核销截止日期临近。",
        manualId: manual.id,
        manualNo: manual.manualNo,
        relatedItemKind: "manual",
        relatedItemName: manual.manualNo,
        sourceModule: "processing_manuals",
        sourceId: manual.id,
        sourceNo: manual.manualNo,
        quantityInfo: `${nearest.label} ${nearest.date.toISOString().slice(0, 10)}，剩余 ${daysLeft} 天`,
        suggestion: "请确认是否需要延期、核销、补充资料或加快出口闭环处理。",
        detectedAt: manual.updatedAt || nearest.date,
      }),
    );
  }
  return alerts;
}

// A reviewed production record can cite an exact attachment revision as internal process evidence.
function reviewedEvidenceKeys(reviews) {
  const keys = new Set();
  for (const review of reviews || []) {
    if (review.status !== "reviewed" || !review.productionRecordId) continue;
    let snapshot;
    try {
      snapshot = JSON.parse(review.snapshot);
    } catch {
      continue;
    }
    for (const kind of ["stock", "allocation", "recovery", "loss"]) {
      const proof = snapshot?.evidence?.[kind];
      if (proof?.id && proof.version) keys.add(JSON.stringify([review.productionRecordId, proof.id, proof.version]));
    }
  }
  return keys;
}

function createDocumentPendingAlerts(documents = [], attachments = [], productionReviews = []) {
  const alerts = [];
  const documentsById = new Map((documents || []).map((document) => [document.id, document]));

  for (const document of documents || []) {
    if (document.deletedAt || document.isRequired === false) continue;
    if (COMPLETED_DOCUMENT_STATUSES.includes(document.preparationStatus)) continue;
    alerts.push(
      createAlert({
        alertType: ALERT_TYPES.documentMissing,
        alertLevel: ALERT_LEVELS.medium,
        title: `${document.documentName} 资料状态待完成`,
        description: "该手册存在必需资料未完成，或关键附件未形成正式版/未提交海关。",
        manualId: document.manualId || document.manual?.id,
        manualNo: getManualNo(document),
        relatedItemKind: "manual_document",
        relatedItemName: document.documentName,
        sourceModule: "manual_document_checklists",
        sourceId: document.id,
        sourceNo: document.documentCategory,
        quantityInfo: `准备状态 ${document.preparationStatus}`,
        suggestion: "请责任部门补齐资料，并在附件中心维护正式版和提交海关状态。",
        detectedAt: document.updatedAt || document.deadline,
      }),
    );
  }

  const internalEvidence = reviewedEvidenceKeys(productionReviews);
  for (const attachment of attachments || []) {
    if (attachment.deletedAt || (attachment.isOfficial && attachment.submittedToCustoms)) continue;
    const productionBasis = attachment.relatedEntityType === "ProductionRecord" && attachment.fileCategory === "单耗依据";
    if (productionBasis && attachment.isOfficial && internalEvidence.has(JSON.stringify([attachment.relatedEntityId, attachment.id, attachment.fileVersion]))) continue;
    const document = attachment.relatedEntityType === "ManualDocumentChecklist" ? documentsById.get(attachment.relatedEntityId) : null;
    alerts.push(
      createAlert({
        alertType: ALERT_TYPES.documentMissing,
        alertLevel: ALERT_LEVELS.medium,
        title: `${attachment.fileName} ${productionBasis ? "内部依据关联与提交要求待核" : "附件正式版或提交状态待确认"}`,
        description: productionBasis ? "本版资料未能匹配已复核的生产依据，请核对归档关联及适用的提交要求。" : "该附件尚未标记为正式版或尚未提交海关，可能影响备案、核销或出口资料归档。",
        manualId: document?.manualId || "",
        manualNo: getManualNo(document),
        relatedItemKind: "attachment",
        relatedItemName: attachment.fileName,
        sourceModule: "attachments",
        sourceId: attachment.id,
        sourceNo: attachment.fileCategory,
        quantityInfo: `正式版 ${attachment.isOfficial ? "是" : "否"}，已提交海关 ${attachment.submittedToCustoms ? "是" : "否"}`,
        suggestion: productionBasis ? "请核对本生产单引用的附件版本，必要时由关务确认提交范围。" : "请确认附件版本、正式版状态和提交海关记录。",
        detectedAt: attachment.updatedAt || attachment.uploadedAt,
      }),
    );
  }

  return alerts;
}

function buildAlertsSummary(alerts = [], updatedAt = new Date()) {
  const countType = (type) => alerts.filter((alert) => alert.alertType === type).length;
  return {
    totalAlertCount: alerts.length,
    highAlertCount: alerts.filter((alert) => alert.alertLevel === ALERT_LEVELS.high).length,
    mediumAlertCount: alerts.filter((alert) => alert.alertLevel === ALERT_LEVELS.medium).length,
    lowAlertCount: alerts.filter((alert) => alert.alertLevel === ALERT_LEVELS.low).length,
    negativeBalanceCount: countType(ALERT_TYPES.negativeBalance),
    overExportCount: countType(ALERT_TYPES.overExport),
    overConsumptionCount: countType(ALERT_TYPES.overConsumption),
    quantityReviewCount: countType(ALERT_TYPES.quantityReview),
    outsourcingPendingReturnCount: countType(ALERT_TYPES.outsourcingPendingReturn),
    productionDifferenceCount: countType(ALERT_TYPES.productionDifference),
    documentPendingCount: countType(ALERT_TYPES.documentPending),
    documentMissingCount: countType(ALERT_TYPES.documentMissing),
    timeRiskCount: countType(ALERT_TYPES.timeRisk),
    updatedAt: toDate(updatedAt).toISOString(),
  };
}

function filterAlerts(alerts = [], filters = {}) {
  const keyword = String(filters.keyword || "").trim().toLowerCase();
  const dateFrom = toDate(filters.dateFrom);
  const dateTo = toDate(filters.dateTo);

  return alerts.filter((alert) => {
    if (keyword) {
      const haystack = [
        alert.title,
        alert.description,
        alert.manualNo,
        alert.relatedItemName,
        alert.sourceNo,
        alert.quantityInfo,
        alert.suggestion,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(keyword)) return false;
    }
    if (filters.manualId && alert.manualId !== filters.manualId) return false;
    if (filters.alertType && alert.alertType !== filters.alertType) return false;
    if (filters.alertLevel && alert.alertLevel !== filters.alertLevel) return false;
    if (filters.sourceModule && alert.sourceModule !== filters.sourceModule) return false;
    if (filters.status && alert.status !== filters.status) return false;
    if (filters.relatedItemKind && alert.relatedItemKind !== filters.relatedItemKind) return false;
    const detectedAt = toDate(alert.detectedAt);
    if (dateFrom && detectedAt < dateFrom) return false;
    if (dateTo && detectedAt > dateTo) return false;
    return true;
  });
}

function sortAlerts(alerts = []) {
  return [...alerts].sort((left, right) => {
    const levelDiff = (LEVEL_ORDER[left.alertLevel] || 99) - (LEVEL_ORDER[right.alertLevel] || 99);
    if (levelDiff !== 0) return levelDiff;
    return (toDate(right.detectedAt)?.getTime() || 0) - (toDate(left.detectedAt)?.getTime() || 0);
  });
}

function paginateAlerts(alerts = [], { page = 1, pageSize = 20 } = {}) {
  const currentPage = Math.max(Number(page) || 1, 1);
  const currentPageSize = Math.min(Math.max(Number(pageSize) || 20, 1), 100);
  const start = (currentPage - 1) * currentPageSize;
  return {
    items: alerts.slice(start, start + currentPageSize),
    page: currentPage,
    pageSize: currentPageSize,
    total: alerts.length,
  };
}

function buildAlertsFromData(data, now = new Date()) {
  return sortAlerts([
    ...createNegativeBalanceAlerts(data.balanceItems),
    ...createOverExportAlerts(data.exportBatchItems, data.balanceItems),
    ...createMovementOverConsumptionAlerts(data.inventoryMovements, data.balanceItems),
    ...createOutsourcingPendingReturnAlerts(data.outsourcingOrders, now),
    ...createProductionDifferenceAlerts(data.productionRecords),
    ...createExportDocumentPendingAlerts(data.exportBatches),
    ...createManualExpiryAlerts(data.manuals, now),
    ...createDocumentPendingAlerts(data.manualDocuments, data.attachments, data.productionReviews),
  ]);
}

async function loadAlertData() {
  const [
    balanceItems,
    inventoryMovements,
    outsourcingOrders,
    productionRecords,
    exportBatches,
    exportBatchItems,
    manuals,
    manualDocuments,
    attachments,
    productionReviews,
  ] = await Promise.all([
    prisma.manualBalanceItem.findMany({
      where: { deletedAt: null },
      include: { manual: true, material: true, productItem: true },
    }),
    prisma.inventoryMovement.findMany({
      where: { deletedAt: null, affectsManualBalance: true, status: { not: "作废" } },
      include: { manual: true, material: true, productItem: true },
    }),
    prisma.outsourcingOrder.findMany({
      where: { deletedAt: null },
      include: {
        manual: true,
        returnPlans: returnPlanInclude,
        issueItems: { where: { deletedAt: null }, include: {inventoryMovement: {select: {status: true, deletedAt: true}}} },
        returnItems: { where: { deletedAt: null }, include: {inventoryMovement: {include: returnReversals}} },
      },
    }),
    prisma.productionRecord.findMany({
      where: { deletedAt: null },
      include: {
        manual: true,
        inputItems: { where: { deletedAt: null } },
        outputItems: { where: { deletedAt: null } },
      },
    }),
    prisma.exportBatch.findMany({
      where: { deletedAt: null },
      include: { manual: true },
    }),
    prisma.exportBatchItem.findMany({
      where: { deletedAt: null, inventoryMovementId: { not: null } },
      include: { exportBatch: { include: { manual: true } }, productItem: true },
    }),
    prisma.processingManual.findMany({ where: { deletedAt: null } }),
    prisma.manualDocumentChecklist.findMany({ where: { deletedAt: null }, include: { manual: true } }),
    prisma.attachment.findMany({ where: { deletedAt: null } }),
    prisma.productionMaterialReview.findMany({
      where: { status: "reviewed", productionRecord: { deletedAt: null } },
      select: { status: true, productionRecordId: true, snapshot: true },
    }),
  ]);

  return {
    balanceItems,
    inventoryMovements,
    outsourcingOrders,
    productionRecords,
    exportBatches,
    exportBatchItems,
    manuals,
    manualDocuments,
    attachments,
    productionReviews,
  };
}

function getFiltersFromUrl(url) {
  return {
    keyword: url.searchParams.get("keyword") || "",
    manualId: url.searchParams.get("manualId") || "",
    alertType: url.searchParams.get("alertType") || "",
    alertLevel: url.searchParams.get("alertLevel") || "",
    sourceModule: url.searchParams.get("sourceModule") || "",
    status: url.searchParams.get("status") || "open",
    relatedItemKind: url.searchParams.get("relatedItemKind") || "",
    dateFrom: url.searchParams.get("dateFrom") || "",
    dateTo: url.searchParams.get("dateTo") || "",
  };
}

async function listAlerts(req, res, url) {
  await requireLogin(req);
  const { page, pageSize } = parsePagination(url);
  const alerts = buildAlertsFromData(await loadAlertData());
  const filtered = sortAlerts(filterAlerts(alerts, getFiltersFromUrl(url)));
  ok(res, paginateAlerts(filtered, { page, pageSize }));
}

async function getAlertsSummary(req, res) {
  await requireLogin(req);
  const alerts = buildAlertsFromData(await loadAlertData());
  ok(res, buildAlertsSummary(alerts));
}

async function handleP1AlertsApi(req, res, path, url, readJson, apiPrefix) {
  void readJson;
  const basePath = `${apiPrefix}/p1/alerts`;
  if (req.method === "GET" && path === `${basePath}/summary`) return getAlertsSummary(req, res);
  if (req.method === "GET" && path === basePath) return listAlerts(req, res, url);
  return false;
}

module.exports = {
  ALERT_LEVELS,
  ALERT_TYPES,
  buildAlertId,
  buildAlertsFromData,
  buildAlertsSummary,
  createDocumentPendingAlerts,
  createExportDocumentPendingAlerts,
  createManualExpiryAlerts,
  createMovementOverConsumptionAlerts,
  createNegativeBalanceAlerts,
  createOutsourcingPendingReturnAlerts,
  createOverExportAlerts,
  createProductionDifferenceAlerts,
  reviewProductionQuantities,
  filterAlerts,
  handleP1AlertsApi,
  loadAlertData,
  paginateAlerts,
  sortAlerts,
};
