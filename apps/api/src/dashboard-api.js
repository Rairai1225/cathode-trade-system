const { prisma } = require("./db");
const { ok } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const {
  balanceInclude: p1BalanceInclude,
  importBatchInclude: p1ImportBatchInclude,
  inventoryMovementInclude: p1InventoryMovementInclude,
  serializeBalanceItem: serializeP1BalanceItem,
  serializeImportBatch: serializeP1ImportBatch,
  serializeInventoryMovement: serializeP1InventoryMovement,
} = require("./p1-quantity-utils");

const CLOSED_TASK_STATUSES = ["已完成", "取消"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解"];
const COMPLETED_DOCUMENT_STATUSES = ["已提交", "已确认"];
const P1_ABNORMAL_BALANCE_STATUSES = ["接近用完", "超量", "待核对"];
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

function parseLimitWithDefault(url, defaultLimit = DEFAULT_LIMIT) {
  const rawLimit = Number(url.searchParams.get("limit") || defaultLimit);
  return Math.min(Math.max(rawLimit || defaultLimit, 1), MAX_LIMIT);
}

function parseLimit(url) {
  return parseLimitWithDefault(url, DEFAULT_LIMIT);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function daysBetween(from, to) {
  return Math.ceil((to.getTime() - from.getTime()) / DAY_MS);
}

function serializeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    department: user.department,
    role: user.role,
    status: user.status,
  };
}

function serializeCustomer(customer) {
  if (!customer) return null;
  return {
    id: customer.id,
    code: customer.code,
    name: customer.name,
    countryOrRegion: customer.countryOrRegion,
    customerType: customer.customerType,
    status: customer.status,
  };
}

function serializeProject(project) {
  if (!project) return null;
  return {
    id: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
    customer: serializeCustomer(project.customer),
  };
}

function serializeManual(manual, now = new Date()) {
  if (!manual) return null;
  return {
    id: manual.id,
    manualNo: manual.manualNo,
    unifiedNo: manual.unifiedNo,
    status: manual.status,
    dataStatus: manual.dataStatus,
    supervisingCustoms: manual.supervisingCustoms,
    validFrom: manual.validFrom,
    validTo: manual.validTo,
    verificationDeadline: manual.verificationDeadline,
    daysUntilExpiry: manual.validTo ? daysBetween(now, manual.validTo) : null,
    project: serializeProject(manual.project),
  };
}

function serializeTask(task) {
  return {
    id: task.id,
    title: task.title,
    relatedEntityType: task.relatedEntityType,
    relatedEntityId: task.relatedEntityId,
    taskType: task.taskType,
    assigneeId: task.assigneeId,
    assignee: serializeUser(task.assignee),
    dueDate: task.dueDate,
    priority: task.priority,
    status: task.status,
    completionNote: task.completionNote,
    attachmentNote: task.attachmentNote,
    remark: task.remark,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

function serializeRisk(risk) {
  return {
    id: risk.id,
    title: risk.title,
    relatedEntityType: risk.relatedEntityType,
    relatedEntityId: risk.relatedEntityId,
    riskType: risk.riskType,
    riskLevel: risk.riskLevel,
    description: risk.description,
    ownerId: risk.ownerId,
    owner: serializeUser(risk.owner),
    discoveredAt: risk.discoveredAt,
    requiredResolutionDate: risk.requiredResolutionDate,
    mitigationAction: risk.mitigationAction,
    status: risk.status,
    remark: risk.remark,
    createdAt: risk.createdAt,
    updatedAt: risk.updatedAt,
  };
}

function serializeDocument(document) {
  return {
    id: document.id,
    manualId: document.manualId,
    manual: serializeManual(document.manual),
    documentName: document.documentName,
    documentCategory: document.documentCategory,
    responsibleDepartment: document.responsibleDepartment,
    responsibleUserId: document.responsibleUserId,
    responsibleUser: serializeUser(document.responsibleUser),
    deadline: document.deadline,
    preparationStatus: document.preparationStatus,
    isRequired: document.isRequired,
    relatedAttachmentNote: document.relatedAttachmentNote,
    remark: document.remark,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

function serializeProductItem(productItem) {
  if (!productItem) return null;
  return {
    id: productItem.id,
    code: productItem.code,
    name: productItem.name,
    itemType: productItem.itemType,
    particleType: productItem.particleType,
    isExportFinishedProduct: productItem.isExportFinishedProduct,
    status: productItem.status,
  };
}

function serializeMaterial(material) {
  if (!material) return null;
  return {
    id: material.id,
    code: material.code,
    name: material.name,
    materialType: material.materialType,
    materialSource: material.materialSource,
    hsCode: material.hsCode,
    unit: material.unit,
    status: material.status,
  };
}

function serializeConsumption(consumption) {
  return {
    id: consumption.id,
    manualId: consumption.manualId,
    manual: serializeManual(consumption.manual),
    productItemId: consumption.productItemId,
    productItem: serializeProductItem(consumption.productItem),
    materialId: consumption.materialId,
    material: serializeMaterial(consumption.material),
    declaredUnitConsumption: consumption.declaredUnitConsumption,
    netConsumption: consumption.netConsumption,
    processLoss: consumption.processLoss,
    visibleLossRate: consumption.visibleLossRate,
    invisibleLossRate: consumption.invisibleLossRate,
    lossReason: consumption.lossReason,
    calculationAttachmentNote: consumption.calculationAttachmentNote,
    processConfirmationStatus: consumption.processConfirmationStatus,
    processConfirmedBy: consumption.processConfirmedBy,
    customsConfirmationStatus: consumption.customsConfirmationStatus,
    customsConfirmedBy: consumption.customsConfirmedBy,
    declarationVersion: consumption.declarationVersion,
    submittedToCustoms: consumption.submittedToCustoms,
    customsSubmittedAt: consumption.customsSubmittedAt,
    status: consumption.status,
    remark: consumption.remark,
    createdAt: consumption.createdAt,
    updatedAt: consumption.updatedAt,
  };
}

function taskInclude() {
  return { assignee: true };
}

function riskInclude() {
  return { owner: true };
}

function manualInclude() {
  return {
    project: {
      include: {
        customer: true,
      },
    },
  };
}

function documentInclude() {
  return {
    manual: {
      include: manualInclude(),
    },
    responsibleUser: true,
  };
}

function consumptionInclude() {
  return {
    manual: {
      include: manualInclude(),
    },
    productItem: true,
    material: true,
  };
}

async function handleSummary(req, res) {
  await requireLogin(req);
  const now = new Date();

  const [
    customerCount,
    projectCount,
    manualCount,
    documentCount,
    consumptionCount,
    pendingTaskCount,
    overdueTaskCount,
    highRiskCount,
    correctionDocumentCount,
    pendingConsumptionCount,
  ] = await Promise.all([
    prisma.customer.count({ where: { deletedAt: null } }),
    prisma.project.count({ where: { deletedAt: null } }),
    prisma.processingManual.count({ where: { deletedAt: null } }),
    prisma.manualDocumentChecklist.count({ where: { deletedAt: null } }),
    prisma.consumption.count({ where: { deletedAt: null } }),
    prisma.taskItem.count({ where: { deletedAt: null, status: { notIn: CLOSED_TASK_STATUSES } } }),
    prisma.taskItem.count({
      where: { deletedAt: null, dueDate: { lt: now }, status: { notIn: CLOSED_TASK_STATUSES } },
    }),
    prisma.riskItem.count({
      where: { deletedAt: null, riskLevel: "高", status: { notIn: CLOSED_RISK_STATUSES } },
    }),
    prisma.manualDocumentChecklist.count({
      where: { deletedAt: null, preparationStatus: "需补正" },
    }),
    prisma.consumption.count({
      where: {
        deletedAt: null,
        OR: [
          { processConfirmationStatus: { not: "已确认" } },
          { customsConfirmationStatus: { not: "已确认" } },
        ],
      },
    }),
  ]);

  ok(res, {
    customerCount,
    projectCount,
    manualCount,
    documentCount,
    consumptionCount,
    pendingTaskCount,
    overdueTaskCount,
    highRiskCount,
    correctionDocumentCount,
    pendingConsumptionCount,
    generatedAt: now,
  });
}

async function handleMyTasks(req, res, url) {
  const user = await requireLogin(req);
  const limit = parseLimit(url);

  const items = await prisma.taskItem.findMany({
    where: {
      deletedAt: null,
      assigneeId: user.id,
      status: { notIn: CLOSED_TASK_STATUSES },
    },
    include: taskInclude(),
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    take: limit,
  });

  ok(res, {
    items: items.map(serializeTask),
    total: items.length,
  });
}

async function handleOverdueTasks(req, res, url) {
  await requireLogin(req);
  const limit = parseLimit(url);
  const now = new Date();

  const items = await prisma.taskItem.findMany({
    where: {
      deletedAt: null,
      dueDate: { lt: now },
      status: { notIn: CLOSED_TASK_STATUSES },
    },
    include: taskInclude(),
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    take: limit,
  });

  ok(res, {
    items: items.map(serializeTask),
    total: items.length,
    checkedAt: now,
  });
}

async function handleHighRisks(req, res, url) {
  await requireLogin(req);
  const limit = parseLimit(url);

  const items = await prisma.riskItem.findMany({
    where: {
      deletedAt: null,
      riskLevel: "高",
      status: { notIn: CLOSED_RISK_STATUSES },
    },
    include: riskInclude(),
    orderBy: [{ requiredResolutionDate: "asc" }, { createdAt: "desc" }],
    take: limit,
  });

  ok(res, {
    items: items.map(serializeRisk),
    total: items.length,
  });
}

async function handleManualExpiryAlerts(req, res) {
  await requireLogin(req);
  const now = new Date();
  const maxDate = addDays(now, 90);

  const manuals = await prisma.processingManual.findMany({
    where: {
      deletedAt: null,
      validTo: {
        gte: now,
        lte: maxDate,
      },
    },
    include: manualInclude(),
    orderBy: { validTo: "asc" },
  });
  const serialized = manuals.map((manual) => serializeManual(manual, now));

  ok(res, {
    within30Days: serialized.filter((manual) => manual.daysUntilExpiry <= 30),
    within60Days: serialized.filter((manual) => manual.daysUntilExpiry <= 60),
    within90Days: serialized,
    thresholds: [30, 60, 90],
    total: serialized.length,
    checkedAt: now,
  });
}

async function handleDocumentAlerts(req, res, url) {
  await requireLogin(req);
  const limit = parseLimit(url);
  const now = new Date();

  const [notStarted, inProgress, needsCorrection, overdue] = await Promise.all([
    prisma.manualDocumentChecklist.findMany({
      where: { deletedAt: null, preparationStatus: "未开始" },
      include: documentInclude(),
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: limit,
    }),
    prisma.manualDocumentChecklist.findMany({
      where: { deletedAt: null, preparationStatus: "准备中" },
      include: documentInclude(),
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: limit,
    }),
    prisma.manualDocumentChecklist.findMany({
      where: { deletedAt: null, preparationStatus: "需补正" },
      include: documentInclude(),
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: limit,
    }),
    prisma.manualDocumentChecklist.findMany({
      where: {
        deletedAt: null,
        deadline: { lt: now },
        preparationStatus: { notIn: COMPLETED_DOCUMENT_STATUSES },
      },
      include: documentInclude(),
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: limit,
    }),
  ]);

  ok(res, {
    notStarted: notStarted.map(serializeDocument),
    inProgress: inProgress.map(serializeDocument),
    needsCorrection: needsCorrection.map(serializeDocument),
    overdue: overdue.map(serializeDocument),
    counts: {
      notStarted: notStarted.length,
      inProgress: inProgress.length,
      needsCorrection: needsCorrection.length,
      overdue: overdue.length,
    },
    checkedAt: now,
  });
}

async function handleConsumptionAlerts(req, res, url) {
  await requireLogin(req);
  const limit = parseLimit(url);

  const [pendingProcessConfirm, pendingCustomsConfirm, pendingDeclaration, confirmedNotDeclared] = await Promise.all([
    prisma.consumption.findMany({
      where: { deletedAt: null, processConfirmationStatus: { not: "已确认" } },
      include: consumptionInclude(),
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.consumption.findMany({
      where: { deletedAt: null, customsConfirmationStatus: { not: "已确认" } },
      include: consumptionInclude(),
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.consumption.findMany({
      where: { deletedAt: null, status: "待申报" },
      include: consumptionInclude(),
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.consumption.findMany({
      where: {
        deletedAt: null,
        processConfirmationStatus: "已确认",
        customsConfirmationStatus: "已确认",
        submittedToCustoms: false,
      },
      include: consumptionInclude(),
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
  ]);

  ok(res, {
    pendingProcessConfirm: pendingProcessConfirm.map(serializeConsumption),
    pendingCustomsConfirm: pendingCustomsConfirm.map(serializeConsumption),
    pendingDeclaration: pendingDeclaration.map(serializeConsumption),
    confirmedNotDeclared: confirmedNotDeclared.map(serializeConsumption),
    counts: {
      pendingProcessConfirm: pendingProcessConfirm.length,
      pendingCustomsConfirm: pendingCustomsConfirm.length,
      pendingDeclaration: pendingDeclaration.length,
      confirmedNotDeclared: confirmedNotDeclared.length,
    },
  });
}

async function handleP1Summary(req, res) {
  await requireLogin(req);
  const now = new Date();
  const recentFrom = new Date(now.getTime() - 7 * DAY_MS);

  const [
    manualBalanceTotal,
    manualBalanceAbnormalCount,
    importBatchTotal,
    importPendingInboundCount,
    importPartialInboundCount,
    inventoryMovementTotal,
    inventoryAdjustmentCount,
    recentInventoryMovementCount,
  ] = await Promise.all([
    prisma.manualBalanceItem.count({ where: { deletedAt: null } }),
    prisma.manualBalanceItem.count({
      where: { deletedAt: null, balanceStatus: { in: P1_ABNORMAL_BALANCE_STATUSES } },
    }),
    prisma.importBatch.count({ where: { deletedAt: null } }),
    prisma.importBatch.count({ where: { deletedAt: null, inboundStatus: "待入库" } }),
    prisma.importBatch.count({ where: { deletedAt: null, inboundStatus: "部分入库" } }),
    prisma.inventoryMovement.count({ where: { deletedAt: null } }),
    prisma.inventoryMovement.count({ where: { deletedAt: null, movementType: "调整" } }),
    prisma.inventoryMovement.count({
      where: {
        deletedAt: null,
        status: { not: "作废" },
        movementAt: { gte: recentFrom },
      },
    }),
  ]);

  ok(res, {
    manualBalanceTotal,
    manualBalanceAbnormalCount,
    importBatchTotal,
    importPendingInboundCount,
    importPartialInboundCount,
    inventoryMovementTotal,
    inventoryAdjustmentCount,
    recentInventoryMovementCount,
    generatedAt: now,
  });
}

async function handleP1ImportAlerts(req, res, url) {
  await requireLogin(req);
  const limit = parseLimit(url);
  const now = new Date();

  const [pendingInbound, partialInbound, overdueNotFullyInbound] = await Promise.all([
    prisma.importBatch.findMany({
      where: { deletedAt: null, inboundStatus: "待入库" },
      include: p1ImportBatchInclude(),
      orderBy: [{ expectedArrivalAt: "asc" }, { createdAt: "desc" }],
      take: limit,
    }),
    prisma.importBatch.findMany({
      where: { deletedAt: null, inboundStatus: "部分入库" },
      include: p1ImportBatchInclude(),
      orderBy: [{ expectedArrivalAt: "asc" }, { createdAt: "desc" }],
      take: limit,
    }),
    prisma.importBatch.findMany({
      where: {
        deletedAt: null,
        expectedArrivalAt: { lt: now },
        inboundStatus: { not: "已入库" },
      },
      include: p1ImportBatchInclude(),
      orderBy: [{ expectedArrivalAt: "asc" }, { createdAt: "desc" }],
      take: limit,
    }),
  ]);

  ok(res, {
    pendingInbound: pendingInbound.map(serializeP1ImportBatch),
    partialInbound: partialInbound.map(serializeP1ImportBatch),
    overdueNotFullyInbound: overdueNotFullyInbound.map(serializeP1ImportBatch),
    counts: {
      pendingInbound: pendingInbound.length,
      partialInbound: partialInbound.length,
      overdueNotFullyInbound: overdueNotFullyInbound.length,
    },
    checkedAt: now,
  });
}

async function handleP1BalanceAlerts(req, res, url) {
  await requireLogin(req);
  const limit = parseLimit(url);
  const where = {
    deletedAt: null,
    balanceStatus: { in: P1_ABNORMAL_BALANCE_STATUSES },
  };

  const [items, total] = await Promise.all([
    prisma.manualBalanceItem.findMany({
      where,
      include: p1BalanceInclude(),
      orderBy: [{ updatedAt: "desc" }],
      take: limit,
    }),
    prisma.manualBalanceItem.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeP1BalanceItem),
    total,
  });
}

async function handleP1RecentInventoryMovements(req, res, url) {
  await requireLogin(req);
  const limit = parseLimitWithDefault(url, 10);

  const items = await prisma.inventoryMovement.findMany({
    where: {
      deletedAt: null,
      status: { not: "作废" },
    },
    include: p1InventoryMovementInclude(),
    orderBy: [{ movementAt: "desc" }, { createdAt: "desc" }],
    take: limit,
  });

  ok(res, {
    items: items.map(serializeP1InventoryMovement),
    total: items.length,
  });
}

async function handleDashboardApi(req, res, path, url, readJson, apiPrefix) {
  if (req.method !== "GET") return false;

  if (path === `${apiPrefix}/dashboard/summary`) return handleSummary(req, res);
  if (path === `${apiPrefix}/dashboard/my-tasks`) return handleMyTasks(req, res, url);
  if (path === `${apiPrefix}/dashboard/overdue-tasks`) return handleOverdueTasks(req, res, url);
  if (path === `${apiPrefix}/dashboard/high-risks`) return handleHighRisks(req, res, url);
  if (path === `${apiPrefix}/dashboard/manual-expiry-alerts`) return handleManualExpiryAlerts(req, res);
  if (path === `${apiPrefix}/dashboard/document-alerts`) return handleDocumentAlerts(req, res, url);
  if (path === `${apiPrefix}/dashboard/consumption-alerts`) return handleConsumptionAlerts(req, res, url);
  if (path === `${apiPrefix}/dashboard/p1-summary`) return handleP1Summary(req, res);
  if (path === `${apiPrefix}/dashboard/p1-import-alerts`) return handleP1ImportAlerts(req, res, url);
  if (path === `${apiPrefix}/dashboard/p1-balance-alerts`) return handleP1BalanceAlerts(req, res, url);
  if (path === `${apiPrefix}/dashboard/p1-recent-inventory-movements`) {
    return handleP1RecentInventoryMovements(req, res, url);
  }

  return false;
}

module.exports = {
  handleDashboardApi,
};
