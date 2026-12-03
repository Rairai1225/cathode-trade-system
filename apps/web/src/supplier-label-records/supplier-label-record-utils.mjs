import { translateUI } from "../i18n/locale.mjs";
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

function isNonNegativeNumber(value) {
  if (value === "" || value === null || value === undefined) return true;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue >= 0;
}

function isValidDateInput(value) {
  const text = cleanText(value);
  if (!text) return true;
  const date = new Date(`${text.slice(0, 10)}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime());
}

function toDateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export const SUPPLIER_LABEL_CHECK_STATUSES = ["待核对", "已核对", "异常"];
export const SUPPLIER_LABEL_RELABEL_STATUSES = ["未换标", "已换标", "暂不换标"];
export const SUPPLIER_LABEL_PACKAGE_TYPES = ["吨袋", "托盘", "吨袋+托盘", "纸箱", "桶装", "其他"];
export const SUPPLIER_LABEL_WEIGHT_UNITS = ["kg", "吨"];

export const SUPPLIER_LABEL_RECORD_BOUNDARY_TIPS = [
  "本页不生成二维码",
  "本页不打印标签",
  "本页不执行 PDA 扫码",
  "本页不改变库存",
  "本页不生成库存流水",
  "本页不真实上传照片",
  "图片路径 / URL 只是台账记录",
  "原标签异常需要人工复核，本页不自动判断海关合规",
];

export const SUPPLIER_LABEL_RECORD_RELATIONS = [
  { title: "原料到货换标指引", text: "说明现场先保留原标签，再建立内部标签对应关系。" },
  { title: "进口批次", text: "记录报关和到货信息，留存记录可关联进口批次和手册快照。" },
  { title: "资料库 / 附件中心", text: "未来可归档真实照片或资料；当前页面只记录路径或说明。" },
  { title: "后续内部二维码", text: "当前只预留内部二维码字段，不生成真实二维码编号。" },
];

export function yesNo(value) {
  return value ? "是" : "否";
}

export function activeLabel(value) {
  return value ? "启用" : "停用";
}

export function exceptionLabel(value) {
  return value ? "异常" : "正常";
}

export function formatWeightLabel(value, unit = "kg") {
  if (value === undefined || value === null || value === "") return "待确认";
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return "待确认";
  return `${numberValue} ${unit || ""}`.trim();
}

export function formatDateOnly(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().slice(0, 10);
}

export function createEmptySupplierLabelRecordForm() {
  return {
    recordCode: "",
    importBatchId: "",
    materialId: "",
    packageRuleId: "",
    supplierName: "",
    supplierMaterialName: "",
    supplierBatchNo: "",
    supplierPackageNo: "",
    supplierQrContent: "",
    netWeight: "",
    grossWeight: "",
    weightUnit: "kg",
    packageType: "",
    originCountry: "",
    productionDate: "",
    arrivalDate: "",
    coaNo: "",
    invoiceNo: "",
    packingListNo: "",
    customsDeclarationNo: "",
    originalLabelPhotoPath: "",
    packagePhotoPath: "",
    relabeledPhotoPath: "",
    internalQrCode: "",
    internalQrCodeId: "",
    manualNoSnapshot: "",
    bondedFlag: true,
    checkStatus: "待核对",
    relabelStatus: "未换标",
    exceptionFlag: false,
    exceptionNote: "",
    isActive: true,
    remark: "",
  };
}

export function supplierLabelRecordToForm(item) {
  return {
    recordCode: item?.recordCode || "",
    importBatchId: item?.importBatchId || "",
    materialId: item?.materialId || "",
    packageRuleId: item?.packageRuleId || "",
    supplierName: item?.supplierName || "",
    supplierMaterialName: item?.supplierMaterialName || "",
    supplierBatchNo: item?.supplierBatchNo || "",
    supplierPackageNo: item?.supplierPackageNo || "",
    supplierQrContent: item?.supplierQrContent || "",
    netWeight: item?.netWeight === undefined || item?.netWeight === null ? "" : String(item.netWeight),
    grossWeight: item?.grossWeight === undefined || item?.grossWeight === null ? "" : String(item.grossWeight),
    weightUnit: item?.weightUnit || "kg",
    packageType: item?.packageType || "",
    originCountry: item?.originCountry || "",
    productionDate: toDateInputValue(item?.productionDate),
    arrivalDate: toDateInputValue(item?.arrivalDate),
    coaNo: item?.coaNo || "",
    invoiceNo: item?.invoiceNo || "",
    packingListNo: item?.packingListNo || "",
    customsDeclarationNo: item?.customsDeclarationNo || "",
    originalLabelPhotoPath: item?.originalLabelPhotoPath || "",
    packagePhotoPath: item?.packagePhotoPath || "",
    relabeledPhotoPath: item?.relabeledPhotoPath || "",
    internalQrCode: item?.internalQrCode || "",
    internalQrCodeId: item?.internalQrCodeId || "",
    manualNoSnapshot: item?.manualNoSnapshot || "",
    bondedFlag: item?.bondedFlag !== false,
    checkStatus: item?.checkStatus || "待核对",
    relabelStatus: item?.relabelStatus || "未换标",
    exceptionFlag: Boolean(item?.exceptionFlag),
    exceptionNote: item?.exceptionNote || "",
    isActive: item?.isActive !== false,
    remark: item?.remark || "",
  };
}

export function normalizeSupplierLabelRecordForm(form) {
  return {
    recordCode: cleanText(form.recordCode).toUpperCase(),
    importBatchId: cleanText(form.importBatchId),
    materialId: cleanText(form.materialId),
    packageRuleId: cleanText(form.packageRuleId),
    supplierName: cleanText(form.supplierName),
    supplierMaterialName: cleanText(form.supplierMaterialName),
    supplierBatchNo: cleanText(form.supplierBatchNo),
    supplierPackageNo: cleanText(form.supplierPackageNo),
    supplierQrContent: cleanText(form.supplierQrContent),
    netWeight: cleanText(form.netWeight),
    grossWeight: cleanText(form.grossWeight),
    weightUnit: cleanText(form.weightUnit) || "kg",
    packageType: cleanText(form.packageType),
    originCountry: cleanText(form.originCountry),
    productionDate: cleanText(form.productionDate),
    arrivalDate: cleanText(form.arrivalDate),
    coaNo: cleanText(form.coaNo),
    invoiceNo: cleanText(form.invoiceNo),
    packingListNo: cleanText(form.packingListNo),
    customsDeclarationNo: cleanText(form.customsDeclarationNo),
    originalLabelPhotoPath: cleanText(form.originalLabelPhotoPath),
    packagePhotoPath: cleanText(form.packagePhotoPath),
    relabeledPhotoPath: cleanText(form.relabeledPhotoPath),
    internalQrCode: cleanText(form.internalQrCode),
    internalQrCodeId: cleanText(form.internalQrCodeId),
    manualNoSnapshot: cleanText(form.manualNoSnapshot),
    bondedFlag: Boolean(form.bondedFlag),
    checkStatus: cleanText(form.checkStatus) || "待核对",
    relabelStatus: cleanText(form.relabelStatus) || "未换标",
    exceptionFlag: Boolean(form.exceptionFlag),
    exceptionNote: cleanText(form.exceptionNote),
    isActive: Boolean(form.isActive),
    remark: cleanText(form.remark),
  };
}

export function validateSupplierLabelRecordForm(form) {
  const normalized = normalizeSupplierLabelRecordForm(form);
  const errors = [];

  if (normalized.recordCode && !/^SPL-\d{6}-\d{6}$/.test(normalized.recordCode)) {
    errors.push("留存记录编号格式应为 SPL-YYYYMM-000001");
  }
  if (!normalized.supplierName) errors.push("请填写供应商名称");
  if (!normalized.supplierMaterialName) errors.push("请填写供应商标签品名");
  if (!normalized.supplierBatchNo) errors.push("请填写供应商批号");
  if (!normalized.supplierPackageNo) errors.push("请填写包装号");
  if (!isNonNegativeNumber(normalized.netWeight)) errors.push("净重必须是大于等于 0 的数字");
  if (!isNonNegativeNumber(normalized.grossWeight)) errors.push("毛重必须是大于等于 0 的数字");
  if (!isValidDateInput(normalized.productionDate)) errors.push("生产日期不是有效日期");
  if (!isValidDateInput(normalized.arrivalDate)) errors.push("到货日期不是有效日期");
  if (normalized.exceptionFlag && !normalized.exceptionNote) errors.push("异常记录请填写异常说明");

  return errors;
}

export function mapSupplierLabelRecordFormToPayload(form) {
  const normalized = normalizeSupplierLabelRecordForm(form);
  return {
    recordCode: nullableText(normalized.recordCode),
    importBatchId: nullableText(normalized.importBatchId),
    materialId: nullableText(normalized.materialId),
    packageRuleId: nullableText(normalized.packageRuleId),
    supplierName: normalized.supplierName,
    supplierMaterialName: normalized.supplierMaterialName,
    supplierBatchNo: normalized.supplierBatchNo,
    supplierPackageNo: normalized.supplierPackageNo,
    supplierQrContent: nullableText(normalized.supplierQrContent),
    netWeight: nullableNumber(normalized.netWeight),
    grossWeight: nullableNumber(normalized.grossWeight),
    weightUnit: normalized.weightUnit,
    packageType: nullableText(normalized.packageType),
    originCountry: nullableText(normalized.originCountry),
    productionDate: nullableText(normalized.productionDate),
    arrivalDate: nullableText(normalized.arrivalDate),
    coaNo: nullableText(normalized.coaNo),
    invoiceNo: nullableText(normalized.invoiceNo),
    packingListNo: nullableText(normalized.packingListNo),
    customsDeclarationNo: nullableText(normalized.customsDeclarationNo),
    originalLabelPhotoPath: nullableText(normalized.originalLabelPhotoPath),
    packagePhotoPath: nullableText(normalized.packagePhotoPath),
    relabeledPhotoPath: nullableText(normalized.relabeledPhotoPath),
    internalQrCode: nullableText(normalized.internalQrCode),
    internalQrCodeId: nullableText(normalized.internalQrCodeId),
    manualNoSnapshot: nullableText(normalized.manualNoSnapshot),
    bondedFlag: normalized.bondedFlag,
    checkStatus: normalized.checkStatus,
    relabelStatus: normalized.relabelStatus,
    exceptionFlag: normalized.exceptionFlag,
    exceptionNote: nullableText(normalized.exceptionNote),
    isActive: normalized.isActive,
    remark: nullableText(normalized.remark),
  };
}

function csvValue(value) {
  const text = value === undefined || value === null ? "" : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function buildSupplierLabelRecordCsv(items = []) {
  const headers = [
    "留存记录编号",
    "供应商名称",
    "供应商品名",
    "供应商批号",
    "包装号",
    "原二维码 / 条码内容",
    "净重",
    "毛重",
    "重量单位",
    "包装类型",
    "进口批次",
    "料件",
    "原产国",
    "生产日期",
    "到货日期",
    "COA编号",
    "原标签照片路径",
    "外包装照片路径",
    "换标后照片路径",
    "运营工厂内部二维码",
    "核对状态",
    "换标状态",
    "是否异常",
    "异常说明",
    "备注",
  ];
  const rows = items.map((item) => [
    item.recordCode,
    item.supplierName,
    item.supplierMaterialName,
    item.supplierBatchNo,
    item.supplierPackageNo,
    item.supplierQrContent,
    item.netWeightLabel || formatWeightLabel(item.netWeight, item.weightUnit),
    item.grossWeightLabel || formatWeightLabel(item.grossWeight, item.weightUnit),
    item.weightUnit,
    item.packageType,
    item.importBatch?.importBatchNo || item.importBatchNo,
    item.material ? `${item.material.code} / ${item.material.name}` : item.materialName,
    item.originCountry,
    formatDateOnly(item.productionDate),
    formatDateOnly(item.arrivalDate),
    item.coaNo,
    item.originalLabelPhotoPath,
    item.packagePhotoPath,
    item.relabeledPhotoPath,
    item.internalQrCode,
    translateUI(item.checkStatus),
    translateUI(item.relabelStatus),
    translateUI(yesNo(item.exceptionFlag)),
    item.exceptionNote,
    item.remark,
  ]);

  return `\uFEFF${[headers.map(label => translateUI(label)), ...rows].map((row) => row.map(csvValue).join(",")).join("\n")}`;
}

export function buildSupplierLabelRecordCsvFilename() {
  return "supplier-label-records.csv";
}
