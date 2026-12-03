const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");
const {
  ensureManualExists,
  ensureMaterialExists,
  ensureProductItemExists,
  ensureUserExists,
  optionalDate,
  parsePagination,
  requireLogin,
  requiredString,
} = require("./p1-quantity-utils");

const DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION = "page.exception-cases";
const EXCEPTION_CASE_BOUNDARY_NOTE =
  "异常处置单仅用于内部异常登记、处理留痕和人工复核，不自动冻结库存，不自动阻断出入库，不自动冲正库存流水，不自动生成任务或风险，不做正式 8D，不自动生成 COA，不接 OA 审批、客户投诉或供应商索赔流程。";

const STATUS_DISABLED = "停用";
const CLOSED_STATUSES = new Set(["已关闭", "已取消"]);
const HIGH_LEVEL = "高";

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableTextValue(value) {
  const text = cleanText(value);
  return text || null;
}

function optionalTextField(body, field) {
  if (body[field] === undefined) return undefined;
  return nullableTextValue(body[field]);
}

function defaultedTextField(body, field, fallback) {
  if (body[field] === undefined || body[field] === null) return fallback;
  return cleanText(body[field]) || fallback;
}

function optionalDateField(body, field, label) {
  if (body[field] === undefined) return undefined;
  return optionalDate(body, field, label);
}

function getExceptionCasePermission(action = "view") {
  if (action === "view") return DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION;
  return `action.exceptionCases.${action}`;
}

function validateExceptionCasePayload(body = {}, options = {}) {
  const requireAll = options.requireAll !== false;
  const data = {};

  if (requireAll || body.caseNo !== undefined) data.caseNo = requiredString(body, "caseNo", "异常处置单号");
  if (requireAll || body.caseTitle !== undefined) data.caseTitle = requiredString(body, "caseTitle", "异常标题");

  for (const field of [
    "manualId",
    "salesOrderId",
    "qualityInspectionId",
    "batchCodeId",
    "importProcurementId",
    "importBatchId",
    "inventoryMovementId",
    "outsourcingOrderId",
    "productionRecordId",
    "exportBatchId",
    "relatedBusinessNoSnapshot",
    "materialId",
    "productItemId",
    "batchCodeTextSnapshot",
    "discoveredById",
    "responsibleUserId",
    "description",
    "rootCause",
    "temporaryAction",
    "correctiveAction",
    "preventiveAction",
    "finalConclusion",
    "closeReason",
    "remark",
    "status",
  ]) {
    const value = optionalTextField(body, field);
    if (value !== undefined) data[field] = value;
  }

  if (requireAll || body.exceptionType !== undefined) data.exceptionType = defaultedTextField(body, "exceptionType", "质量异常");
  if (requireAll || body.exceptionSource !== undefined) data.exceptionSource = defaultedTextField(body, "exceptionSource", "人工登记");
  if (requireAll || body.severityLevel !== undefined) data.severityLevel = defaultedTextField(body, "severityLevel", "中");
  if (requireAll || body.responsibleDepartment !== undefined) {
    data.responsibleDepartment = requiredString(body, "responsibleDepartment", "责任部门");
  }
  if (requireAll || body.caseStatus !== undefined) data.caseStatus = defaultedTextField(body, "caseStatus", "草稿");
  if (requireAll || body.nonconformingDisposition !== undefined) {
    data.nonconformingDisposition = defaultedTextField(body, "nonconformingDisposition", "人工复核");
  }
  if (requireAll || body.qualityImpactLevel !== undefined) data.qualityImpactLevel = defaultedTextField(body, "qualityImpactLevel", "中");
  if (requireAll || body.customsImpactLevel !== undefined) data.customsImpactLevel = defaultedTextField(body, "customsImpactLevel", "无");
  if (requireAll || body.inventoryImpactLevel !== undefined) data.inventoryImpactLevel = defaultedTextField(body, "inventoryImpactLevel", "无");
  if (requireAll || body.customerImpactLevel !== undefined) data.customerImpactLevel = defaultedTextField(body, "customerImpactLevel", "无");

  if (requireAll || body.discoveredAt !== undefined) {
    const parsed = optionalDateField(body, "discoveredAt", "发现时间");
    data.discoveredAt = parsed || new Date();
  }
  if (requireAll || body.requiredResolutionDate !== undefined) {
    data.requiredResolutionDate = optionalDateField(body, "requiredResolutionDate", "要求解决日期");
  }
  if (body.closedAt !== undefined) {
    data.closedAt = optionalDateField(body, "closedAt", "关闭时间");
  }

  Object.keys(data).forEach((field) => data[field] === undefined && delete data[field]);
  return data;
}

function validateExceptionActionPayload(body = {}, options = {}) {
  const requireAll = options.requireAll !== false;
  const data = {};

  if (requireAll || body.actionType !== undefined) data.actionType = defaultedTextField(body, "actionType", "登记");
  if (requireAll || body.actionDate !== undefined) {
    const parsed = optionalDateField(body, "actionDate", "处理时间");
    data.actionDate = parsed || new Date();
  }
  if (requireAll || body.actionContent !== undefined) {
    data.actionContent = requiredString(body, "actionContent", "处理内容");
  }
  if (requireAll || body.resultStatus !== undefined) data.resultStatus = defaultedTextField(body, "resultStatus", "已完成");

  for (const field of ["operatorId", "department", "nextAction", "attachmentNote", "remark", "status"]) {
    const value = optionalTextField(body, field);
    if (value !== undefined) data[field] = value;
  }

  Object.keys(data).forEach((field) => data[field] === undefined && delete data[field]);
  return data;
}

function addDateRange(where, url, field) {
  const from = cleanText(url.searchParams.get(`${field}From`));
  const to = cleanText(url.searchParams.get(`${field}To`));
  if (!from && !to) return;
  where[field] = {};
  if (from) where[field].gte = new Date(from);
  if (to) where[field].lte = new Date(`${to}T23:59:59.999`);
}

function buildExceptionCaseListWhere(url, today = new Date()) {
  const where = { deletedAt: null };
  const keyword = cleanText(url.searchParams.get("keyword"));
  if (keyword) {
    where.OR = [
      { caseNo: { contains: keyword } },
      { caseTitle: { contains: keyword } },
      { exceptionType: { contains: keyword } },
      { exceptionSource: { contains: keyword } },
      { relatedBusinessNoSnapshot: { contains: keyword } },
      { batchCodeTextSnapshot: { contains: keyword } },
      { description: { contains: keyword } },
      { rootCause: { contains: keyword } },
      { correctiveAction: { contains: keyword } },
      { remark: { contains: keyword } },
    ];
  }

  for (const field of [
    "exceptionType",
    "exceptionSource",
    "severityLevel",
    "caseStatus",
    "nonconformingDisposition",
    "responsibleDepartment",
    "responsibleUserId",
    "manualId",
    "salesOrderId",
    "qualityInspectionId",
    "batchCodeId",
    "importProcurementId",
    "importBatchId",
    "inventoryMovementId",
    "outsourcingOrderId",
    "productionRecordId",
    "exportBatchId",
    "materialId",
    "productItemId",
    "qualityImpactLevel",
    "customsImpactLevel",
    "inventoryImpactLevel",
    "customerImpactLevel",
    "status",
  ]) {
    const value = cleanText(url.searchParams.get(field));
    if (value) where[field] = value;
  }

  addDateRange(where, url, "discoveredAt");
  addDateRange(where, url, "requiredResolutionDate");

  if (cleanText(url.searchParams.get("overdue")) === "true") {
    where.requiredResolutionDate = { lt: today };
    where.NOT = { caseStatus: { in: Array.from(CLOSED_STATUSES) } };
  }

  return where;
}

function isOpenCase(item) {
  return item && item.status !== STATUS_DISABLED && !CLOSED_STATUSES.has(item.caseStatus);
}

function isOverdue(item, today = new Date()) {
  if (!isOpenCase(item) || !item.requiredResolutionDate) return false;
  return new Date(item.requiredResolutionDate).getTime() < today.getTime();
}

function buildExceptionCaseSummary(cases = [], today = new Date()) {
  const activeCases = cases.filter((item) => item && !item.deletedAt && item.status !== STATUS_DISABLED);
  const openCases = activeCases.filter(isOpenCase);
  const highSeverityCount = activeCases.filter((item) => item.severityLevel === HIGH_LEVEL).length;
  const overdueCount = activeCases.filter((item) => isOverdue(item, today)).length;
  let status = "ready";
  const tips = [];

  if (highSeverityCount || overdueCount) {
    status = "danger";
    if (highSeverityCount) tips.push({ level: "高", message: `存在 ${highSeverityCount} 个高等级异常，需人工复核。` });
    if (overdueCount) tips.push({ level: "高", message: `存在 ${overdueCount} 个逾期未关闭异常。` });
  } else if (openCases.length) {
    status = "warning";
    tips.push({ level: "中", message: `存在 ${openCases.length} 个未关闭异常处置单。` });
  }

  return {
    status,
    total: activeCases.length,
    openCount: openCases.length,
    highSeverityCount,
    overdueCount,
    latestCase: activeCases.sort((a, b) => new Date(b.createdAt || b.discoveredAt || 0) - new Date(a.createdAt || a.discoveredAt || 0))[0] || null,
    tips,
    boundaryNote: EXCEPTION_CASE_BOUNDARY_NOTE,
  };
}

function serializeRelatedSummary(item) {
  if (!item) return null;
  if (item.manualNo) return { id: item.id, manualNo: item.manualNo, unifiedNo: item.unifiedNo, status: item.status };
  if (item.orderNo) return { id: item.id, orderNo: item.orderNo, orderStatus: item.orderStatus, status: item.status };
  if (item.reportNo) return { id: item.id, reportNo: item.reportNo, qualityConclusion: item.qualityConclusion, releaseStatus: item.releaseStatus, status: item.status };
  if (item.batchCode) return { id: item.id, batchCode: item.batchCode, batchName: item.batchName, qualityStatus: item.qualityStatus, status: item.status };
  if (item.planNo) return { id: item.id, planNo: item.planNo, procurementStatus: item.procurementStatus, transportStatus: item.transportStatus, status: item.status };
  if (item.importBatchNo) return { id: item.id, importBatchNo: item.importBatchNo, status: item.status, inboundStatus: item.inboundStatus };
  if (item.movementNo) return { id: item.id, movementNo: item.movementNo, movementType: item.movementType, direction: item.direction, status: item.status };
  if (item.outsourcingNo) return { id: item.id, outsourcingNo: item.outsourcingNo, status: item.status };
  if (item.productionNo) return { id: item.id, productionNo: item.productionNo, status: item.status };
  if (item.exportBatchNo) return { id: item.id, exportBatchNo: item.exportBatchNo, exportStatus: item.exportStatus };
  if (item.code) return { id: item.id, code: item.code, name: item.name, status: item.status };
  if (item.email) return { id: item.id, name: item.name, email: item.email, department: item.department, roleCode: item.roleCode, status: item.status };
  return { id: item.id };
}

function serializeExceptionAction(action) {
  if (!action) return null;
  return {
    ...action,
    operator: serializeRelatedSummary(action.operator),
  };
}

function serializeExceptionCase(item) {
  if (!item) return null;
  return {
    ...item,
    manual: serializeRelatedSummary(item.manual),
    salesOrder: serializeRelatedSummary(item.salesOrder),
    qualityInspection: serializeRelatedSummary(item.qualityInspection),
    batchCode: serializeRelatedSummary(item.batchCode),
    importProcurement: serializeRelatedSummary(item.importProcurement),
    importBatch: serializeRelatedSummary(item.importBatch),
    inventoryMovement: serializeRelatedSummary(item.inventoryMovement),
    outsourcingOrder: serializeRelatedSummary(item.outsourcingOrder),
    productionRecord: serializeRelatedSummary(item.productionRecord),
    exportBatch: serializeRelatedSummary(item.exportBatch),
    material: serializeRelatedSummary(item.material),
    productItem: serializeRelatedSummary(item.productItem),
    discoveredBy: serializeRelatedSummary(item.discoveredBy),
    responsibleUser: serializeRelatedSummary(item.responsibleUser),
    closedBy: serializeRelatedSummary(item.closedBy),
    actions: (item.actions || []).map(serializeExceptionAction),
  };
}

const exceptionCaseInclude = {
  manual: true,
  salesOrder: true,
  qualityInspection: true,
  batchCode: true,
  importProcurement: true,
  importBatch: true,
  inventoryMovement: true,
  outsourcingOrder: true,
  productionRecord: true,
  exportBatch: true,
  material: true,
  productItem: true,
  discoveredBy: true,
  responsibleUser: true,
  closedBy: true,
  actions: {
    where: { deletedAt: null },
    include: { operator: true },
    orderBy: [{ actionDate: "desc" }, { createdAt: "desc" }],
  },
};

async function ensureOptionalReference(model, id, label) {
  if (!id) return null;
  const item = await prisma[model].findFirst({ where: { id, deletedAt: null } });
  if (!item) businessError(`${label}不存在或已停用`, 400, "INVALID_REFERENCE");
  return item;
}

async function ensureExceptionCaseReferences(data) {
  if (data.manualId) await ensureManualExists(data.manualId);
  if (data.materialId) await ensureMaterialExists(data.materialId);
  if (data.productItemId) await ensureProductItemExists(data.productItemId);
  if (data.salesOrderId !== undefined) await ensureOptionalReference("salesOrder", data.salesOrderId, "关联销售订单");
  if (data.qualityInspectionId !== undefined) await ensureOptionalReference("qualityInspectionReport", data.qualityInspectionId, "关联质检报告");
  if (data.batchCodeId !== undefined) await ensureOptionalReference("batchCode", data.batchCodeId, "关联批次号");
  if (data.importProcurementId !== undefined) await ensureOptionalReference("importProcurement", data.importProcurementId, "关联进口采购与在途");
  if (data.importBatchId !== undefined) await ensureOptionalReference("importBatch", data.importBatchId, "关联进口批次");
  if (data.inventoryMovementId !== undefined) await ensureOptionalReference("inventoryMovement", data.inventoryMovementId, "关联库存流水");
  if (data.outsourcingOrderId !== undefined) await ensureOptionalReference("outsourcingOrder", data.outsourcingOrderId, "关联外发单");
  if (data.productionRecordId !== undefined) await ensureOptionalReference("productionRecord", data.productionRecordId, "关联生产记录");
  if (data.exportBatchId !== undefined) await ensureOptionalReference("exportBatch", data.exportBatchId, "关联出口批次");
  if (data.discoveredById !== undefined) await ensureUserExists(data.discoveredById, "发现人");
  if (data.responsibleUserId !== undefined) await ensureUserExists(data.responsibleUserId, "责任人");
  if (data.closedById !== undefined) await ensureUserExists(data.closedById, "关闭人");
}

async function ensureCaseNoUnique(caseNo, currentId) {
  if (!caseNo) return;
  const existing = await prisma.exceptionHandlingCase.findUnique({ where: { caseNo } });
  if (existing && existing.id !== currentId) businessError("异常处置单号已存在", 409, "DUPLICATE_CODE");
}

async function getExistingCase(id) {
  return prisma.exceptionHandlingCase.findFirst({ where: { id, deletedAt: null } });
}

async function listCases(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildExceptionCaseListWhere(url);
  const [items, total] = await Promise.all([
    prisma.exceptionHandlingCase.findMany({
      where,
      include: exceptionCaseInclude,
      orderBy: [{ severityLevel: "asc" }, { discoveredAt: "desc" }, { createdAt: "desc" }],
      skip,
      take,
    }),
    prisma.exceptionHandlingCase.count({ where }),
  ]);
  ok(res, {
    items: items.map(serializeExceptionCase),
    page,
    pageSize,
    total,
    summary: buildExceptionCaseSummary(items),
    boundaryNote: EXCEPTION_CASE_BOUNDARY_NOTE,
  });
}

async function getCase(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION);
  const item = await prisma.exceptionHandlingCase.findFirst({
    where: { id, deletedAt: null },
    include: exceptionCaseInclude,
  });
  if (!item) return fail(res, 404, "NOT_FOUND", "异常处置单不存在");
  ok(res, serializeExceptionCase(item));
}

async function createCase(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getExceptionCasePermission("create"));
  const body = await readJson(req);
  const data = validateExceptionCasePayload(body);
  await ensureCaseNoUnique(data.caseNo);
  await ensureExceptionCaseReferences(data);
  data.status = data.status || "启用";
  data.createdBy = user.email;
  data.updatedBy = user.email;

  const item = await prisma.exceptionHandlingCase.create({
    data,
    include: exceptionCaseInclude,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "exception-case",
    operationType: "新增",
    actionCode: getExceptionCasePermission("create"),
    actionName: "新增异常处置单",
    targetType: "exceptionHandlingCase",
    targetId: item.id,
    targetCode: item.caseNo,
    result: "成功",
  });
  ok(res, serializeExceptionCase(item), "异常处置单已创建");
}

async function updateCase(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getExceptionCasePermission("edit"));
  const existing = await getExistingCase(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "异常处置单不存在");
  const body = await readJson(req);
  const data = validateExceptionCasePayload(body, { requireAll: false });
  if (data.caseNo) await ensureCaseNoUnique(data.caseNo, id);
  await ensureExceptionCaseReferences(data);
  data.updatedBy = user.email;
  const item = await prisma.exceptionHandlingCase.update({
    where: { id },
    data,
    include: exceptionCaseInclude,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "exception-case",
    operationType: "编辑",
    actionCode: getExceptionCasePermission("edit"),
    actionName: "编辑异常处置单",
    targetType: "exceptionHandlingCase",
    targetId: item.id,
    targetCode: item.caseNo,
    result: "成功",
  });
  ok(res, serializeExceptionCase(item), "异常处置单已更新");
}

async function disableCase(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getExceptionCasePermission("disable"));
  const existing = await getExistingCase(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "异常处置单不存在");
  const item = await prisma.exceptionHandlingCase.update({
    where: { id },
    data: { status: STATUS_DISABLED, deletedAt: new Date(), updatedBy: user.email },
    include: exceptionCaseInclude,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "exception-case",
    operationType: "停用",
    actionCode: getExceptionCasePermission("disable"),
    actionName: "停用异常处置单",
    targetType: "exceptionHandlingCase",
    targetId: item.id,
    targetCode: item.caseNo,
    result: "成功",
  });
  ok(res, serializeExceptionCase(item), "异常处置单已停用");
}

async function listActions(req, res, caseId) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION);
  const existing = await getExistingCase(caseId);
  if (!existing) return fail(res, 404, "NOT_FOUND", "异常处置单不存在");
  const actions = await prisma.exceptionHandlingAction.findMany({
    where: { caseId, deletedAt: null },
    include: { operator: true },
    orderBy: [{ actionDate: "desc" }, { createdAt: "desc" }],
  });
  ok(res, { items: actions.map(serializeExceptionAction), total: actions.length });
}

async function createAction(req, res, caseId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getExceptionCasePermission("addAction"));
  const existing = await getExistingCase(caseId);
  if (!existing) return fail(res, 404, "NOT_FOUND", "异常处置单不存在");
  const body = await readJson(req);
  const data = validateExceptionActionPayload(body);
  if (data.operatorId !== undefined) await ensureUserExists(data.operatorId, "处理人");
  data.createdBy = user.email;
  data.updatedBy = user.email;
  const action = await prisma.exceptionHandlingAction.create({
    data: { ...data, caseId },
    include: { operator: true },
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "exception-case",
    operationType: "新增处理动作",
    actionCode: getExceptionCasePermission("addAction"),
    actionName: "新增异常处理动作",
    targetType: "exceptionHandlingAction",
    targetId: action.id,
    targetCode: existing.caseNo,
    result: "成功",
  });
  ok(res, serializeExceptionAction(action), "处理动作已创建");
}

async function updateAction(req, res, actionId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getExceptionCasePermission("editAction"));
  const existing = await prisma.exceptionHandlingAction.findFirst({
    where: { id: actionId, deletedAt: null },
    include: { caseRecord: true },
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "处理动作不存在");
  const body = await readJson(req);
  const data = validateExceptionActionPayload(body, { requireAll: false });
  if (data.operatorId !== undefined) await ensureUserExists(data.operatorId, "处理人");
  data.updatedBy = user.email;
  const action = await prisma.exceptionHandlingAction.update({
    where: { id: actionId },
    data,
    include: { operator: true },
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "exception-case",
    operationType: "编辑处理动作",
    actionCode: getExceptionCasePermission("editAction"),
    actionName: "编辑异常处理动作",
    targetType: "exceptionHandlingAction",
    targetId: action.id,
    targetCode: existing.caseRecord?.caseNo,
    result: "成功",
  });
  ok(res, serializeExceptionAction(action), "处理动作已更新");
}

async function disableAction(req, res, actionId) {
  const user = await requireLogin(req);
  await requirePermission(user, getExceptionCasePermission("disableAction"));
  const existing = await prisma.exceptionHandlingAction.findFirst({
    where: { id: actionId, deletedAt: null },
    include: { caseRecord: true },
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "处理动作不存在");
  const action = await prisma.exceptionHandlingAction.update({
    where: { id: actionId },
    data: { status: STATUS_DISABLED, deletedAt: new Date(), updatedBy: user.email },
    include: { operator: true },
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "exception-case",
    operationType: "停用处理动作",
    actionCode: getExceptionCasePermission("disableAction"),
    actionName: "停用异常处理动作",
    targetType: "exceptionHandlingAction",
    targetId: action.id,
    targetCode: existing.caseRecord?.caseNo,
    result: "成功",
  });
  ok(res, serializeExceptionAction(action), "处理动作已停用");
}

async function statusAction(req, res, id, readJson, action) {
  const permission = getExceptionCasePermission(action);
  const user = await requireLogin(req);
  await requirePermission(user, permission);
  const existing = await getExistingCase(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "异常处置单不存在");
  const body = await readJson(req);
  const data = { updatedBy: user.email };
  let actionName = "";
  let message = "";
  let operationType = "";

  if (action === "assign") {
    data.responsibleDepartment = requiredString(body, "responsibleDepartment", "责任部门");
    data.responsibleUserId = nullableTextValue(body.responsibleUserId);
    if (data.responsibleUserId) await ensureUserExists(data.responsibleUserId, "责任人");
    data.caseStatus = "处理中";
    actionName = "分派异常处置单";
    operationType = "分派";
    message = "异常处置单已分派";
  } else if (action === "submitReview") {
    data.caseStatus = "待复核";
    actionName = "提交异常处置复核";
    operationType = "提交复核";
    message = "异常处置单已提交复核";
  } else if (action === "close") {
    data.finalConclusion = requiredString(body, "finalConclusion", "最终结论");
    data.closeReason = requiredString(body, "closeReason", "关闭原因");
    data.caseStatus = "已关闭";
    data.closedAt = new Date();
    data.closedById = user.id;
    actionName = "关闭异常处置单";
    operationType = "关闭";
    message = "异常处置单已关闭";
  } else if (action === "cancel") {
    data.closeReason = requiredString(body, "closeReason", "取消原因");
    data.caseStatus = "已取消";
    actionName = "取消异常处置单";
    operationType = "取消";
    message = "异常处置单已取消";
  } else {
    return fail(res, 404, "NOT_FOUND", "状态动作不存在");
  }

  const item = await prisma.exceptionHandlingCase.update({
    where: { id },
    data,
    include: exceptionCaseInclude,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "exception-case",
    operationType,
    actionCode: permission,
    actionName,
    targetType: "exceptionHandlingCase",
    targetId: item.id,
    targetCode: item.caseNo,
    result: "成功",
    remark: body.remark || "",
  });
  ok(res, serializeExceptionCase(item), message);
}

async function getSummary(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION);
  const where = buildExceptionCaseListWhere(url);
  const items = await prisma.exceptionHandlingCase.findMany({
    where,
    include: exceptionCaseInclude,
    orderBy: [{ discoveredAt: "desc" }, { createdAt: "desc" }],
    take: 20,
  });
  const summary = buildExceptionCaseSummary(items);
  ok(res, {
    ...summary,
    items: items.map(serializeExceptionCase),
  });
}

async function handleExceptionCaseApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/exception-cases`;
  if (path === `${base}/summary` && req.method === "GET") return getSummary(req, res, url);

  if (path === base) {
    if (req.method === "GET") return listCases(req, res, url);
    if (req.method === "POST") return createCase(req, res, readJson);
  }

  const actionsMatch = path.match(new RegExp(`^${base}/([^/]+)/actions$`));
  if (actionsMatch) {
    if (req.method === "GET") return listActions(req, res, actionsMatch[1]);
    if (req.method === "POST") return createAction(req, res, actionsMatch[1], readJson);
  }

  const actionMatch = path.match(new RegExp(`^${apiPrefix}/exception-case-actions/([^/]+)$`));
  if (actionMatch) {
    if (req.method === "PATCH") return updateAction(req, res, actionMatch[1], readJson);
    if (req.method === "DELETE") return disableAction(req, res, actionMatch[1]);
  }

  const statusMatch = path.match(new RegExp(`^${base}/([^/]+)/(assign|submit-review|close|cancel)$`));
  if (statusMatch && req.method === "POST") {
    const actionMap = {
      "assign": "assign",
      "submit-review": "submitReview",
      close: "close",
      cancel: "cancel",
    };
    return statusAction(req, res, statusMatch[1], readJson, actionMap[statusMatch[2]]);
  }

  const caseMatch = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (caseMatch) {
    if (req.method === "GET") return getCase(req, res, caseMatch[1]);
    if (req.method === "PATCH") return updateCase(req, res, caseMatch[1], readJson);
    if (req.method === "DELETE") return disableCase(req, res, caseMatch[1]);
  }

  return false;
}

module.exports = {
  DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION,
  EXCEPTION_CASE_BOUNDARY_NOTE,
  buildExceptionCaseListWhere,
  buildExceptionCaseSummary,
  getExceptionCasePermission,
  handleExceptionCaseApi,
  serializeExceptionCase,
  validateExceptionActionPayload,
  validateExceptionCasePayload,
};
