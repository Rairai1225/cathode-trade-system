import { translateUI } from "../i18n/locale.mjs";
export const INTERNAL_QR_STATUS_OPTIONS = ["已生成", "待入库", "已入库", "已外发", "已返还", "已投料", "已成品入库", "已出口", "冻结", "已作废"];

export const INTERNAL_QR_PRINT_STATUS_OPTIONS = ["未打印", "已打印", "已补打"];

export const INTERNAL_QR_PACKAGE_TYPES = ["吨袋", "托盘", "吨袋+托盘", "纸箱", "桶装", "其他"];

export const INTERNAL_QR_PACKAGE_UNITS = ["托", "袋", "箱", "桶", "个"];

export const INTERNAL_QR_BOUNDARY_TIPS = [
  "本页只生成运营工厂内部二维码编号和台账记录",
  "不生成二维码图片",
  "不打印标签",
  "不执行 PDA 扫码",
  "不改变库存",
  "不生成库存流水",
  "不代表货物已入库",
];

export function createEmptyInternalQrForm() {
  return {
    objectTypeCode: "",
    packageRuleId: "",
    supplierLabelRecordId: "",
    importBatchId: "",
    materialId: "",
    productItemId: "",
    manualId: "",
    exportBatchId: "",
    itemNameSnapshot: "",
    batchNoSnapshot: "",
    supplierBatchNoSnapshot: "",
    supplierPackageNoSnapshot: "",
    packageType: "",
    packageUnit: "",
    netWeight: "",
    grossWeight: "",
    weightUnit: "kg",
    currentLocation: "",
    bondedFlag: true,
    sequenceDate: "",
    remark: "",
  };
}

export function createEmptyInternalQrBatchForm() {
  return {
    ...createEmptyInternalQrForm(),
    quantity: "1",
  };
}

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function nullableNumber(value) {
  const text = cleanText(value);
  if (!text) return null;
  return Number(text);
}

function hasInvalidNonNegativeNumber(value) {
  const text = cleanText(value);
  if (!text) return false;
  const number = Number(text);
  return !Number.isFinite(number) || number < 0;
}

function validateCommonForm(form = {}) {
  const errors = {};
  if (!cleanText(form.objectTypeCode)) errors.objectTypeCode = "请选择对象类型";
  if (cleanText(form.materialId) && cleanText(form.productItemId)) errors.productItemId = "料件和成品不能同时选择";
  if (hasInvalidNonNegativeNumber(form.netWeight)) errors.netWeight = "净重必须是大于等于 0 的数字";
  if (hasInvalidNonNegativeNumber(form.grossWeight)) errors.grossWeight = "毛重必须是大于等于 0 的数字";
  return errors;
}

export function validateInternalQrForm(form = {}) {
  return validateCommonForm(form);
}

export function validateInternalQrBatchForm(form = {}) {
  const errors = validateCommonForm(form);
  const quantity = Number(cleanText(form.quantity));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) errors.quantity = "生成数量必须是 1-100 的整数";
  if (cleanText(form.supplierLabelRecordId)) errors.supplierLabelRecordId = "批量生成不支持绑定单条供应商原标签";
  return errors;
}

export function validateInternalQrVoidForm(form = {}) {
  return cleanText(form.voidReason) ? {} : { voidReason: "请填写作废原因" };
}

function buildCommonPayload(form = {}) {
  return {
    objectTypeCode: cleanText(form.objectTypeCode).toUpperCase(),
    packageRuleId: nullableText(form.packageRuleId),
    importBatchId: nullableText(form.importBatchId),
    materialId: nullableText(form.materialId),
    productItemId: nullableText(form.productItemId),
    manualId: nullableText(form.manualId),
    exportBatchId: nullableText(form.exportBatchId),
    itemNameSnapshot: nullableText(form.itemNameSnapshot),
    batchNoSnapshot: nullableText(form.batchNoSnapshot),
    supplierBatchNoSnapshot: nullableText(form.supplierBatchNoSnapshot),
    supplierPackageNoSnapshot: nullableText(form.supplierPackageNoSnapshot),
    packageType: nullableText(form.packageType),
    packageUnit: nullableText(form.packageUnit),
    netWeight: nullableNumber(form.netWeight),
    grossWeight: nullableNumber(form.grossWeight),
    weightUnit: nullableText(form.weightUnit) || "kg",
    currentLocation: nullableText(form.currentLocation),
    bondedFlag: Boolean(form.bondedFlag),
    sequenceDate: nullableText(form.sequenceDate),
    remark: nullableText(form.remark),
  };
}

export function internalQrCodeToPayload(form = {}) {
  return {
    ...buildCommonPayload(form),
    supplierLabelRecordId: nullableText(form.supplierLabelRecordId),
  };
}

export function internalQrBatchToPayload(form = {}) {
  return {
    objectTypeCode: cleanText(form.objectTypeCode).toUpperCase(),
    quantity: Number(cleanText(form.quantity)),
    packageRuleId: nullableText(form.packageRuleId),
    importBatchId: nullableText(form.importBatchId),
    materialId: nullableText(form.materialId),
    productItemId: nullableText(form.productItemId),
    manualId: nullableText(form.manualId),
    exportBatchId: nullableText(form.exportBatchId),
    itemNameSnapshot: nullableText(form.itemNameSnapshot),
    batchNoSnapshot: nullableText(form.batchNoSnapshot),
    supplierBatchNoSnapshot: nullableText(form.supplierBatchNoSnapshot),
    supplierPackageNoSnapshot: nullableText(form.supplierPackageNoSnapshot),
    packageType: nullableText(form.packageType),
    packageUnit: nullableText(form.packageUnit),
    netWeight: nullableNumber(form.netWeight),
    grossWeight: nullableNumber(form.grossWeight),
    weightUnit: nullableText(form.weightUnit) || "kg",
    currentLocation: nullableText(form.currentLocation),
    bondedFlag: Boolean(form.bondedFlag),
    sequenceDate: nullableText(form.sequenceDate),
    remark: nullableText(form.remark),
  };
}

export function internalQrCodeToForm(item = {}) {
  return {
    objectTypeCode: item.objectTypeCode || "",
    packageRuleId: item.packageRuleId || "",
    supplierLabelRecordId: item.supplierLabelRecordId || "",
    importBatchId: item.importBatchId || "",
    materialId: item.materialId || "",
    productItemId: item.productItemId || "",
    manualId: item.manualId || "",
    exportBatchId: item.exportBatchId || "",
    itemNameSnapshot: item.itemNameSnapshot || "",
    batchNoSnapshot: item.batchNoSnapshot || "",
    supplierBatchNoSnapshot: item.supplierBatchNoSnapshot || "",
    supplierPackageNoSnapshot: item.supplierPackageNoSnapshot || "",
    packageType: item.packageType || "",
    packageUnit: item.packageUnit || "",
    netWeight: item.netWeight === undefined || item.netWeight === null ? "" : String(item.netWeight),
    grossWeight: item.grossWeight === undefined || item.grossWeight === null ? "" : String(item.grossWeight),
    weightUnit: item.weightUnit || "kg",
    currentLocation: item.currentLocation || "",
    bondedFlag: item.bondedFlag ?? true,
    sequenceDate: item.sequenceDate || "",
    remark: item.remark || "",
  };
}

function csvEscape(value) {
  const text = value === undefined || value === null || value === "" ? "" : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function displayWeight(value, unit) {
  if (value === undefined || value === null || value === "") return "待确认";
  return `${value} ${unit || "kg"}`;
}

function displayLinkedItem(item) {
  if (!item) return "";
  return [item.code, item.name].filter(Boolean).join(" / ");
}

function yesNo(value) {
  return value ? "是" : "否";
}

export function buildInternalQrCodeCsv(items = []) {
  const columns = [
    "内部二维码编号",
    "对象类型编码",
    "对象类型名称",
    "对象分类",
    "状态",
    "打印状态",
    "包装类型",
    "包装单位",
    "净重",
    "毛重",
    "重量单位",
    "料件",
    "成品/中间品",
    "供应商批号",
    "供应商包装号",
    "进口批次",
    "手册",
    "当前库位",
    "是否保税相关",
    "生成日期",
    "备注",
  ];
  const rows = items.map((item) => [
    item.qrCode,
    item.objectTypeCode,
    item.objectTypeName,
    translateUI(item.objectCategory),
    translateUI(item.status),
    translateUI(item.printStatus),
    item.packageType,
    item.packageUnit,
    displayWeight(item.netWeight, item.weightUnit),
    displayWeight(item.grossWeight, item.weightUnit),
    item.weightUnit || "kg",
    displayLinkedItem(item.material),
    displayLinkedItem(item.productItem),
    item.supplierBatchNoSnapshot,
    item.supplierPackageNoSnapshot,
    item.importBatch?.importBatchNo || "",
    item.manual?.manualNo || "",
    item.currentLocation,
    translateUI(yesNo(item.bondedFlag)),
    item.sequenceDate,
    item.remark,
  ]);

  return `\uFEFF${[columns.map(label => translateUI(label)), ...rows].map((row) => row.map(csvEscape).join(",")).join("\n")}`;
}

export function buildInternalQrCodeCsvFilename() {
  return "internal-qr-codes.csv";
}
