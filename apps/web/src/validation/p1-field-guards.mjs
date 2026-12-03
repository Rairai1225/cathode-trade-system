function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function numberValue(value) {
  if (value === undefined || value === null || value === "") return NaN;
  return Number(value);
}

function isPositiveNumber(value) {
  const number = numberValue(value);
  return Number.isFinite(number) && number > 0;
}

function isNonNegativeNumber(value) {
  const number = numberValue(value);
  return Number.isFinite(number) && number >= 0;
}

function toDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const INVENTORY_ACTIONS = new Set([
  "importInbound",
  "confirm-inbound",
  "confirmInbound",
  "outsourcingIssue",
  "confirm-issue",
  "confirmIssue",
  "outsourcingReturn",
  "confirm-return",
  "confirmReturn",
  "productionCustoms",
  "confirm-customs",
  "confirmCustoms",
  "exportOutbound",
  "confirm-outbound",
  "confirmOutbound",
]);

const NON_INVENTORY_ACTIONS = new Set([
  "confirmDeclared",
  "confirm-declared",
  "confirmExported",
  "confirm-exported",
  "updateDocuments",
  "update-documents",
  "confirmProcess",
  "confirm-process",
  "processConfirm",
]);

export function buildGuardResult({ blockingErrors = [], reviewWarnings = [], secondConfirmText = "" } = {}) {
  const cleanBlocking = blockingErrors.map(cleanText).filter(Boolean);
  const cleanReview = reviewWarnings.map(cleanText).filter(Boolean);
  return {
    blockingErrors: cleanBlocking,
    reviewWarnings: cleanReview,
    secondConfirmText: cleanText(secondConfirmText),
    hasBlockingErrors: cleanBlocking.length > 0,
    hasReviewWarnings: cleanReview.length > 0,
  };
}

export function guardMessagesToText(result = {}) {
  const parts = [];
  if (result.blockingErrors?.length) parts.push(`阻断：${result.blockingErrors.join("；")}`);
  if (result.reviewWarnings?.length) parts.push(`提示：${result.reviewWarnings.join("；")}`);
  if (result.secondConfirmText) parts.push(result.secondConfirmText);
  return parts.join("\n");
}

export function validatePositiveQuantity(value, label = "数量") {
  return isPositiveNumber(value) ? [] : [`${label}必须大于 0`];
}

export function validateNonNegativeQuantity(value, label = "数量") {
  if (value === undefined || value === null || value === "") return [];
  return isNonNegativeNumber(value) ? [] : [`${label}不能为负数`];
}

export function validateQuantityWithinPending(value, pendingValue, label = "本次数量", pendingLabel = "待处理数量") {
  const quantity = numberValue(value);
  const pending = numberValue(pendingValue);
  if (!Number.isFinite(quantity) || !Number.isFinite(pending)) return [];
  return quantity <= pending ? [] : [`${label}不能超过${pendingLabel}`];
}

export function validateStockLocationRequired(value, label = "库存地点") {
  return cleanText(value) ? [] : [`请填写${label}`];
}

export function validateDateRequired(value, label = "日期") {
  return cleanText(value) ? [] : [`请选择${label}`];
}

export function isInventoryGeneratingAction(action) {
  const key = cleanText(action);
  if (INVENTORY_ACTIONS.has(key)) return true;
  if (NON_INVENTORY_ACTIONS.has(key)) return false;
  return false;
}

export function requiresSecondConfirmation(action) {
  return isInventoryGeneratingAction(action);
}

export function getInventorySecondConfirmText(action) {
  if (!requiresSecondConfirmation(action)) return "";
  return "本操作会生成库存流水并重算手册余额。提交前请确认数量、日期和库存地点无误。提交后关键字段可能被锁定，不能随意修改。";
}

export function getManualStatusWarnings(manual, now = new Date()) {
  const warnings = [];
  if (!manual) return warnings;
  if (["停用", "关闭", "已关闭", "已核销", "作废"].includes(cleanText(manual.status))) {
    warnings.push("所属手册已停用，请复核是否允许继续操作。");
  }
  const validTo = toDate(manual.validTo);
  if (validTo && validTo < now) {
    warnings.push("所属手册已过有效期，请先确认是否需要延期、核销或改用有效手册。");
  }
  return warnings;
}

export function getAttachmentGuardTips(form = {}) {
  const blockingErrors = [];
  const reviewWarnings = [];

  if (!cleanText(form.fileName)) blockingErrors.push("请填写文件名称");
  if (!cleanText(form.fileCategory)) blockingErrors.push("请选择文件类别");
  if (form.submittedToCustoms && !cleanText(form.submittedAt)) blockingErrors.push("已提交海关时，请填写提交日期");

  if (!cleanText(form.fileVersion)) reviewWarnings.push("文件版本为空，请补充版本号，例如 V1.0、V2.0 或定稿版。");
  if (!cleanText(form.relatedEntityType)) reviewWarnings.push("关联对象类型为空，请说明该资料对应手册、单耗、外发、生产、出口、任务或风险。");
  if (!cleanText(form.relatedEntityId)) reviewWarnings.push("关联对象 ID 为空，请填写对象编号或系统 ID。");
  if (!cleanText(form.storagePath)) {
    reviewWarnings.push("文件路径或 URL 为空，当前仅为资料台账记录，不代表真实文件已经上传。");
  }
  if (form.submittedToCustoms && !form.isOfficial) {
    reviewWarnings.push("该资料仍是非正式版但已标记提交海关，请复核实际提交版本。");
  }
  if (form.isOfficial && !form.submittedToCustoms) {
    reviewWarnings.push("该资料已标记为正式版但尚未提交海关，请确认是否需要后续提交。");
  }

  return buildGuardResult({ blockingErrors, reviewWarnings });
}

export function getConsumptionGuardTips(form = {}, context = {}) {
  const blockingErrors = [];
  const reviewWarnings = [];
  const declared = numberValue(form.declaredUnitConsumption);
  const net = numberValue(form.netConsumption);
  const processLoss = numberValue(form.processLoss);

  if (Number.isFinite(declared) && Number.isFinite(net) && declared < net) {
    blockingErrors.push("申报单耗不能小于净耗");
  }
  if (Number.isFinite(processLoss) && processLoss < 0) blockingErrors.push("工艺损耗不能为负数");
  for (const [field, label] of [
    ["visibleLossRate", "有形损耗率"],
    ["invisibleLossRate", "无形损耗率"],
  ]) {
    const value = numberValue(form[field]);
    if (Number.isFinite(value) && value < 0) blockingErrors.push(`${label}不能为负数`);
  }
  if (!cleanText(form.lossReason)) reviewWarnings.push("损耗原因说明为空，请补充工艺或关务可复核的依据。");
  if (form.submittedToCustoms && !cleanText(form.customsSubmittedAt)) {
    reviewWarnings.push("单耗已标记向海关申报，但未填写海关申报日期。");
  }
  const attachment = context.attachment || context.selectedAttachment;
  if (attachment) {
    if (!attachment.isOfficial) reviewWarnings.push("计算依据附件不是正式版，请复核是否可作为单耗依据。");
    if (!attachment.submittedToCustoms) reviewWarnings.push("计算依据附件未标记提交海关，请确认资料状态。");
  }
  if (context.material && context.material.includedInManual === false) {
    reviewWarnings.push("所选料件未标记纳入手册，请复核单耗备案范围。");
  }
  if (context.productItem && context.productItem.includedInManual === false) {
    reviewWarnings.push("所选成品/中间品未标记纳入手册，请复核单耗备案范围。");
  }

  return buildGuardResult({ blockingErrors, reviewWarnings });
}

export function getExportProductGuardTips(product = {}) {
  const reviewWarnings = [];
  if (product.isFinalExportProduct === false) {
    reviewWarnings.push("当前选择的产品未标记为最终出口成品，请复核是否适合作为出口产品。");
  }
  if (!cleanText(product.hsCode)) {
    reviewWarnings.push("最终出口成品缺少 HS 编码，请补充后再用于出口报关资料追溯。");
  }
  return buildGuardResult({ reviewWarnings });
}

export function getImportInboundGuardTips(form = {}, context = {}) {
  const blockingErrors = [
    ...validatePositiveQuantity(form.inboundQuantity, "入库数量"),
    ...validateQuantityWithinPending(form.inboundQuantity, context.pendingQuantity, "入库数量", "未入库数量"),
    ...validateDateRequired(form.inboundAt, "入库日期"),
    ...validateStockLocationRequired(form.stockLocation, "库存地点"),
  ];
  const reviewWarnings = [...getManualStatusWarnings(context.manual, context.now)];
  if (context.material?.includedInManual === false) reviewWarnings.push("所选料件未纳入手册，请复核是否允许入库到该手册。");
  const declaredAt = toDate(context.declaredAt || form.declaredAt);
  const inboundAt = toDate(form.inboundAt);
  if (declaredAt && inboundAt && declaredAt > inboundAt) reviewWarnings.push("报关日期晚于入库日期，请复核日期是否录入正确。");
  return buildGuardResult({ blockingErrors, reviewWarnings, secondConfirmText: getInventorySecondConfirmText("importInbound") });
}

export function getWorkshopConfirmGuardTips(form = {}, item = {}) {
  const blockingErrors = [
    ...validatePositiveQuantity(form.quantity, "本次数量"),
    ...validateQuantityWithinPending(form.quantity, item.quantity, "本次数量", "待处理数量"),
    ...validateDateRequired(form.date, "操作日期"),
    ...validateStockLocationRequired(form.stockLocation, "库存地点"),
  ];
  return buildGuardResult({
    blockingErrors,
    secondConfirmText: getInventorySecondConfirmText(item.type),
  });
}
