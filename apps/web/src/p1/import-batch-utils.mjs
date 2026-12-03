import { getImportInboundGuardTips } from "../validation/p1-field-guards.mjs";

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

function dateInput(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function nullableDate(value) {
  const text = cleanText(value);
  return text || null;
}

function pendingInboundQuantity(batch) {
  const declared = numberValue(batch?.declaredQuantity, 0);
  const planned = numberValue(batch?.plannedQuantity, 0);
  const inbound = numberValue(batch?.inboundQuantity, 0);
  const base = declared > 0 ? declared : planned;
  if (base <= 0) return batch?.inboundQuantity ?? "";
  return Math.max(base - inbound, 0);
}

function nonNegativeError(value, label, required = false) {
  if (value === undefined || value === null || value === "") {
    return required ? `请填写${label}` : "";
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return `${label}不能为负数`;
  return "";
}

export function formatImportBatchStatus(value) {
  return value || "-";
}

export function formatInboundStatus(value) {
  return value || "-";
}

export function createEmptyImportBatchForm() {
  return {
    importBatchNo: "",
    manualId: "",
    materialId: "",
    projectId: "",
    supplierId: "",
    carrierId: "",
    supplierName: "",
    carrierNameSnapshot: "",
    sourceCountry: "",
    transportMode: "",
    logisticsNo: "",
    plannedQuantity: "",
    declaredQuantity: "0",
    inboundQuantity: "0",
    unit: "kg",
    declarationNo: "",
    declaredAt: "",
    expectedArrivalAt: "",
    inboundAt: "",
    status: "计划中",
    inboundStatus: "待入库",
    attachmentStatus: "",
    remark: "",
  };
}

export function importBatchToForm(batch) {
  return {
    importBatchNo: batch?.importBatchNo || "",
    manualId: batch?.manualId || "",
    materialId: batch?.materialId || "",
    projectId: batch?.projectId || "",
    supplierId: batch?.supplierId || "",
    carrierId: batch?.carrierId || "",
    supplierName: batch?.supplierName || "",
    carrierNameSnapshot: batch?.carrierNameSnapshot || "",
    sourceCountry: batch?.sourceCountry || "",
    transportMode: batch?.transportMode || "",
    logisticsNo: batch?.logisticsNo || "",
    plannedQuantity: batch?.plannedQuantity ?? "",
    declaredQuantity: batch?.declaredQuantity ?? "0",
    inboundQuantity: batch?.inboundQuantity ?? "0",
    unit: batch?.unit || "kg",
    declarationNo: batch?.declarationNo || "",
    declaredAt: dateInput(batch?.declaredAt),
    expectedArrivalAt: dateInput(batch?.expectedArrivalAt),
    inboundAt: dateInput(batch?.inboundAt),
    status: batch?.status || "计划中",
    inboundStatus: batch?.inboundStatus || "待入库",
    attachmentStatus: batch?.attachmentStatus || "",
    remark: batch?.remark || "",
  };
}

export function validateImportBatchForm(form) {
  const errors = [];
  if (!cleanText(form.importBatchNo)) errors.push("请填写进口批次号");
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (!cleanText(form.materialId)) errors.push("请选择料件");
  if (!cleanText(form.supplierName)) errors.push("请填写供应商");
  for (const [field, label, required] of [
    ["plannedQuantity", "计划数量", true],
    ["declaredQuantity", "报关数量", false],
    ["inboundQuantity", "入库数量", false],
  ]) {
    const error = nonNegativeError(form[field], label, required);
    if (error) errors.push(error);
  }
  if (!cleanText(form.unit)) errors.push("请填写单位");
  if (!cleanText(form.status)) errors.push("请选择进口批次状态");
  if (!cleanText(form.inboundStatus)) errors.push("请选择入库状态");
  return errors;
}

export function mapImportBatchFormToPayload(form) {
  return {
    importBatchNo: cleanText(form.importBatchNo),
    manualId: cleanText(form.manualId),
    materialId: cleanText(form.materialId),
    projectId: nullableText(form.projectId),
    supplierId: nullableText(form.supplierId),
    carrierId: nullableText(form.carrierId),
    supplierName: cleanText(form.supplierName),
    carrierNameSnapshot: nullableText(form.carrierNameSnapshot),
    sourceCountry: nullableText(form.sourceCountry),
    transportMode: nullableText(form.transportMode),
    logisticsNo: nullableText(form.logisticsNo),
    plannedQuantity: numberValue(form.plannedQuantity, 0),
    declaredQuantity: numberValue(form.declaredQuantity, 0),
    inboundQuantity: numberValue(form.inboundQuantity, 0),
    unit: cleanText(form.unit),
    declarationNo: nullableText(form.declarationNo),
    declaredAt: nullableDate(form.declaredAt),
    expectedArrivalAt: nullableDate(form.expectedArrivalAt),
    inboundAt: nullableDate(form.inboundAt),
    status: cleanText(form.status),
    inboundStatus: cleanText(form.inboundStatus),
    attachmentStatus: nullableText(form.attachmentStatus),
    remark: nullableText(form.remark),
  };
}

export function createConfirmDeclaredForm(batch) {
  return {
    declaredQuantity: batch?.declaredQuantity ?? batch?.plannedQuantity ?? "",
    declarationNo: batch?.declarationNo || "",
    declaredAt: dateInput(batch?.declaredAt) || new Date().toISOString().slice(0, 10),
    customsOwnerId: batch?.customsOwnerId || "",
  };
}

export function validateConfirmDeclaredForm(form) {
  const errors = [];
  const quantityError = nonNegativeError(form.declaredQuantity, "报关数量", true);
  if (quantityError) errors.push(quantityError);
  if (!cleanText(form.declarationNo)) errors.push("请填写报关单号");
  if (!cleanText(form.declaredAt)) errors.push("请选择报关日期");
  return errors;
}

export function mapConfirmDeclaredFormToPayload(form) {
  return {
    declaredQuantity: numberValue(form.declaredQuantity, 0),
    declarationNo: cleanText(form.declarationNo),
    declaredAt: cleanText(form.declaredAt),
    customsOwnerId: nullableText(form.customsOwnerId),
  };
}

export function createConfirmInboundForm(batch) {
  return {
    receiptNo: "RCV-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, "0")).join(""),
    expectedInboundQuantity: numberValue(batch?.inboundQuantity),
    unit: batch?.unit || "",
    inboundQuantity: pendingInboundQuantity(batch),
    inboundAt: new Date().toISOString().slice(0, 10),
    warehouseOwnerId: batch?.warehouseOwnerId || "",
    stockLocation: "",
    warehouseId: batch?.warehouseId || "",
    storageLocationId: batch?.storageLocationId || "",
    remark: "",
  };
}

export function validateConfirmInboundForm(form, context = {}) {
  const pendingQuantity =
    context.pendingQuantity ?? (context.batch ? pendingInboundQuantity(context.batch) : undefined);
  const result = getImportInboundGuardTips(form, {
    ...context,
    declaredAt: dateInput(context.declaredAt || form.declaredAt),
    pendingQuantity,
  });
  const errors = [...result.blockingErrors, ...result.reviewWarnings];
  if (form.receiptNo !== undefined && !/^[\p{L}\p{N}_.-]{1,80}$/u.test(cleanText(form.receiptNo))) {
    errors.push("请填写本次收货编号，可使用字母、汉字、数字、点、短划线或下划线");
  }
  return errors;
}

export function mapConfirmInboundFormToPayload(form) {
  const quantity = numberValue(form.inboundQuantity, 0);
  const quantityFields = form.receiptNo === undefined ? { inboundQuantity: quantity } : {
    receiptNo: cleanText(form.receiptNo), expectedInboundQuantity: form.expectedInboundQuantity, receiptQuantity: quantity,
  };
  return {
    ...quantityFields,
    inboundAt: cleanText(form.inboundAt),
    stockLocation: cleanText(form.stockLocation),
    warehouseId: nullableText(form.warehouseId),
    storageLocationId: nullableText(form.storageLocationId),
    warehouseOwnerId: nullableText(form.warehouseOwnerId),
    remark: nullableText(form.remark),
  };
}

export function getImportBatchStatusClass(status, inboundStatus) {
  if (status === "异常" || inboundStatus === "异常") return "status-badge danger";
  if (status === "部分入库" || inboundStatus === "部分入库" || status === "待入库") return "status-badge warning";
  return "status-badge";
}
