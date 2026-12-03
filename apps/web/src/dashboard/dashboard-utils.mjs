export function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toISOString().slice(0, 10);
}

export function formatDaysUntilExpiry(days) {
  if (days === null || days === undefined || Number.isNaN(Number(days))) return "-";
  const numericDays = Number(days);
  if (numericDays < 0) return `已逾期 ${Math.abs(numericDays)} 天`;
  if (numericDays === 0) return "今天到期";
  return `${numericDays} 天后到期`;
}

export function buildSummaryCards(summary = {}) {
  return [
    { label: "客户数量", value: summary.customerCount || 0 },
    { label: "项目数量", value: summary.projectCount || 0 },
    { label: "手册数量", value: summary.manualCount || 0 },
    { label: "资料清单", value: summary.documentCount || 0 },
    { label: "单耗记录", value: summary.consumptionCount || 0 },
    { label: "待办任务", value: summary.pendingTaskCount || 0 },
    { label: "逾期任务", value: summary.overdueTaskCount || 0 },
    { label: "高风险事项", value: summary.highRiskCount || 0 },
    { label: "待补正资料", value: summary.correctionDocumentCount || 0 },
    { label: "待确认单耗", value: summary.pendingConsumptionCount || 0 },
  ];
}

export const P1_DASHBOARD_BOUNDARY_TEXT =
  "P1 保税闭环提醒当前以进口批次、库存流水和手册余额为主；本周总结和领导驾驶舱已提供规则型内部汇总，不代表正式海关报核、财务或税务结论。";

export const SYSTEM_OPERATION_PATH_BOUNDARY_TEXT =
  "外发加工页面已开放；本周总结和领导驾驶舱入口已在首页提供，第一版均为规则型汇总。生产投入产出、流程导航等入口后续单独归档。";

export function getSystemOperationPathSteps() {
  return [
    {
      title: "先维护基础档案",
      description: "客户、项目、料件、成品/中间品、加工路径。",
    },
    {
      title: "再维护手册备案",
      description: "进料加工手册、资料清单、单耗、附件。",
    },
    {
      title: "然后处理保税进口",
      description: "进口批次确认报关和入库，系统生成库存流水并重算手册余额。",
    },
    {
      title: "当前可查看保税闭环结果",
      description: "手册余额、库存流水和首页 Dashboard 提醒。",
    },
    {
      title: "再处理外发加工",
      description: "记录交付委外加工方、返还前驱体/中间品，并通过确认动作生成库存流水。",
    },
    {
      title: "后续将扩展",
      description: "生产投入产出、流程导航等入口后续单独归档；出口批次和倒挂预警已按独立模块归档。",
    },
    {
      title: "异常事项统一闭环",
      description: "各模块发现的问题通过任务管理和风险事项跟进。",
    },
  ];
}

export function formatP1Quantity(value, unit = "") {
  if (value === null || value === undefined || value === "") return "-";
  const number = Number(value);
  if (!Number.isFinite(number)) return "-";
  return `${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 6 }).format(number)}${unit ? ` ${unit}` : ""}`;
}

export function buildP1SummaryCards(summary = {}) {
  return [
    { label: "手册余额项", value: summary.manualBalanceTotal || 0 },
    { label: "余额异常", value: summary.manualBalanceAbnormalCount || 0, tone: "warning" },
    { label: "进口批次", value: summary.importBatchTotal || 0 },
    { label: "待入库", value: summary.importPendingInboundCount || 0, tone: "warning" },
    { label: "部分入库", value: summary.importPartialInboundCount || 0, tone: "warning" },
    { label: "库存流水", value: summary.inventoryMovementTotal || 0 },
    { label: "调整流水", value: summary.inventoryAdjustmentCount || 0, tone: "warning" },
    { label: "近 7 天流水", value: summary.recentInventoryMovementCount || 0 },
  ];
}

export const WEEKLY_SUMMARY_BOUNDARY_NOTE =
  "本周总结为系统基于现有任务、风险、手册、进口、外发、生产、出口和倒挂预警生成的规则型汇总，不接 AI，不自动发送，不代表正式报告，也不自动修改业务数据。";

const ROLE_VIEW_LABELS = {
  management: "管理视角",
  business: "业务视角",
  customs: "关务视角",
  warehouse: "仓库视角",
  production: "生产/工艺视角",
  default: "综合视角",
};

const WEEKLY_SUMMARY_EMPTY_TEXTS = {
  progressSummary: "暂无本周进展",
  keyActions: "暂无关键动作",
  pendingItems: "暂无待处理事项",
  riskSummary: "暂无风险摘要",
  nextActions: "暂无下一步建议",
};

export function formatMetricValue(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return "0";
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 6 }).format(number);
}

export function formatWeeklySummaryPeriod(period) {
  if (!period?.startDate || !period?.endDate) return "-";
  return `${period.startDate} 至 ${period.endDate}`;
}

export function getRoleViewLabel(roleView) {
  return ROLE_VIEW_LABELS[roleView] || ROLE_VIEW_LABELS.default;
}

export function getWeeklySummaryBoundaryNote() {
  return WEEKLY_SUMMARY_BOUNDARY_NOTE;
}

export function getWeeklySummaryEmptyText(sectionKey) {
  return WEEKLY_SUMMARY_EMPTY_TEXTS[sectionKey] || "暂无数据";
}

export function buildWeeklySummaryMetricCards(metrics = {}) {
  return [
    { key: "importInboundConfirmedCount", label: "进口入库", value: metrics.importInboundConfirmedCount ?? 0 },
    { key: "outsourcingIssueConfirmedCount", label: "外发出库", value: metrics.outsourcingIssueConfirmedCount ?? 0 },
    { key: "outsourcingReturnConfirmedCount", label: "外发返还", value: metrics.outsourcingReturnConfirmedCount ?? 0 },
    { key: "productionCustomsConfirmedCount", label: "生产确认", value: metrics.productionCustomsConfirmedCount ?? 0 },
    { key: "exportOutboundConfirmedCount", label: "出口出库", value: metrics.exportOutboundConfirmedCount ?? 0 },
    { key: "alertHighCount", label: "倒挂预警", value: metrics.alertHighCount ?? metrics.alertTotalCount ?? 0, tone: "warning" },
    { key: "overdueTaskCount", label: "逾期任务", value: metrics.overdueTaskCount ?? 0, tone: "warning" },
    { key: "highRiskCount", label: "高风险事项", value: metrics.highRiskCount ?? 0, tone: "danger" },
  ];
}

export function mapWeeklySummaryItemLevel(item) {
  if (!item?.level) return "neutral";
  if (item.level === "高") return "danger";
  if (item.level === "中") return "warning";
  return "neutral";
}

export const EXECUTIVE_BOUNDARY_NOTE =
  "领导驾驶舱为内部管理视图，基于现有系统数据和规则汇总生成，不接 AI，不代表海关正式认定，不代表财务或税务结论，不自动修改业务数据，不生成正式报告。";

const EXECUTIVE_EMPTY_TEXTS = {
  riskHighlights: "暂无风险重点",
  bottlenecks: "暂无明显卡点",
  departmentTodos: "暂无部门待办",
  recentMilestones: "暂无最近里程碑",
  nextFocus: "暂无下一步重点",
};

const EXECUTIVE_DEPARTMENT_LABELS = {
  business: "业务",
  customs: "关务",
  warehouse: "仓库",
  production: "生产/工艺",
  management: "管理人员",
};

const EXECUTIVE_PROGRESS_ORDER = [
  ["manual", "手册阶段"],
  ["import", "进口阶段"],
  ["outsourcing", "外发阶段"],
  ["production", "生产阶段"],
  ["export", "出口阶段"],
  ["alerts", "预警阶段"],
];

export function getExecutiveStatusLabel(status) {
  if (!status) return "-";
  if (typeof status === "string") return status;
  return status.status || "-";
}

export function getExecutiveStatusClassName(status) {
  const level = typeof status === "string" ? status : status?.level;
  if (level === "normal") return "normal";
  if (level === "warning") return "warning";
  if (level === "danger") return "danger";
  return "neutral";
}

export function formatExecutiveMetricValue(value, unit = "") {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return "0";
  const formatted = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 6 }).format(number);
  return unit ? `${formatted}${unit}` : formatted;
}

export function getExecutiveBoundaryNote() {
  return EXECUTIVE_BOUNDARY_NOTE;
}

export function getExecutiveEmptyText(sectionKey) {
  return EXECUTIVE_EMPTY_TEXTS[sectionKey] || "暂无数据";
}

export function groupExecutiveProgressCards(progress = {}) {
  return EXECUTIVE_PROGRESS_ORDER.map(([key, fallbackLabel]) => {
    const item = progress[key] || {};
    return {
      key,
      label: item.label || fallbackLabel,
      metrics: Array.isArray(item.metrics) ? item.metrics : [],
    };
  });
}

export function mapExecutiveRiskLevel(item) {
  const level = item?.level || item?.riskLevel;
  if (level === "高" || level === "高风险" || level === "danger") return "danger";
  if (level === "中" || level === "中风险" || level === "warning") return "warning";
  return "neutral";
}

export function getDepartmentLabel(departmentKey) {
  return EXECUTIVE_DEPARTMENT_LABELS[departmentKey] || departmentKey || "-";
}

export function formatMilestoneDate(value) {
  return formatDate(value);
}

export function getExecutiveCompletionDescription(value) {
  return `${formatExecutiveMetricValue(value, "%")} · 该完成度为内部管理视角估算，不代表正式项目完成比例。`;
}

export function getP1ItemName(item) {
  return item?.material?.name || item?.productItem?.name || item?.material?.code || item?.productItem?.code || "-";
}

export function getP1ImportAlertGroups(alerts = {}) {
  return [
    { key: "pendingInbound", label: "待入库", items: alerts.pendingInbound || [] },
    { key: "partialInbound", label: "部分入库", items: alerts.partialInbound || [] },
    { key: "overdueNotFullyInbound", label: "到货已过未完全入库", items: alerts.overdueNotFullyInbound || [] },
  ];
}

export function getP1MovementDescription(movement) {
  if (!movement) return "-";
  return [
    movement.movementType,
    movement.direction,
    formatP1Quantity(movement.quantity, movement.unit),
    movement.sourceNo ? `来源 ${movement.sourceNo}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function getP1NavigationLinks() {
  return [
    { label: "查看手册余额", hash: "#/p1-manual-balances" },
    { label: "查看进口批次", hash: "#/p1-import-batches" },
    { label: "查看库存流水", hash: "#/p1-inventory-movements" },
    { label: "查看外发加工", hash: "#/p1-outsourcing-orders" },
    { label: "查看出口批次", hash: "#/p1-export-batches" },
    { label: "查看倒挂预警", hash: "#/p1-alerts" },
  ];
}

export function countAlertItems(value) {
  if (Array.isArray(value)) return value.length;
  if (!value || typeof value !== "object") return 0;

  return Object.entries(value).reduce((total, [key, item]) => {
    if (key === "counts" || key === "thresholds") return total;
    return Array.isArray(item) ? total + item.length : total;
  }, 0);
}

export function getDisplayName(item) {
  if (!item) return "-";
  return item.title || item.documentName || item.name || item.manualNo || item.code || item.id || "-";
}

export function getPersonName(person) {
  return person?.name || "-";
}

export function getManualLabel(manual) {
  if (!manual) return "-";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || "-";
}

export function buildManualExpiryGroups(alerts = {}) {
  const manuals = alerts.within90Days || [];
  return [
    {
      key: "within30Days",
      label: "30 天内",
      items: manuals.filter((manual) => manual.daysUntilExpiry <= 30),
    },
    {
      key: "within60Days",
      label: "31-60 天",
      items: manuals.filter((manual) => manual.daysUntilExpiry > 30 && manual.daysUntilExpiry <= 60),
    },
    {
      key: "within90Days",
      label: "61-90 天",
      items: manuals.filter((manual) => manual.daysUntilExpiry > 60 && manual.daysUntilExpiry <= 90),
    },
  ];
}
