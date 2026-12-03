import { translateUI } from "../i18n/locale.mjs";
function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

export const OBJECT_STATE_RULE_ACTIONS = [
  { code: "inbound", name: "入库" },
  { code: "inbound_confirm", name: "入库确认" },
  { code: "outbound", name: "出库" },
  { code: "outsource_issue", name: "外发出库" },
  { code: "outsource_return", name: "返还入库" },
  { code: "production_issue", name: "生产领用" },
  { code: "production_output", name: "成品入库" },
  { code: "export_outbound", name: "出口出库" },
  { code: "freeze", name: "冻结" },
  { code: "unfreeze", name: "解冻" },
  { code: "void", name: "作废" },
  { code: "abnormal_close", name: "异常关闭" },
  { code: "query", name: "查询" },
];

export const OBJECT_STATE_RULE_STATUSES = [
  "已生成",
  "待入库",
  "已入库",
  "已外发",
  "已返还",
  "已投料",
  "已成品入库",
  "已出口",
  "冻结",
  "不合格",
  "已作废",
  "异常关闭",
  "任意状态",
  "状态不变",
];

export const OBJECT_STATE_RULE_BOUNDARY_TIPS = [
  "本页不执行扫码",
  "本页不生成二维码",
  "本页不打印标签",
  "本页不改变库存",
  "本页不生成库存流水",
  "本页不自动生成风险",
  "后续 PDA 扫码和扫码流水会读取这里的状态规则",
  "规则启用后只是系统判断依据，正式业务仍需结合实际单据复核",
];

export const OBJECT_STATE_RULE_USAGE_EXAMPLES = [
  { title: "防重复入库", text: "原料码已入库后，后续扫码模块应阻止再次入库。" },
  { title: "冻结保护", text: "冻结、不合格或作废对象不能直接进入正常生产或出口。" },
  { title: "只读查询", text: "查询动作只读取当前状态，不改变库存、不生成流水。" },
];

export function yesNo(value) {
  return value ? "是" : "否";
}

export function activeLabel(value) {
  return value ? "启用" : "停用";
}

export function createEmptyObjectStateRuleForm() {
  return {
    ruleCode: "",
    objectTypeCode: "",
    objectTypeName: "",
    objectCategory: "",
    actionCode: "",
    actionName: "",
    fromStatus: "",
    toStatus: "",
    isInventoryImpact: false,
    isPdaEnabled: true,
    isReadOnly: false,
    requiresConfirmation: true,
    requiresRemark: false,
    isActive: true,
    sortOrder: "0",
    description: "",
    riskNote: "",
  };
}

export function objectStateRuleToForm(item) {
  return {
    ruleCode: item?.ruleCode || "",
    objectTypeCode: item?.objectTypeCode || "",
    objectTypeName: item?.objectTypeName || "",
    objectCategory: item?.objectCategory || "",
    actionCode: item?.actionCode || "",
    actionName: item?.actionName || "",
    fromStatus: item?.fromStatus || "",
    toStatus: item?.toStatus || "",
    isInventoryImpact: Boolean(item?.isInventoryImpact),
    isPdaEnabled: item?.isPdaEnabled !== false,
    isReadOnly: Boolean(item?.isReadOnly),
    requiresConfirmation: item?.requiresConfirmation !== false,
    requiresRemark: Boolean(item?.requiresRemark),
    isActive: item?.isActive !== false,
    sortOrder: item?.sortOrder === undefined || item?.sortOrder === null ? "0" : String(item.sortOrder),
    description: item?.description || "",
    riskNote: item?.riskNote || "",
  };
}

export function normalizeObjectStateRuleForm(form) {
  return {
    ruleCode: cleanText(form.ruleCode).toUpperCase(),
    objectTypeCode: cleanText(form.objectTypeCode).toUpperCase(),
    objectTypeName: cleanText(form.objectTypeName),
    objectCategory: cleanText(form.objectCategory),
    actionCode: cleanText(form.actionCode).toLowerCase(),
    actionName: cleanText(form.actionName),
    fromStatus: cleanText(form.fromStatus),
    toStatus: cleanText(form.toStatus),
    isInventoryImpact: Boolean(form.isInventoryImpact),
    isPdaEnabled: Boolean(form.isPdaEnabled),
    isReadOnly: Boolean(form.isReadOnly),
    requiresConfirmation: Boolean(form.requiresConfirmation),
    requiresRemark: Boolean(form.requiresRemark),
    isActive: Boolean(form.isActive),
    sortOrder: cleanText(form.sortOrder) || "0",
    description: cleanText(form.description),
    riskNote: cleanText(form.riskNote),
  };
}

export function validateObjectStateRuleForm(form) {
  const normalized = normalizeObjectStateRuleForm(form);
  const errors = [];

  if (!normalized.ruleCode) errors.push("请填写规则编号");
  if (normalized.ruleCode && !/^[A-Z0-9-]{3,40}$/.test(normalized.ruleCode)) {
    errors.push("规则编号只能使用 3-40 位大写英文、数字或横线");
  }
  if (!normalized.objectTypeCode) errors.push("请选择对象类型编码");
  if (!normalized.actionCode) errors.push("请填写动作编码");
  if (normalized.actionCode && !/^[a-z][a-z0-9_]{1,31}$/.test(normalized.actionCode)) {
    errors.push("动作编码只能使用小写英文、数字或下划线，且必须以小写英文开头");
  }
  if (!normalized.actionName) errors.push("请填写动作名称");
  if (!normalized.fromStatus) errors.push("请填写前置状态");
  if (!normalized.toStatus) errors.push("请填写目标状态");
  if (normalized.sortOrder && !Number.isInteger(Number(normalized.sortOrder))) errors.push("排序必须是整数");
  if (!normalized.description) errors.push("请填写大白话说明");

  return errors;
}

export function mapObjectStateRuleFormToPayload(form) {
  const normalized = normalizeObjectStateRuleForm(form);
  return {
    ruleCode: normalized.ruleCode,
    objectTypeCode: normalized.objectTypeCode,
    objectTypeName: normalized.objectTypeName,
    objectCategory: normalized.objectCategory,
    actionCode: normalized.actionCode,
    actionName: normalized.actionName,
    fromStatus: normalized.fromStatus,
    toStatus: normalized.toStatus,
    isInventoryImpact: normalized.isInventoryImpact,
    isPdaEnabled: normalized.isPdaEnabled,
    isReadOnly: normalized.isReadOnly,
    requiresConfirmation: normalized.requiresConfirmation,
    requiresRemark: normalized.requiresRemark,
    isActive: normalized.isActive,
    sortOrder: normalized.sortOrder ? Number(normalized.sortOrder) : 0,
    description: normalized.description,
    riskNote: nullableText(normalized.riskNote),
  };
}

export function transitionLabel(item) {
  if (!item) return "-";
  return `${item.fromStatus || "-"} → ${item.toStatus || "-"}`;
}

function csvValue(value) {
  const text = value === undefined || value === null ? "" : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function buildObjectStateRuleCsv(items = []) {
  const headers = [
    "规则编号",
    "对象类型编码",
    "对象类型名称",
    "对象分类",
    "动作编码",
    "动作名称",
    "前置状态",
    "目标状态",
    "是否影响库存",
    "是否 PDA 可用",
    "是否只读",
    "是否需要确认",
    "是否需要备注",
    "是否启用",
    "说明",
    "风险提示",
  ];
  const rows = items.map((item) => [
    item.ruleCode,
    item.objectTypeCode,
    item.objectTypeName,
    translateUI(item.objectCategory),
    item.actionCode,
    item.actionName,
    translateUI(item.fromStatus),
    translateUI(item.toStatus),
    translateUI(yesNo(item.isInventoryImpact)),
    translateUI(yesNo(item.isPdaEnabled)),
    translateUI(yesNo(item.isReadOnly)),
    translateUI(yesNo(item.requiresConfirmation)),
    translateUI(yesNo(item.requiresRemark)),
    translateUI(activeLabel(item.isActive)),
    item.description,
    item.riskNote,
  ]);

  return `\uFEFF${[headers.map(label => translateUI(label)), ...rows].map((row) => row.map(csvValue).join(",")).join("\n")}`;
}

export function buildObjectStateRuleCsvFilename() {
  return "object-state-rules.csv";
}
