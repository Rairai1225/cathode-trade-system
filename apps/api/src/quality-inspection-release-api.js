const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { parsePagination, requireLogin, serializeUser } = require("./p1-quantity-utils");
const { requirePermission } = require("./access-control-service");
const { safeRecordBusinessLog, safeRecordOperationLog } = require("./audit-log-service");

const QUALITY_INSPECTION_RELEASE_BOUNDARY_NOTE =
  "质量放行台账只记录基于质检事实作出的内部决定和责任留痕，不自动冻结库存、不阻断入库或出口、不修改质检报告、批次、路径或船务节点状态，也不自动创建任务、风险或异常处置单。";
const RELEASE_TYPES = ["IQC", "OQC"];
const RELEASE_STATUSES = ["草稿", "待复核", "已决定", "已撤销"];
const RELEASE_DECISIONS = ["未决定", "已放行", "有条件放行", "不放行"];
const FORMAL_DECISIONS = ["已放行", "有条件放行", "不放行"];
function eligibleForRelease(report, releaseType) {
  if (releaseType === "IQC") return report.inspectionType === "原料 IQC" || report.inspectionType === "来料检验";
  return releaseType === "OQC" && (report.inspectionType === "出口前检验" ||
    (report.inspectionType === "成品检验" && Boolean(report.exportBatchId)));
}

function releaseTypeForDisplay(item) {
  return item.releaseType === "成品放行" && item.exportBatchId ? "OQC" : item.releaseType;
}
const REPORT_READY_STATUSES = ["已完成", "已复核"];
const DANGER_CONCLUSIONS = ["不合格", "冻结"];
const STATUS_ENABLED = "启用";
const STATUS_DISABLED = "停用";

const QUALITY_INSPECTION_RELEASE_PERMISSIONS = {
  view: "page.quality-inspection-releases",
  create: "action.qualityInspectionReleases.create",
  edit: "action.qualityInspectionReleases.edit",
  disable: "action.qualityInspectionReleases.disable",
  submitReview: "action.qualityInspectionReleases.submitReview",
  decide: "action.qualityInspectionReleases.decide",
  revoke: "action.qualityInspectionReleases.revoke",
};

const PROTECTED_FIELDS = new Set([
  "releaseStatus",
  "releaseDecision",
  "status",
  "qualityInspectionReportNoSnapshot",
  "importBatchNoSnapshot",
  "exportBatchNoSnapshot",
  "salesOrderExportRouteNoSnapshot",
  "batchCodeSnapshot",
  "productNameSnapshot",
  "inspectionStatusSnapshot",
  "qualityConclusionSnapshot",
  "reportReleaseStatusSnapshot",
  "submittedById",
  "submittedByNameSnapshot",
  "submittedAt",
  "decidedById",
  "decidedByNameSnapshot",
  "decidedAt",
  "revokedById",
  "revokedByNameSnapshot",
  "revokedAt",
  "revocationReason",
  "createdById",
  "updatedById",
  "deletedAt",
  "createdAt",
  "updatedAt",
]);

const RELEASE_INCLUDE = {
  qualityInspectionReport: true,
  importBatch: true,
  exportBatch: true,
  salesOrderExportRoute: true,
  batchCode: true,
  responsibleUser: true,
  submittedBy: true,
  decidedBy: true,
  revokedBy: true,
  creator: true,
  updater: true,
};

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function cleanText(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function optionalText(value) {
  const text = cleanText(value);
  return text || null;
}

function requiredText(body, field, label) {
  const value = cleanText(body[field]);
  if (!value) businessError(`请填写${label}`);
  return value;
}

function parseDateValue(value, label) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) businessError(`${label}不是有效日期时间`);
  return parsed;
}

function parseBoolean(value, label) {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0) return false;
  businessError(`${label}必须是布尔值`);
}

function assertNoProtectedFields(body, extra = [], allowed = []) {
  const protectedFields = new Set([...PROTECTED_FIELDS, ...extra]);
  for (const field of allowed) protectedFields.delete(field);
  const supplied = Object.keys(body || {}).filter((field) => protectedFields.has(field));
  if (supplied.length) businessError(`以下字段只能由专用动作或服务器维护：${supplied.join("、")}`);
}

function getQualityInspectionReleasePermission(action = "view") {
  return QUALITY_INSPECTION_RELEASE_PERMISSIONS[action] || QUALITY_INSPECTION_RELEASE_PERMISSIONS.view;
}

function validateDateRange(validFrom, validUntil) {
  if (validFrom && validUntil && validUntil < validFrom) businessError("放行有效期结束时间不能早于开始时间");
}

function validateDraftPayload(body = {}, { mode = "create", existing = null } = {}) {
  const create = mode === "create";
  assertNoProtectedFields(body, create ? [] : ["releaseNo"]);
  const data = {};
  if (create) data.releaseNo = requiredText(body, "releaseNo", "放行编号");
  if (create || body.releaseType !== undefined) {
    data.releaseType = requiredText(body, "releaseType", "放行类型").toUpperCase();
    if (!RELEASE_TYPES.includes(data.releaseType)) businessError("放行类型只能是 IQC 或 OQC");
  }
  if (create || body.qualityInspectionReportId !== undefined) {
    data.qualityInspectionReportId = requiredText(body, "qualityInspectionReportId", "质检报告");
  }
  if (create || body.qualityResponsibleDepartment !== undefined) {
    data.qualityResponsibleDepartment = requiredText(body, "qualityResponsibleDepartment", "质量责任部门");
  }
  for (const field of [
    "importBatchId",
    "exportBatchId",
    "salesOrderExportRouteId",
    "batchCodeId",
    "responsibleUserId",
    "releaseBasis",
    "decisionReason",
    "conditionalRequirements",
    "deviationAcceptanceNote",
    "releaseDocumentRef",
    "coaReference",
    "customerApprovalReference",
    "exceptionCaseReference",
    "riskLevel",
    "riskNote",
    "remark",
  ]) {
    if (body[field] !== undefined) data[field] = optionalText(body[field]);
  }
  if (body.validFrom !== undefined) data.validFrom = parseDateValue(body.validFrom, "放行有效期开始时间");
  if (body.validUntil !== undefined) data.validUntil = parseDateValue(body.validUntil, "放行有效期结束时间");
  if (body.isCritical !== undefined) data.isCritical = parseBoolean(body.isCritical, "是否关键放行记录");
  if (create) {
    data.releaseStatus = "草稿";
    data.releaseDecision = "未决定";
    data.status = STATUS_ENABLED;
    data.riskLevel = data.riskLevel || "低";
    data.isCritical = data.isCritical ?? false;
  }
  const from = Object.prototype.hasOwnProperty.call(data, "validFrom") ? data.validFrom : existing?.validFrom;
  const until = Object.prototype.hasOwnProperty.call(data, "validUntil") ? data.validUntil : existing?.validUntil;
  validateDateRange(from, until);
  return data;
}

function validateDecisionPayload(body = {}) {
  assertNoProtectedFields(body, [], ["releaseDecision"]);
  const releaseDecision = requiredText(body, "releaseDecision", "放行决定");
  if (!FORMAL_DECISIONS.includes(releaseDecision)) businessError("放行决定不在允许范围内");
  const decisionReason = requiredText(body, "decisionReason", releaseDecision === "不放行" ? "不放行原因" : "决定原因");
  const releaseBasis = requiredText(body, "releaseBasis", "放行依据");
  const conditionalRequirements = optionalText(body.conditionalRequirements);
  const deviationAcceptanceNote = optionalText(body.deviationAcceptanceNote);
  const validFrom = parseDateValue(body.validFrom, "放行有效期开始时间");
  const validUntil = parseDateValue(body.validUntil, "放行有效期结束时间");
  if (releaseDecision === "有条件放行" && !conditionalRequirements) businessError("有条件放行必须填写放行条件");
  validateDateRange(validFrom, validUntil);
  return {
    releaseDecision,
    decisionReason,
    releaseBasis,
    conditionalRequirements,
    deviationAcceptanceNote,
    validFrom,
    validUntil,
  };
}

async function ensureUniqueReleaseNo(releaseNo) {
  const existing = await prisma.qualityInspectionRelease.findUnique({ where: { releaseNo }, select: { id: true } });
  if (existing) businessError("质量放行编号已存在", 409, "DUPLICATE_RELEASE_NO");
}

async function loadReportContext(reportId, db = prisma) {
  const report = await db.qualityInspectionReport.findFirst({
    where: { id: reportId, deletedAt: null, status: { not: STATUS_DISABLED } },
    include: {
      items: { where: { deletedAt: null, status: { not: STATUS_DISABLED } }, orderBy: { sortOrder: "asc" } },
      importBatch: true,
      exportBatch: { include: { salesOrderExportRoute: true } },
      batchCode: true,
      material: true,
      productItem: true,
    },
  });
  if (!report) businessError("质检报告不存在或已停用", 400, "INVALID_QUALITY_INSPECTION_REPORT");
  return report;
}

function assertReferenceMatch(inputId, actualId, message) {
  if (inputId && inputId !== actualId) businessError(message, 400, "TARGET_MISMATCH");
}

async function buildReleaseReferenceData(data, existing = null, db = prisma) {
  const value = (field) => (Object.prototype.hasOwnProperty.call(data, field) ? data[field] : existing?.[field]);
  const releaseType = releaseTypeForDisplay({ releaseType: value("releaseType"), exportBatchId: value("exportBatchId") });
  const report = await loadReportContext(value("qualityInspectionReportId"), db);
  if (!eligibleForRelease(report, releaseType)) {
    businessError(`放行类型 ${releaseType || "未知"} 与质检报告类型 ${report.inspectionType} 不一致`, 400, "RELEASE_TYPE_MISMATCH");
  }

  let importBatch = null;
  let exportBatch = null;
  let route = null;
  let batchCode = null;

  if (releaseType === "IQC") {
    if (value("exportBatchId") || value("salesOrderExportRouteId")) businessError("IQC 放行不得关联出口批次或出口路径");
    const importBatchId = report.importBatchId || value("importBatchId");
    assertReferenceMatch(value("importBatchId"), report.importBatchId || importBatchId, "IQC 放行进口批次与质检报告不一致");
    if (importBatchId) {
      importBatch = report.importBatchId === importBatchId
        ? report.importBatch
        : await db.importBatch.findFirst({ where: { id: importBatchId, deletedAt: null } });
      if (!importBatch) businessError("进口批次不存在或已停用", 400, "INVALID_IMPORT_BATCH");
    }
  } else {
    if (value("importBatchId")) businessError("OQC 放行不得关联进口批次");
    const exportBatchId = report.exportBatchId || value("exportBatchId");
    if (!exportBatchId) businessError("OQC 放行必须关联出口批次");
    assertReferenceMatch(value("exportBatchId"), report.exportBatchId || exportBatchId, "OQC 放行出口批次与质检报告不一致");
    exportBatch = report.exportBatchId === exportBatchId
      ? report.exportBatch
      : await db.exportBatch.findFirst({ where: { id: exportBatchId, deletedAt: null }, include: { salesOrderExportRoute: true } });
    if (!exportBatch) businessError("出口批次不存在或已停用", 400, "INVALID_EXPORT_BATCH");
    const routeId = exportBatch.salesOrderExportRouteId || null;
    assertReferenceMatch(value("salesOrderExportRouteId"), routeId, "OQC 放行出口路径与出口批次来源路径不一致");
    route = exportBatch.salesOrderExportRoute || null;
  }

  const batchCodeId = report.batchCodeId || value("batchCodeId");
  assertReferenceMatch(value("batchCodeId"), report.batchCodeId || batchCodeId, "放行批次号与质检报告不一致");
  if (batchCodeId) {
    batchCode = report.batchCodeId === batchCodeId
      ? report.batchCode
      : await db.batchCode.findFirst({ where: { id: batchCodeId, deletedAt: null, status: { not: STATUS_DISABLED } } });
    if (!batchCode) businessError("批次号不存在或已停用", 400, "INVALID_BATCH_CODE");
  }

  const responsibleUserId = value("responsibleUserId");
  if (responsibleUserId) {
    const user = await db.user.findFirst({ where: { id: responsibleUserId, status: { not: STATUS_DISABLED } }, select: { id: true } });
    if (!user) businessError("责任人不存在或已停用", 400, "INVALID_RESPONSIBLE_USER");
  }

  return {
    report,
    data: {
      qualityInspectionReportId: report.id,
      importBatchId: importBatch?.id || null,
      exportBatchId: exportBatch?.id || null,
      salesOrderExportRouteId: route?.id || null,
      batchCodeId: batchCode?.id || null,
      qualityInspectionReportNoSnapshot: report.reportNo,
      importBatchNoSnapshot: importBatch?.importBatchNo || null,
      exportBatchNoSnapshot: exportBatch?.exportBatchNo || null,
      salesOrderExportRouteNoSnapshot: route?.routeNo || null,
      batchCodeSnapshot: batchCode?.batchCode || null,
      productNameSnapshot: report.productItem?.name || report.material?.name || batchCode?.batchName || null,
      inspectionStatusSnapshot: report.inspectionStatus,
      qualityConclusionSnapshot: report.qualityConclusion,
      reportReleaseStatusSnapshot: report.releaseStatus || null,
    },
  };
}

function validateReportReadyForDecision(report, releaseDecision, deviationAcceptanceNote) {
  if (!REPORT_READY_STATUSES.includes(report.inspectionStatus)) businessError("质检报告尚未完成或复核，不能作出放行决定");
  if (!cleanText(report.qualityConclusion) || report.qualityConclusion === "待判定") businessError("质检报告尚未形成质量结论");
  if (!report.items.length) businessError("质检报告至少需要一条启用的检验项目");
  if (report.items.some((item) => !cleanText(item.result) || item.result === "待判定")) {
    businessError("质检报告仍有未判定的检验项目");
  }
  if (DANGER_CONCLUSIONS.includes(report.qualityConclusion) && ["已放行", "有条件放行"].includes(releaseDecision) && !deviationAcceptanceNote) {
    businessError("报告结论为不合格或冻结时，放行必须填写偏差接受说明");
  }
}

function serializeReport(report) {
  if (!report) return null;
  return {
    id: report.id,
    reportNo: report.reportNo,
    inspectionType: report.inspectionType,
    inspectionStatus: report.inspectionStatus,
    qualityConclusion: report.qualityConclusion,
    releaseStatus: report.releaseStatus,
    inspectionDate: report.inspectionDate,
  };
}

function serializeImportBatch(item) {
  if (!item) return null;
  return { id: item.id, importBatchNo: item.importBatchNo, status: item.status, inboundStatus: item.inboundStatus };
}

function serializeExportBatch(item) {
  if (!item) return null;
  return {
    id: item.id,
    exportBatchNo: item.exportBatchNo,
    exportStatus: item.exportStatus,
    customsDeclarationStatus: item.customsDeclarationStatus,
    documentStatus: item.documentStatus,
  };
}

function serializeRoute(item) {
  if (!item) return null;
  return { id: item.id, routeNo: item.routeNo, routeName: item.routeName, routeStatus: item.routeStatus };
}

function serializeBatchCode(item) {
  if (!item) return null;
  return { id: item.id, batchCode: item.batchCode, batchName: item.batchName, qualityStatus: item.qualityStatus };
}

function calculateReleaseRisk(item, now = new Date()) {
  const releaseType = releaseTypeForDisplay(item);
  const active = item.status === STATUS_ENABLED && !item.deletedAt;
  const isDecisionPending = active && ["草稿", "待复核"].includes(item.releaseStatus);
  const isConditionalRelease = active && item.releaseStatus === "已决定" && item.releaseDecision === "有条件放行";
  const isRejected = active && item.releaseStatus === "已决定" && item.releaseDecision === "不放行";
  const isRevoked = item.releaseStatus === "已撤销";
  const isExpired = Boolean(active && item.validUntil && new Date(item.validUntil).getTime() < now.getTime());
  const missingBasisFlags = [];
  if (!cleanText(item.releaseBasis)) missingBasisFlags.push("缺少放行依据");
  if (item.releaseStatus === "已决定" && !cleanText(item.releaseDocumentRef)) missingBasisFlags.push("缺少放行资料引用");
  if (isConditionalRelease && !cleanText(item.conditionalRequirements)) missingBasisFlags.push("有条件放行缺少条件说明");
  const targetMismatchFlags = [];
  if (releaseType === "OQC" && !item.exportBatchId) targetMismatchFlags.push("OQC 未关联出口批次");
  if (releaseType === "OQC" && !item.salesOrderExportRouteId) targetMismatchFlags.push("OQC 出口批次尚未关联出口路径");
  if (releaseType === "IQC" && item.exportBatchId) targetMismatchFlags.push("IQC 不应关联出口批次");
  const riskFlags = [];
  if (isDecisionPending) riskFlags.push(item.releaseStatus === "草稿" ? "放行草稿尚未提交复核" : "放行记录已提交但尚未决定");
  if (isConditionalRelease) riskFlags.push("当前为有条件放行，需复核附加要求");
  if (isRejected) riskFlags.push("当前决定为不放行");
  if (isRevoked) riskFlags.push("原放行决定已撤销");
  if (isExpired) riskFlags.push("放行有效期已过");
  if (DANGER_CONCLUSIONS.includes(item.qualityConclusionSnapshot) && ["已放行", "有条件放行"].includes(item.releaseDecision)) {
    riskFlags.push("报告结论与放行决定存在偏差接受，需人工复核");
  }
  riskFlags.push(...missingBasisFlags, ...targetMismatchFlags);
  return {
    isDecisionPending,
    isConditionalRelease,
    isRejected,
    isRevoked,
    isExpired,
    missingBasisFlags,
    targetMismatchFlags,
    riskFlags: Array.from(new Set(riskFlags)),
  };
}

function serializeRelease(item, now = new Date()) {
  const {
    qualityInspectionReport,
    importBatch,
    exportBatch,
    salesOrderExportRoute,
    batchCode,
    responsibleUser,
    submittedBy,
    decidedBy,
    revokedBy,
    creator,
    updater,
    ...fields
  } = item;
  return {
    ...fields,
    releaseType: releaseTypeForDisplay(item),
    qualityInspectionReport: serializeReport(qualityInspectionReport),
    importBatch: serializeImportBatch(importBatch),
    exportBatch: serializeExportBatch(exportBatch),
    salesOrderExportRoute: serializeRoute(salesOrderExportRoute),
    batchCode: serializeBatchCode(batchCode),
    responsibleUser: serializeUser(responsibleUser),
    submittedBy: serializeUser(submittedBy),
    decidedBy: serializeUser(decidedBy),
    revokedBy: serializeUser(revokedBy),
    creator: serializeUser(creator),
    updater: serializeUser(updater),
    ...calculateReleaseRisk(item, now),
    boundaryNote: QUALITY_INSPECTION_RELEASE_BOUNDARY_NOTE,
  };
}

function compactRelease(item) {
  return {
    id: item.id,
    releaseNo: item.releaseNo,
    releaseType: releaseTypeForDisplay(item),
    releaseStatus: item.releaseStatus,
    releaseDecision: item.releaseDecision,
    qualityInspectionReportNoSnapshot: item.qualityInspectionReportNoSnapshot,
    importBatchNoSnapshot: item.importBatchNoSnapshot,
    exportBatchNoSnapshot: item.exportBatchNoSnapshot,
    salesOrderExportRouteNoSnapshot: item.salesOrderExportRouteNoSnapshot,
    batchCodeSnapshot: item.batchCodeSnapshot,
    decidedAt: item.decidedAt,
    validUntil: item.validUntil,
    riskLevel: item.riskLevel,
    status: item.status,
    updatedAt: item.updatedAt,
  };
}

function buildReleaseListWhere(url) {
  const value = (name) => cleanText(url.searchParams.get(name));
  const conditions = [];
  const status = value("status");
  conditions.push(status ? { status } : { status: STATUS_ENABLED, deletedAt: null });
  for (const field of [
    "releaseNo",
    "releaseType",
    "releaseStatus",
    "releaseDecision",
    "qualityInspectionReportId",
    "importBatchId",
    "exportBatchId",
    "salesOrderExportRouteId",
    "batchCodeId",
    "decidedById",
    "responsibleUserId",
    "riskLevel",
  ]) {
    if (field === "releaseType" && value(field) === "OQC") {
      conditions.push({ OR: [{ releaseType: "OQC" }, { releaseType: "成品放行", exportBatchId: { not: null } }] });
    } else if (value(field)) conditions.push({ [field]: value(field) });
  }
  if (value("isCritical")) conditions.push({ isCritical: parseBoolean(value("isCritical"), "关键放行记录筛选") });
  const keyword = value("keyword");
  if (keyword) {
    conditions.push({
      OR: [
        { releaseNo: { contains: keyword } },
        { qualityInspectionReportNoSnapshot: { contains: keyword } },
        { importBatchNoSnapshot: { contains: keyword } },
        { exportBatchNoSnapshot: { contains: keyword } },
        { salesOrderExportRouteNoSnapshot: { contains: keyword } },
        { batchCodeSnapshot: { contains: keyword } },
        { productNameSnapshot: { contains: keyword } },
        { decisionReason: { contains: keyword } },
        { releaseBasis: { contains: keyword } },
        { remark: { contains: keyword } },
      ],
    });
  }
  const from = value("decidedAtFrom");
  const to = value("decidedAtTo");
  if (from || to) {
    const range = {};
    if (from) range.gte = parseDateValue(from, "决定时间开始");
    if (to) range.lte = parseDateValue(to, "决定时间结束");
    conditions.push({ decidedAt: range });
  }
  return conditions.length === 1 ? conditions[0] : { AND: conditions };
}

function buildReleaseSummary(items, now = new Date()) {
  const active = items.filter((item) => item.status === STATUS_ENABLED && !item.deletedAt);
  const withRisk = active.map((item) => ({ item, risk: calculateReleaseRisk(item, now) }));
  const byDecisionTime = (a, b) => new Date(b.decidedAt || b.updatedAt) - new Date(a.decidedAt || a.updatedAt);
  return {
    total: items.length,
    activeCount: active.length,
    draftCount: active.filter((item) => item.releaseStatus === "草稿").length,
    pendingReviewCount: active.filter((item) => item.releaseStatus === "待复核").length,
    decidedCount: active.filter((item) => item.releaseStatus === "已决定").length,
    releasedCount: active.filter((item) => item.releaseDecision === "已放行" && item.releaseStatus === "已决定").length,
    conditionalReleasedCount: active.filter((item) => item.releaseDecision === "有条件放行" && item.releaseStatus === "已决定").length,
    rejectedCount: active.filter((item) => item.releaseDecision === "不放行" && item.releaseStatus === "已决定").length,
    revokedCount: active.filter((item) => item.releaseStatus === "已撤销").length,
    expiredCount: withRisk.filter(({ risk }) => risk.isExpired).length,
    highRiskCount: active.filter((item) => item.riskLevel === "高").length,
    iqcCount: active.filter((item) => item.releaseType === "IQC").length,
    oqcCount: active.filter((item) => releaseTypeForDisplay(item) === "OQC").length,
    recentDecisions: active.filter((item) => item.decidedAt).sort(byDecisionTime).slice(0, 10).map(compactRelease),
    pendingDecisions: active.filter((item) => ["草稿", "待复核"].includes(item.releaseStatus)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 10).map(compactRelease),
    calculatedAt: now,
    boundaryNote: QUALITY_INSPECTION_RELEASE_BOUNDARY_NOTE,
  };
}

async function listItems(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("view"));
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildReleaseListWhere(url);
  const [items, total] = await Promise.all([
    prisma.qualityInspectionRelease.findMany({
      where,
      include: RELEASE_INCLUDE,
      orderBy: [{ decidedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
      skip,
      take,
    }),
    prisma.qualityInspectionRelease.count({ where }),
  ]);
  ok(res, { items: items.map((item) => serializeRelease(item)), total, page, pageSize });
}

function targetWhere(item) {
  if (item.releaseType === "IQC") {
    return item.importBatchId ? { releaseType: "IQC", importBatchId: item.importBatchId } : { releaseType: "IQC", qualityInspectionReportId: item.qualityInspectionReportId };
  }
  return item.exportBatchId ? { releaseType: { in: ["OQC", "成品放行"] }, exportBatchId: item.exportBatchId } : { releaseType: "OQC", qualityInspectionReportId: item.qualityInspectionReportId };
}

async function getItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("view"));
  const item = await prisma.qualityInspectionRelease.findUnique({ where: { id }, include: RELEASE_INCLUDE });
  if (!item) return fail(res, 404, "NOT_FOUND", "质量放行记录不存在");
  const [reportHistory, targetHistory] = await Promise.all([
    prisma.qualityInspectionRelease.findMany({ where: { qualityInspectionReportId: item.qualityInspectionReportId }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.qualityInspectionRelease.findMany({ where: { ...targetWhere(item), status: STATUS_ENABLED, deletedAt: null }, orderBy: [{ decidedAt: "desc" }, { updatedAt: "desc" }], take: 20 }),
  ]);
  ok(res, {
    ...serializeRelease(item),
    reportReleaseHistory: reportHistory.map(compactRelease),
    targetRecentReleases: targetHistory.map(compactRelease),
  });
}

async function createItem(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("create"));
  const data = validateDraftPayload(await readJson(req), { mode: "create" });
  await ensureUniqueReleaseNo(data.releaseNo);
  const reference = await buildReleaseReferenceData(data);
  Object.assign(data, reference.data, { createdById: user.id, updatedById: user.id });
  const item = await prisma.qualityInspectionRelease.create({ data, include: RELEASE_INCLUDE });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection-releases",
    operationType: "新增",
    actionCode: getQualityInspectionReleasePermission("create"),
    actionName: "新增质量放行草稿",
    targetType: "qualityInspectionRelease",
    targetId: item.id,
    targetCode: item.releaseNo,
  });
  ok(res, serializeRelease(item), "质量放行草稿已创建");
}

async function updateItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("edit"));
  const existing = await prisma.qualityInspectionRelease.findUnique({ where: { id }, include: RELEASE_INCLUDE });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质量放行记录不存在");
  if (existing.releaseStatus !== "草稿" || existing.status !== STATUS_ENABLED) businessError("只有启用的草稿记录可以普通编辑", 409, "RELEASE_NOT_EDITABLE");
  const data = validateDraftPayload(await readJson(req), { mode: "update", existing });
  const merged = { ...existing, ...data };
  const reference = await buildReleaseReferenceData(merged, existing);
  Object.assign(data, reference.data, { updatedById: user.id });
  const item = await prisma.qualityInspectionRelease.update({ where: { id }, data, include: RELEASE_INCLUDE });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection-releases",
    operationType: "编辑",
    actionCode: getQualityInspectionReleasePermission("edit"),
    actionName: "编辑质量放行草稿",
    targetType: "qualityInspectionRelease",
    targetId: item.id,
    targetCode: item.releaseNo,
  });
  ok(res, serializeRelease(item), "质量放行草稿已更新");
}

async function disableItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("disable"));
  const existing = await prisma.qualityInspectionRelease.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质量放行记录不存在");
  if (!["草稿", "待复核", "已撤销"].includes(existing.releaseStatus)) {
    businessError("已决定且未撤销的放行记录不能停用，请先执行撤销", 409, "ACTIVE_DECISION_CANNOT_DISABLE");
  }
  const item = await prisma.qualityInspectionRelease.update({
    where: { id },
    data: { status: STATUS_DISABLED, deletedAt: new Date(), updatedById: user.id },
    include: RELEASE_INCLUDE,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection-releases",
    operationType: "停用",
    actionCode: getQualityInspectionReleasePermission("disable"),
    actionName: "停用质量放行记录",
    targetType: "qualityInspectionRelease",
    targetId: item.id,
    targetCode: item.releaseNo,
  });
  ok(res, serializeRelease(item), "质量放行记录已停用");
}

async function submitReview(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("submitReview"));
  const body = await readJson(req);
  assertNoProtectedFields(body);
  if (Object.keys(body).length) businessError("提交复核动作不接受普通字段修改，请先保存草稿");
  const existing = await prisma.qualityInspectionRelease.findUnique({ where: { id }, include: RELEASE_INCLUDE });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质量放行记录不存在");
  if (existing.status !== STATUS_ENABLED || existing.releaseStatus !== "草稿") businessError("只有启用的草稿可以提交复核", 409, "INVALID_RELEASE_TRANSITION");
  if (!cleanText(existing.releaseBasis)) businessError("提交复核前必须填写放行依据");
  if (!cleanText(existing.qualityResponsibleDepartment)) businessError("提交复核前必须填写质量责任部门");
  const reference = await buildReleaseReferenceData(existing, existing);
  const now = new Date();
  const item = await prisma.qualityInspectionRelease.update({
    where: { id },
    data: {
      ...reference.data,
      releaseStatus: "待复核",
      submittedById: user.id,
      submittedByNameSnapshot: user.name,
      submittedAt: now,
      updatedById: user.id,
    },
    include: RELEASE_INCLUDE,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "quality-inspection-releases",
    operationType: "提交复核",
    actionCode: getQualityInspectionReleasePermission("submitReview"),
    actionName: "提交质量放行复核",
    targetType: "qualityInspectionRelease",
    targetId: item.id,
    targetCode: item.releaseNo,
  });
  ok(res, serializeRelease(item), "质量放行记录已提交复核");
}

function duplicateDecisionWhere(item) {
  const target = item.releaseType === "IQC"
    ? { importBatchId: item.importBatchId }
    : { exportBatchId: item.exportBatchId };
  return {
    id: { not: item.id },
    qualityInspectionReportId: item.qualityInspectionReportId,
    releaseType: releaseTypeForDisplay(item) === "OQC" && item.exportBatchId ? { in: ["OQC", "成品放行"] } : item.releaseType,
    ...target,
    releaseStatus: "已决定",
    status: STATUS_ENABLED,
    deletedAt: null,
  };
}

function businessSnapshot(item) {
  return {
    releaseNo: item.releaseNo,
    releaseType: releaseTypeForDisplay(item),
    releaseStatus: item.releaseStatus,
    releaseDecision: item.releaseDecision,
    decidedBy: item.decidedByNameSnapshot,
    decidedAt: item.decidedAt,
    revokedBy: item.revokedByNameSnapshot,
    revokedAt: item.revokedAt,
    targetNo: item.exportBatchNoSnapshot || item.importBatchNoSnapshot || item.batchCodeSnapshot || item.qualityInspectionReportNoSnapshot,
  };
}

async function decideItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("decide"));
  const existing = await prisma.qualityInspectionRelease.findUnique({ where: { id }, include: RELEASE_INCLUDE });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质量放行记录不存在");
  if (existing.status !== STATUS_ENABLED || existing.releaseStatus !== "待复核") businessError("只有待复核的启用记录可以作出决定", 409, "INVALID_RELEASE_TRANSITION");
  const decision = validateDecisionPayload(await readJson(req));
  const reference = await buildReleaseReferenceData(existing, existing);
  validateReportReadyForDecision(reference.report, decision.releaseDecision, decision.deviationAcceptanceNote);
  const duplicate = await prisma.qualityInspectionRelease.findFirst({ where: duplicateDecisionWhere(existing), select: { releaseNo: true } });
  if (duplicate) businessError(`同一报告和目标已存在有效决定：${duplicate.releaseNo}`, 409, "DUPLICATE_ACTIVE_DECISION");
  const now = new Date();
  const item = await prisma.qualityInspectionRelease.update({
    where: { id },
    data: {
      ...reference.data,
      ...decision,
      releaseStatus: "已决定",
      decidedById: user.id,
      decidedByNameSnapshot: user.name,
      decidedAt: now,
      updatedById: user.id,
    },
    include: RELEASE_INCLUDE,
  });
  const logBase = {
    req,
    user,
    module: "quality-inspection-releases",
    actionCode: getQualityInspectionReleasePermission("decide"),
    actionName: "作出质量放行决定",
    targetType: "qualityInspectionRelease",
    targetId: item.id,
    targetCode: item.releaseNo,
  };
  await safeRecordOperationLog({ ...logBase, operationType: "决定" });
  await safeRecordBusinessLog({
    ...logBase,
    businessEventType: "质量放行决定",
    beforeSnapshot: businessSnapshot(existing),
    afterSnapshot: businessSnapshot(item),
  });
  ok(res, serializeRelease(item), "质量放行决定已保存");
}

async function revokeItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("revoke"));
  const existing = await prisma.qualityInspectionRelease.findUnique({ where: { id }, include: RELEASE_INCLUDE });
  if (!existing) return fail(res, 404, "NOT_FOUND", "质量放行记录不存在");
  if (existing.status !== STATUS_ENABLED || existing.releaseStatus !== "已决定") businessError("只有已决定且启用的记录可以撤销", 409, "INVALID_RELEASE_TRANSITION");
  const body = await readJson(req);
  assertNoProtectedFields(body, [], ["revocationReason"]);
  const revocationReason = requiredText(body, "revocationReason", "撤销原因");
  const now = new Date();
  const item = await prisma.qualityInspectionRelease.update({
    where: { id },
    data: {
      releaseStatus: "已撤销",
      revokedById: user.id,
      revokedByNameSnapshot: user.name,
      revokedAt: now,
      revocationReason,
      updatedById: user.id,
    },
    include: RELEASE_INCLUDE,
  });
  const logBase = {
    req,
    user,
    module: "quality-inspection-releases",
    actionCode: getQualityInspectionReleasePermission("revoke"),
    actionName: "撤销质量放行决定",
    targetType: "qualityInspectionRelease",
    targetId: item.id,
    targetCode: item.releaseNo,
  };
  await safeRecordOperationLog({ ...logBase, operationType: "撤销" });
  await safeRecordBusinessLog({
    ...logBase,
    businessEventType: "质量放行撤销",
    beforeSnapshot: businessSnapshot(existing),
    afterSnapshot: businessSnapshot(item),
  });
  ok(res, serializeRelease(item), "质量放行决定已撤销");
}

async function summary(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getQualityInspectionReleasePermission("view"));
  const where = {};
  for (const field of [
    "releaseType",
    "releaseStatus",
    "releaseDecision",
    "qualityInspectionReportId",
    "importBatchId",
    "exportBatchId",
    "salesOrderExportRouteId",
    "batchCodeId",
    "riskLevel",
    "status",
  ]) {
    const value = cleanText(url.searchParams.get(field));
    if (value) where[field] = value;
  }
  const items = await prisma.qualityInspectionRelease.findMany({ where, take: 5000 });
  ok(res, buildReleaseSummary(items));
}

async function handleQualityInspectionReleaseApi(req, res, path, url, readJson, apiPrefix = "/api/v1") {
  const base = `${apiPrefix}/quality-inspection-releases`;
  if (path === base) {
    if (req.method === "GET") return listItems(req, res, url);
    if (req.method === "POST") return createItem(req, res, readJson);
  }
  if (path === `${base}/summary` && req.method === "GET") return summary(req, res, url);
  const actionMatch = path.match(new RegExp(`^${base}/([^/]+)/(submit-review|decide|revoke)$`));
  if (actionMatch && req.method === "POST") {
    if (actionMatch[2] === "submit-review") return submitReview(req, res, actionMatch[1], readJson);
    if (actionMatch[2] === "decide") return decideItem(req, res, actionMatch[1], readJson);
    return revokeItem(req, res, actionMatch[1], readJson);
  }
  const match = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (match) {
    if (req.method === "GET") return getItem(req, res, match[1]);
    if (req.method === "PATCH") return updateItem(req, res, match[1], readJson);
    if (req.method === "DELETE") return disableItem(req, res, match[1]);
  }
  return false;
}

module.exports = {
  QUALITY_INSPECTION_RELEASE_BOUNDARY_NOTE,
  QUALITY_INSPECTION_RELEASE_PERMISSIONS,
  RELEASE_DECISIONS,
  RELEASE_STATUSES,
  RELEASE_TYPES,
  buildReleaseListWhere,
  buildReleaseReferenceData,
  buildReleaseSummary,
  calculateReleaseRisk,
  getQualityInspectionReleasePermission,
  handleQualityInspectionReleaseApi,
  serializeRelease,
  validateDecisionPayload,
  validateDraftPayload,
  validateReportReadyForDecision,
};
