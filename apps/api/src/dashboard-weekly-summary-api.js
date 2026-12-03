const { prisma } = require("./db");
const { fail, ok } = require("./response");
const { requirePermission } = require("./access-control-service");
const { USER_ROLES, ensureRole, getAuthenticatedUser } = require("./auth");
const { buildAlertsFromData, buildAlertsSummary, loadAlertData } = require("./p1-alerts-api");
const { buildBottleneckPayload, loadBottleneckData } = require("./bottleneck-api");

const CLOSED_TASK_STATUSES = ["已完成", "取消"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解"];
const COMPLETED_DOCUMENT_STATUSES = ["已完成", "已提交", "已确认", "已齐全", "不适用"];
const COMPLETED_EXPORT_DOCUMENT_STATUSES = ["已齐全", "已提交", "不适用"];
const CLOSED_MANUAL_STATUSES = ["已核销", "已关闭", "关闭", "作废", "停用"];
const VALID_SCOPES = ["all", "mine"];
const VALID_ROLE_VIEWS = ["management", "business", "customs", "warehouse", "production", "default"];

const ZERO_METRICS = {
  newManualCount: 0,
  newImportBatchCount: 0,
  newTaskCount: 0,
  closedTaskCount: 0,
  newRiskCount: 0,
  closedRiskCount: 0,
  importInboundConfirmedCount: 0,
  outsourcingIssueConfirmedCount: 0,
  outsourcingReturnConfirmedCount: 0,
  productionCustomsConfirmedCount: 0,
  exportOutboundConfirmedCount: 0,
  exportDeclaredCount: 0,
  exportDocumentUpdatedCount: 0,
  alertTotalCount: 0,
  alertHighCount: 0,
  negativeBalanceCount: 0,
  overConsumptionCount: 0,
  outsourcingPendingReturnAlertCount: 0,
  productionDifferenceCount: 0,
  exportDocumentPendingAlertCount: 0,
  timeRiskCount: 0,
  documentMissingCount: 0,
  overdueTaskCount: 0,
  highRiskCount: 0,
  documentPendingCount: 0,
  manualExpiringCount: 0,
  pendingImportInboundCount: 0,
  pendingOutsourcingReturnCount: 0,
  pendingProductionCustomsCount: 0,
  pendingExportOutboundCount: 0,
  exportDocumentPendingCount: 0,
  bottleneckTotalCount: 0,
  bottleneckOverdueCount: 0,
  bottleneckDueSoonCount: 0,
  bottleneckHighRiskCount: 0,
  bottleneckUnclearOwnerCount: 0,
};

function pad2(value) {
  return String(value).padStart(2, "0");
}

function toDateString(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function getDefaultWeeklyPeriod(now = new Date()) {
  const date = new Date(now);
  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diffToMonday);
  return {
    startDate: toDateString(date),
    endDate: toDateString(new Date(now)),
  };
}

function parseDateOnly(value, fieldName) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const error = new Error(`${fieldName} 日期格式应为 YYYY-MM-DD`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime()) || toDateString(date) !== value) {
    const error = new Error(`${fieldName} 日期格式应为 YYYY-MM-DD`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return date;
}

function getPeriodBounds(period) {
  const startAt = parseDateOnly(period.startDate, "startDate");
  const endDate = parseDateOnly(period.endDate, "endDate");
  const endAt = new Date(endDate);
  endAt.setHours(23, 59, 59, 999);
  return { startAt, endAt };
}

function inferWeeklyRoleView(user) {
  if (user?.role === "系统管理员") return "management";
  if (user?.role === "业务") return "business";
  if (user?.role === "关务") return "customs";
  if (user?.role === "工艺") return "production";
  return "default";
}

function normalizeWeeklySummaryQuery(url, currentUser, now = new Date()) {
  const defaults = getDefaultWeeklyPeriod(now);
  const startDate = url.searchParams.get("startDate") || defaults.startDate;
  const endDate = url.searchParams.get("endDate") || defaults.endDate;
  const startAt = parseDateOnly(startDate, "startDate");
  const endAt = parseDateOnly(endDate, "endDate");
  if (startAt > endAt) {
    const error = new Error("开始日期不能晚于结束日期");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const scope = VALID_SCOPES.includes(url.searchParams.get("scope")) ? url.searchParams.get("scope") : "all";
  const requestedRoleView = url.searchParams.get("roleView");
  const roleView = VALID_ROLE_VIEWS.includes(requestedRoleView) ? requestedRoleView : inferWeeklyRoleView(currentUser);

  return {
    period: { startDate, endDate },
    scope,
    roleView,
  };
}

function inPeriod(field, startAt, endAt) {
  return { [field]: { gte: startAt, lte: endAt } };
}

function maybeMine(where, scope, filters) {
  if (scope !== "mine") return where;
  return { AND: [where, { OR: filters }] };
}

function buildWeeklyHeadline(metrics = {}) {
  const values = { ...ZERO_METRICS, ...metrics };
  if (values.alertHighCount > 0) {
    return `本周保税闭环已形成关键节点记录，当前存在 ${values.alertHighCount} 条高风险预警，建议优先复核数量倒挂和资料状态。`;
  }
  if (values.overdueTaskCount > 0) {
    return `本周业务链路持续推进，当前存在 ${values.overdueTaskCount} 项逾期任务，建议责任部门优先处理。`;
  }
  if (values.exportOutboundConfirmedCount > 0) {
    return "本周已发生出口出库确认，建议同步核对库存流水、手册余额和单证状态。";
  }
  return "本周保税闭环运行平稳，暂无高风险预警，建议持续维护资料和库存流水。";
}

function pushMetricItem(items, metricKey, metrics, title, description, level = "低") {
  const value = Number(metrics[metricKey] || 0);
  if (value <= 0) return;
  items.push({ key: metricKey, title, value, description, level });
}

function buildProgressSummary(metrics) {
  const items = [];
  pushMetricItem(items, "newManualCount", metrics, "新增手册", "本周新增进料加工手册。");
  pushMetricItem(items, "newImportBatchCount", metrics, "新增进口批次", "本周新增保税进口批次。");
  pushMetricItem(items, "importInboundConfirmedCount", metrics, "确认进口入库", "本周已确认进口入库并生成库存流水。");
  pushMetricItem(items, "outsourcingIssueConfirmedCount", metrics, "确认外发出库", "本周已确认外发出库。");
  pushMetricItem(items, "outsourcingReturnConfirmedCount", metrics, "确认外发返还", "本周已确认外发返还入库。");
  pushMetricItem(items, "productionCustomsConfirmedCount", metrics, "生产关务确认", "本周已完成生产关务确认。");
  pushMetricItem(items, "exportOutboundConfirmedCount", metrics, "确认出口出库", "本周已确认出口出库。");
  pushMetricItem(items, "newTaskCount", metrics, "新增任务", "本周新增协同任务。");
  pushMetricItem(items, "closedTaskCount", metrics, "关闭任务", "本周完成或取消任务。");
  pushMetricItem(items, "newRiskCount", metrics, "新增风险", "本周新增风险事项。");
  pushMetricItem(items, "closedRiskCount", metrics, "关闭风险", "本周关闭或缓解风险事项。");
  return items;
}

function buildKeyActions(metrics) {
  const items = [];
  pushMetricItem(items, "importInboundConfirmedCount", metrics, "进口入库确认", "生成进口入库库存流水并重算手册余额。", "中");
  pushMetricItem(items, "outsourcingIssueConfirmedCount", metrics, "外发出库确认", "生成外发出库库存流水并重算手册余额。", "中");
  pushMetricItem(items, "outsourcingReturnConfirmedCount", metrics, "外发返还入库确认", "生成外发返还入库库存流水并重算手册余额。", "中");
  pushMetricItem(items, "productionCustomsConfirmedCount", metrics, "生产关务确认", "生成生产领用出库和生产产出入库库存流水。", "中");
  pushMetricItem(items, "exportOutboundConfirmedCount", metrics, "出口出库确认", "生成出口出库库存流水并重算手册余额。", "高");
  pushMetricItem(items, "exportDeclaredCount", metrics, "出口报关确认", "更新报关状态和报关单号，不生成库存流水。", "中");
  pushMetricItem(items, "exportDocumentUpdatedCount", metrics, "单证状态推进", "更新出口单证准备或提交状态，不生成正式单证。", "低");
  return items;
}

function buildPendingItems(metrics) {
  const items = [];
  pushMetricItem(items, "pendingImportInboundCount", metrics, "待入库进口批次", "请跟进进口批次到货和入库确认。", "中");
  pushMetricItem(items, "pendingOutsourcingReturnCount", metrics, "待返还外发加工", "请跟进外发单位返还进度。", "中");
  pushMetricItem(items, "pendingProductionCustomsCount", metrics, "待关务确认生产记录", "请关务复核生产投入产出并确认库存流水。", "中");
  pushMetricItem(items, "pendingExportOutboundCount", metrics, "待出口出库批次", "请业务和仓库确认出口批次出库计划。", "中");
  pushMetricItem(items, "exportDocumentPendingCount", metrics, "报关/单证待补", "请关务补充报关和单证状态。", "中");
  pushMetricItem(items, "overdueTaskCount", metrics, "逾期任务", "请责任人优先处理逾期任务。", "高");
  pushMetricItem(items, "highRiskCount", metrics, "未关闭高风险事项", "请责任部门复核并推进风险处置。", "高");
  pushMetricItem(items, "documentPendingCount", metrics, "资料缺失或未完成", "请责任部门补齐手册资料或附件台账。", "中");
  pushMetricItem(items, "bottleneckTotalCount", metrics, "当前卡点", "请按卡点管理查看责任部门、责任人和截止时间。", "中");
  pushMetricItem(items, "bottleneckOverdueCount", metrics, "逾期卡点", "请优先处理已超过截止时间的卡点。", "高");
  pushMetricItem(items, "bottleneckUnclearOwnerCount", metrics, "责任不清事项", "请明确责任部门或责任人后再推进。", "中");
  return items;
}

function buildRiskSummary(metrics) {
  const items = [];
  pushMetricItem(items, "alertTotalCount", metrics, "倒挂预警总数", "当前规则型倒挂预警数量。", "中");
  pushMetricItem(items, "alertHighCount", metrics, "高风险预警", "当前需要优先复核的高风险预警。", "高");
  pushMetricItem(items, "negativeBalanceCount", metrics, "手册余额为负", "存在手册余额或当前库存为负的物料。", "高");
  pushMetricItem(items, "overConsumptionCount", metrics, "数量倒挂", "减少方向流水累计大于增加方向流水。", "高");
  pushMetricItem(items, "outsourcingPendingReturnAlertCount", metrics, "外发未返还", "外发已出库但返还入库未完成。", "中");
  pushMetricItem(items, "productionDifferenceCount", metrics, "生产差异", "生产投入产出差异需要工艺和关务复核。", "中");
  pushMetricItem(items, "exportDocumentPendingAlertCount", metrics, "出口报关/单证待补", "出口已出库或已出口但报关或单证未完成。", "中");
  pushMetricItem(items, "timeRiskCount", metrics, "手册临期", "手册有效期或核销截止日期临近。", "中");
  pushMetricItem(items, "documentMissingCount", metrics, "资料/附件缺失", "必需资料或关键附件状态不完整。", "中");
  pushMetricItem(items, "highRiskCount", metrics, "系统高风险事项", "人工登记的高风险事项尚未关闭。", "高");
  pushMetricItem(items, "bottleneckHighRiskCount", metrics, "高风险卡点", "卡点管理中需要管理层或责任部门优先处理的事项。", "高");
  return items;
}

function buildNextActions(roleView, metrics) {
  const values = { ...ZERO_METRICS, ...metrics };
  const base = [];
  if (values.alertHighCount > 0) base.push({ key: "review-high-alerts", title: "复核高风险预警", description: "请关务优先复核高风险倒挂预警。", level: "高" });
  if (values.overdueTaskCount > 0) base.push({ key: "handle-overdue-tasks", title: "处理逾期任务", description: "请责任人处理逾期任务和未关闭风险。", level: "高" });
  if (values.bottleneckOverdueCount > 0) base.push({ key: "handle-overdue-bottlenecks", title: "处理逾期卡点", description: "请责任部门优先处理卡点管理中的逾期事项。", level: "高" });
  if (values.bottleneckUnclearOwnerCount > 0) base.push({ key: "assign-bottleneck-owners", title: "明确卡点责任人", description: "请试用组织人或管理人员补齐责任不清事项的责任部门和责任人。", level: "中" });
  if (values.exportDocumentPendingCount > 0) base.push({ key: "follow-export-documents", title: "跟进出口单证", description: "请业务和关务跟进出口批次报关和单证状态。", level: "中" });
  if (values.pendingProductionCustomsCount > 0 || values.productionDifferenceCount > 0) {
    base.push({ key: "review-production", title: "复核生产差异", description: "请生产/工艺补充生产损耗说明，并配合关务确认。", level: "中" });
  }

  const roleActions = {
    management: { key: "management-focus", title: "管理层关注卡点", description: "请管理人员关注高风险预警、逾期任务和跨部门卡点。", level: "中" },
    business: { key: "business-focus", title: "业务跟进出货节奏", description: "请业务跟进出口批次、客户沟通和单证状态。", level: "中" },
    customs: { key: "customs-focus", title: "关务复核合规资料", description: "请关务复核手册、单耗、报关状态和倒挂预警。", level: "中" },
    warehouse: { key: "warehouse-focus", title: "仓库核对库存流水", description: "请仓库核对已生成库存流水的出入库记录和库存地点。", level: "中" },
    production: { key: "production-focus", title: "生产/工艺补充损耗", description: "请生产/工艺补充损耗说明，并复核生产投入产出差异。", level: "中" },
    default: { key: "default-focus", title: "持续维护主闭环", description: "请相关责任人持续维护资料、库存流水和业务状态。", level: "低" },
  };

  const actions = [...base, roleActions[roleView] || roleActions.default];
  return Array.from(new Map(actions.map((item) => [item.key, item])).values());
}

function buildWeeklySummaryFromMetrics({ period, roleView = "default", scope = "all", generatedAt = new Date(), metrics = {} }) {
  const normalizedMetrics = { ...ZERO_METRICS, ...metrics };
  const sources = pendingSources(scope, "", generatedAt);
  return {
    period,
    headline: buildWeeklyHeadline(normalizedMetrics),
    progressSummary: buildProgressSummary(normalizedMetrics),
    keyActions: buildKeyActions(normalizedMetrics),
    pendingItems: buildPendingItems(normalizedMetrics).map(item => ({
      ...item, detailPage: sources[item.key]?.page || "bottlenecks",
    })),
    riskSummary: buildRiskSummary(normalizedMetrics),
    nextActions: buildNextActions(roleView, normalizedMetrics),
    metrics: normalizedMetrics,
    scope,
    roleView,
    generatedAt: generatedAt.toISOString(),
  };
}

async function countInventoryMovement(movementType, startAt, endAt, scope, currentUser) {
  return prisma.inventoryMovement.count({
    where: {
      deletedAt: null,
      status: { not: "作废" },
      movementType,
      movementAt: { gte: startAt, lte: endAt },
      ...(scope === "mine" ? { confirmedById: currentUser.id } : {}),
    },
  });
}

// Counts and paginated detail reads use the same status and responsibility predicates.
function pendingSources(scope, userId, now) {
  function source(model, module, page, label, states, where, owners, due) {
    return { model, module, page, label, states, due, where: maybeMine({ deletedAt: null, ...where }, scope, owners.map(field => ({ [field]: userId }))) };
  }
  const customs = ["customsConfirmedById"];
  const confirmations = ["processConfirmedById", "customsConfirmedById"];
  return {
    pendingImportInboundCount: source("importBatch", "import", "p1-import-batches", "importBatchNo", ["inboundStatus"], { inboundStatus: { not: "已入库" } }, ["purchaseOwnerId", "customsOwnerId", "warehouseOwnerId"]),
    pendingOutsourcingReturnCount: source("outsourcingOrder", "outsourcing", "p1-outsourcing-orders", "outsourcingNo", ["status"], {
      status: { notIn: ["已返还", "异常", "异常关闭", "作废"] },
      issueItems: { some: { deletedAt: null, inventoryMovementId: { not: null } } },
    }, confirmations),
    pendingProductionCustomsCount: source("productionRecord", "production", "p1-production-records", "productionNo", ["customsConfirmStatus"], {
      customsConfirmStatus: { not: "已确认" }, status: { notIn: ["异常", "作废"] },
    }, confirmations),
    pendingExportOutboundCount: source("exportBatch", "export", "p1-export-batches", "exportBatchNo", ["exportStatus"], { exportStatus: "待出库" }, customs),
    exportDocumentPendingCount: source("exportBatch", "export", "p1-export-batches", "exportBatchNo", ["customsDeclarationStatus", "documentStatus"], {
      exportStatus: { in: ["已出库", "已出口"] },
      OR: [{ customsDeclarationStatus: { not: "已报关" } }, { documentStatus: { notIn: COMPLETED_EXPORT_DOCUMENT_STATUSES } }],
    }, customs),
    overdueTaskCount: source("taskItem", "task", "tasks", "title", ["status"], { dueDate: { lt: now }, status: { notIn: CLOSED_TASK_STATUSES } }, ["assigneeId"], "dueDate"),
    highRiskCount: source("riskItem", "risk", "risks", "title", ["riskLevel", "status"], { riskLevel: "高", status: { notIn: CLOSED_RISK_STATUSES } }, ["ownerId"]),
    documentPendingCount: source("manualDocumentChecklist", "document", "manual-documents", "documentName", ["preparationStatus"], {
      preparationStatus: { notIn: COMPLETED_DOCUMENT_STATUSES },
    }, ["responsibleUserId"], "deadline"),
  };
}

const bottleneckMatches = new Map([
  ["bottleneckTotalCount", () => true],
  ["bottleneckOverdueCount", item => item.status === "逾期"],
  ["bottleneckUnclearOwnerCount", item => !item.ownerId || item.department === "责任不清"],
]);

async function readWeeklyPending(metric, url, query, currentUser, now) {
  const page = Number(url.searchParams.get("page") || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw Object.assign(new Error("页码无效"), { statusCode: 400 });
  const pageSize = 20;
  const offset = (page - 1) * pageSize;
  if (bottleneckMatches.has(metric)) {
    await requirePermission(currentUser, "page.bottlenecks");
    const { items } = buildBottleneckPayload(await loadBottleneckData({ ownerId: query.scope === "mine" ? currentUser.id : "" }), {
      status: "all", limit: Number.MAX_SAFE_INTEGER, ownerId: query.scope === "mine" ? currentUser.id : "",
    }, now);
    const matched = items.filter(bottleneckMatches.get(metric));
    return { total: matched.length, page, pageSize, items: matched.slice(offset, offset + pageSize).map(item => ({
      id: item.id, sourceId: item.sourceId, sourceModule: item.sourceModule, title: item.title,
      detail: [item.reason, item.department, item.ownerName || "责任人待定"].filter(Boolean).join(" · "), deadline: item.deadline,
    })) };
  }
  const sources = pendingSources(query.scope, currentUser.id, now);
  if (!Object.hasOwn(sources, metric)) throw Object.assign(new Error("待办分类无效"), { statusCode: 400 });
  const source = sources[metric];
  await requirePermission(currentUser, "page." + source.page);
  const fields = ["id", source.label, ...source.states, source.due].filter(Boolean);
  const [total, rows] = await prisma.$transaction([
    prisma[source.model].count({ where: source.where }),
    prisma[source.model].findMany({ where: source.where, select: Object.fromEntries(fields.map(field => [field, true])),
      orderBy: [{ [source.due || source.label]: "asc" }, { id: "asc" }], skip: offset, take: pageSize }),
  ]);
  return { total, page, pageSize, items: rows.map(row => ({
    id: row.id, sourceId: row.id, sourceModule: source.module, title: row[source.label],
    detail: source.states.map(field => row[field]).filter(Boolean).join(" · "), deadline: source.due ? row[source.due] : null,
  })) };
}

async function loadWeeklyMetrics({ period, scope, currentUser, generatedAt }) {
  const { startAt, endAt } = getPeriodBounds(period);
  const within30Days = new Date(generatedAt);
  within30Days.setDate(within30Days.getDate() + 30);
  const userId = currentUser.id;

  const alertSummaryPromise = loadAlertData()
    .then((data) => buildAlertsSummary(buildAlertsFromData(data), generatedAt));
  const pending = pendingSources(scope, userId, generatedAt);
  const pendingCounts = Promise.all(Object.entries(pending).map(async ([key, source]) => [key, await prisma[source.model].count({ where: source.where })])).then(Object.fromEntries);
  const bottleneckSummaryPromise = loadBottleneckData({ ownerId: scope === "mine" ? currentUser.id : "" })
    .then((data) =>
      buildBottleneckPayload(
        data,
        { status: "all", limit: 500, ...(scope === "mine" ? { ownerId: currentUser.id } : {}) },
        generatedAt,
      ).summary,
    );

  const [
    newManualCount,
    newImportBatchCount,
    newTaskCount,
    closedTaskCount,
    newRiskCount,
    closedRiskCount,
    importInboundConfirmedCount,
    outsourcingIssueConfirmedCount,
    outsourcingReturnConfirmedCount,
    productionCustomsConfirmedCount,
    exportOutboundConfirmedCount,
    exportDeclaredCount,
    exportDocumentUpdatedCount,
    pendingMetrics,
    manualExpiringCount,
    alertSummary,
    bottleneckSummary,
  ] = await Promise.all([
    prisma.processingManual.count({
      where: { deletedAt: null, ...inPeriod("createdAt", startAt, endAt), ...(scope === "mine" ? { id: "__none__" } : {}) },
    }),
    prisma.importBatch.count({
      where: maybeMine({ deletedAt: null, ...inPeriod("createdAt", startAt, endAt) }, scope, [
        { purchaseOwnerId: userId },
        { customsOwnerId: userId },
        { warehouseOwnerId: userId },
      ]),
    }),
    prisma.taskItem.count({
      where: maybeMine({ deletedAt: null, ...inPeriod("createdAt", startAt, endAt) }, scope, [{ assigneeId: userId }]),
    }),
    prisma.taskItem.count({
      where: maybeMine({ deletedAt: null, status: { in: CLOSED_TASK_STATUSES }, ...inPeriod("updatedAt", startAt, endAt) }, scope, [{ assigneeId: userId }]),
    }),
    prisma.riskItem.count({
      where: maybeMine({ deletedAt: null, ...inPeriod("createdAt", startAt, endAt) }, scope, [{ ownerId: userId }]),
    }),
    prisma.riskItem.count({
      where: maybeMine({ deletedAt: null, status: { in: CLOSED_RISK_STATUSES }, ...inPeriod("updatedAt", startAt, endAt) }, scope, [{ ownerId: userId }]),
    }),
    countInventoryMovement("进口入库", startAt, endAt, scope, currentUser),
    countInventoryMovement("外发出库", startAt, endAt, scope, currentUser),
    countInventoryMovement("外发返还入库", startAt, endAt, scope, currentUser),
    prisma.productionRecord.count({
      where: maybeMine({ deletedAt: null, customsConfirmStatus: "已确认", ...inPeriod("customsConfirmedAt", startAt, endAt) }, scope, [
        { processConfirmedById: userId },
        { customsConfirmedById: userId },
      ]),
    }),
    countInventoryMovement("出口出库", startAt, endAt, scope, currentUser),
    prisma.exportBatch.count({
      where: maybeMine({ deletedAt: null, customsDeclarationStatus: "已报关", ...inPeriod("customsConfirmedAt", startAt, endAt) }, scope, [
        { customsConfirmedById: userId },
      ]),
    }),
    prisma.exportBatch.count({
      where: maybeMine({ deletedAt: null, documentStatus: { not: "待准备" }, ...inPeriod("updatedAt", startAt, endAt) }, scope, [
        { customsConfirmedById: userId },
      ]),
    }),
    pendingCounts,
    prisma.processingManual.count({
      where: {
        deletedAt: null,
        status: { notIn: CLOSED_MANUAL_STATUSES },
        validTo: { gte: generatedAt, lte: within30Days },
        ...(scope === "mine" ? { id: "__none__" } : {}),
      },
    }),
    alertSummaryPromise,
    bottleneckSummaryPromise,
  ]);

  return {
    newManualCount,
    newImportBatchCount,
    newTaskCount,
    closedTaskCount,
    newRiskCount,
    closedRiskCount,
    importInboundConfirmedCount,
    outsourcingIssueConfirmedCount,
    outsourcingReturnConfirmedCount,
    productionCustomsConfirmedCount,
    exportOutboundConfirmedCount,
    exportDeclaredCount,
    exportDocumentUpdatedCount,
    ...pendingMetrics,
    manualExpiringCount,
    alertTotalCount: alertSummary.totalAlertCount || 0,
    alertHighCount: alertSummary.highAlertCount || 0,
    negativeBalanceCount: alertSummary.negativeBalanceCount || 0,
    overConsumptionCount: alertSummary.overConsumptionCount || 0,
    outsourcingPendingReturnAlertCount: alertSummary.outsourcingPendingReturnCount || 0,
    productionDifferenceCount: alertSummary.productionDifferenceCount || 0,
    exportDocumentPendingAlertCount: alertSummary.documentPendingCount || 0,
    timeRiskCount: alertSummary.timeRiskCount || 0,
    documentMissingCount: alertSummary.documentMissingCount || 0,
    bottleneckTotalCount: bottleneckSummary.total || 0,
    bottleneckOverdueCount: bottleneckSummary.overdue || 0,
    bottleneckDueSoonCount: bottleneckSummary.dueSoon || 0,
    bottleneckHighRiskCount: bottleneckSummary.highRisk || 0,
    bottleneckUnclearOwnerCount: bottleneckSummary.unclearOwner || 0,
  };
}

async function getWeeklySummary(req, res, url) {
  const currentUser = await getAuthenticatedUser(req);
  ensureRole(currentUser, USER_ROLES);
  await requirePermission(currentUser, "page.weekly-summary");
  const generatedAt = new Date();
  const query = normalizeWeeklySummaryQuery(url, currentUser, generatedAt);
  if (url.searchParams.has("pending")) {
    const asOf = url.searchParams.get("asOf") ? new Date(url.searchParams.get("asOf")) : generatedAt;
    if (!Number.isFinite(asOf.getTime()) || asOf > generatedAt) throw Object.assign(new Error("统计时间无效"), { statusCode: 400 });
    return ok(res, await readWeeklyPending(url.searchParams.get("pending"), url, query, currentUser, asOf));
  }
  const metrics = await loadWeeklyMetrics({ ...query, currentUser, generatedAt });
  ok(res, buildWeeklySummaryFromMetrics({ ...query, metrics, generatedAt }));
}

async function handleDashboardWeeklySummaryApi(req, res, path, url, readJson, apiPrefix) {
  void readJson;
  if (req.method === "GET" && path === `${apiPrefix}/dashboard/weekly-summary`) {
    try {
      return await getWeeklySummary(req, res, url);
    } catch (error) {
      if (error.statusCode) {
        return fail(res, error.statusCode, error.code || "REQUEST_ERROR", error.message);
      }
      throw error;
    }
  }
  return false;
}

module.exports = {
  pendingSources,
  buildWeeklyHeadline,
  buildWeeklySummaryFromMetrics,
  getDefaultWeeklyPeriod,
  handleDashboardWeeklySummaryApi,
  inferWeeklyRoleView,
  normalizeWeeklySummaryQuery,
};
