const { reconciliation, returnPlanInclude, returnReversals } = require("./outsourcing-return-plans");
const { prisma } = require("./db");
const { fail, ok } = require("./response");
const { getAuthenticatedUser, ensureRole, USER_ROLES } = require("./auth");
const { buildAlertsFromData, loadAlertData } = require("./p1-alerts-api");

const VALID_STATUSES = new Set(["open", "overdue", "dueSoon", "highRisk", "all"]);
const VALID_SOURCE_MODULES = new Set([
  "manual",
  "document",
  "consumption",
  "import",
  "outsourcing",
  "production",
  "export",
  "alert",
  "task",
  "risk",
]);

const COMPLETED_DOCUMENT_STATUSES = ["已完成", "已提交", "已确认", "已齐全", "不适用"];
const CLOSED_TASK_STATUSES = ["已完成", "取消", "已取消", "关闭", "已关闭"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解", "关闭", "已处理"];
const COMPLETED_EXPORT_DOCUMENT_STATUSES = ["已齐全", "已提交", "不适用"];

const BOTTLENECK_BOUNDARY_NOTE =
  "卡点管理仅用于内部推进提醒，不自动派发任务，不自动生成风险，不自动发送消息，不代表绩效考核结论，也不代表海关正式认定。";

const TARGET_PATHS = {
  manual: "#/manuals",
  document: "#/manual-documents",
  consumption: "#/consumptions",
  import: "#/p1-import-batches",
  outsourcing: "#/p1-outsourcing-orders",
  production: "#/p1-production-records",
  export: "#/p1-export-batches",
  alert: "#/p1-alerts",
  task: "#/tasks",
  risk: "#/risks",
};

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function dateOnly(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function startOfDay(value) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function daysBetween(left, right) {
  const ms = startOfDay(left).getTime() - startOfDay(right).getTime();
  return Math.round(ms / 86400000);
}

function parsePositiveInt(value, fallback, max) {
  const number = Number(value || fallback);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(Math.max(Math.trunc(number), 1), max);
}

function normalizeBottleneckQuery(url) {
  const status = cleanText(url.searchParams.get("status")) || "open";
  const sourceModule = cleanText(url.searchParams.get("sourceModule"));
  return {
    manualId: cleanText(url.searchParams.get("manualId")),
    projectId: cleanText(url.searchParams.get("projectId")),
    department: cleanText(url.searchParams.get("department")),
    ownerId: cleanText(url.searchParams.get("ownerId")),
    status: VALID_STATUSES.has(status) ? status : "open",
    sourceModule: VALID_SOURCE_MODULES.has(sourceModule) ? sourceModule : "",
    days: parsePositiveInt(url.searchParams.get("days"), 7, 90),
    limit: parsePositiveInt(url.searchParams.get("limit"), 100, 500),
    keyword: cleanText(url.searchParams.get("keyword")),
  };
}

function ownerName(user) {
  return user?.name || "";
}

function manualNo(record) {
  return record?.manual?.manualNo || record?.manualNo || "";
}

function projectId(record) {
  return record?.projectId || record?.manual?.projectId || "";
}

function itemStatusFromDeadline(deadline, level, now, days) {
  if (deadline) {
    const diff = daysBetween(deadline, now);
    if (diff < 0) return { status: "逾期", level: "danger" };
    if (diff <= days) return { status: "即将到期", level: level === "danger" ? "danger" : "warning" };
  }
  if (level === "danger") return { status: "高风险", level: "danger" };
  return { status: "待处理", level: level || "normal" };
}

function createBottleneckItem(input, now, days) {
  const deadlineStatus = itemStatusFromDeadline(input.deadline, input.level, now, days);
  return {
    id: `${input.sourceModule}:${input.sourceId}:${input.key || cleanText(input.reason).slice(0, 24)}`,
    title: input.title,
    sourceModule: input.sourceModule,
    sourceId: input.sourceId,
    sourceCode: input.sourceCode || "",
    manualId: input.manualId || "",
    manualNo: input.manualNo || "",
    projectId: input.projectId || "",
    department: input.department || "责任不清",
    ownerName: input.ownerName || "",
    ownerId: input.ownerId || "",
    deadline: dateOnly(input.deadline),
    status: input.status || deadlineStatus.status,
    level: input.level || deadlineStatus.level,
    reason: input.reason,
    suggestedAction: input.suggestedAction,
    targetPath: TARGET_PATHS[input.sourceModule] || "#/dashboard",
  };
}

function isDocumentCompleted(item) {
  return COMPLETED_DOCUMENT_STATUSES.includes(item.preparationStatus);
}

function buildDocumentBottlenecks(documents = [], now, days) {
  return documents.flatMap((item) => {
    const reasons = [];
    if (item.isRequired && !isDocumentCompleted(item)) reasons.push("必需资料尚未完成");
    if (item.preparationStatus && /补正/.test(item.preparationStatus)) reasons.push("资料处于补正或待补正状态");
    if (!item.responsibleUserId) reasons.push("责任人为空");
    if (!item.deadline) reasons.push("截止日期为空");
    if (!reasons.length) return [];
    return [
      createBottleneckItem(
        {
          key: "document",
          title: `资料卡点：${item.documentName}`,
          sourceModule: "document",
          sourceId: item.id,
          sourceCode: item.documentName,
          manualId: item.manualId,
          manualNo: manualNo(item),
          projectId: projectId(item),
          department: item.responsibleDepartment || "关务",
          ownerId: item.responsibleUserId || "",
          ownerName: ownerName(item.responsibleUser),
          deadline: item.deadline,
          reason: reasons.join("；"),
          suggestedAction: "请资料责任部门补齐资料状态、责任人和截止日期，并在资料库维护附件台账。",
        },
        now,
        days,
      ),
    ];
  });
}

function buildConsumptionBottlenecks(consumptions = [], now, days) {
  return consumptions.flatMap((item) => {
    const reasons = [];
    if (item.processConfirmationStatus !== "已确认") reasons.push("工艺未确认");
    if (item.customsConfirmationStatus !== "已确认") reasons.push("关务未确认");
    if (item.submittedToCustoms && !item.customsSubmittedAt) reasons.push("已提交海关但无提交日期");
    if (!cleanText(item.lossReason)) reasons.push("损耗原因缺失");
    if (!cleanText(item.calculationAttachmentNote)) reasons.push("计算依据说明不足");
    if (!reasons.length) return [];
    const department = item.processConfirmationStatus !== "已确认" ? "生产/工艺" : "关务";
    return [
      createBottleneckItem(
        {
          key: "consumption",
          title: `单耗卡点：${item.productItem?.name || "成品"} / ${item.material?.name || "料件"}`,
          sourceModule: "consumption",
          sourceId: item.id,
          sourceCode: item.declarationVersion || item.id,
          manualId: item.manualId,
          manualNo: manualNo(item),
          projectId: projectId(item),
          department,
          reason: reasons.join("；"),
          suggestedAction: "请工艺补充损耗依据，关务复核申报状态和计算依据附件。",
        },
        now,
        days,
      ),
    ];
  });
}

function buildImportBottlenecks(importBatches = [], now, days) {
  return importBatches.flatMap((item) => {
    const reasons = [];
    if (!item.declaredAt) reasons.push("待报关");
    if (item.declaredAt && item.inboundStatus !== "已入库") reasons.push("已报关但未入库");
    if (item.inboundStatus === "部分入库") reasons.push("部分入库");
    if (item.expectedArrivalAt && item.inboundStatus !== "已入库" && daysBetween(item.expectedArrivalAt, now) < 0) {
      reasons.push("预计到货日期已过但未完成入库");
    }
    if (!reasons.length) return [];
    const department = !item.declaredAt ? "关务" : "仓库";
    return [
      createBottleneckItem(
        {
          key: "import",
          title: `进口卡点：${item.importBatchNo}`,
          sourceModule: "import",
          sourceId: item.id,
          sourceCode: item.importBatchNo,
          manualId: item.manualId,
          manualNo: manualNo(item),
          projectId: item.projectId || projectId(item),
          department,
          ownerId: item.warehouseOwnerId || item.customsOwnerId || item.purchaseOwnerId || "",
          ownerName: ownerName(item.warehouseOwner || item.customsOwner || item.purchaseOwner),
          deadline: item.expectedArrivalAt,
          reason: reasons.join("；"),
          suggestedAction: "请关务跟进报关状态，仓库核对到货和入库确认。",
        },
        now,
        days,
      ),
    ];
  });
}

function buildOutsourcingBottlenecks(orders = [], now, days) {
  return orders.flatMap((item) => {
    const review = reconciliation(item, now);
    if (review.status === "closed") return [];
    const issued = (item.issueItems || []).some(row => row.inventoryMovement?.status === "已确认" && !row.inventoryMovement.deletedAt);
    const reasons = [];
    if (!issued) reasons.push("待核实外发出库");
    if (issued && review.status !== "complete") {
      if (review.status === "pending") {
        for (const row of review.rows.filter(row => row.status === "pending")) {
          reasons.push(`${row.productItem?.name || row.productItemId} 待返 ${row.pendingQuantity} ${row.unit}`);
        }
      } else reasons.push(...review.issues);
      if (review.isDue) reasons.push("已到约定返还日期");
    }
    if (!["已备案", "已完成"].includes(item.outsourcingFilingStatus)) reasons.push("外发备案状态未完成");
    if (item.returnItems?.some(row => Number(row.confirmedLossQuantity) > 0 || Number(row.pendingDifferenceQuantity) > 0) && !cleanText(item.lossReason)) reasons.push("损耗 / 差异说明缺失");
    if (!reasons.length) return [];
    return [
      createBottleneckItem(
        {
          key: "outsourcing",
          title: `外发卡点：${item.outsourcingNo}`,
          sourceModule: "outsourcing",
          sourceId: item.id,
          sourceCode: item.outsourcingNo,
          manualId: item.manualId,
          manualNo: manualNo(item),
          projectId: projectId(item),
          department: "仓库",
          ownerId: item.customsConfirmedById || item.processConfirmedById || "",
          ownerName: ownerName(item.customsConfirmedBy || item.processConfirmedBy),
          deadline: item.expectedReturnDate,
          reason: reasons.join("；"),
          suggestedAction: "请仓库和生产/工艺跟进返还进度，关务复核外发备案和损耗说明。",
        },
        now,
        days,
      ),
    ];
  });
}

function buildProductionBottlenecks(records = [], now, days) {
  return records.flatMap((item) => {
    const reasons = [];
    if (item.processConfirmStatus !== "已确认") reasons.push("待工艺确认");
    if (item.customsConfirmStatus !== "已确认") reasons.push("待关务确认");
    if (!item.inputItems?.length) reasons.push("投入明细缺失");
    if (!item.outputItems?.length) reasons.push("产出明细缺失");
    if (!cleanText(item.lossReason)) reasons.push("损耗原因缺失");
    if (item.productionDate && item.customsConfirmStatus !== "已确认" && daysBetween(item.productionDate, now) < -7) reasons.push("生产日期过久但未确认");
    if ((item.outputItems || []).some((output) => output.isFinalExportProduct && !cleanText(output.productItem?.hsCode))) reasons.push("出口成品 HS 编码缺失");
    if (!reasons.length) return [];
    return [
      createBottleneckItem(
        {
          key: "production",
          title: `生产卡点：${item.productionNo}`,
          sourceModule: "production",
          sourceId: item.id,
          sourceCode: item.productionNo,
          manualId: item.manualId,
          manualNo: manualNo(item),
          projectId: projectId(item),
          department: item.processConfirmStatus !== "已确认" ? "生产/工艺" : "关务",
          ownerId: item.customsConfirmedById || item.processConfirmedById || "",
          ownerName: ownerName(item.customsConfirmedBy || item.processConfirmedBy),
          deadline: item.productionDate,
          reason: reasons.join("；"),
          suggestedAction: "请生产/工艺补充投入产出和损耗说明，关务复核后再确认库存流水。",
        },
        now,
        days,
      ),
    ];
  });
}

function isExportDocumentCompleted(item) {
  return COMPLETED_EXPORT_DOCUMENT_STATUSES.includes(item.documentStatus);
}

function buildExportBottlenecks(exportBatches = [], now, days) {
  return exportBatches.flatMap((item) => {
    const reasons = [];
    if (!["已出库", "已出口", "异常", "作废"].includes(item.exportStatus)) reasons.push("待出库");
    if (["已出库", "已出口"].includes(item.exportStatus) && item.customsDeclarationStatus !== "已报关") reasons.push("已出库但未报关");
    if (["已出库", "已出口"].includes(item.exportStatus) && !isExportDocumentCompleted(item)) reasons.push("已出库但单证未完成");
    if (item.customsDeclarationStatus === "已报关" && !cleanText(item.declarationNo)) reasons.push("报关单号缺失");
    if (item.plannedExportDate && item.exportStatus !== "已出口" && daysBetween(item.plannedExportDate, now) < 0) reasons.push("计划出口日期已过但未完成出口");
    if ((item.items || []).some((exportItem) => exportItem.productItem && !exportItem.productItem.isExportFinishedProduct)) reasons.push("出口产品非最终出口成品");
    if ((item.items || []).some((exportItem) => exportItem.productItem && !cleanText(exportItem.productItem.hsCode))) reasons.push("出口产品 HS 编码缺失");
    if (!reasons.length) return [];
    const department = item.exportStatus === "待出库" ? "仓库" : "关务";
    return [
      createBottleneckItem(
        {
          key: "export",
          title: `出口卡点：${item.exportBatchNo}`,
          sourceModule: "export",
          sourceId: item.id,
          sourceCode: item.exportBatchNo,
          manualId: item.manualId,
          manualNo: manualNo(item),
          projectId: item.projectId || projectId(item),
          department,
          ownerId: item.customsConfirmedById || "",
          ownerName: ownerName(item.customsConfirmedBy),
          deadline: item.plannedExportDate,
          reason: reasons.join("；"),
          suggestedAction: "请业务、仓库和关务跟进出口出库、报关单号和单证状态。",
        },
        now,
        days,
      ),
    ];
  });
}

function mapAlertSource(sourceModule) {
  if (sourceModule === "manual_document_checklists" || sourceModule === "attachments") return "document";
  if (sourceModule === "outsourcing_orders") return "outsourcing";
  if (sourceModule === "production_records") return "production";
  if (sourceModule === "export_batches" || sourceModule === "export_batch_items") return "export";
  if (sourceModule === "processing_manuals" || sourceModule === "manual_balance_items") return "manual";
  return "alert";
}

function departmentFromAlert(alert) {
  if (/外发/.test(alert.alertType || "")) return "仓库";
  if (/生产/.test(alert.alertType || "")) return "生产/工艺";
  if (/出口|报关|单证/.test(alert.alertType || "")) return "关务";
  if (/资料|附件|手册|数量|余额|倒挂/.test(alert.alertType || "")) return "关务";
  return "管理人员";
}

function buildAlertBottlenecks(alerts = [], now, days) {
  return alerts
    .filter((alert) => alert.alertLevel === "高")
    .map((alert) =>
      createBottleneckItem(
        {
          key: "alert",
          title: `高风险预警：${alert.title}`,
          sourceModule: "alert",
          sourceId: alert.id,
          sourceCode: alert.sourceNo || alert.sourceId || "",
          manualId: alert.manualId || "",
          manualNo: alert.manualNo || "",
          department: departmentFromAlert(alert),
          status: "高风险",
          level: "danger",
          reason: alert.description || alert.alertType,
          suggestedAction: alert.suggestion || "请责任部门先人工复核，再决定是否登记任务或风险。",
          targetSourceModule: mapAlertSource(alert.sourceModule),
        },
        now,
        days,
      ),
    );
}

function buildTaskBottlenecks(tasks = [], now, days) {
  return tasks.flatMap((item) => {
    if (CLOSED_TASK_STATUSES.includes(item.status)) return [];
    const reasons = [];
    if (item.dueDate && daysBetween(item.dueDate, now) < 0) reasons.push("任务已逾期");
    if (item.priority === "高") reasons.push("高优先级未完成");
    if (!item.assigneeId) reasons.push("责任人为空");
    if (!item.dueDate) reasons.push("截止日期为空");
    if (!reasons.length) return [];
    return [
      createBottleneckItem(
        {
          key: "task",
          title: `任务卡点：${item.title}`,
          sourceModule: "task",
          sourceId: item.id,
          sourceCode: item.title,
          department: item.assignee?.department || "责任不清",
          ownerId: item.assigneeId || "",
          ownerName: ownerName(item.assignee),
          deadline: item.dueDate,
          level: item.priority === "高" ? "danger" : undefined,
          reason: reasons.join("；"),
          suggestedAction: "请任务责任人优先处理，必要时由管理人员协调。",
        },
        now,
        days,
      ),
    ];
  });
}

function buildRiskBottlenecks(risks = [], now, days) {
  return risks.flatMap((item) => {
    if (CLOSED_RISK_STATUSES.includes(item.status)) return [];
    const reasons = [];
    if (item.riskLevel === "高" || item.riskLevel === "高风险") reasons.push("高风险未关闭");
    if (item.requiredResolutionDate && daysBetween(item.requiredResolutionDate, now) < 0) reasons.push("风险已逾期");
    if (!cleanText(item.mitigationAction)) reasons.push("处理措施为空");
    if (!item.ownerId) reasons.push("责任人为空");
    if (!item.requiredResolutionDate) reasons.push("要求解决日期为空");
    if (!reasons.length) return [];
    return [
      createBottleneckItem(
        {
          key: "risk",
          title: `风险卡点：${item.title}`,
          sourceModule: "risk",
          sourceId: item.id,
          sourceCode: item.title,
          department: item.owner?.department || "管理人员",
          ownerId: item.ownerId || "",
          ownerName: ownerName(item.owner),
          deadline: item.requiredResolutionDate,
          level: item.riskLevel === "高" || item.riskLevel === "高风险" ? "danger" : undefined,
          reason: reasons.join("；"),
          suggestedAction: "请风险责任人补充处理措施并推进关闭，必要时升级管理层协调。",
        },
        now,
        days,
      ),
    ];
  });
}

function matchesKeyword(item, keyword) {
  const value = cleanText(keyword);
  if (!value) return true;
  return [
    item.title,
    item.sourceCode,
    item.manualNo,
    item.department,
    item.ownerName,
    item.status,
    item.reason,
    item.suggestedAction,
  ]
    .filter(Boolean)
    .join(" ")
    .includes(value);
}

function filterBottleneckItems(items = [], query = {}) {
  return items
    .filter((item) => query.status !== "overdue" || item.status === "逾期")
    .filter((item) => query.status !== "dueSoon" || item.status === "即将到期")
    .filter((item) => query.status !== "highRisk" || item.status === "高风险" || item.level === "danger")
    .filter((item) => query.status === "all" || query.status === "overdue" || query.status === "dueSoon" || query.status === "highRisk" || item.status !== "已关闭")
    .filter((item) => !query.department || item.department === query.department)
    .filter((item) => !query.sourceModule || item.sourceModule === query.sourceModule)
    .filter((item) => !query.manualId || item.manualId === query.manualId)
    .filter((item) => !query.projectId || item.projectId === query.projectId)
    .filter((item) => !query.ownerId || item.ownerId === query.ownerId)
    .filter((item) => matchesKeyword(item, query.keyword));
}

function sortBottlenecks(items = []) {
  const levelOrder = { danger: 1, warning: 2, normal: 3 };
  const statusOrder = { 逾期: 1, 高风险: 2, 即将到期: 3, 待处理: 4 };
  return [...items].sort((left, right) => {
    const levelDiff = (levelOrder[left.level] || 9) - (levelOrder[right.level] || 9);
    if (levelDiff) return levelDiff;
    const statusDiff = (statusOrder[left.status] || 9) - (statusOrder[right.status] || 9);
    if (statusDiff) return statusDiff;
    return String(left.deadline || "9999-12-31").localeCompare(String(right.deadline || "9999-12-31"));
  });
}

function summarizeBy(items, key, labelKey) {
  const map = new Map();
  for (const item of items) {
    const value = item[key] || "责任不清";
    map.set(value, (map.get(value) || 0) + 1);
  }
  return Array.from(map.entries()).map(([value, count]) => ({ [labelKey]: value, count }));
}

function buildBottleneckSummary(items = []) {
  return {
    total: items.length,
    overdue: items.filter((item) => item.status === "逾期").length,
    dueSoon: items.filter((item) => item.status === "即将到期").length,
    highRisk: items.filter((item) => item.status === "高风险" || item.level === "danger").length,
    unclearOwner: items.filter((item) => !item.ownerId || item.department === "责任不清").length,
    byDepartment: summarizeBy(items, "department", "department"),
    bySourceModule: summarizeBy(items, "sourceModule", "sourceModule"),
  };
}

function buildBottleneckPayload(data = {}, query = {}, now = new Date()) {
  const days = query.days || 7;
  const allItems = [
    ...buildDocumentBottlenecks(data.manualDocuments || [], now, days),
    ...buildConsumptionBottlenecks(data.consumptions || [], now, days),
    ...buildImportBottlenecks(data.importBatches || [], now, days),
    ...buildOutsourcingBottlenecks(data.outsourcingOrders || [], now, days),
    ...buildProductionBottlenecks(data.productionRecords || [], now, days),
    ...buildExportBottlenecks(data.exportBatches || [], now, days),
    ...buildAlertBottlenecks(data.alerts || [], now, days),
    ...buildTaskBottlenecks(data.tasks || [], now, days),
    ...buildRiskBottlenecks(data.risks || [], now, days),
  ];
  const filtered = sortBottlenecks(filterBottleneckItems(allItems, query));
  const limited = filtered.slice(0, query.limit || 100);

  return {
    summary: buildBottleneckSummary(filtered),
    items: limited,
    boundaryNote: BOTTLENECK_BOUNDARY_NOTE,
    generatedAt: now.toISOString(),
  };
}

function withManualAndProject(where, query = {}) {
  const next = { ...where };
  if (query.manualId) next.manualId = query.manualId;
  if (query.projectId) next.manual = { projectId: query.projectId };
  return next;
}

async function loadBottleneckData(query = {}) {
  const manualWhere = {
    deletedAt: null,
    ...(query.manualId ? { id: query.manualId } : {}),
    ...(query.projectId ? { projectId: query.projectId } : {}),
  };
  const manualIds = query.manualId || query.projectId
    ? (await prisma.processingManual.findMany({ where: manualWhere, select: { id: true } })).map((item) => item.id)
    : null;
  const manualScopedWhere = manualIds ? { manualId: { in: manualIds.length ? manualIds : ["__none__"] } } : {};

  function readSource(module, model, ownerFields, options) {
    if (query.sourceModule && query.sourceModule !== module) return [];
    if (query.ownerId && !ownerFields.length) return [];
    const where = query.ownerId
      ? { AND: [options.where, { OR: ownerFields.map(field => ({ [field]: query.ownerId })) }] }
      : options.where;
    return model.findMany({ ...options, where, orderBy: { id: "asc" } });
  }

  const [
    manualDocuments,
    consumptions,
    importBatches,
    outsourcingOrders,
    productionRecords,
    exportBatches,
    tasks,
    risks,
    alertData,
  ] = await Promise.all([
    readSource("document", prisma.manualDocumentChecklist, ["responsibleUserId"], {
      where: { deletedAt: null, ...manualScopedWhere },
      include: { manual: true, responsibleUser: true },
    }),
    readSource("consumption", prisma.consumption, [], {
      where: { deletedAt: null, ...manualScopedWhere },
      include: { manual: true, productItem: true, material: true },
    }),
    readSource("import", prisma.importBatch, ["warehouseOwnerId", "customsOwnerId", "purchaseOwnerId"], {
      where: { deletedAt: null, ...manualScopedWhere },
      include: { manual: true, material: true, purchaseOwner: true, customsOwner: true, warehouseOwner: true },
    }),
    readSource("outsourcing", prisma.outsourcingOrder, ["customsConfirmedById", "processConfirmedById"], {
      where: { deletedAt: null, ...manualScopedWhere },
      include: {
        manual: true,
        processConfirmedBy: true,
        customsConfirmedBy: true,
        returnPlans: returnPlanInclude,
        issueItems: { where: {deletedAt:null}, include: {inventoryMovement: {select:{status:true,deletedAt:true}}}},
        returnItems: { where: { deletedAt: null }, include: {inventoryMovement: {include: returnReversals}} },
      },
    }),
    readSource("production", prisma.productionRecord, ["customsConfirmedById", "processConfirmedById"], {
      where: { deletedAt: null, ...manualScopedWhere },
      include: {
        manual: true,
        processConfirmedBy: true,
        customsConfirmedBy: true,
        inputItems: { where: { deletedAt: null } },
        outputItems: { where: { deletedAt: null }, include: { productItem: true } },
      },
    }),
    readSource("export", prisma.exportBatch, ["customsConfirmedById"], {
      where: { deletedAt: null, ...manualScopedWhere },
      include: {
        manual: true,
        customsConfirmedBy: true,
        items: { where: { deletedAt: null }, include: { productItem: true } },
      },
    }),
    readSource("task", prisma.taskItem, ["assigneeId"], { where: { deletedAt: null, status: { notIn: CLOSED_TASK_STATUSES } }, include: { assignee: true } }),
    readSource("risk", prisma.riskItem, ["ownerId"], { where: { deletedAt: null, status: { notIn: CLOSED_RISK_STATUSES } }, include: { owner: true } }),
    (!query.sourceModule || query.sourceModule === "alert") && !query.ownerId ? loadAlertData() : null,
  ]);

  const alerts = (alertData ? buildAlertsFromData(alertData) : []).filter((alert) => {
    if (query.manualId && alert.manualId !== query.manualId) return false;
    if (manualIds && !manualIds.includes(alert.manualId)) return false;
    return true;
  });

  return {
    manualDocuments,
    consumptions,
    importBatches,
    outsourcingOrders,
    productionRecords,
    exportBatches,
    alerts,
    tasks,
    risks,
  };
}

async function handleBottleneckApi(req, res, path, url, _readJson, apiPrefix = "/api/v1") {
  if (path !== `${apiPrefix}/p1/bottlenecks`) return false;

  const currentUser = await getAuthenticatedUser(req);
  ensureRole(currentUser, USER_ROLES);

  if (req.method !== "GET") {
    fail(res, 405, "METHOD_NOT_ALLOWED", "方法不允许。");
    return true;
  }

  const query = normalizeBottleneckQuery(url);
  const now = new Date();
  const data = await loadBottleneckData(query);
  ok(res, buildBottleneckPayload(data, query, now));
  return true;
}

module.exports = {
  BOTTLENECK_BOUNDARY_NOTE,
  buildBottleneckPayload,
  filterBottleneckItems,
  handleBottleneckApi,
  loadBottleneckData,
  normalizeBottleneckQuery,
};
