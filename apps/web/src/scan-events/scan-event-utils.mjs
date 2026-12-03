import { translateUI } from "../i18n/locale.mjs";
export const SCAN_EVENT_ACTION_OPTIONS = [
  { value: "query", label: "查询" },
  { value: "inbound", label: "入库" },
  { value: "outsource_issue", label: "外发出库" },
  { value: "outsource_return", label: "返还入库" },
  { value: "production_issue", label: "生产领用 / 投料" },
  { value: "production_output", label: "成品入库" },
  { value: "export_outbound", label: "出口出库" },
  { value: "freeze", label: "冻结" },
  { value: "unfreeze", label: "解冻" },
  { value: "void", label: "作废" },
];

export const SCAN_EVENT_RESULT_OPTIONS = [
  { value: "success", label: "成功" },
  { value: "failed", label: "失败" },
  { value: "warning", label: "警告" },
  { value: "pending_confirmation", label: "待确认" },
];

export const SCAN_EVENT_CONFIRMATION_OPTIONS = ["待确认", "已确认", "已驳回", "无需确认"];

export const SCAN_EVENT_SOURCE_OPTIONS = [
  { value: "web", label: "网页端" },
  { value: "pda", label: "PDA" },
  { value: "api_test", label: "接口测试" },
  { value: "manual", label: "人工记录" },
];

export const SCAN_EVENT_BOUNDARY_TIPS = [
  "扫码流水是事实记录层，不是库存流水",
  "不做 PDA 原生 APP",
  "不生成库存流水",
  "不改变库存",
  "不改变二维码状态",
  "不执行业务动作",
  "不自动创建风险事项",
];

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function csvEscape(value) {
  const text = value === undefined || value === null || value === "" ? "" : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function yesNo(value) {
  return value ? "是" : "否";
}

function displayLinkedItem(item) {
  if (!item) return "";
  return [item.code, item.name].filter(Boolean).join(" / ");
}

function displayBoolean(value) {
  if (value === undefined || value === null || value === "") return "";
  return yesNo(Boolean(value));
}

export function getScanEventResultLabel(status) {
  return SCAN_EVENT_RESULT_OPTIONS.find((item) => item.value === status)?.label || status || "-";
}

export function getScanEventResultBadgeClass(status) {
  if (status === "success") return "status-badge success";
  if (status === "warning" || status === "pending_confirmation") return "status-badge warning";
  if (status === "failed") return "status-badge danger";
  return "status-badge";
}

export function getScanEventActionLabel(actionCode, fallbackName = "") {
  return SCAN_EVENT_ACTION_OPTIONS.find((item) => item.value === actionCode)?.label || fallbackName || actionCode || "-";
}

export function getScanEventSourceLabel(sourceModule) {
  return SCAN_EVENT_SOURCE_OPTIONS.find((item) => item.value === sourceModule)?.label || sourceModule || "-";
}

export function buildScanEventFilterPayload(filters = {}) {
  return {
    keyword: cleanText(filters.keyword),
    qrCode: cleanText(filters.qrCode).toUpperCase(),
    objectTypeCode: cleanText(filters.objectTypeCode).toUpperCase(),
    actionCode: cleanText(filters.actionCode),
    resultStatus: cleanText(filters.resultStatus),
    confirmationStatus: cleanText(filters.confirmationStatus),
    ruleMatched: cleanText(filters.ruleMatched),
    isInventoryImpact: cleanText(filters.isInventoryImpact),
    sourceModule: cleanText(filters.sourceModule),
    location: cleanText(filters.location),
    deviceCode: cleanText(filters.deviceCode),
    scannedAtFrom: cleanText(filters.scannedAtFrom),
    scannedAtTo: cleanText(filters.scannedAtTo),
  };
}

export function buildScanEventCsv(items = []) {
  const columns = [
    "扫码流水号",
    "二维码编号",
    "对象类型编码",
    "对象类型名称",
    "对象分类",
    "动作编码",
    "动作名称",
    "扫码前状态",
    "理论目标状态",
    "规则匹配",
    "扫码结果",
    "是否理论影响库存",
    "确认状态",
    "来源",
    "业务节点",
    "地点",
    "设备",
    "操作人",
    "进口批次",
    "料件",
    "成品/中间品",
    "手册",
    "扫码时间",
    "结果说明",
    "备注",
  ];
  const rows = items.map((item) => [
    item.eventCode,
    item.qrCode,
    item.objectTypeCode,
    item.objectTypeName,
    translateUI(item.objectCategory),
    item.actionCode,
    translateUI(getScanEventActionLabel(item.actionCode, item.actionName)),
    translateUI(item.beforeStatus),
    translateUI(item.afterStatus),
    translateUI(displayBoolean(item.ruleMatched)),
    translateUI(getScanEventResultLabel(item.resultStatus)),
    translateUI(displayBoolean(item.isInventoryImpact)),
    translateUI(item.confirmationStatus),
    translateUI(getScanEventSourceLabel(item.sourceModule)),
    item.businessNode,
    item.location,
    [item.deviceCode, item.deviceName].filter(Boolean).join(" / "),
    item.operator?.name || item.operatorNameSnapshot,
    item.importBatch?.importBatchNo || "",
    displayLinkedItem(item.material),
    displayLinkedItem(item.productItem),
    item.manual?.manualNo || "",
    item.scannedAt,
    item.resultMessage,
    item.remark,
  ]);

  return `\uFEFF${[columns.map(label => translateUI(label)), ...rows].map((row) => row.map(csvEscape).join(",")).join("\n")}`;
}

export function buildScanEventCsvFilename() {
  return "scan-events.csv";
}
