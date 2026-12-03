import { getLocale } from "../i18n/locale.mjs";
import { firstCaseName } from "./first-case-display.mjs";

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function numberValue(value, fallback = 0) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function numberToForm(value, fallback = "") {
  if (value === undefined || value === null || value === "") return fallback;
  return value;
}

function nullableNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function nullableInteger(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function dateInput(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function nullableDate(value) {
  const text = cleanText(value);
  return text || null;
}

function positiveError(value, label) {
  if (value === undefined || value === null || value === "") return `请填写${label}`;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return `${label}必须大于 0`;
  return "";
}

function nonNegativeError(value, label) {
  if (value === undefined || value === null || value === "") return "";
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return `${label}不能小于 0`;
  return "";
}

export const exportActionHelpText = {
  confirmOutbound:
    "确认出口出库后，系统会为尚未生成流水的出口明细生成“出口出库”库存流水，方向为减少，并重算手册余额。已生成流水的明细不会重复生成。请确认出口产品、数量、出库地点和日期无误。",
  confirmDeclared: "确认报关只更新报关状态、报关单号和关务确认信息，不生成库存流水，也不重算手册余额。",
  confirmExported: "确认出口完成只更新出口完成状态、实际出口日期和物流信息，不生成库存流水，也不重算手册余额。",
  updateDocuments: "更新单证状态只记录资料准备和提交状态，不生成正式商业发票、箱单、提单或报关单，也不生成库存流水。",
  abnormalClose: "异常关闭不会删除已生成库存流水。已发生的出口出库记录仍会保留追溯。",
};

export const exportActionSuccessText = {
  confirmOutbound: "出口出库已确认；出口出库流水已生成或保持不重复。",
  confirmDeclared: "出口报关状态已确认；不会生成库存流水。",
  confirmExported: "出口完成状态已确认；不会生成库存流水。",
  updateDocuments: "出口单证状态已更新；不会生成正式单证或库存流水。",
  abnormalClose: "出口批次已异常关闭；已生成库存流水仍保留追溯。",
};

export const exportInventoryImpactText =
  "仓库确认出库后，系统扣减成品库存并重算手册余额。关务更新报关或单证状态时，库存不变。";

export const exportOutboundRiskText =
  "请先确认出口产品、数量、出库地点和日期无误。提交后，已生成流水的出口明细关键字段会锁定；重复确认不会重复生成库存流水。";

export const exportInventoryHelpText =
  "在这里核对这批货的产品、出库数量和库位。记录来自仓库的出库确认。";

export const exportInventoryEmptyText = "尚无这批货的出库记录。仓库确认出库后可在这里查看。";

export const exportItemLockDetailText =
  "已生成出口出库库存流水后，出口产品、出口数量、单位和出库库存地点不可修改；毛重、净重、包装数量、包装方式和备注仍可补充。这样做是为了避免库存流水和手册余额被手工改乱。";

export const exportLockHelpText =
  "已生成出口出库库存流水的出口明细会锁定出口产品、数量、单位和出库地点，避免库存流水和手册余额被手工改乱；重量、包装和备注仍可补充。";

export const exportStatusSectionHelpText =
  "确认报关、确认出口完成和更新单证状态只更新业务状态，不生成库存流水，也不重算手册余额。";

export const exportNotesHelpText =
  "可在备注中补记交接情况、单证差异和待核对事项。";

export const TEMPLATE_DRAFT_NOTICE = "此出口批次由复制生成，请重新确认关键字段后再保存。";

const actionLevels = {
  viewDetail: "readonly",
  editRecord: "draft",
  copyPreviousBatch: "draft",
  disableRecord: "danger",
  saveRecord: "primary",
  createRecord: "draft",
  confirmExportOutbound: "inventory",
  confirmExportDeclared: "state",
  confirmExported: "state",
  updateExportDocuments: "state",
  abnormalClose: "danger",
};

const actionConfirmText = {
  readonly: "本操作只用于查看，不会修改业务数据。",
  draft: "本操作只生成可编辑草稿，不会自动保存。保存前请重新核对关键字段。",
  primary: "本操作会保存当前表单内容，不会生成库存流水。",
  state: "本操作只更新业务状态或说明，不生成库存流水，也不重算手册余额。",
  inventory: "本操作会生成库存流水并重算手册余额。提交前请确认数量、日期、库存地点和业务事实无误。",
  danger: "本操作会改变记录状态，需人工确认。已生成的库存流水不会被自动删除，后续如需调整应按业务规则处理。",
};

const exportBatchActionPermissionCodes = {
  createRecord: "action.common.create",
  editRecord: "action.common.edit",
  disableRecord: "action.common.disable",
  copyPreviousBatch: "action.common.copyDraft",
  confirmExportOutbound: "action.export.confirmOutbound",
  confirmExportDeclared: "action.export.confirmDeclared",
  confirmExported: "action.export.confirmExported",
  updateExportDocuments: "action.export.updateDocuments",
  abnormalClose: "action.export.abnormalClose",
};

export function getExportBatchActionPermissions(canDo = () => false) {
  const hasAction = (actionKey) => Boolean(canDo(exportBatchActionPermissionCodes[actionKey]));
  return {
    createRecord: hasAction("createRecord"),
    editRecord: hasAction("editRecord"),
    disableRecord: hasAction("disableRecord"),
    copyPreviousBatch: hasAction("copyPreviousBatch"),
    confirmExportOutbound: hasAction("confirmExportOutbound"),
    confirmExportDeclared: hasAction("confirmExportDeclared"),
    confirmExported: hasAction("confirmExported"),
    updateExportDocuments: hasAction("updateExportDocuments"),
    abnormalClose: hasAction("abnormalClose"),
  };
}

export function getActionButtonClassName(actionKey) {
  return `action-button-${actionLevels[actionKey] || "readonly"}`;
}

export function getActionConfirmText(actionKey) {
  return actionConfirmText[actionLevels[actionKey] || "readonly"];
}

export function buildTemplateConfirmText() {
  return "将复制为新的出口批次草稿。系统不会复制已确认状态、库存流水、报关结果、正式提交结果、异常关闭或停用状态，原记录不会受影响。";
}

export function buildTemplateDraftMessage() {
  return "已根据原出口批次生成新草稿。已复制客户、目的地、贸易术语和出口明细，但不会复制出库、报关、出口完成或单证提交状态。请重新确认出口批次号、计划出口日期、数量和出库地点。";
}

function withCopiedRemark(originalRemark, sourceCode) {
  const suffix = sourceCode ? `由 ${sourceCode} 复制生成，请复核后保存。` : "由复制上一批生成，请复核后保存。";
  const remark = cleanText(originalRemark);
  return remark ? `${remark}\n${suffix}` : suffix;
}

export function copyExportBatchAsDraft(batch = {}) {
  return {
    batch: {
      exportBatchNo: "",
      manualId: batch.manualId || "",
      projectId: batch.projectId || "",
      customerId: batch.customerId || "",
      salesOrderId: "",
      salesOrderNoSnapshot: "",
      salesOrderExportRouteId: "",
      salesOrderExportRouteNoSnapshot: "",
      buyerName: batch.buyerName || "",
      destinationCountryOrRegion: batch.destinationCountryOrRegion || "",
      tradeTerm: batch.tradeTerm || "",
      exportStatus: "待出库",
      customsDeclarationStatus: "待报关",
      documentStatus: "待准备",
      plannedExportDate: "",
      actualExportDate: "",
      outboundDate: "",
      declarationNo: "",
      transportMode: batch.transportMode || "",
      logisticsNo: "",
      stockLocation: batch.stockLocation || "运营工厂成品仓",
      remark: withCopiedRemark(batch.remark, batch.exportBatchNo),
    },
    items: (batch.items || []).map((item) => ({
      productItemId: item.productItemId || "",
      exportQuantity: numberToForm(item.exportQuantity),
      unit: item.unit || "kg",
      stockLocation: item.stockLocation || batch.stockLocation || "运营工厂成品仓",
      grossWeight: numberToForm(item.grossWeight),
      netWeight: numberToForm(item.netWeight),
      packageCount: numberToForm(item.packageCount),
      packageType: item.packageType || "",
      remark: item.remark || "",
    })),
  };
}

export function formatQuantity(value) {
  const number = numberValue(value, 0);
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 6 }).format(number);
}

export function formatDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}

export function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function getManualLabel(manual) {
  if (!manual) return "-";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || manual.id || "-";
}

export function getProjectLabel(project, locale = getLocale()) {
  if (!project) return "-";
  return [project.code, firstCaseName(project.code, project.name, locale)].filter(Boolean).join(" / ") || project.id || "-";
}

export function getCustomerLabel(customer, locale = getLocale()) {
  if (!customer) return "-";
  return [customer.code, firstCaseName(customer.code, customer.name, locale)].filter(Boolean).join(" / ") || customer.id || "-";
}

export function getProductItemLabel(productItem, locale = getLocale()) {
  if (!productItem) return "-";
  return [productItem.code, firstCaseName(productItem.code, productItem.name, locale)].filter(Boolean).join(" / ") || productItem.id || "-";
}

export function formatSalesOrderExportRouteOptionLabel(route = {}) {
  const salesOrderNo = route.salesOrder?.orderNo || route.salesOrderNoSnapshot || "";
  const remaining = route.remainingQuantityCalculated ?? route.remainingQuantitySnapshot;
  const parts = [
    route.routeNo,
    route.routeName,
    salesOrderNo,
    route.destinationCountry,
    route.tradeTerm,
    route.plannedQuantity !== undefined && route.plannedQuantity !== null ? `计划 ${formatQuantity(route.plannedQuantity)} ${route.unit || ""}` : "",
    remaining !== undefined && remaining !== null ? `剩余 ${formatQuantity(remaining)} ${route.unit || ""}` : "",
  ].filter(Boolean);
  return parts.join(" / ") || route.id || "未命名出口路径";
}

export function applySalesOrderExportRouteSuggestion(form = {}, route = {}) {
  if (!route?.id) {
    return {
      ...form,
      salesOrderExportRouteId: "",
      salesOrderExportRouteNoSnapshot: "",
    };
  }
  const next = {
    ...form,
    salesOrderExportRouteId: route.id,
    salesOrderExportRouteNoSnapshot: route.routeNo || "",
  };
  if (!next.salesOrderId && route.salesOrderId) {
    next.salesOrderId = route.salesOrderId;
    next.salesOrderNoSnapshot = route.salesOrder?.orderNo || route.salesOrderNoSnapshot || "";
  }
  if (!next.buyerName && route.buyerEntity) next.buyerName = route.buyerEntity;
  if (!next.destinationCountryOrRegion && route.destinationCountry) next.destinationCountryOrRegion = route.destinationCountry;
  if (!next.tradeTerm && route.tradeTerm) next.tradeTerm = route.tradeTerm;
  return next;
}

export function createEmptyExportBatchForm() {
  return {
    exportBatchNo: "",
    manualId: "",
    projectId: "",
    customerId: "",
    salesOrderId: "",
    salesOrderNoSnapshot: "",
    salesOrderExportRouteId: "",
    salesOrderExportRouteNoSnapshot: "",
    buyerName: "",
    destinationCountryOrRegion: "",
    tradeTerm: "",
    exportStatus: "待出库",
    customsDeclarationStatus: "待报关",
    documentStatus: "待准备",
    plannedExportDate: "",
    actualExportDate: "",
    outboundDate: "",
    declarationNo: "",
    transportMode: "",
    logisticsNo: "",
    stockLocation: "运营工厂成品仓",
    remark: "",
  };
}

export function exportBatchToForm(batch) {
  return {
    exportBatchNo: batch?.exportBatchNo || "",
    manualId: batch?.manualId || "",
    projectId: batch?.projectId || "",
    customerId: batch?.customerId || "",
    salesOrderId: batch?.salesOrderId || "",
    salesOrderNoSnapshot: batch?.salesOrderNoSnapshot || "",
    salesOrderExportRouteId: batch?.salesOrderExportRouteId || "",
    salesOrderExportRouteNoSnapshot: batch?.salesOrderExportRouteNoSnapshot || "",
    buyerName: batch?.buyerName || "",
    destinationCountryOrRegion: batch?.destinationCountryOrRegion || "",
    tradeTerm: batch?.tradeTerm || "",
    exportStatus: batch?.exportStatus || "待出库",
    customsDeclarationStatus: batch?.customsDeclarationStatus || "待报关",
    documentStatus: batch?.documentStatus || "待准备",
    plannedExportDate: dateInput(batch?.plannedExportDate),
    actualExportDate: dateInput(batch?.actualExportDate),
    outboundDate: dateInput(batch?.outboundDate),
    declarationNo: batch?.declarationNo || "",
    transportMode: batch?.transportMode || "",
    logisticsNo: batch?.logisticsNo || "",
    stockLocation: batch?.stockLocation || "",
    remark: batch?.remark || "",
  };
}

export function validateExportBatchForm(form) {
  const errors = [];
  if (!cleanText(form.exportBatchNo)) errors.push("请填写出口批次号");
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (!cleanText(form.exportStatus)) errors.push("请选择出口批次状态");
  if (!cleanText(form.customsDeclarationStatus)) errors.push("请选择报关状态");
  if (!cleanText(form.documentStatus)) errors.push("请选择单证状态");
  return errors;
}

export function mapExportBatchFormToPayload(form, locked = false) {
  if (locked) {
    return {
      customsDeclarationStatus: cleanText(form.customsDeclarationStatus),
      documentStatus: cleanText(form.documentStatus),
      actualExportDate: nullableDate(form.actualExportDate),
      declarationNo: nullableText(form.declarationNo),
      transportMode: nullableText(form.transportMode),
      logisticsNo: nullableText(form.logisticsNo),
      remark: nullableText(form.remark),
    };
  }

  return {
    exportBatchNo: cleanText(form.exportBatchNo),
    manualId: cleanText(form.manualId),
    projectId: nullableText(form.projectId),
    customerId: nullableText(form.customerId),
    salesOrderId: nullableText(form.salesOrderId),
    salesOrderNoSnapshot: nullableText(form.salesOrderNoSnapshot),
    salesOrderExportRouteId: nullableText(form.salesOrderExportRouteId),
    salesOrderExportRouteNoSnapshot: nullableText(form.salesOrderExportRouteNoSnapshot),
    buyerName: nullableText(form.buyerName),
    destinationCountryOrRegion: nullableText(form.destinationCountryOrRegion),
    tradeTerm: nullableText(form.tradeTerm),
    exportStatus: cleanText(form.exportStatus),
    customsDeclarationStatus: cleanText(form.customsDeclarationStatus),
    documentStatus: cleanText(form.documentStatus),
    plannedExportDate: nullableDate(form.plannedExportDate),
    actualExportDate: nullableDate(form.actualExportDate),
    outboundDate: nullableDate(form.outboundDate),
    declarationNo: nullableText(form.declarationNo),
    transportMode: nullableText(form.transportMode),
    logisticsNo: nullableText(form.logisticsNo),
    stockLocation: nullableText(form.stockLocation),
    remark: nullableText(form.remark),
  };
}

export function generateNextExportBatchNo(batches, now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `EXP-${year}${month}-`;
  const maxSequence = (batches || []).reduce((max, batch) => {
    const value = batch?.exportBatchNo || "";
    if (!value.startsWith(prefix)) return max;
    const sequence = Number(value.slice(prefix.length));
    return Number.isInteger(sequence) && sequence > max ? sequence : max;
  }, 0);
  return `${prefix}${String(maxSequence + 1).padStart(3, "0")}`;
}

export function createEmptyExportItemForm() {
  return {
    productItemId: "",
    salesOrderItemId: "",
    salesOrderItemProductSnapshot: "",
    exportQuantity: "",
    unit: "kg",
    stockLocation: "运营工厂成品仓",
    grossWeight: "",
    netWeight: "",
    packageCount: "",
    packageType: "",
    remark: "",
  };
}

export function getExportItemStockLocation(item) {
  const lineLocation = cleanText(item?.stockLocation);
  const movementLocation = cleanText(item?.inventoryMovement?.stockLocation);
  return {
    value: lineLocation || movementLocation || "待核",
    fromMovement: !lineLocation && Boolean(movementLocation),
  };
}

export function exportItemToForm(item) {
  return {
    productItemId: item?.productItemId || "",
    salesOrderItemId: item?.salesOrderItemId || "",
    salesOrderItemProductSnapshot: item?.salesOrderItemProductSnapshot || "",
    exportQuantity: item?.exportQuantity ?? "",
    unit: item?.unit || "kg",
    stockLocation: item?.stockLocation || "",
    grossWeight: item?.grossWeight ?? "",
    netWeight: item?.netWeight ?? "",
    packageCount: item?.packageCount ?? "",
    packageType: item?.packageType || "",
    remark: item?.remark || "",
  };
}

export function validateExportItemForm(form, locked = false) {
  const errors = [];
  if (!locked) {
    if (!cleanText(form.productItemId)) errors.push("请选择出口产品");
    const quantityError = positiveError(form.exportQuantity, "出口数量");
    if (quantityError) errors.push(quantityError);
    if (!cleanText(form.unit)) errors.push("请填写单位");
    if (!cleanText(form.stockLocation)) errors.push("请填写出库库存地点");
  }
  const grossWeightError = nonNegativeError(form.grossWeight, "毛重");
  if (grossWeightError) errors.push(grossWeightError);
  const netWeightError = nonNegativeError(form.netWeight, "净重");
  if (netWeightError) errors.push(netWeightError);
  if (form.packageCount !== undefined && form.packageCount !== null && form.packageCount !== "") {
    const packageCount = Number(form.packageCount);
    if (!Number.isInteger(packageCount) || packageCount < 0) errors.push("包装数量必须是大于或等于 0 的整数");
  }
  return errors;
}

const itemSupplementFields = {
  grossWeight: nullableNumber,
  netWeight: nullableNumber,
  packageCount: nullableInteger,
  packageType: nullableText,
  remark: nullableText,
};

export function mapExportItemFormToPayload(form, locked = false, original) {
  const supplement = {};
  for (const [field, normalize] of Object.entries(itemSupplementFields)) {
    if (locked && !Object.hasOwn(form, field)) continue;
    const value = normalize(form[field]);
    if (!locked || !original || value !== normalize(original[field])) supplement[field] = value;
  }
  if (locked) return supplement;
  return {
    productItemId: cleanText(form.productItemId),
    salesOrderItemId: nullableText(form.salesOrderItemId),
    salesOrderItemProductSnapshot: nullableText(form.salesOrderItemProductSnapshot),
    exportQuantity: numberValue(form.exportQuantity),
    unit: cleanText(form.unit),
    stockLocation: cleanText(form.stockLocation),
    ...supplement,
  };
}

export function hasInventoryMovement(item) {
  return Boolean(item?.inventoryMovementId);
}

export function getInventoryLockLabel(item) {
  return hasInventoryMovement(item) ? "已生成出口出库流水，关键字段已锁定" : "未生成流水";
}

export function canEditExportItemKeyFields(item) {
  return !hasInventoryMovement(item);
}

export function canDeleteExportItem(item) {
  return !hasInventoryMovement(item);
}

export function exportBatchHasInventoryMovement(batch) {
  return (batch?.items || []).some((item) => item.inventoryMovementId);
}

export function collectExportInventoryMovements(batch, locale = getLocale()) {
  return (batch?.items || [])
    .filter((item) => item.inventoryMovement)
    .map((item) => ({
      ...item.inventoryMovement,
      itemName: getProductItemLabel(item.productItem, locale),
      sourceItemType: "出口明细",
      sourceItemId: item.id,
    }));
}

export function getStatusClass(status) {
  if (status === "异常" || status === "作废" || status === "退单/改单") return "status-badge danger";
  if (
    status === "待出库" ||
    status === "待报关" ||
    status === "报关中" ||
    status === "待准备" ||
    status === "准备中" ||
    status === "待补正" ||
    status === "单证待补"
  ) {
    return "status-badge warning";
  }
  return "status-badge";
}

export function createConfirmOutboundForm(batch = {}) {
  return {
    outboundDate: dateInput(batch.outboundDate) || new Date().toISOString().slice(0, 10),
    stockLocation: batch.stockLocation || "运营工厂成品仓",
    remark: "",
  };
}

export function validateConfirmOutboundForm(form = {}, context = {}) {
  const errors = [];
  if (context.itemCount === 0) errors.push("确认出口出库前请先维护出口明细");
  if (!cleanText(form.outboundDate)) errors.push("请选择出口出库日期");
  if (!cleanText(form.stockLocation)) errors.push("请填写出库库存地点");
  return errors;
}

export function mapConfirmOutboundFormToPayload(form) {
  return {
    outboundDate: nullableDate(form.outboundDate),
    stockLocation: nullableText(form.stockLocation),
    remark: nullableText(form.remark),
  };
}

export function createConfirmDeclaredForm(batch = {}) {
  return {
    customsDeclarationStatus: batch.customsDeclarationStatus === "已报关" ? batch.customsDeclarationStatus : "已报关",
    declarationNo: batch.declarationNo || "",
    declaredAt: dateInput(batch.customsConfirmedAt),
    remark: "",
  };
}

export function validateConfirmDeclaredForm(form, context = {}) {
  const errors = [];
  if (!cleanText(form.customsDeclarationStatus)) errors.push("请选择报关状态");
  if (context.requireDeclarationNo && !cleanText(form.declarationNo)) errors.push("请填写报关单号");
  return errors;
}

export function mapConfirmDeclaredFormToPayload(form) {
  return {
    customsDeclarationStatus: cleanText(form.customsDeclarationStatus),
    declarationNo: nullableText(form.declarationNo),
    declaredAt: nullableDate(form.declaredAt),
    remark: nullableText(form.remark),
  };
}

export function createConfirmExportedForm(batch = {}) {
  return {
    actualExportDate: dateInput(batch.actualExportDate),
    exportStatus: batch.exportStatus === "已出口" ? batch.exportStatus : "已出口",
    transportMode: batch.transportMode || "",
    logisticsNo: batch.logisticsNo || "",
    remark: "",
  };
}

export function validateConfirmExportedForm(form) {
  const errors = [];
  if (!cleanText(form.exportStatus)) errors.push("请选择出口批次状态");
  return errors;
}

export function mapConfirmExportedFormToPayload(form) {
  return {
    actualExportDate: nullableDate(form.actualExportDate),
    exportStatus: cleanText(form.exportStatus),
    transportMode: nullableText(form.transportMode),
    logisticsNo: nullableText(form.logisticsNo),
    remark: nullableText(form.remark),
  };
}

export function createUpdateDocumentsForm(batch = {}) {
  return {
    documentStatus: batch.documentStatus ?? "待准备",
    remark: "",
  };
}

export function validateUpdateDocumentsForm(form, context = {}) {
  const errors = [];
  if (!cleanText(form.documentStatus)) errors.push("请选择单证状态");
  if (context.requireAttachmentReminder && cleanText(form.documentStatus) === "已提交") {
    errors.push("单证状态已提交时，请同步确认资料库 / 附件中心中已有对应海关提交资料台账");
  }
  return errors;
}

export function mapUpdateDocumentsFormToPayload(form) {
  return {
    documentStatus: cleanText(form.documentStatus),
    remark: nullableText(form.remark),
  };
}

export function createAbnormalCloseForm() {
  return {
    reason: "",
    remark: "",
  };
}

export function validateAbnormalCloseForm(form) {
  const errors = [];
  if (!cleanText(form.reason)) errors.push("请填写异常关闭原因");
  return errors;
}

export function mapAbnormalCloseFormToPayload(form) {
  return {
    reason: cleanText(form.reason),
    remark: nullableText(form.remark),
  };
}
