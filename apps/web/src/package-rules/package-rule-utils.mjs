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

export const PACKAGE_RULE_PACKAGE_TYPES = ["吨袋", "托盘", "吨袋+托盘", "纸箱", "桶装", "其他"];
export const PACKAGE_RULE_PACKAGE_UNITS = ["托", "袋", "箱", "桶"];
export const PACKAGE_RULE_WEIGHT_UNITS = ["kg", "吨"];
export const PACKAGE_RULE_QUANTITY_UNITS = ["kg", "吨", "托", "袋", "箱", "桶"];

export const PACKAGE_RULE_BOUNDARY_TIPS = [
  "本页不生成二维码",
  "本页不打印标签",
  "本页不执行扫码",
  "本页不改变库存",
  "本页不生成库存流水",
  "后续二维码生成时会读取这里的包装类型和默认重量",
  "默认重量只是建议值，正式数量仍应以实际称重或单据为准",
];

export const PACKAGE_RULE_USAGE_EXAMPLES = [
  { title: "原料到货", text: "硫酸镍、氢氧化锂等原料通常按吨袋+托盘维护默认包装。" },
  { title: "外发返还", text: "委外工厂返还的前驱体可按托盘维护规则，后续一托一码时带出。" },
  { title: "成品出口", text: "NCM-D01、NCM-D02 等成品可按托盘维护默认包装，后续标签打印再引用。" },
];

export function yesNo(value) {
  return value ? "是" : "否";
}

export function activeLabel(value) {
  return value ? "启用" : "停用";
}

export function formatWeightLabel(value, unit = "kg") {
  if (value === undefined || value === null || value === "") return "待确认";
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return "待确认";
  return `${numberValue} ${unit || ""}`.trim();
}

export function createEmptyPackageRuleForm() {
  return {
    ruleCode: "",
    objectTypeCode: "",
    objectTypeName: "",
    materialId: "",
    productItemId: "",
    itemNameSnapshot: "",
    packageType: "",
    packageUnit: "",
    defaultGrossWeight: "",
    defaultNetWeight: "",
    weightUnit: "kg",
    quantityPerPackage: "",
    quantityUnit: "kg",
    isDefault: true,
    isBondedRelated: true,
    allowWeightOverride: true,
    isActive: true,
    sortOrder: "0",
    remark: "",
  };
}

export function packageRuleToForm(item) {
  return {
    ruleCode: item?.ruleCode || "",
    objectTypeCode: item?.objectTypeCode || "",
    objectTypeName: item?.objectTypeName || "",
    materialId: item?.materialId || "",
    productItemId: item?.productItemId || "",
    itemNameSnapshot: item?.itemNameSnapshot || "",
    packageType: item?.packageType || "",
    packageUnit: item?.packageUnit || "",
    defaultGrossWeight:
      item?.defaultGrossWeight === undefined || item?.defaultGrossWeight === null ? "" : String(item.defaultGrossWeight),
    defaultNetWeight:
      item?.defaultNetWeight === undefined || item?.defaultNetWeight === null ? "" : String(item.defaultNetWeight),
    weightUnit: item?.weightUnit || "kg",
    quantityPerPackage:
      item?.quantityPerPackage === undefined || item?.quantityPerPackage === null ? "" : String(item.quantityPerPackage),
    quantityUnit: item?.quantityUnit || "kg",
    isDefault: item?.isDefault !== false,
    isBondedRelated: item?.isBondedRelated !== false,
    allowWeightOverride: item?.allowWeightOverride !== false,
    isActive: item?.isActive !== false,
    sortOrder: item?.sortOrder === undefined || item?.sortOrder === null ? "0" : String(item.sortOrder),
    remark: item?.remark || "",
  };
}

export function normalizePackageRuleForm(form) {
  return {
    ruleCode: cleanText(form.ruleCode).toUpperCase(),
    objectTypeCode: cleanText(form.objectTypeCode).toUpperCase(),
    objectTypeName: cleanText(form.objectTypeName),
    materialId: cleanText(form.materialId),
    productItemId: cleanText(form.productItemId),
    itemNameSnapshot: cleanText(form.itemNameSnapshot),
    packageType: cleanText(form.packageType),
    packageUnit: cleanText(form.packageUnit),
    defaultGrossWeight: cleanText(form.defaultGrossWeight),
    defaultNetWeight: cleanText(form.defaultNetWeight),
    weightUnit: cleanText(form.weightUnit) || "kg",
    quantityPerPackage: cleanText(form.quantityPerPackage),
    quantityUnit: cleanText(form.quantityUnit) || "kg",
    isDefault: Boolean(form.isDefault),
    isBondedRelated: Boolean(form.isBondedRelated),
    allowWeightOverride: Boolean(form.allowWeightOverride),
    isActive: Boolean(form.isActive),
    sortOrder: cleanText(form.sortOrder) || "0",
    remark: cleanText(form.remark),
  };
}

export function validatePackageRuleForm(form) {
  const normalized = normalizePackageRuleForm(form);
  const errors = [];

  if (!normalized.ruleCode) errors.push("请填写规则编号");
  if (normalized.ruleCode && !/^[A-Z0-9-]{3,32}$/.test(normalized.ruleCode)) {
    errors.push("规则编号只能使用 3-32 位大写英文、数字或横线");
  }
  if (!normalized.objectTypeCode) errors.push("请选择对象类型编码");
  if (normalized.materialId && normalized.productItemId) errors.push("不能同时关联料件和成品/中间品");
  if (!normalized.materialId && !normalized.productItemId && !normalized.itemNameSnapshot) {
    errors.push("请填写物料名称快照");
  }
  if (!normalized.packageType) errors.push("请填写包装类型");
  if (!normalized.packageUnit) errors.push("请填写包装单位");
  if (!isNonNegativeNumber(normalized.defaultGrossWeight)) errors.push("默认毛重必须是大于等于 0 的数字");
  if (!isNonNegativeNumber(normalized.defaultNetWeight)) errors.push("默认净重必须是大于等于 0 的数字");
  if (!isNonNegativeNumber(normalized.quantityPerPackage)) errors.push("每包装默认数量必须是大于等于 0 的数字");
  if (normalized.sortOrder && !Number.isInteger(Number(normalized.sortOrder))) errors.push("排序必须是整数");

  return errors;
}

export function mapPackageRuleFormToPayload(form) {
  const normalized = normalizePackageRuleForm(form);
  return {
    ruleCode: normalized.ruleCode,
    objectTypeCode: normalized.objectTypeCode,
    objectTypeName: normalized.objectTypeName,
    materialId: nullableText(normalized.materialId),
    productItemId: nullableText(normalized.productItemId),
    itemNameSnapshot: normalized.itemNameSnapshot,
    packageType: normalized.packageType,
    packageUnit: normalized.packageUnit,
    defaultGrossWeight: nullableNumber(normalized.defaultGrossWeight),
    defaultNetWeight: nullableNumber(normalized.defaultNetWeight),
    weightUnit: normalized.weightUnit,
    quantityPerPackage: nullableNumber(normalized.quantityPerPackage),
    quantityUnit: normalized.quantityUnit,
    isDefault: normalized.isDefault,
    isBondedRelated: normalized.isBondedRelated,
    allowWeightOverride: normalized.allowWeightOverride,
    isActive: normalized.isActive,
    sortOrder: normalized.sortOrder ? Number(normalized.sortOrder) : 0,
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

export function buildPackageRuleCsv(items = []) {
  const headers = [
    "规则编号",
    "对象类型编码",
    "对象类型名称",
    "关联物料 / 成品",
    "包装类型",
    "包装单位",
    "默认净重",
    "默认毛重",
    "重量单位",
    "是否默认",
    "是否允许修改重量",
    "是否保税相关",
    "是否启用",
    "备注",
  ];
  const rows = items.map((item) => [
    item.ruleCode,
    item.objectTypeCode,
    item.objectTypeName,
    item.itemSummary || item.itemNameSnapshot,
    item.packageType,
    item.packageUnit,
    formatWeightLabel(item.defaultNetWeight, item.weightUnit),
    formatWeightLabel(item.defaultGrossWeight, item.weightUnit),
    item.weightUnit,
    translateUI(yesNo(item.isDefault)),
    translateUI(yesNo(item.allowWeightOverride)),
    translateUI(yesNo(item.isBondedRelated)),
    translateUI(activeLabel(item.isActive)),
    item.remark,
  ]);

  return `\uFEFF${[headers.map(label => translateUI(label)), ...rows].map((row) => row.map(csvValue).join(",")).join("\n")}`;
}

export function buildPackageRuleCsvFilename() {
  return "package-rules.csv";
}
