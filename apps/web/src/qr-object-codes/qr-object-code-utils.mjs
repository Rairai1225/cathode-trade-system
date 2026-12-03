import { translateUI } from "../i18n/locale.mjs";
function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

export const QR_OBJECT_CODE_CATEGORIES = ["物料对象", "单据对象", "业务对象", "包装对象"];

export const QR_OBJECT_CODE_BOUNDARY_TIPS = [
  "本页不生成二维码",
  "本页不打印标签",
  "本页不执行扫码",
  "本页不改变库存",
  "本页不生成台账",
  "后续二维码生成、标签打印、PDA 扫码会调用这里的编码",
];

export const QR_OBJECT_CODE_USAGE_EXAMPLES = [
  { code: "YL", text: "贴在原料托盘或吨袋上" },
  { code: "QQT", text: "贴在委外工厂返还的前驱体托盘上" },
  { code: "CP", text: "贴在运营工厂成品托盘上" },
  { code: "WFD", text: "贴在外发加工单或作为外发业务容器码" },
  { code: "CKD", text: "贴在出口批次或装柜出库资料上" },
  { code: "TP", text: "用于一托一码、一吨袋一码" },
];

export function yesNo(value) {
  return value ? "是" : "否";
}

export function activeLabel(value) {
  return value ? "启用" : "停用";
}

export function createEmptyQrObjectCodeForm() {
  return {
    code: "",
    name: "",
    category: "",
    description: "",
    examples: "",
    sortOrder: "0",
    isActive: true,
  };
}

export function qrObjectCodeToForm(item) {
  return {
    code: item?.code || "",
    name: item?.name || "",
    category: item?.category || "",
    description: item?.description || "",
    examples: item?.examples || "",
    sortOrder: item?.sortOrder === undefined || item?.sortOrder === null ? "0" : String(item.sortOrder),
    isActive: item?.isActive !== false,
  };
}

export function normalizeQrObjectCodeForm(form) {
  return {
    code: cleanText(form.code).toUpperCase(),
    name: cleanText(form.name),
    category: cleanText(form.category),
    description: cleanText(form.description),
    examples: cleanText(form.examples),
    sortOrder: cleanText(form.sortOrder) || "0",
    isActive: Boolean(form.isActive),
  };
}

export function validateQrObjectCodeForm(form) {
  const normalized = normalizeQrObjectCodeForm(form);
  const errors = [];

  if (!normalized.code) errors.push("请填写编码");
  if (normalized.code && !/^[A-Z0-9]{2,12}$/.test(normalized.code)) {
    errors.push("编码只能使用 2-12 位大写英文或数字");
  }
  if (!normalized.name) errors.push("请填写中文名称");
  if (!normalized.category) errors.push("请选择分类");
  if (!normalized.description) errors.push("请填写大白话说明");
  if (normalized.sortOrder && !Number.isInteger(Number(normalized.sortOrder))) {
    errors.push("排序必须是整数");
  }

  return errors;
}

export function mapQrObjectCodeFormToPayload(form) {
  const normalized = normalizeQrObjectCodeForm(form);
  return {
    code: normalized.code,
    name: normalized.name,
    category: normalized.category,
    description: normalized.description,
    examples: normalized.examples || null,
    sortOrder: normalized.sortOrder ? Number(normalized.sortOrder) : 0,
    isActive: normalized.isActive,
  };
}

function csvValue(value) {
  const text = value === undefined || value === null ? "" : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function buildQrObjectCodeCsv(items = []) {
  const headers = ["编码", "中文名称", "分类", "说明", "示例", "是否启用", "排序"];
  const rows = items.map((item) => [
    item.code,
    item.name,
    translateUI(item.category),
    item.description,
    item.examples,
    translateUI(activeLabel(item.isActive)),
    item.sortOrder,
  ]);

  return `\uFEFF${[headers.map(label => translateUI(label)), ...rows].map((row) => row.map(csvValue).join(",")).join("\n")}`;
}

export function buildQrObjectCodeCsvFilename() {
  return "qr-object-codes.csv";
}
