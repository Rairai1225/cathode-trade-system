export const MANUAL_TIMELINE_EMPTY_TEXT = "请选择一本进料加工手册后查看全链路时间线。";

export const MANUAL_TIMELINE_BOUNDARY_NOTE =
  "手册全链路时间线为内部过程复盘视图，基于系统已有手册、资料、单耗、进口、库存流水、外发、生产、出口、业务异常提醒、卡点、任务和风险记录生成。该页面只做只读汇总和来源跳转，不自动修改业务数据，不自动重算手册余额，不自动冲正库存流水，不自动生成任务或风险，不自动生成正式资料，不自动提交海关，也不代表海关正式认定。业务异常提醒和卡点为当前规则型计算结果，不代表历史预警快照或绩效考核结论。";

const SOURCE_MODULE_LABELS = {
  manual: "手册",
  document: "手册资料",
  attachment: "资料库 / 附件",
  consumption: "单耗",
  import: "进口",
  inventory: "库存流水",
  outsourcing: "外发",
  production: "生产",
  export: "出货",
  alert: "业务异常提醒",
  bottleneck: "卡点",
  task: "任务",
  risk: "风险",
};

const EVENT_TYPE_LABELS = {
  created: "创建",
  updated: "更新",
  deadline: "截止日期",
  "due-soon": "即将到期",
  overdue: "逾期",
  confirmed: "确认",
  declared: "报关 / 申报",
  inbound: "入库",
  outbound: "出库",
  returned: "返还",
  produced: "产出",
  exported: "出口完成",
  "document-submitted": "资料提交",
  warning: "预警",
  "high-risk": "高风险",
  "abnormal-closed": "异常关闭",
  completed: "完成",
  closed: "关闭",
};

const LEVEL_LABELS = {
  normal: "正常",
  info: "信息",
  warning: "需关注",
  danger: "高风险",
};

const LEVEL_CLASSES = {
  normal: "status-badge",
  info: "status-badge",
  warning: "status-badge warning",
  danger: "status-badge danger",
};

const TARGET_ROUTES = {
  manual: "manuals",
  document: "manual-documents",
  attachment: "attachments",
  consumption: "consumptions",
  import: "p1-import-batches",
  inventory: "p1-inventory-movements",
  outsourcing: "p1-outsourcing-orders",
  production: "p1-production-records",
  export: "p1-export-batches",
  alert: "p1-alerts",
  bottleneck: "bottlenecks",
  task: "tasks",
  risk: "risks",
};

const QUICK_FILTERS = [
  { key: "all", label: "全部" },
  { key: "inventory", label: "只看库存动作" },
  { key: "documents", label: "只看资料 / 附件" },
  { key: "businessFlow", label: "只看进口 / 外发 / 生产 / 出货" },
  { key: "abnormal", label: "只看异常 / 预警 / 卡点" },
  { key: "taskRisk", label: "只看任务 / 风险" },
];

export function getTimelineSourceModuleLabel(sourceModule) {
  return SOURCE_MODULE_LABELS[sourceModule] || sourceModule || "-";
}

export function getTimelineEventTypeLabel(eventType) {
  return EVENT_TYPE_LABELS[eventType] || eventType || "-";
}

export function getTimelineLevelLabel(level) {
  return LEVEL_LABELS[level] || level || "-";
}

export function getTimelineLevelClassName(level) {
  return LEVEL_CLASSES[level] || "status-badge";
}

export function getTimelineTargetRoute(sourceModule) {
  return TARGET_ROUTES[sourceModule] || "dashboard";
}

function toDate(value) {
  if (!value) return null;
  const parsed = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatTimelineDate(value) {
  const parsed = toDate(value);
  return parsed ? parsed.toISOString().slice(0, 10) : "-";
}

export function sortTimelineEvents(events = [], sort = "desc") {
  return [...events].sort((left, right) => {
    const diff = (toDate(left.eventTime)?.getTime() || 0) - (toDate(right.eventTime)?.getTime() || 0);
    return sort === "asc" ? diff : -diff;
  });
}

export function isInventoryTimelineEvent(event = {}) {
  return event.sourceModule === "inventory" || ["inbound", "outbound", "returned", "produced"].includes(event.eventType);
}

export function isDocumentTimelineEvent(event = {}) {
  return ["document", "attachment"].includes(event.sourceModule) || event.eventType === "document-submitted";
}

export function isBusinessFlowTimelineEvent(event = {}) {
  return ["import", "outsourcing", "production", "export"].includes(event.sourceModule);
}

export function isAbnormalTimelineEvent(event = {}) {
  return ["alert", "bottleneck"].includes(event.sourceModule) || ["warning", "high-risk", "overdue", "abnormal-closed"].includes(event.eventType) || event.level === "danger";
}

export function isTaskRiskTimelineEvent(event = {}) {
  return ["task", "risk"].includes(event.sourceModule);
}

export function getTimelineQuickFilters() {
  return QUICK_FILTERS.map((item) => ({ ...item }));
}

export function applyTimelineQuickFilter(events = [], filterKey = "all") {
  if (!filterKey || filterKey === "all") return events;
  if (filterKey === "inventory") return events.filter(isInventoryTimelineEvent);
  if (filterKey === "documents") return events.filter(isDocumentTimelineEvent);
  if (filterKey === "businessFlow") return events.filter(isBusinessFlowTimelineEvent);
  if (filterKey === "abnormal") return events.filter(isAbnormalTimelineEvent);
  if (filterKey === "taskRisk") return events.filter(isTaskRiskTimelineEvent);
  return events;
}

export function buildTimelineSummaryCards(summary = {}) {
  return [
    { key: "totalCount", label: "事件总数", value: Number(summary.totalCount || 0) },
    { key: "inventoryEventCount", label: "库存动作", value: Number(summary.inventoryEventCount || 0) },
    { key: "documentEventCount", label: "资料事件", value: Number(summary.documentEventCount || 0) },
    { key: "businessFlow", label: "进口 / 外发 / 生产 / 出口", value: Number(summary.importEventCount || 0) + Number(summary.outsourcingEventCount || 0) + Number(summary.productionEventCount || 0) + Number(summary.exportEventCount || 0) },
    { key: "alertEventCount", label: "预警事件", value: Number(summary.alertEventCount || 0), tone: summary.alertEventCount ? "warning" : "" },
    { key: "bottleneckEventCount", label: "卡点事件", value: Number(summary.bottleneckEventCount || 0), tone: summary.bottleneckEventCount ? "warning" : "" },
    { key: "taskRiskEventCount", label: "任务 / 风险", value: Number(summary.taskRiskEventCount || 0) },
    { key: "highRiskEventCount", label: "高风险事件", value: Number(summary.highRiskEventCount || 0), tone: summary.highRiskEventCount ? "danger" : "" },
    { key: "latestEventTime", label: "最近事件", value: formatTimelineDate(summary.latestEventTime) },
    { key: "earliestEventTime", label: "最早事件", value: formatTimelineDate(summary.earliestEventTime) },
  ];
}
