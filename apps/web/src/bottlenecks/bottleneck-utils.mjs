export const BOTTLENECK_BOUNDARY_NOTE =
  "卡点管理仅用于内部推进提醒，不自动派发任务，不自动生成风险，不自动发送消息，不代表绩效考核结论，也不代表海关正式认定。";

export const BOTTLENECK_SOURCE_MODULE_LABELS = {
  manual: "进料加工手册",
  document: "手册资料清单",
  consumption: "单耗管理",
  import: "进口批次",
  outsourcing: "外发加工",
  production: "生产投入产出",
  export: "出口批次",
  alert: "业务异常提醒",
  task: "任务管理",
  risk: "风险事项",
};

const DEPARTMENT_LABELS = {
  business: "业务",
  customs: "关务",
  warehouse: "仓库",
  production: "生产/工艺",
  management: "管理人员",
};

const TARGET_ROUTES = {
  manual: "manuals",
  document: "manual-documents",
  consumption: "consumptions",
  import: "p1-import-batches",
  outsourcing: "p1-outsourcing-orders",
  production: "p1-production-records",
  export: "p1-export-batches",
  alert: "p1-alerts",
  task: "tasks",
  risk: "risks",
};

export function formatBottleneckDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toISOString().slice(0, 10);
}

function startOfDay(value) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function isOverdue(value, currentDate = new Date()) {
  if (!value) return false;
  const date = startOfDay(value);
  if (Number.isNaN(date.getTime())) return false;
  return date.getTime() < startOfDay(currentDate).getTime();
}

export function isDueSoon(value, currentDate = new Date(), days = 7) {
  if (!value || isOverdue(value, currentDate)) return false;
  const date = startOfDay(value);
  if (Number.isNaN(date.getTime())) return false;
  const diff = Math.round((date.getTime() - startOfDay(currentDate).getTime()) / 86400000);
  return diff <= Number(days || 7);
}

export function getBottleneckStatusLabel(status) {
  if (status === "overdue") return "逾期";
  if (status === "dueSoon") return "即将到期";
  if (status === "highRisk") return "高风险";
  if (status === "open") return "待处理";
  return status || "-";
}

export function getBottleneckLevelClass(level) {
  if (level === "danger" || level === "高" || level === "高风险") return "status-badge danger";
  if (level === "warning" || level === "中" || level === "中风险") return "status-badge warning";
  return "status-badge";
}

export function getSourceModuleLabel(sourceModule) {
  return BOTTLENECK_SOURCE_MODULE_LABELS[sourceModule] || sourceModule || "-";
}

export function normalizeBottleneckDepartment(department) {
  return department || "责任不清";
}

export function getDepartmentLabel(department) {
  return DEPARTMENT_LABELS[department] || normalizeBottleneckDepartment(department);
}

export function createDefaultBottleneckFilters() {
  return {
    keyword: "",
    manualId: "",
    projectId: "",
    department: "",
    status: "open",
    sourceModule: "",
    days: "7",
  };
}

export function buildBottleneckSummaryCards(summary = {}) {
  return [
    { key: "total", label: "当前卡点", value: summary.total ?? 0, tone: "warning" },
    { key: "overdue", label: "逾期", value: summary.overdue ?? 0, tone: "danger" },
    { key: "dueSoon", label: "即将到期", value: summary.dueSoon ?? 0, tone: "warning" },
    { key: "highRisk", label: "高风险", value: summary.highRisk ?? 0, tone: "danger" },
    { key: "unclearOwner", label: "责任不清", value: summary.unclearOwner ?? 0, tone: "warning" },
  ];
}

export function getBottleneckTargetRoute(sourceModule) {
  return TARGET_ROUTES[sourceModule] || "dashboard";
}

export function getBottleneckSourceLink(item) {
  if (!Object.hasOwn(TARGET_ROUTES, item?.sourceModule)) return null;
  const module = item.sourceModule;
  const id = item.sourceId;
  const exact = {
    manual: ["manual-overview", "manualId"],
    import: ["p1-import-batches", "importBatchId"],
    outsourcing: ["p1-outsourcing-orders", "outsourcingOrderId"],
    production: ["p1-production-records", "productionId"],
    export: ["p1-export-batches", "exportBatchId"],
    task: ["tasks", "taskId"],
  }[module];
  if (id && exact) {
    const [page, param] = exact;
    return { page, route: `${page}?${new URLSearchParams({ [param]: id })}`, label: "查看来源", exact: true };
  }
  return { page: TARGET_ROUTES[module], route: TARGET_ROUTES[module], label: `打开${getSourceModuleLabel(module)}列表`, exact: false };
}

export function getBottleneckEmptyText() {
  return "暂无卡点。当前筛选下没有待处理、逾期、即将到期或高风险事项。";
}
