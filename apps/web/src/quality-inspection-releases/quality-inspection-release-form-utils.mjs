import {
  QUALITY_INSPECTION_RELEASE_ACTIONS,
  displayReleaseValue,
} from "./quality-inspection-release-options.mjs";

const PROTECTED_DRAFT_FIELDS = new Set([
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
  "submittedAt",
  "decidedById",
  "decidedAt",
  "revokedById",
  "revokedAt",
  "revocationReason",
  "createdById",
  "updatedById",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

const DRAFT_FIELDS = [
  "releaseNo",
  "releaseType",
  "qualityInspectionReportId",
  "importBatchId",
  "exportBatchId",
  "salesOrderExportRouteId",
  "batchCodeId",
  "qualityResponsibleDepartment",
  "responsibleUserId",
  "releaseBasis",
  "decisionReason",
  "conditionalRequirements",
  "deviationAcceptanceNote",
  "validFrom",
  "validUntil",
  "releaseDocumentRef",
  "coaReference",
  "customerApprovalReference",
  "exceptionCaseReference",
  "riskLevel",
  "riskNote",
  "isCritical",
  "remark",
];

export const SUMMARY_FILTER_FIELDS = [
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
];

export function createAdvancedReleaseFilters(values = {}) {
  return {
    batchCodeId: values.batchCodeId ?? "",
    decidedById: values.decidedById ?? "",
    responsibleUserId: values.responsibleUserId ?? "",
    isCritical: values.isCritical ?? "",
    decidedAtFrom: values.decidedAtFrom ?? "",
    decidedAtTo: values.decidedAtTo ?? "",
  };
}

export function createReleaseFilters() {
  return {
    keyword: "",
    releaseNo: "",
    releaseType: "",
    releaseStatus: "",
    releaseDecision: "",
    qualityInspectionReportId: "",
    importBatchId: "",
    exportBatchId: "",
    salesOrderExportRouteId: "",
    riskLevel: "",
    status: "",
    ...createAdvancedReleaseFilters(),
  };
}

export function cleanReleaseParams(values = {}, allowedFields = Object.keys(createReleaseFilters())) {
  return Object.fromEntries(
    allowedFields
      .filter((field) => values[field] !== undefined && values[field] !== null && String(values[field]).trim() !== "")
      .map((field) => [field, typeof values[field] === "string" ? values[field].trim() : values[field]]),
  );
}

export function mapReleaseListFilters(filters = {}) {
  return cleanReleaseParams(filters);
}

export function mapReleaseSummaryFilters(filters = {}) {
  return cleanReleaseParams(filters, SUMMARY_FILTER_FIELDS);
}

export function normalizeReleaseSummary(summary = {}) {
  const number = (field) => Number(summary?.[field] || 0);
  return {
    total: number("total"),
    activeCount: number("activeCount"),
    draftCount: number("draftCount"),
    pendingReviewCount: number("pendingReviewCount"),
    decidedCount: number("decidedCount"),
    releasedCount: number("releasedCount"),
    conditionalReleasedCount: number("conditionalReleasedCount"),
    rejectedCount: number("rejectedCount"),
    revokedCount: number("revokedCount"),
    expiredCount: number("expiredCount"),
    highRiskCount: number("highRiskCount"),
    iqcCount: number("iqcCount"),
    oqcCount: number("oqcCount"),
    recentDecisions: Array.isArray(summary?.recentDecisions) ? summary.recentDecisions : [],
    pendingDecisions: Array.isArray(summary?.pendingDecisions) ? summary.pendingDecisions : [],
    boundaryNote: summary?.boundaryNote || "",
  };
}

export function formatReleaseDate(value, { dateOnly = false } = {}) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(dateOnly ? {} : { hour: "2-digit", minute: "2-digit", hour12: false }),
  }).format(date);
}

export function toDateTimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function getValidityLabel(item = {}, now = new Date()) {
  if (!item.validUntil) return "—";
  return new Date(item.validUntil).getTime() < now.getTime() ? "有效期已过" : `至 ${formatReleaseDate(item.validUntil, { dateOnly: true })}`;
}

export function createQualityInspectionReleaseForm() {
  return {
    releaseNo: "",
    releaseType: "IQC",
    qualityInspectionReportId: "",
    importBatchId: "",
    exportBatchId: "",
    salesOrderExportRouteId: "",
    batchCodeId: "",
    qualityResponsibleDepartment: "品质管理部",
    responsibleUserId: "",
    releaseBasis: "",
    decisionReason: "",
    conditionalRequirements: "",
    deviationAcceptanceNote: "",
    validFrom: "",
    validUntil: "",
    releaseDocumentRef: "",
    coaReference: "",
    customerApprovalReference: "",
    exceptionCaseReference: "",
    riskLevel: "低",
    riskNote: "",
    isCritical: false,
    remark: "",
  };
}

export function createQualityInspectionReleaseFormFromItem(item = {}) {
  const form = createQualityInspectionReleaseForm();
  for (const field of Object.keys(form)) {
    if (["validFrom", "validUntil"].includes(field)) form[field] = toDateTimeLocal(item[field]);
    else if (field === "isCritical") form[field] = Boolean(item[field]);
    else form[field] = item[field] ?? "";
  }
  return form;
}

function blank(value) {
  return value === null || value === undefined || String(value).trim() === "";
}

export function validateReleaseDraft(form = {}, { forSubmit = false } = {}) {
  const errors = [];
  for (const [field, message] of [
    ["releaseNo", "请填写放行编号"],
    ["releaseType", "请选择放行类型"],
    ["qualityInspectionReportId", "请选择质检报告"],
    ["qualityResponsibleDepartment", "请填写质量责任部门"],
  ]) {
    if (blank(form[field])) errors.push(message);
  }
  if (!blank(form.releaseType) && !["IQC", "OQC"].includes(form.releaseType)) errors.push("放行类型只能是 IQC 或 OQC");
  if (form.releaseType === "IQC" && (form.exportBatchId || form.salesOrderExportRouteId)) errors.push("IQC 放行不得关联出口批次或出口路径");
  if (form.releaseType === "OQC" && form.importBatchId) errors.push("OQC 放行不得关联进口批次");
  if (form.releaseType === "OQC" && blank(form.exportBatchId)) errors.push("OQC 放行必须关联出口批次");
  if (forSubmit && blank(form.releaseBasis)) errors.push("提交复核前必须填写放行依据");
  if (form.validFrom && form.validUntil && new Date(form.validUntil) < new Date(form.validFrom)) errors.push("有效期结束不能早于开始");
  return Array.from(new Set(errors));
}

export function mapReleaseDraftToPayload(form = {}, { editing = false } = {}) {
  const payload = {};
  for (const field of DRAFT_FIELDS) {
    if (editing && field === "releaseNo") continue;
    if (PROTECTED_DRAFT_FIELDS.has(field) || form[field] === undefined) continue;
    const value = form[field];
    if (["validFrom", "validUntil"].includes(field)) payload[field] = value ? new Date(value).toISOString() : null;
    else if (field === "isCritical") payload[field] = Boolean(value);
    else payload[field] = typeof value === "string" ? value.trim() || null : value;
  }
  if (!editing) payload.releaseNo = String(form.releaseNo || "").trim();
  return payload;
}

export function createDecisionForm(item = {}) {
  return {
    releaseDecision: "已放行",
    decisionReason: item.decisionReason || "",
    releaseBasis: item.releaseBasis || "",
    conditionalRequirements: item.conditionalRequirements || "",
    deviationAcceptanceNote: item.deviationAcceptanceNote || "",
    validFrom: toDateTimeLocal(item.validFrom),
    validUntil: toDateTimeLocal(item.validUntil),
  };
}

export function validateReleaseDecision(form = {}, report = {}) {
  const errors = [];
  if (!["已放行", "有条件放行", "不放行"].includes(form.releaseDecision)) errors.push("请选择允许的放行决定");
  if (blank(form.decisionReason)) errors.push(form.releaseDecision === "不放行" ? "请填写不放行原因" : "请填写决定原因");
  if (blank(form.releaseBasis)) errors.push("请填写放行依据");
  if (form.releaseDecision === "有条件放行" && blank(form.conditionalRequirements)) errors.push("有条件放行必须填写放行条件");
  if (["不合格", "冻结"].includes(report?.qualityConclusion) && ["已放行", "有条件放行"].includes(form.releaseDecision) && blank(form.deviationAcceptanceNote)) {
    errors.push("报告结论为不合格或冻结时，放行必须填写偏差接受说明");
  }
  if (form.validFrom && form.validUntil && new Date(form.validUntil) < new Date(form.validFrom)) errors.push("有效期结束不能早于开始");
  return Array.from(new Set(errors));
}

export function mapReleaseDecisionToPayload(form = {}) {
  return {
    releaseDecision: form.releaseDecision,
    decisionReason: String(form.decisionReason || "").trim(),
    releaseBasis: String(form.releaseBasis || "").trim(),
    conditionalRequirements: String(form.conditionalRequirements || "").trim() || null,
    deviationAcceptanceNote: String(form.deviationAcceptanceNote || "").trim() || null,
    validFrom: form.validFrom ? new Date(form.validFrom).toISOString() : null,
    validUntil: form.validUntil ? new Date(form.validUntil).toISOString() : null,
  };
}

function reportReleaseType(report) {
  if (["来料检验", "原料 IQC"].includes(report.inspectionType)) return "IQC";
  if (report.inspectionType === "出口前检验" || (report.inspectionType === "成品检验" && report.exportBatchId)) return "OQC";
  return null;
}

export function filterReportsByReleaseType(reports = [], releaseType) {
  return reports.filter((report) => report.status !== "停用" && reportReleaseType(report) === releaseType);
}

export function applyReleaseReportContext(form, report) {
  if (!report) return { ...form, qualityInspectionReportId: "", importBatchId: "", exportBatchId: "", salesOrderExportRouteId: "", batchCodeId: "" };
  const releaseType = reportReleaseType(report) || form.releaseType;
  return {
    ...form,
    releaseType,
    qualityInspectionReportId: report.id,
    importBatchId: releaseType === "IQC" ? report.importBatchId || report.importBatch?.id || "" : "",
    exportBatchId: releaseType === "OQC" ? report.exportBatchId || report.exportBatch?.id || "" : "",
    salesOrderExportRouteId: releaseType === "OQC"
      ? report.exportBatch?.salesOrderExportRouteId || report.exportBatch?.salesOrderExportRoute?.id || ""
      : "",
    batchCodeId: report.batchCodeId || report.batchCode?.id || "",
  };
}

export function resetReleaseTypeContext(form, releaseType) {
  return {
    ...form,
    releaseType,
    qualityInspectionReportId: "",
    importBatchId: "",
    exportBatchId: "",
    salesOrderExportRouteId: "",
    batchCodeId: "",
  };
}

export function getReleaseActionVisibility(item = {}, permissions = {}) {
  const enabled = item.status === "启用";
  return {
    edit: Boolean(enabled && item.releaseStatus === "草稿" && permissions[QUALITY_INSPECTION_RELEASE_ACTIONS.edit]),
    submitReview: Boolean(enabled && item.releaseStatus === "草稿" && permissions[QUALITY_INSPECTION_RELEASE_ACTIONS.submitReview]),
    decide: Boolean(enabled && item.releaseStatus === "待复核" && permissions[QUALITY_INSPECTION_RELEASE_ACTIONS.decide]),
    revoke: Boolean(enabled && item.releaseStatus === "已决定" && permissions[QUALITY_INSPECTION_RELEASE_ACTIONS.revoke]),
    disable: Boolean(enabled && ["草稿", "待复核", "已撤销"].includes(item.releaseStatus) && permissions[QUALITY_INSPECTION_RELEASE_ACTIONS.disable]),
  };
}

export function getReleaseRiskMessages(item = {}) {
  const messages = [
    ...(Array.isArray(item.riskFlags) ? item.riskFlags : []),
    ...(Array.isArray(item.missingBasisFlags) ? item.missingBasisFlags : []),
    ...(Array.isArray(item.targetMismatchFlags) ? item.targetMismatchFlags : []),
  ];
  if (item.isConditionalRelease && item.conditionalRequirements) messages.unshift(`有条件放行：${item.conditionalRequirements}`);
  if (item.isRejected) messages.unshift("当前内部决定为不放行，请按公司制度人工确认后续处置");
  if (item.isRevoked) messages.unshift("当前决定已撤销，请勿将原决定视为现行放行依据");
  if (item.isExpired) messages.unshift("放行有效期已过，请重新复核");
  return Array.from(new Set(messages.filter(Boolean)));
}

export function releaseTargetLabel(item = {}) {
  if (item.releaseType === "IQC") {
    return [item.importBatch?.importBatchNo || item.importBatchNoSnapshot, item.batchCode?.batchCode || item.batchCodeSnapshot].filter(Boolean).join(" / ") || "—";
  }
  return [item.exportBatch?.exportBatchNo || item.exportBatchNoSnapshot, item.salesOrderExportRoute?.routeNo || item.salesOrderExportRouteNoSnapshot, item.batchCode?.batchCode || item.batchCodeSnapshot].filter(Boolean).join(" / ") || "—";
}

export function reportOptionLabel(report = {}) {
  return [report.reportNo, report.inspectionType, report.inspectionStatus, report.qualityConclusion].filter(Boolean).join(" / ") || displayReleaseValue(report.id);
}
