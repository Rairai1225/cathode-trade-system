export const ALERT_LEVEL_ORDER = {
  高: 1,
  中: 2,
  低: 3,
};

export const ALERT_BOUNDARY_NOTICE =
  "发现提醒后，先核对原始单据、手册备案资料和库存记录。提醒本身不会改动库存，也不能代替海关认定。";

export const ALERT_EMPTY_TEXT =
  "当前条件下没有业务异常提醒。";

export const ALERT_PAGE_LIMITATION =
  "不做 AI 判断，不做财税自动测算，不做海关正式申报，不自动冲正库存流水，不自动生成正式风险事项。";

export const ALERT_SOURCE_MODULE_LABELS = {
  manual_balance_items: "手册余额",
  inventory_movements: "库存流水",
  outsourcing_orders: "外发加工",
  production_records: "生产投入产出",
  export_batches: "出口批次",
  export_batch_items: "出口明细",
  processing_manuals: "进料加工手册",
  manual_document_checklists: "手册资料清单",
  attachments: "附件中心",
};

export const ALERT_TYPE_LABELS = {
  手册余额为负: "手册余额为负",
  "出口超备案/超余额": "出口数量可能超过备案量或余额",
  数量倒挂: "累计扣减量超过增加量",
  计量依据待核: "数量或计量单位待核对",
  外发未返还: "外发未返还",
  生产投入产出差异: "生产投入产出差异",
  "出口单证/报关待补": "出口单证/报关待补",
  手册临期: "手册临期",
  "资料/附件缺失": "资料/附件缺失",
};

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

export function getAlertLevelLabel(level) {
  if (level === "高") return "高风险";
  if (level === "中") return "中风险";
  if (level === "低") return "低风险";
  return cleanText(level) || "-";
}

export function getAlertLevelClass(level) {
  if (level === "高") return "status-badge danger";
  if (level === "中") return "status-badge warning";
  return "status-badge";
}

export function getAlertTypeLabel(type) {
  return ALERT_TYPE_LABELS[type] || cleanText(type) || "-";
}

export function getSourceModuleLabel(sourceModule) {
  return ALERT_SOURCE_MODULE_LABELS[sourceModule] || cleanText(sourceModule) || "-";
}

export function formatQuantityInfo(value) {
  return cleanText(value) || "暂无数量信息";
}

export function formatAlertDateTime(value) {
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

export function createDefaultAlertFilters() {
  return {
    keyword: "",
    manualId: "",
    alertType: "",
    alertLevel: "",
    sourceModule: "",
    relatedItemKind: "",
    dateFrom: "",
    dateTo: "",
  };
}

export function buildAlertSummaryCards(summary = {}) {
  const safeSummary = summary ?? {};

  return [
    { key: "totalAlertCount", label: "总预警数", value: safeSummary.totalAlertCount ?? null, tone: "warning" },
    { key: "highAlertCount", label: "高风险", value: safeSummary.highAlertCount ?? null, tone: "danger" },
    { key: "mediumAlertCount", label: "中风险", value: safeSummary.mediumAlertCount ?? null, tone: "warning" },
    { key: "lowAlertCount", label: "低风险", value: safeSummary.lowAlertCount ?? null },
    { key: "negativeBalanceCount", label: "手册余额为负", value: safeSummary.negativeBalanceCount ?? null, tone: "danger" },
    { key: "overExportCount", label: "出口超量", value: safeSummary.overExportCount ?? null, tone: "danger" },
    { key: "overConsumptionCount", label: "累计扣减量超过增加量", value: safeSummary.overConsumptionCount ?? null, tone: "danger" },
    { key: "quantityReviewCount", label: "数量或计量单位待核对", value: safeSummary.quantityReviewCount ?? null, tone: "warning" },
    { key: "outsourcingPendingReturnCount", label: "外发未返还", value: safeSummary.outsourcingPendingReturnCount ?? null, tone: "warning" },
    { key: "productionDifferenceCount", label: "生产差异", value: safeSummary.productionDifferenceCount ?? null, tone: "warning" },
    { key: "documentPendingCount", label: "报关/单证待补", value: safeSummary.documentPendingCount ?? null, tone: "warning" },
    { key: "timeRiskCount", label: "手册临期", value: safeSummary.timeRiskCount ?? null, tone: "warning" },
    { key: "documentMissingCount", label: "资料/附件缺失", value: safeSummary.documentMissingCount ?? null, tone: "warning" },
  ];
}

export function isHighRiskAlert(alert) {
  return alert?.alertLevel === "高";
}

export function sortAlertsByRisk(alerts = []) {
  return [...alerts].sort((left, right) => {
    const levelDiff = (ALERT_LEVEL_ORDER[left.alertLevel] || 99) - (ALERT_LEVEL_ORDER[right.alertLevel] || 99);
    if (levelDiff !== 0) return levelDiff;
    return new Date(right.detectedAt || 0).getTime() - new Date(left.detectedAt || 0).getTime();
  });
}

export function getAlertDetailRows(alert) {
  if (!alert) return [];
  return [
    { label: "预警类型", value: getAlertTypeLabel(alert.alertType) },
    { label: "预警等级", value: getAlertLevelLabel(alert.alertLevel) },
    { label: "所属手册", value: alert.manualNo || "-" },
    { label: "关联对象", value: alert.relatedItemName || "-" },
    { label: "来源模块", value: getSourceModuleLabel(alert.sourceModule) },
    { label: "来源编号", value: alert.sourceNo || "-" },
    { label: "数量信息", value: formatQuantityInfo(alert.quantityInfo) },
    { label: "发现时间", value: formatAlertDateTime(alert.detectedAt) },
  ];
}
