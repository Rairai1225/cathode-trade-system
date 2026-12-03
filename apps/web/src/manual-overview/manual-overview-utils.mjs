export const MANUAL_OVERVIEW_EMPTY_TEXT = "请选择一本进料加工手册后查看一页式监管视图。";

export const MANUAL_OVERVIEW_BOUNDARY_NOTE =
  "手册一页式监管视图为内部监管汇总页面，基于系统已有手册、资料、单耗、进口、库存、外发、生产、出口、业务异常提醒、卡点、任务和风险记录生成。该页面只用于内部复核、领导汇报、海关沟通准备和试用反馈。不代表海关正式认定，不自动生成正式资料，不自动提交海关，不自动修改业务数据，不自动冲正库存流水，也不代表财务、税务或绩效考核结论。";

export const MANUAL_OVERVIEW_SECTIONS = [
  { key: "manualBase", title: "手册基础信息", route: "manuals" },
  { key: "documentAttachment", title: "资料和附件状态", route: "manual-documents" },
  { key: "customsPackage", title: "海关资料包摘要", route: "customs-package" },
  { key: "consumption", title: "单耗状态", route: "consumptions" },
  { key: "balanceInventory", title: "数量与手册余额", route: "p1-manual-balances" },
  { key: "import", title: "进口情况", route: "p1-import-batches" },
  { key: "outsourcing", title: "外发加工情况", route: "p1-outsourcing-orders" },
  { key: "production", title: "生产投入产出情况", route: "p1-production-records" },
  { key: "export", title: "出货批次情况", route: "p1-export-batches" },
  { key: "alertsBottlenecks", title: "业务异常提醒和卡点", route: "p1-alerts" },
  { key: "tasksRisks", title: "任务和风险闭环", route: "tasks" },
];

const SECTION_STATUS_CLASSES = {
  ready: "status-badge success",
  warning: "status-badge warning",
  danger: "status-badge danger",
  empty: "status-badge",
};

const SECTION_STATUS_LABELS = {
  ready: "正常",
  warning: "需关注",
  danger: "高风险",
  empty: "暂无数据",
};

const LINK_CONFIGS = {
  manuals: { label: "进料加工手册", route: "manuals" },
  "manual-documents": { label: "手册资料清单", route: "manual-documents" },
  consumptions: { label: "单耗管理", route: "consumptions" },
  attachments: { label: "资料库 / 附件中心", route: "attachments" },
  "customs-package": { label: "海关资料包", route: "customs-package" },
  "p1-manual-balances": { label: "手册余额", route: "p1-manual-balances" },
  "p1-inventory-movements": { label: "库存流水", route: "p1-inventory-movements" },
  "p1-import-batches": { label: "进口批次", route: "p1-import-batches" },
  "p1-outsourcing-orders": { label: "外发加工", route: "p1-outsourcing-orders" },
  "p1-production-records": { label: "生产投入产出", route: "p1-production-records" },
  "p1-export-batches": { label: "出货批次", route: "p1-export-batches" },
  "p1-alerts": { label: "业务异常提醒", route: "p1-alerts" },
  bottlenecks: { label: "卡点管理", route: "bottlenecks" },
  tasks: { label: "任务管理", route: "tasks" },
  risks: { label: "风险事项", route: "risks" },
};

function toDate(value) {
  if (!value) return null;
  const parsed = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function daysUntil(value, now = new Date()) {
  const target = toDate(value);
  if (!target) return null;
  const today = toDate(now) || new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

export function getManualOverviewSections() {
  return MANUAL_OVERVIEW_SECTIONS.map((section) => ({ ...section }));
}

export function getManualStatusText(manual = {}, now = new Date()) {
  const diff = daysUntil(manual.validTo, now);
  if (diff === null) return "未维护有效期";
  if (diff < 0) return "手册已过期";
  if (diff <= 30) return "30 天内临期";
  return "有效期正常";
}

export function getVerificationDeadlineStatusText(manual = {}, now = new Date()) {
  const diff = daysUntil(manual.verificationDeadline, now);
  if (diff === null) return "未维护核销截止日期";
  if (diff < 0) return "核销截止已过";
  if (diff <= 30) return "核销截止临近";
  return "核销周期正常";
}

export function calculateDocumentCompletionRate(completed, total) {
  const done = summaryNumber(completed);
  const denominator = summaryNumber(total);
  if (done === null || !denominator) return null;
  return Math.round((done / denominator) * 100);
}

export function getOverviewSectionStatusClass(status) {
  return SECTION_STATUS_CLASSES[status] || "status-badge";
}

export function getOverviewSectionStatusLabel(status) {
  return SECTION_STATUS_LABELS[status] || status || "-";
}

export function getManualOverviewLinkConfig(route) {
  return LINK_CONFIGS[route] || { label: route || "查看来源", route };
}

export function formatOverviewValue(value, suffix = "") {
  if (value === undefined || value === null || value === "") return "-";
  return `${value}${suffix}`;
}

export function formatOverviewDate(value) {
  const parsed = toDate(value);
  return parsed ? parsed.toISOString().slice(0, 10) : "-";
}

function summaryNumber(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function buildManualOverviewSummaryCards(summary) {
  const stats = summary ?? {};
  function text(key, label) {
    return { key, label, value: String(stats[key] ?? "").trim() || "待补" };
  }
  function metric(key, label, suffix = "", tone = "", toneKey = key) {
    const number = summaryNumber(stats[key]);
    const value = number === null ? "待补" : suffix ? number + suffix : number;
    return { key, label, value, tone: number !== null && summaryNumber(stats[toneKey]) > 0 ? tone : "" };
  }
  return [
    text("manualStatus", "手册状态"),
    text("validityStatus", "有效期状态"),
    text("verificationStatus", "核销截止状态"),
    metric("documentCompletionRate", "资料完成率", "%"),
    metric("customsPackageCompletenessPercent", "海关资料包完整度", "%"),
    metric("negativeBalanceCount", "余额异常", "", "danger"),
    metric("alertTotalCount", "业务异常提醒", "", "danger", "highAlertCount"),
    metric("bottleneckTotalCount", "卡点总数", "", "warning"),
    metric("overdueBottleneckCount", "逾期卡点", "", "danger"),
    metric("openTaskCount", "未完成任务"),
    metric("openRiskCount", "未关闭风险", "", "warning"),
  ];
}
