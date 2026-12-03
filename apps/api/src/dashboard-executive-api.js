const { prisma } = require("./db");
const { fail, ok } = require("./response");
const { getAuthenticatedUser, ensureRole, USER_ROLES } = require("./auth");
const { decimalToNumber } = require("./p1-quantity-utils");
const {
  buildAlertsFromData,
  buildAlertsSummary,
  loadAlertData,
} = require("./p1-alerts-api");
const { buildBottleneckPayload, loadBottleneckData } = require("./bottleneck-api");

const VALID_SCOPES = new Set(["all", "mine"]);
const VALID_VIEWS = new Set(["management", "customs", "business", "default"]);

const CLOSED_TASK_STATUSES = ["已完成", "取消", "已取消", "关闭", "已关闭"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解", "关闭", "已处理"];
const HIGH_RISK_LEVELS = ["高", "高风险", "严重"];
const ACTIVE_MANUAL_EXCLUDED_STATUSES = ["已核销", "已关闭", "关闭", "作废", "停用"];
const COMPLETED_DOCUMENT_STATUSES = ["已完成", "已提交", "已确认", "已齐全", "不适用"];
const COMPLETED_EXPORT_DOCUMENT_STATUSES = ["已齐全", "已提交", "不适用"];

const EXECUTIVE_BOUNDARY_NOTE =
  "领导驾驶舱为内部管理视图，基于现有系统数据和规则汇总生成，不接 AI，不代表海关正式认定，不代表财务或税务结论，不自动修改业务数据，不生成正式报告。";

const DEPARTMENT_KEYS = ["business", "customs", "warehouse", "production", "management"];

function dateOnly(value) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function startOfDay(dateString) {
  return new Date(`${dateString}T00:00:00.000Z`);
}

function endOfDay(dateString) {
  return new Date(`${dateString}T23:59:59.999Z`);
}

function parseDateOnly(value, fieldName) {
  if (!value) {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const error = new Error(`${fieldName} 日期格式应为 YYYY-MM-DD。`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const date = startOfDay(value);
  if (Number.isNaN(date.getTime()) || dateOnly(date) !== value) {
    const error = new Error(`${fieldName} 日期格式应为 YYYY-MM-DD。`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  return value;
}

function getDefaultExecutivePeriod(now = new Date()) {
  const endDate = dateOnly(now);
  const startDate = dateOnly(addDays(now, -30));

  return { dateFrom: startDate, dateTo: endDate };
}

function normalizeExecutiveOverviewQuery(url, now = new Date()) {
  const defaults = getDefaultExecutivePeriod(now);
  const dateFrom = parseDateOnly(url.searchParams.get("dateFrom"), "dateFrom") || defaults.dateFrom;
  const dateTo = parseDateOnly(url.searchParams.get("dateTo"), "dateTo") || defaults.dateTo;

  if (startOfDay(dateFrom) > startOfDay(dateTo)) {
    const error = new Error("开始日期不能晚于结束日期。");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const requestedScope = url.searchParams.get("scope") || "all";
  const scope = VALID_SCOPES.has(requestedScope) ? requestedScope : "all";
  const requestedView = url.searchParams.get("view") || "management";
  const view = VALID_VIEWS.has(requestedView) ? requestedView : "management";

  return {
    manualId: url.searchParams.get("manualId") || null,
    projectId: url.searchParams.get("projectId") || null,
    period: { dateFrom, dateTo },
    scope,
    view,
  };
}

function andWhere(where, condition) {
  const next = { ...where };
  const existing = Array.isArray(next.AND) ? next.AND : [];
  next.AND = [...existing, condition];
  return next;
}

function withManualFilter(where, manualIds, field = "manualId") {
  if (!manualIds) {
    return where;
  }

  return { ...where, [field]: { in: manualIds.length > 0 ? manualIds : ["__none__"] } };
}

function withMineFilter(where, scope, filters) {
  if (scope !== "mine") {
    return where;
  }

  if (!filters || filters.length === 0) {
    return { ...where, id: "__none__" };
  }

  return andWhere(where, { OR: filters });
}

function numberValue(value) {
  const numeric = decimalToNumber(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function sumQuantities(items, field = "quantity") {
  return items.reduce((total, item) => total + numberValue(item[field]), 0);
}

function normalizeMetrics(metrics = {}) {
  return {
    manualTotalCount: 0,
    activeManualCount: 0,
    manualExpiringCount: 0,
    manualCriticalExpiringCount: 0,
    documentPendingCount: 0,
    consumptionPendingCount: 0,
    importBatchTotalCount: 0,
    importInboundConfirmedCount: 0,
    pendingImportInboundCount: 0,
    importPartialInboundCount: 0,
    outsourcingOrderTotalCount: 0,
    outsourcingIssuedCount: 0,
    outsourcingReturnConfirmedCount: 0,
    pendingOutsourcingReturnCount: 0,
    outsourcingAbnormalCount: 0,
    productionRecordTotalCount: 0,
    pendingProductionProcessCount: 0,
    pendingProductionCustomsCount: 0,
    productionCustomsConfirmedCount: 0,
    productionDifferenceCount: 0,
    exportBatchTotalCount: 0,
    pendingExportOutboundCount: 0,
    exportOutboundConfirmedCount: 0,
    exportExportedCount: 0,
    exportDocumentPendingCount: 0,
    alertTotalCount: 0,
    alertHighCount: 0,
    alertMediumCount: 0,
    alertLowCount: 0,
    negativeBalanceCount: 0,
    overExportCount: 0,
    overConsumptionCount: 0,
    documentMissingCount: 0,
    timeRiskCount: 0,
    overdueTaskCount: 0,
    highRiskCount: 0,
    taskRiskEntryAvailableCount: 0,
    alertsQueryableCount: 1,
    recentMilestones: [],
    topAlerts: [],
    topRisks: [],
    overdueTasks: [],
    departmentTodoItems: {},
    bottleneckTotalCount: 0,
    bottleneckOverdueCount: 0,
    bottleneckDueSoonCount: 0,
    bottleneckHighRiskCount: 0,
    bottleneckUnclearOwnerCount: 0,
    bottleneckItems: [],
    bottleneckDepartmentCounts: [],
    ...metrics,
  };
}

function buildExecutiveOverallStatus(metricsInput = {}) {
  const metrics = normalizeMetrics(metricsInput);
  const dangerReasons = [];

  if (metrics.alertHighCount > 0) {
    dangerReasons.push(`${metrics.alertHighCount} 条高风险预警`);
  }
  if (metrics.negativeBalanceCount > 0) {
    dangerReasons.push("存在手册余额为负");
  }
  if (metrics.overConsumptionCount > 0) {
    dangerReasons.push("存在数量倒挂");
  }
  if (metrics.overExportCount > 0) {
    dangerReasons.push("存在出口超量");
  }
  if (metrics.manualCriticalExpiringCount > 0) {
    dangerReasons.push("存在 15 天内临期手册");
  }
  if (metrics.highRiskCount >= 2) {
    dangerReasons.push(`${metrics.highRiskCount} 项未关闭高风险事项`);
  }
  if (metrics.bottleneckHighRiskCount > 0) {
    dangerReasons.push(`${metrics.bottleneckHighRiskCount} 个高风险卡点`);
  }

  if (dangerReasons.length > 0) {
    return {
      status: "高风险",
      level: "danger",
      reason: dangerReasons.join("，"),
    };
  }

  const warningReasons = [];
  if (metrics.alertMediumCount > 0) {
    warningReasons.push(`${metrics.alertMediumCount} 条中风险预警`);
  }
  if (metrics.documentPendingCount > 0 || metrics.documentMissingCount > 0) {
    warningReasons.push("存在资料待补");
  }
  if (metrics.overdueTaskCount > 0) {
    warningReasons.push(`${metrics.overdueTaskCount} 项逾期任务`);
  }
  if (metrics.bottleneckOverdueCount > 0) {
    warningReasons.push(`${metrics.bottleneckOverdueCount} 个逾期卡点`);
  }
  if (metrics.bottleneckDueSoonCount > 0) {
    warningReasons.push(`${metrics.bottleneckDueSoonCount} 个即将到期卡点`);
  }
  if (metrics.pendingOutsourcingReturnCount > 0) {
    warningReasons.push("存在外发未返还");
  }
  if (metrics.productionDifferenceCount > 0) {
    warningReasons.push("存在生产差异");
  }
  if (metrics.exportDocumentPendingCount > 0) {
    warningReasons.push("存在报关或单证待补");
  }

  if (warningReasons.length > 0) {
    return {
      status: "需关注",
      level: "warning",
      reason: warningReasons.join("，"),
    };
  }

  return {
    status: "可控",
    level: "normal",
    reason: "暂无明显高风险预警、逾期任务或关键资料卡点。",
  };
}

function buildExecutiveHeadline(metricsInput = {}) {
  const metrics = normalizeMetrics(metricsInput);

  if (metrics.alertHighCount > 0) {
    return `当前进料加工主链路已形成记录闭环，但存在 ${metrics.alertHighCount} 条高风险预警，建议优先复核数量倒挂、手册余额和资料状态。`;
  }

  if (metrics.bottleneckHighRiskCount > 0) {
    return `当前主链路可追溯，但存在 ${metrics.bottleneckHighRiskCount} 个高风险卡点，建议优先明确责任人、截止时间和处理动作。`;
  }

  if (metrics.overdueTaskCount > 0) {
    return `当前主链路总体可运行，但存在 ${metrics.overdueTaskCount} 项逾期任务，建议责任部门优先处理卡点。`;
  }

  if (metrics.bottleneckOverdueCount > 0) {
    return `当前主链路总体可运行，但存在 ${metrics.bottleneckOverdueCount} 个逾期卡点，建议责任部门优先处理。`;
  }

  if (metrics.exportOutboundConfirmedCount > 0 && metrics.exportDocumentPendingCount > 0) {
    return "当前已发生出口出库，需重点跟进报关和单证状态，避免出库与单证闭环不同步。";
  }

  return "当前进料加工主链路运行平稳，暂无高风险预警，建议持续维护资料、库存流水和手册余额。";
}

function metricItem(key, label, value, unit = "项", level = "normal", description = "") {
  return { key, label, value, unit, level, description };
}

function progressCard(key, label, metrics) {
  return { key, label, metrics };
}

function buildCompletionMetric(metrics) {
  const nodes = [
    metrics.manualTotalCount > 0,
    metrics.importInboundConfirmedCount > 0,
    metrics.outsourcingIssuedCount > 0 || metrics.outsourcingReturnConfirmedCount > 0,
    metrics.productionCustomsConfirmedCount > 0,
    metrics.exportOutboundConfirmedCount > 0,
    metrics.alertsQueryableCount > 0,
    metrics.taskRiskEntryAvailableCount > 0,
  ];
  const completed = nodes.filter(Boolean).length;
  const percent = Math.round((completed / nodes.length) * 100);

  return {
    value: percent,
    description: "该完成度为内部管理视角估算，不代表正式项目完成比例。",
  };
}

function buildRiskHighlights(metrics) {
  const highlights = [];

  if (metrics.alertHighCount > 0) {
    highlights.push({
      title: "高风险倒挂预警",
      level: "高",
      source: "倒挂预警",
      description: `当前存在 ${metrics.alertHighCount} 条高风险预警，需要优先复核数量、手册余额和来源单据。`,
      suggestion: "请关务牵头核对库存流水、手册备案和业务事实。",
    });
  }
  if (metrics.negativeBalanceCount > 0) {
    highlights.push({
      title: "手册余额为负",
      level: "高",
      source: "手册余额",
      description: `当前存在 ${metrics.negativeBalanceCount} 条手册余额为负的提醒。`,
      suggestion: "请核对进口入库、生产领用、外发出库和出口出库流水。",
    });
  }
  if (metrics.overConsumptionCount > 0) {
    highlights.push({
      title: "数量倒挂",
      level: "高",
      source: "库存流水",
      description: `当前存在 ${metrics.overConsumptionCount} 条减少累计大于增加累计的提醒。`,
      suggestion: "请核对是否存在先耗用后入库、漏录入库或数量录入错误。",
    });
  }
  if (metrics.overExportCount > 0) {
    highlights.push({
      title: "出口超备案或超余额",
      level: "高",
      source: "出口批次",
      description: `当前存在 ${metrics.overExportCount} 条出口超量提醒。`,
      suggestion: "请核对出口批次、生产产出入库和手册备案数量。",
    });
  }
  if (metrics.pendingOutsourcingReturnCount > 0) {
    highlights.push({
      title: "外发返还待跟进",
      level: "中",
      source: "外发加工",
      description: `当前有 ${metrics.pendingOutsourcingReturnCount} 张外发单待返还或待确认返还。`,
      suggestion: "请仓库和关务跟进外发单位返还进度。",
    });
  }
  if (metrics.productionDifferenceCount > 0) {
    highlights.push({
      title: "生产投入产出差异",
      level: "中",
      source: "生产投入产出",
      description: `当前存在 ${metrics.productionDifferenceCount} 条生产差异提醒。`,
      suggestion: "请生产/工艺补充损耗说明，并由关务复核。",
    });
  }
  if (metrics.exportDocumentPendingCount > 0) {
    highlights.push({
      title: "出口报关或单证待补",
      level: "中",
      source: "出口批次",
      description: `当前有 ${metrics.exportDocumentPendingCount} 个出口批次报关或单证状态未闭环。`,
      suggestion: "请业务和关务跟进报关单号、物流信息和单证状态。",
    });
  }
  if (metrics.manualExpiringCount > 0) {
    highlights.push({
      title: "手册临期",
      level: metrics.manualCriticalExpiringCount > 0 ? "高" : "中",
      source: "进料加工手册",
      description: `当前有 ${metrics.manualExpiringCount} 本手册 30 天内临期。`,
      suggestion: "请确认是否需要延期、核销、补资料或加快出口闭环。",
    });
  }
  if (metrics.highRiskCount > 0) {
    highlights.push({
      title: "未关闭高风险事项",
      level: "高",
      source: "风险事项",
      description: `当前有 ${metrics.highRiskCount} 项高风险事项未关闭。`,
      suggestion: "请管理人员协调责任部门推进关闭。",
    });
  }
  if (metrics.overdueTaskCount > 0) {
    highlights.push({
      title: "逾期任务",
      level: "中",
      source: "任务管理",
      description: `当前有 ${metrics.overdueTaskCount} 项任务已逾期。`,
      suggestion: "请责任人优先处理逾期任务并更新状态。",
    });
  }
  if (metrics.bottleneckHighRiskCount > 0 || metrics.bottleneckOverdueCount > 0) {
    highlights.push({
      title: "卡点管理高风险/逾期",
      level: metrics.bottleneckHighRiskCount > 0 ? "高" : "中",
      source: "卡点管理",
      description: `当前有 ${metrics.bottleneckHighRiskCount} 个高风险卡点、${metrics.bottleneckOverdueCount} 个逾期卡点。`,
      suggestion: "请按卡点管理明确责任部门、责任人和截止时间。",
    });
  }

  return highlights.slice(0, 8);
}

function buildBottlenecks(metrics, view = "management") {
  if (metrics.bottleneckItems?.length) {
    return metrics.bottleneckItems.slice(0, 6).map((item) => ({
      department: item.department,
      title: item.title,
      level: item.level === "danger" ? "高" : item.level === "warning" ? "中" : "低",
      source: "卡点管理",
      description: `${item.reason} 截止：${item.deadline || "未填写"}，责任人：${item.ownerName || "责任不清"}。`,
      suggestion: item.suggestedAction,
    }));
  }

  const bottlenecks = [];

  if (metrics.exportDocumentPendingCount > 0) {
    bottlenecks.push({
      department: "关务",
      title: "报关/单证待补",
      description: "存在出口出库后报关或单证状态未完成的批次。",
    });
  }
  if (metrics.pendingImportInboundCount > 0 || metrics.pendingExportOutboundCount > 0) {
    bottlenecks.push({
      department: "仓库",
      title: "出入库节点待确认",
      description: "存在待入库进口批次或待出口出库批次，需要核对库存地点和数量。",
    });
  }
  if (metrics.pendingProductionProcessCount > 0 || metrics.pendingProductionCustomsCount > 0) {
    bottlenecks.push({
      department: "生产/工艺",
      title: "生产确认待推进",
      description: "存在待工艺确认或待关务确认的生产记录。",
    });
  }
  if (metrics.pendingOutsourcingReturnCount > 0) {
    bottlenecks.push({
      department: "关务/仓库",
      title: "外发返还待跟进",
      description: "外发出库后仍有返还或返还确认未闭环的单据。",
    });
  }
  if (metrics.alertHighCount > 0 || metrics.overdueTaskCount > 0 || metrics.highRiskCount > 0) {
    bottlenecks.push({
      department: "管理人员",
      title: "高风险或逾期事项需协调",
      description: "存在高风险预警、逾期任务或未关闭高风险事项。",
    });
  }

  if (bottlenecks.length === 0 && view !== "default") {
    return [];
  }

  return bottlenecks.slice(0, 6);
}

function buildDepartmentTodos(metrics) {
  const todoItems = metrics.departmentTodoItems || {};
  const bottleneckByDepartment = (metrics.bottleneckDepartmentCounts || []).reduce((map, item) => {
    map[item.department] = item.count;
    return map;
  }, {});
  const fallback = {
    business: {
      total: metrics.pendingExportOutboundCount + metrics.exportDocumentPendingCount + (bottleneckByDepartment["业务"] || 0),
      high: metrics.exportDocumentPendingCount > 0 ? 1 : 0,
      overdue: 0,
      examples: ["跟进出口批次推进和客户/单证沟通。"],
    },
    customs: {
      total: metrics.documentPendingCount + metrics.consumptionPendingCount + metrics.alertHighCount + (bottleneckByDepartment["关务"] || 0),
      high: metrics.alertHighCount + metrics.bottleneckHighRiskCount,
      overdue: 0,
      examples: ["复核手册资料、单耗状态和倒挂预警。"],
    },
    warehouse: {
      total: metrics.pendingImportInboundCount + metrics.pendingOutsourcingReturnCount + metrics.pendingExportOutboundCount + (bottleneckByDepartment["仓库"] || 0),
      high: 0,
      overdue: 0,
      examples: ["核对进口入库、外发返还和出口出库库存流水。"],
    },
    production: {
      total: metrics.pendingProductionProcessCount + metrics.pendingProductionCustomsCount + metrics.productionDifferenceCount + (bottleneckByDepartment["生产/工艺"] || 0),
      high: 0,
      overdue: 0,
      examples: ["补充生产确认、损耗说明和差异复核。"],
    },
    management: {
      total: metrics.alertHighCount + metrics.overdueTaskCount + metrics.highRiskCount + metrics.bottleneckTotalCount,
      high: metrics.alertHighCount + metrics.highRiskCount + metrics.bottleneckHighRiskCount,
      overdue: metrics.overdueTaskCount + metrics.bottleneckOverdueCount,
      examples: ["协调高风险预警、逾期任务和未关闭风险事项。"],
    },
  };

  return DEPARTMENT_KEYS.map((key) => ({
    key,
    department: {
      business: "业务",
      customs: "关务",
      warehouse: "仓库",
      production: "生产/工艺",
      management: "管理人员",
    }[key],
    todoCount: todoItems[key]?.total ?? fallback[key].total,
    highPriorityCount: todoItems[key]?.high ?? fallback[key].high,
    overdueCount: todoItems[key]?.overdue ?? fallback[key].overdue,
    examples: (todoItems[key]?.examples || fallback[key].examples).slice(0, 3),
  }));
}

function buildNextFocus(metrics, view = "management") {
  const focus = [];

  if (metrics.alertHighCount > 0) {
    focus.push("优先复核高风险倒挂预警，确认是否为录入错误或实际业务未闭环。");
  }
  if (metrics.bottleneckOverdueCount > 0 || metrics.bottleneckUnclearOwnerCount > 0) {
    focus.push("优先处理卡点管理中的逾期和责任不清事项，明确责任部门、责任人和截止时间。");
  }
  if (metrics.pendingImportInboundCount > 0) {
    focus.push("推动待入库进口批次完成入库确认，避免后续领用或出口缺少库存支撑。");
  }
  if (metrics.pendingOutsourcingReturnCount > 0 || metrics.pendingProductionCustomsCount > 0) {
    focus.push("跟进外发返还和生产关务确认，确保中间品和最终成品形成库存流水。");
  }
  if (metrics.exportDocumentPendingCount > 0) {
    focus.push("出口出库后及时补齐报关和单证状态。");
  }
  if (metrics.overdueTaskCount > 0 || metrics.highRiskCount > 0) {
    focus.push("清理逾期任务和未关闭高风险事项。");
  }

  if (focus.length === 0) {
    if (view === "customs") {
      return ["持续复核手册余额、单耗资料和倒挂预警，保持关务闭环资料可追溯。"];
    }
    if (view === "business") {
      return ["持续跟进出口节奏、客户沟通和单证状态，确保出货节点清晰。"];
    }
    return ["保持进口、外发、生产、出口关键节点及时确认，并定期复核倒挂预警。"];
  }

  return focus.slice(0, 6);
}

function buildExecutiveOverviewFromMetrics({
  period,
  generatedAt = new Date().toISOString(),
  metrics: metricsInput = {},
  view = "management",
}) {
  const metrics = normalizeMetrics(metricsInput);
  const completion = buildCompletionMetric(metrics);
  const generatedAtValue = generatedAt instanceof Date ? generatedAt.toISOString() : generatedAt;

  return {
    headline: buildExecutiveHeadline(metrics),
    overallStatus: buildExecutiveOverallStatus(metrics),
    progress: {
      manual: progressCard("manual", "手册阶段", [
        metricItem("manualTotalCount", "手册总数", metrics.manualTotalCount),
        metricItem("activeManualCount", "执行中手册", metrics.activeManualCount),
        metricItem("manualExpiringCount", "临期手册", metrics.manualExpiringCount, "本", metrics.manualCriticalExpiringCount > 0 ? "danger" : "warning"),
        metricItem("documentPendingCount", "资料待补", metrics.documentPendingCount),
        metricItem("consumptionPendingCount", "单耗待确认", metrics.consumptionPendingCount),
      ]),
      import: progressCard("import", "进口阶段", [
        metricItem("importBatchTotalCount", "进口批次", metrics.importBatchTotalCount),
        metricItem("importInboundConfirmedCount", "已入库", metrics.importInboundConfirmedCount),
        metricItem("pendingImportInboundCount", "待入库", metrics.pendingImportInboundCount, "批", metrics.pendingImportInboundCount > 0 ? "warning" : "normal"),
        metricItem("importPartialInboundCount", "部分入库", metrics.importPartialInboundCount),
      ]),
      outsourcing: progressCard("outsourcing", "外发阶段", [
        metricItem("outsourcingOrderTotalCount", "外发单", metrics.outsourcingOrderTotalCount),
        metricItem("outsourcingIssuedCount", "已外发", metrics.outsourcingIssuedCount),
        metricItem("pendingOutsourcingReturnCount", "待返还", metrics.pendingOutsourcingReturnCount, "单", metrics.pendingOutsourcingReturnCount > 0 ? "warning" : "normal"),
        metricItem("outsourcingAbnormalCount", "异常关闭", metrics.outsourcingAbnormalCount),
      ]),
      production: progressCard("production", "生产阶段", [
        metricItem("productionRecordTotalCount", "生产记录", metrics.productionRecordTotalCount),
        metricItem("pendingProductionProcessCount", "待工艺确认", metrics.pendingProductionProcessCount),
        metricItem("pendingProductionCustomsCount", "待关务确认", metrics.pendingProductionCustomsCount, "条", metrics.pendingProductionCustomsCount > 0 ? "warning" : "normal"),
        metricItem("productionCustomsConfirmedCount", "已关务确认", metrics.productionCustomsConfirmedCount),
        metricItem("productionDifferenceCount", "生产差异预警", metrics.productionDifferenceCount),
      ]),
      export: progressCard("export", "出口阶段", [
        metricItem("exportBatchTotalCount", "出口批次", metrics.exportBatchTotalCount),
        metricItem("pendingExportOutboundCount", "待出库", metrics.pendingExportOutboundCount),
        metricItem("exportOutboundConfirmedCount", "已出库", metrics.exportOutboundConfirmedCount),
        metricItem("exportExportedCount", "已出口", metrics.exportExportedCount),
        metricItem("exportDocumentPendingCount", "报关/单证待补", metrics.exportDocumentPendingCount, "批", metrics.exportDocumentPendingCount > 0 ? "warning" : "normal"),
      ]),
      alerts: progressCard("alerts", "预警阶段", [
        metricItem("alertTotalCount", "预警总数", metrics.alertTotalCount),
        metricItem("alertHighCount", "高风险", metrics.alertHighCount, "条", metrics.alertHighCount > 0 ? "danger" : "normal"),
        metricItem("alertMediumCount", "中风险", metrics.alertMediumCount),
        metricItem("alertLowCount", "低风险", metrics.alertLowCount),
        metricItem("overConsumptionCount", "倒挂类预警", metrics.overConsumptionCount + metrics.negativeBalanceCount + metrics.overExportCount),
        metricItem("bottleneckTotalCount", "当前卡点", metrics.bottleneckTotalCount, "个", metrics.bottleneckOverdueCount > 0 || metrics.bottleneckHighRiskCount > 0 ? "warning" : "normal"),
      ]),
    },
    keyMetrics: [
      metricItem("completionPercent", "P1 主链路完成度", completion.value, "%", completion.value >= 80 ? "normal" : "warning", completion.description),
      metricItem("bottleneckTotalCount", "当前卡点", metrics.bottleneckTotalCount, "个", metrics.bottleneckTotalCount > 0 ? "warning" : "normal"),
      metricItem("bottleneckOverdueCount", "逾期卡点", metrics.bottleneckOverdueCount, "个", metrics.bottleneckOverdueCount > 0 ? "danger" : "normal"),
      metricItem("bottleneckHighRiskCount", "高风险卡点", metrics.bottleneckHighRiskCount, "个", metrics.bottleneckHighRiskCount > 0 ? "danger" : "normal"),
      metricItem("bottleneckUnclearOwnerCount", "责任不清", metrics.bottleneckUnclearOwnerCount, "项", metrics.bottleneckUnclearOwnerCount > 0 ? "warning" : "normal"),
      metricItem("alertHighCount", "高风险预警", metrics.alertHighCount, "条", metrics.alertHighCount > 0 ? "danger" : "normal"),
      metricItem("overdueTaskCount", "逾期任务", metrics.overdueTaskCount, "项", metrics.overdueTaskCount > 0 ? "warning" : "normal"),
      metricItem("highRiskCount", "未关闭高风险", metrics.highRiskCount, "项", metrics.highRiskCount > 0 ? "danger" : "normal"),
    ],
    riskHighlights: buildRiskHighlights(metrics),
    bottlenecks: buildBottlenecks(metrics, view),
    departmentTodos: buildDepartmentTodos(metrics),
    nextFocus: buildNextFocus(metrics, view),
    recentMilestones: (metrics.recentMilestones || []).slice(0, 10),
    boundaryNote: EXECUTIVE_BOUNDARY_NOTE,
    period,
    generatedAt: generatedAtValue,
  };
}

async function resolveManualIds({ manualId, projectId }) {
  if (!projectId) {
    return manualId ? [manualId] : null;
  }

  const manuals = await prisma.processingManual.findMany({
    where: { projectId, deletedAt: null },
    select: { id: true },
  });
  const projectManualIds = manuals.map((manual) => manual.id);

  if (manualId) {
    return projectManualIds.includes(manualId) ? [manualId] : [];
  }

  return projectManualIds;
}

function filterAlertsByManualIds(alerts, manualIds) {
  if (!manualIds) {
    return alerts;
  }

  const idSet = new Set(manualIds);
  return alerts.filter((alert) => alert.manualId && idSet.has(alert.manualId));
}

async function buildAlertMetrics(manualIds, now) {
  const alertData = await loadAlertData();
  const alerts = filterAlertsByManualIds(buildAlertsFromData(alertData, now), manualIds);
  const summary = buildAlertsSummary(alerts);

  return {
    alerts,
    summary,
  };
}

function taskRiskRelatedFilter(manualIds, projectId) {
  if (!manualIds && !projectId) {
    return null;
  }

  const ids = [];
  if (manualIds) {
    ids.push(...manualIds);
  }
  if (projectId) {
    ids.push(projectId);
  }

  return ids.length > 0 ? { relatedEntityId: { in: ids } } : { id: "__none__" };
}

function mapMovementMilestone(movement) {
  return {
    occurredAt: movement.movementAt,
    type: movement.movementType,
    title: `${movement.movementType}：${movement.sourceNo || movement.movementNo}`,
    sourceModule: movement.sourceModule,
    sourceNo: movement.sourceNo || movement.movementNo,
    quantityInfo: `${numberValue(movement.quantity)} ${movement.unit || ""}`.trim(),
  };
}

function mapTaskMilestone(task) {
  return {
    occurredAt: task.updatedAt,
    type: "任务完成",
    title: `任务完成：${task.title}`,
    sourceModule: "tasks",
    sourceNo: task.id,
    quantityInfo: "",
  };
}

function mapRiskMilestone(risk) {
  return {
    occurredAt: risk.updatedAt,
    type: "风险关闭",
    title: `风险关闭：${risk.title}`,
    sourceModule: "risks",
    sourceNo: risk.id,
    quantityInfo: "",
  };
}

function mapExportMilestone(batch) {
  return {
    occurredAt: batch.customsConfirmedAt || batch.updatedAt,
    type: "报关确认",
    title: `报关确认：${batch.exportBatchNo}`,
    sourceModule: "export_batches",
    sourceNo: batch.exportBatchNo,
    quantityInfo: batch.declarationNo || "",
  };
}

async function loadRecentMilestones({ startAt, endAt, manualIds, scope, currentUser }) {
  const manualWhere = withManualFilter({}, manualIds);
  const movementWhere = withMineFilter(
    {
      ...manualWhere,
      movementAt: { gte: startAt, lte: endAt },
      status: { not: "作废" },
    },
    scope,
    [{ confirmedById: currentUser.id }],
  );

  const [movements, tasks, risks, declaredExports] = await Promise.all([
    prisma.inventoryMovement.findMany({
      where: movementWhere,
      orderBy: { movementAt: "desc" },
      take: 10,
    }),
    prisma.taskItem.findMany({
      where: withMineFilter(
        {
          updatedAt: { gte: startAt, lte: endAt },
          status: { in: CLOSED_TASK_STATUSES },
        },
        scope,
        [{ assigneeId: currentUser.id }],
      ),
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    prisma.riskItem.findMany({
      where: withMineFilter(
        {
          updatedAt: { gte: startAt, lte: endAt },
          status: { in: CLOSED_RISK_STATUSES },
        },
        scope,
        [{ ownerId: currentUser.id }],
      ),
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    prisma.exportBatch.findMany({
      where: withMineFilter(
        withManualFilter(
          {
            customsConfirmedAt: { gte: startAt, lte: endAt },
            customsDeclarationStatus: "已报关",
            deletedAt: null,
          },
          manualIds,
        ),
        scope,
        [{ customsConfirmedById: currentUser.id }],
      ),
      orderBy: { customsConfirmedAt: "desc" },
      take: 5,
    }),
  ]);

  return [
    ...movements.map(mapMovementMilestone),
    ...tasks.map(mapTaskMilestone),
    ...risks.map(mapRiskMilestone),
    ...declaredExports.map(mapExportMilestone),
  ]
    .sort((left, right) => new Date(right.occurredAt) - new Date(left.occurredAt))
    .slice(0, 10);
}

async function loadExecutiveMetrics({ query, currentUser, generatedAt = new Date() }) {
  const { manualId, projectId, period, scope } = query;
  const manualIds = await resolveManualIds({ manualId, projectId });
  const startAt = startOfDay(period.dateFrom);
  const endAt = endOfDay(period.dateTo);
  const now = generatedAt;
  const thirtyDaysFromNow = addDays(now, 30);
  const fifteenDaysFromNow = addDays(now, 15);
  const manualRecordWhere = withManualFilter({ deletedAt: null }, manualIds, "id");
  const manualScopedWhere = withManualFilter({ deletedAt: null }, manualIds);
  const taskRiskFilter = taskRiskRelatedFilter(manualIds, projectId);

  const { alerts, summary: alertSummary } = await buildAlertMetrics(manualIds, now);
  const bottleneckPayload = buildBottleneckPayload(
    await loadBottleneckData({ manualId, projectId }),
    { status: "all", limit: 500, ...(scope === "mine" ? { ownerId: currentUser.id } : {}) },
    now,
  );

  const baseTaskWhere = taskRiskFilter ? andWhere({ deletedAt: null }, taskRiskFilter) : { deletedAt: null };
  const baseRiskWhere = taskRiskFilter ? andWhere({ deletedAt: null }, taskRiskFilter) : { deletedAt: null };

  const [
    manualTotalCount,
    activeManualCount,
    manualExpiringCount,
    manualCriticalExpiringCount,
    documentPendingCount,
    consumptionPendingCount,
    importBatchTotalCount,
    importInboundConfirmedCount,
    pendingImportInboundCount,
    importPartialInboundCount,
    outsourcingOrderTotalCount,
    outsourcingIssuedCount,
    outsourcingReturnConfirmedCount,
    pendingOutsourcingReturnCount,
    outsourcingAbnormalCount,
    productionRecordTotalCount,
    pendingProductionProcessCount,
    pendingProductionCustomsCount,
    productionCustomsConfirmedCount,
    exportBatchTotalCount,
    pendingExportOutboundCount,
    exportOutboundConfirmedCount,
    exportExportedCount,
    exportDocumentPendingCount,
    overdueTaskCount,
    highRiskCount,
    taskCount,
    riskCount,
    recentMilestones,
  ] = await Promise.all([
    prisma.processingManual.count({ where: manualRecordWhere }),
    prisma.processingManual.count({
      where: {
        ...manualRecordWhere,
        status: { notIn: ACTIVE_MANUAL_EXCLUDED_STATUSES },
      },
    }),
    prisma.processingManual.count({
      where: {
        ...manualRecordWhere,
        status: { notIn: ACTIVE_MANUAL_EXCLUDED_STATUSES },
        OR: [
          { validTo: { gte: now, lte: thirtyDaysFromNow } },
          { verificationDeadline: { gte: now, lte: thirtyDaysFromNow } },
        ],
      },
    }),
    prisma.processingManual.count({
      where: {
        ...manualRecordWhere,
        status: { notIn: ACTIVE_MANUAL_EXCLUDED_STATUSES },
        OR: [
          { validTo: { gte: now, lte: fifteenDaysFromNow } },
          { verificationDeadline: { gte: now, lte: fifteenDaysFromNow } },
        ],
      },
    }),
    prisma.manualDocumentChecklist.count({
      where: withMineFilter(
        withManualFilter(
          {
            deletedAt: null,
            preparationStatus: { notIn: COMPLETED_DOCUMENT_STATUSES },
          },
          manualIds,
        ),
        scope,
        [{ responsibleUserId: currentUser.id }],
      ),
    }),
    prisma.consumption.count({
      where: withManualFilter(
        {
          deletedAt: null,
          OR: [
            { processConfirmationStatus: { not: "已确认" } },
            { customsConfirmationStatus: { not: "已确认" } },
          ],
        },
        manualIds,
      ),
    }),
    prisma.importBatch.count({ where: manualScopedWhere }),
    prisma.importBatch.count({ where: { ...manualScopedWhere, inboundStatus: "已入库" } }),
    prisma.importBatch.count({
      where: {
        ...manualScopedWhere,
        inboundStatus: { notIn: ["已入库", "作废"] },
      },
    }),
    prisma.importBatch.count({ where: { ...manualScopedWhere, inboundStatus: "部分入库" } }),
    prisma.outsourcingOrder.count({ where: manualScopedWhere }),
    prisma.outsourcingOrder.count({
      where: {
        ...manualScopedWhere,
        issueItems: { some: { inventoryMovementId: { not: null } } },
      },
    }),
    prisma.outsourcingOrder.count({
      where: {
        ...manualScopedWhere,
        returnItems: { some: { inventoryMovementId: { not: null } } },
      },
    }),
    prisma.outsourcingOrder.count({
      where: {
        ...manualScopedWhere,
        issueItems: { some: { inventoryMovementId: { not: null } } },
        status: { notIn: ["已完成", "异常", "作废"] },
        returnItems: { none: { inventoryMovementId: { not: null } } },
      },
    }),
    prisma.outsourcingOrder.count({ where: { ...manualScopedWhere, status: "异常" } }),
    prisma.productionRecord.count({ where: manualScopedWhere }),
    prisma.productionRecord.count({
      where: {
        ...manualScopedWhere,
        processConfirmStatus: { not: "已确认" },
        status: { notIn: ["异常", "作废"] },
      },
    }),
    prisma.productionRecord.count({
      where: {
        ...manualScopedWhere,
        customsConfirmStatus: { not: "已确认" },
        status: { notIn: ["异常", "作废"] },
      },
    }),
    prisma.productionRecord.count({ where: { ...manualScopedWhere, customsConfirmStatus: "已确认" } }),
    prisma.exportBatch.count({ where: manualScopedWhere }),
    prisma.exportBatch.count({
      where: {
        ...manualScopedWhere,
        exportStatus: { notIn: ["已出库", "已出口", "异常", "作废"] },
      },
    }),
    prisma.exportBatch.count({
      where: {
        ...manualScopedWhere,
        exportStatus: { in: ["已出库", "已出口"] },
      },
    }),
    prisma.exportBatch.count({ where: { ...manualScopedWhere, exportStatus: "已出口" } }),
    prisma.exportBatch.count({
      where: {
        ...manualScopedWhere,
        exportStatus: { in: ["已出库", "已出口"] },
        OR: [
          { customsDeclarationStatus: { not: "已报关" } },
          { documentStatus: { notIn: COMPLETED_EXPORT_DOCUMENT_STATUSES } },
        ],
      },
    }),
    prisma.taskItem.count({
      where: withMineFilter(
        {
          ...baseTaskWhere,
          status: { notIn: CLOSED_TASK_STATUSES },
          dueDate: { lt: now },
        },
        scope,
        [{ assigneeId: currentUser.id }],
      ),
    }),
    prisma.riskItem.count({
      where: withMineFilter(
        {
          ...baseRiskWhere,
          status: { notIn: CLOSED_RISK_STATUSES },
          riskLevel: { in: HIGH_RISK_LEVELS },
        },
        scope,
        [{ ownerId: currentUser.id }],
      ),
    }),
    prisma.taskItem.count({ where: baseTaskWhere }),
    prisma.riskItem.count({ where: baseRiskWhere }),
    loadRecentMilestones({ startAt, endAt, manualIds, scope, currentUser }),
  ]);

  const periodMovements = await prisma.inventoryMovement.findMany({
    where: {
      ...withManualFilter({}, manualIds),
      movementAt: { gte: startAt, lte: endAt },
      status: { not: "作废" },
    },
    select: { movementType: true, quantity: true },
  });

  const movementSummary = periodMovements.reduce((summary, movement) => {
    const current = summary[movement.movementType] || { count: 0, quantity: 0 };
    current.count += 1;
    current.quantity += numberValue(movement.quantity);
    summary[movement.movementType] = current;
    return summary;
  }, {});

  return {
    manualTotalCount,
    activeManualCount,
    manualExpiringCount,
    manualCriticalExpiringCount,
    documentPendingCount,
    consumptionPendingCount,
    importBatchTotalCount,
    importInboundConfirmedCount,
    pendingImportInboundCount,
    importPartialInboundCount,
    outsourcingOrderTotalCount,
    outsourcingIssuedCount,
    outsourcingReturnConfirmedCount,
    pendingOutsourcingReturnCount,
    outsourcingAbnormalCount,
    productionRecordTotalCount,
    pendingProductionProcessCount,
    pendingProductionCustomsCount,
    productionCustomsConfirmedCount,
    productionDifferenceCount: alertSummary.productionDifferenceCount || 0,
    exportBatchTotalCount,
    pendingExportOutboundCount,
    exportOutboundConfirmedCount,
    exportExportedCount,
    exportDocumentPendingCount,
    alertTotalCount: alertSummary.totalAlertCount || 0,
    alertHighCount: alertSummary.highAlertCount || 0,
    alertMediumCount: alertSummary.mediumAlertCount || 0,
    alertLowCount: alertSummary.lowAlertCount || 0,
    negativeBalanceCount: alertSummary.negativeBalanceCount || 0,
    overExportCount: alertSummary.overExportCount || 0,
    overConsumptionCount: alertSummary.overConsumptionCount || 0,
    documentMissingCount: alertSummary.documentMissingCount || 0,
    timeRiskCount: alertSummary.timeRiskCount || 0,
    overdueTaskCount,
    highRiskCount,
    taskRiskEntryAvailableCount: taskCount + riskCount,
    alertsQueryableCount: 1,
    recentMilestones,
    topAlerts: alerts.slice(0, 5),
    movementSummary,
    bottleneckTotalCount: bottleneckPayload.summary.total || 0,
    bottleneckOverdueCount: bottleneckPayload.summary.overdue || 0,
    bottleneckDueSoonCount: bottleneckPayload.summary.dueSoon || 0,
    bottleneckHighRiskCount: bottleneckPayload.summary.highRisk || 0,
    bottleneckUnclearOwnerCount: bottleneckPayload.summary.unclearOwner || 0,
    bottleneckItems: bottleneckPayload.items || [],
    bottleneckDepartmentCounts: bottleneckPayload.summary.byDepartment || [],
  };
}

async function handleDashboardExecutiveApi(req, res, path, url, _readJson, apiPrefix = "/api/v1") {
  if (path !== `${apiPrefix}/dashboard/executive-overview`) {
    return false;
  }

  const currentUser = await getAuthenticatedUser(req);
  ensureRole(currentUser, USER_ROLES);

  if (req.method !== "GET") {
    fail(res, 405, "METHOD_NOT_ALLOWED", "方法不允许。");
    return true;
  }

  try {
    const query = normalizeExecutiveOverviewQuery(url);
    const generatedAt = new Date();
    const metrics = await loadExecutiveMetrics({ query, currentUser, generatedAt });
    const overview = buildExecutiveOverviewFromMetrics({
      period: query.period,
      generatedAt: generatedAt.toISOString(),
      metrics,
      view: query.view,
    });

    ok(res, { ...overview, scope: query.scope, view: query.view });
  } catch (error) {
    if (error.statusCode) {
      fail(res, error.statusCode, error.code || "BAD_REQUEST", error.message);
      return true;
    }

    throw error;
  }

  return true;
}

module.exports = {
  buildExecutiveHeadline,
  buildExecutiveOverallStatus,
  buildExecutiveOverviewFromMetrics,
  getDefaultExecutivePeriod,
  handleDashboardExecutiveApi,
  normalizeExecutiveOverviewQuery,
};
