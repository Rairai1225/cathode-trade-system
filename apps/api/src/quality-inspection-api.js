const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");
const {
  ensureManualExists,
  ensureMaterialExists,
  ensureProductItemExists,
  ensureSupplierExists,
  ensureUserExists,
  optionalDate,
  parsePagination,
  requireLogin,
  requiredString,
} = require("./p1-quantity-utils");

const DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION = "page.quality-inspections";
const QUALITY_INSPECTION_BOUNDARY_NOTE =
  "质检报告仅用于内部质量状态台账和过程复核，不自动冻结库存，不自动阻断出入库，不自动生成 COA，不接实验室仪器，也不自动生成不合格处理流程。";

const STATUS_DISABLED = "停用";
const RELEASED_STATUSES = new Set(["已放行", "让步放行", "不涉及"]);
const ACCEPTABLE_CONCLUSIONS = new Set(["合格", "让步接收", "不涉及"]);
const DANGER_CONCLUSIONS = new Set(["不合格", "冻结"]);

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

function requiredSelection(body, field, label, requireAll = true) {
  if (!requireAll && body[field] === undefined) return undefined;
  const value = cleanText(body[field]);
  if (!value) businessError(`请选择${label}`);
  return value;
}

function optionalTextField(body, field) {
  if (body[field] === undefined) return undefined;
  return nullableTextValue(body[field]);
}

function optionalDateField(body, field, label) {
  if (body[field] === undefined) return undefined;
  return optionalDate(body, field, label);
}

function optionalIntegerField(body, field, label) {
  if (body[field] === undefined) return undefined;
  if (body[field] === null || body[field] === "") return 0;
  const number = Number(body[field]);
  if (!Number.isInteger(number) || number < 0) businessError(`${label}必须是非负整数`);
  return number;
}

function getQualityInspectionPermission(action = "view") {
  if (action === "view") return DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION;
  return `action.qualityInspections.${action}`;
}

function validateQualityInspectionReportPayload(body = {}, options = {}) {
  const requireAll = options.requireAll !== false;
  const data = {};

  if (requireAll || body.reportNo !== undefined) data.reportNo = requiredString(body, "reportNo", "质检报告编号");
  if (requireAll || body.inspectionType !== undefined) {
    data.inspectionType = requiredSelection(body, "inspectionType", "检验类型", requireAll);
  }
  if (requireAll || body.inspectionObjectType !== undefined) {
    data.inspectionObjectType = requiredSelection(body, "inspectionObjectType", "检验对象类型", requireAll);
  }

  for (const field of [
    "manualId",
    "batchCodeId",
    "materialId",
    "productItemId",
    "supplierId",
    "importProcurementId",
    "importBatchId",
    "productionRecordId",
    "exportBatchId",
    "relatedBusinessNoSnapshot",
    "inspectorId",
    "reviewerId",
    "qualityGrade",
    "reportFileNote",
    "abnormalNote",
    "disposalSuggestion",
    "remark",
    "status",
  ]) {
    const value = optionalTextField(body, field);
    if (value !== undefined) data[field] = value;
  }

  for (const [field, label] of [
    ["sampleDate", "采样日期"],
    ["inspectionDate", "检验日期"],
  ]) {
    const value = optionalDateField(body, field, label);
    if (value !== undefined) data[field] = value;
  }

  if (requireAll || body.inspectionStatus !== undefined) {
    data.inspectionStatus = nullableTextValue(body.inspectionStatus) || "待检";
  }
  if (requireAll || body.qualityConclusion !== undefined) {
    data.qualityConclusion = nullableTextValue(body.qualityConclusion) || "待判定";
  }
  if (requireAll || body.releaseStatus !== undefined) {
    data.releaseStatus = nullableTextValue(body.releaseStatus) || "未放行";
  }

  Object.keys(data).forEach((field) => data[field] === undefined && delete data[field]);
  return data;
}

function validateQualityInspectionItemPayload(body = {}, options = {}) {
  const requireAll = options.requireAll !== false;
  const data = {};

  if (requireAll || body.itemName !== undefined) data.itemName = requiredString(body, "itemName", "检验项目");
  for (const field of ["standardRequirement", "measuredValue", "unit", "method", "remark", "status"]) {
    const value = optionalTextField(body, field);
    if (value !== undefined) data[field] = value;
  }
  if (requireAll || body.result !== undefined) data.result = nullableTextValue(body.result) || "待判定";
  if (requireAll || body.sortOrder !== undefined) data.sortOrder = optionalIntegerField(body, "sortOrder", "排序") ?? 0;
  if (requireAll && !data.status) data.status = "启用";
  Object.keys(data).forEach((field) => data[field] === undefined && delete data[field]);
  return data;
}

function buildQualityInspectionListWhere(url) {
  const where = { deletedAt: null };
  const keyword = cleanText(url.searchParams.get("keyword"));
  if (keyword) {
    where.OR = [
      { reportNo: { contains: keyword } },
      { inspectionType: { contains: keyword } },
      { inspectionObjectType: { contains: keyword } },
      { relatedBusinessNoSnapshot: { contains: keyword } },
      { abnormalNote: { contains: keyword } },
      { disposalSuggestion: { contains: keyword } },
      { remark: { contains: keyword } },
    ];
  }

  for (const field of [
    "inspectionType",
    "inspectionObjectType",
    "manualId",
    "batchCodeId",
    "materialId",
    "productItemId",
    "supplierId",
    "importProcurementId",
    "importBatchId",
    "productionRecordId",
    "exportBatchId",
    "inspectorId",
    "inspectionStatus",
    "qualityConclusion",
    "releaseStatus",
    "status",
  ]) {
    const value = cleanText(url.searchParams.get(field));
    if (value) where[field] = value;
  }

  const dateFrom = cleanText(url.searchParams.get("inspectionDateFrom"));
  const dateTo = cleanText(url.searchParams.get("inspectionDateTo"));
  if (dateFrom || dateTo) {
    where.inspectionDate = {};
    if (dateFrom) where.inspectionDate.gte = new Date(dateFrom);
    if (dateTo) where.inspectionDate.lte = new Date(`${dateTo}T23:59:59.999`);
  }

  return where;
}

function reportTime(report) {
  const date = new Date(report?.inspectionDate || report?.sampleDate || report?.createdAt || 0);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function buildQualityInspectionSummary(reports = []) {
  const activeReports = reports.filter((report) => report && !report.deletedAt && report.status !== STATUS_DISABLED);
  if (!activeReports.length) {
    return {
      status: "empty",
      report: null,
      reportNo: "",
      qualityConclusion: "未关联质检报告",
      releaseStatus: "未关联",
      isReleased: false,
      tips: [{ level: "低", message: "未关联质检报告，请按业务需要由质量人员补充。" }],
      boundaryNote: QUALITY_INSPECTION_BOUNDARY_NOTE,
    };
  }

  const latest = [...activeReports].sort((a, b) => reportTime(b) - reportTime(a))[0];
  const releaseStatus = latest.releaseStatus || "未放行";
  const qualityConclusion = latest.qualityConclusion || "待判定";
  const isReleased = RELEASED_STATUSES.has(releaseStatus) && ACCEPTABLE_CONCLUSIONS.has(qualityConclusion);
  const tips = [];
  let status = "ready";

  if (DANGER_CONCLUSIONS.has(qualityConclusion) || releaseStatus === "冻结") {
    status = "danger";
    tips.push({ level: "高", message: "最新质检结论为不合格或冻结，需质量人员复核。" });
  } else if (!isReleased) {
    status = "warning";
    tips.push({ level: "中", message: "最新质检报告未放行，业务继续前需质量复核。" });
  }
  if (latest.inspectionStatus && !["已完成", "已复核"].includes(latest.inspectionStatus)) {
    status = status === "danger" ? status : "warning";
    tips.push({ level: "中", message: `检验状态为${latest.inspectionStatus}，尚未形成完整放行结论。` });
  }

  return {
    status,
    report: serializeQualityInspectionReport(latest),
    reportNo: latest.reportNo,
    inspectionStatus: latest.inspectionStatus,
    qualityConclusion,
    releaseStatus,
    isReleased,
    itemCount: (latest.items || []).filter((item) => !item.deletedAt && item.status !== STATUS_DISABLED).length,
    tips,
    boundaryNote: QUALITY_INSPECTION_BOUNDARY_NOTE,
  };
}

function serializeRelatedSummary(item) {
  if (!item) return null;
  if (item.manualNo) return { id: item.id, manualNo: item.manualNo, unifiedNo: item.unifiedNo, status: item.status };
  if (item.batchCode) return { id: item.id, batchCode: item.batchCode, batchName: item.batchName, qualityStatus: item.qualityStatus, status: item.status };
  if (item.importBatchNo) return { id: item.id, importBatchNo: item.importBatchNo, status: item.status, inboundStatus: item.inboundStatus };
  if (item.planNo) return { id: item.id, planNo: item.planNo, procurementStatus: item.procurementStatus, transportStatus: item.transportStatus };
  if (item.productionNo) return { id: item.id, productionNo: item.productionNo, status: item.status };
  if (item.exportBatchNo) return { id: item.id, exportBatchNo: item.exportBatchNo, exportStatus: item.exportStatus };
  if (item.supplierCode) return { id: item.id, supplierCode: item.supplierCode, supplierName: item.supplierName, status: item.status };
  if (item.code) return { id: item.id, code: item.code, name: item.name, status: item.status };
  if (item.email) return { id: item.id, name: item.name, email: item.email, roleCode: item.roleCode, status: item.status };
  return { id: item.id };
}

function serializeQualityInspectionItem(item) {
  if (!item) return null;
  return { ...item };
}

function serializeQualityInspectionReport(report) {
  if (!report) return null;
  return {
    ...report,
    manual: serializeRelatedSummary(report.manual),
    batchCode: serializeRelatedSummary(report.batchCode),
    material: serializeRelatedSummary(report.material),
    productItem: serializeRelatedSummary(report.productItem),
    supplier: serializeRelatedSummary(report.supplier),
    importProcurement: serializeRelatedSummary(report.importProcurement),
    importBatch: serializeRelatedSummary(report.importBatch),
    productionRecord: serializeRelatedSummary(report.productionRecord),
    exportBatch: serializeRelatedSummary(report.exportBatch),
    inspector: serializeRelatedSummary(report.inspector),
    reviewer: serializeRelatedSummary(report.reviewer),
    items: (report.items || []).map(serializeQualityInspectionItem),
  };
}

const qualityInspectionInclude = {
  manual: true,
  batchCode: true,
  material: true,
  productItem: true,
  supplier: true,
  importProcurement: true,
  importBatch: true,
  productionRecord: true,
  exportBatch: true,
  inspector: true,
  reviewer: true,
  items: {
    where: { deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  },
};

async function ensureOptionalReference(model, id, label) {
  if (!id) return null;
  const item = await prisma[model].findFirst({ where: { id, deletedAt: null } });
  if (!item) businessError(`${label}不存在或已停用`, 400, "INVALID_REFERENCE");
  return item;
}

async function ensureQualityInspectionReferences(data) {
  if (data.manualId) await ensureManualExists(data.manualId);
  if (data.materialId) await ensureMaterialExists(data.materialId);
  if (data.productItemId) await ensureProductItemExists(data.productItemId);
  if (data.supplierId) await ensureSupplierExists(data.supplierId);
  if (data.batchCodeId !== undefined) await ensureOptionalReference("batchCode", data.batchCodeId, "关联批次号");
  if (data.importProcurementId !== undefined) await ensureOptionalReference("importProcurement", data.importProcurementId, "关联进口采购与在途");
  if (data.importBatchId !== undefined) await ensureOptionalReference("importBatch", data.importBatchId, "关联进口批次");
  if (data.productionRecordId !== undefined) await ensureOptionalReference("productionRecord", data.productionRecordId, "关联生产记录");
  if (data.exportBatchId !== undefined) await ensureOptionalReference("exportBatch", data.exportBatchId, "关联出口批次");
  if (data.inspectorId !== undefined) await ensureUserExists(data.inspectorId, "检验人员");
  if (data.reviewerId !== undefined) await ensureUserExists(data.reviewerId, "复核人员");
}

async function ensureReportNoUnique(reportNo, currentId) {
  if (!reportNo) return;
  const existing = await prisma.qualityInspectionReport.findUnique({ where: { reportNo } });
  if (existing && existing.id !== currentId) businessError("质检报告编号已存在", 409, "DUPLICATE_CODE");
}

async function listReports(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildQualityInspectionListWhere(url);
  const [reports, total] = await Promise.all([
    prisma.qualityInspectionReport.findMany({
      where,
      include: qualityInspectionInclude,
      orderBy: [{ inspectionDate: "desc" }, { createdAt: "desc" }],
      skip,
      take,
    }),
    prisma.qualityInspectionReport.count({ where }),
  ]);
  ok(res, {
    items: reports.map(serializeQualityInspectionReport),
    page,
    pageSize,
    total,
    boundaryNote: QUALITY_INSPECTION_BOUNDARY_NOTE,
  });
}

async function getReport(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION);
  const report = await prisma.qualityInspectionReport.findFirst({
    where: { id, deletedAt: null },
    include: qualityInspectionInclude,
  });
  if (!report) return fail(res, 404, "NOT_FOUND", "质检报告不存在");
  ok(res, serializeQualityInspectionReport(report));
}

async function createReport(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionPermission("create"));
  const body = await readJson(req);
  const data = validateQualityInspectionReportPayload(body);
  await ensureReportNoUnique(data.reportNo);
  await ensureQualityInspectionReferences(data);
  data.status = data.status || "启用";
  data.createdBy = user.email;
  data.updatedBy = user.email;

  const report = await prisma.qualityInspectionReport.create({
    data,
    include: qualityInspectionInclude,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection",
    operationType: "新增",
    actionCode: getQualityInspectionPermission("create"),
    actionName: "新增质检报告",
    targetType: "qualityInspectionReport",
    targetId: report.id,
    targetCode: report.reportNo,
    result: "成功",
  });
  ok(res, serializeQualityInspectionReport(report), "质检报告已创建");
}

async function updateReport(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionPermission("edit"));
  const existing = await prisma.qualityInspectionReport.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质检报告不存在");
  const body = await readJson(req);
  const data = validateQualityInspectionReportPayload(body, { requireAll: false });
  if (data.reportNo) await ensureReportNoUnique(data.reportNo, id);
  await ensureQualityInspectionReferences(data);
  data.updatedBy = user.email;
  const report = await prisma.qualityInspectionReport.update({
    where: { id },
    data,
    include: qualityInspectionInclude,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection",
    operationType: "编辑",
    actionCode: getQualityInspectionPermission("edit"),
    actionName: "编辑质检报告",
    targetType: "qualityInspectionReport",
    targetId: report.id,
    targetCode: report.reportNo,
    result: "成功",
  });
  ok(res, serializeQualityInspectionReport(report), "质检报告已更新");
}

async function disableReport(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionPermission("disable"));
  const existing = await prisma.qualityInspectionReport.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质检报告不存在");
  const report = await prisma.qualityInspectionReport.update({
    where: { id },
    data: { status: STATUS_DISABLED, deletedAt: new Date(), updatedBy: user.email },
    include: qualityInspectionInclude,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection",
    operationType: "停用",
    actionCode: getQualityInspectionPermission("disable"),
    actionName: "停用质检报告",
    targetType: "qualityInspectionReport",
    targetId: report.id,
    targetCode: report.reportNo,
    result: "成功",
  });
  ok(res, serializeQualityInspectionReport(report), "质检报告已停用");
}

async function listReportItems(req, res, reportId) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION);
  const report = await prisma.qualityInspectionReport.findFirst({ where: { id: reportId, deletedAt: null } });
  if (!report) return fail(res, 404, "NOT_FOUND", "质检报告不存在");
  const items = await prisma.qualityInspectionItem.findMany({
    where: { reportId, deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  ok(res, { items: items.map(serializeQualityInspectionItem), total: items.length });
}

async function createReportItem(req, res, reportId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionPermission("itemCreate"));
  const report = await prisma.qualityInspectionReport.findFirst({ where: { id: reportId, deletedAt: null } });
  if (!report) return fail(res, 404, "NOT_FOUND", "质检报告不存在");
  const body = await readJson(req);
  const data = validateQualityInspectionItemPayload(body);
  const item = await prisma.qualityInspectionItem.create({ data: { ...data, reportId } });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection",
    operationType: "新增",
    actionCode: getQualityInspectionPermission("itemCreate"),
    actionName: "新增质检项目",
    targetType: "qualityInspectionItem",
    targetId: item.id,
    targetCode: report.reportNo,
    result: "成功",
  });
  ok(res, serializeQualityInspectionItem(item), "质检项目已创建");
}

async function updateReportItem(req, res, itemId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionPermission("itemEdit"));
  const existing = await prisma.qualityInspectionItem.findFirst({ where: { id: itemId, deletedAt: null }, include: { report: true } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质检项目不存在");
  const body = await readJson(req);
  const data = validateQualityInspectionItemPayload(body, { requireAll: false });
  const item = await prisma.qualityInspectionItem.update({ where: { id: itemId }, data });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection",
    operationType: "编辑",
    actionCode: getQualityInspectionPermission("itemEdit"),
    actionName: "编辑质检项目",
    targetType: "qualityInspectionItem",
    targetId: item.id,
    targetCode: existing.report?.reportNo,
    result: "成功",
  });
  ok(res, serializeQualityInspectionItem(item), "质检项目已更新");
}

async function disableReportItem(req, res, itemId) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionPermission("itemDisable"));
  const existing = await prisma.qualityInspectionItem.findFirst({ where: { id: itemId, deletedAt: null }, include: { report: true } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质检项目不存在");
  const item = await prisma.qualityInspectionItem.update({
    where: { id: itemId },
    data: { status: STATUS_DISABLED, deletedAt: new Date() },
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection",
    operationType: "停用",
    actionCode: getQualityInspectionPermission("itemDisable"),
    actionName: "停用质检项目",
    targetType: "qualityInspectionItem",
    targetId: item.id,
    targetCode: existing.report?.reportNo,
    result: "成功",
  });
  ok(res, serializeQualityInspectionItem(item), "质检项目已停用");
}

async function getSummary(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION);
  const where = buildQualityInspectionListWhere(url);
  const reports = await prisma.qualityInspectionReport.findMany({
    where,
    include: qualityInspectionInclude,
    orderBy: [{ inspectionDate: "desc" }, { createdAt: "desc" }],
    take: 20,
  });
  ok(res, buildQualityInspectionSummary(reports));
}

async function handleQualityInspectionApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/quality-inspections`;
  if (path === `${base}/summary` && req.method === "GET") return getSummary(req, res, url);

  if (path === base) {
    if (req.method === "GET") return listReports(req, res, url);
    if (req.method === "POST") return createReport(req, res, readJson);
  }

  const itemsMatch = path.match(new RegExp(`^${base}/([^/]+)/items$`));
  if (itemsMatch) {
    if (req.method === "GET") return listReportItems(req, res, itemsMatch[1]);
    if (req.method === "POST") return createReportItem(req, res, itemsMatch[1], readJson);
  }

  const itemMatch = path.match(new RegExp(`^${apiPrefix}/quality-inspection-items/([^/]+)$`));
  if (itemMatch) {
    if (req.method === "PATCH") return updateReportItem(req, res, itemMatch[1], readJson);
    if (req.method === "DELETE") return disableReportItem(req, res, itemMatch[1]);
  }

  const reportMatch = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (reportMatch) {
    if (req.method === "GET") return getReport(req, res, reportMatch[1]);
    if (req.method === "PATCH") return updateReport(req, res, reportMatch[1], readJson);
    if (req.method === "DELETE") return disableReport(req, res, reportMatch[1]);
  }

  return false;
}

module.exports = {
  DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION,
  QUALITY_INSPECTION_BOUNDARY_NOTE,
  buildQualityInspectionListWhere,
  buildQualityInspectionSummary,
  getQualityInspectionPermission,
  handleQualityInspectionApi,
  serializeQualityInspectionReport,
  validateQualityInspectionItemPayload,
  validateQualityInspectionReportPayload,
};
