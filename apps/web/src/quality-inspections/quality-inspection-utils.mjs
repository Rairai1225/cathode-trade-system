import { translateUI } from "../i18n/locale.mjs";

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function dateInput(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function nullableDate(value) {
  const text = cleanText(value);
  return text || null;
}

export const QUALITY_INSPECTION_BOUNDARY_TEXT =
  "质检报告仅用于内部质量状态台账和过程复核，不自动冻结库存，不自动阻断出入库，不自动生成 COA，不接实验室仪器，也不自动生成不合格处理流程。";

export const inspectionTypeOptions = ["原料 IQC", "外发返还检验", "生产过程检验", "成品检验", "出口前检验", "复检", "其他"];
export const inspectionObjectTypeOptions = ["进口料件", "国内料件", "外发返还物料", "生产产出物", "出口成品", "批次号", "其他"];
export const inspectionStatusOptions = ["待检", "检验中", "已完成", "待复核", "已复核", "已作废"];
export const qualityConclusionOptions = ["待判定", "合格", "不合格", "冻结", "让步接收", "不涉及"];
export const releaseStatusOptions = ["未放行", "已放行", "冻结", "让步放行", "不涉及"];
export const qualityGradeOptions = ["", "A", "B", "C", "不合格", "未分级"];
export const qualityItemResultOptions = ["待判定", "合格", "不合格", "不涉及"];

export function createEmptyQualityInspectionForm() {
  return {
    reportNo: "",
    inspectionType: "原料 IQC",
    inspectionObjectType: "进口料件",
    manualId: "",
    batchCodeId: "",
    materialId: "",
    productItemId: "",
    supplierId: "",
    importProcurementId: "",
    importBatchId: "",
    productionRecordId: "",
    exportBatchId: "",
    relatedBusinessNoSnapshot: "",
    sampleDate: "",
    inspectionDate: "",
    inspectorId: "",
    reviewerId: "",
    inspectionStatus: "待检",
    qualityConclusion: "待判定",
    qualityGrade: "",
    releaseStatus: "未放行",
    reportFileNote: "",
    abnormalNote: "",
    disposalSuggestion: "",
    remark: "",
    status: "启用",
  };
}

export function createEmptyQualityInspectionItemForm() {
  return {
    itemName: "",
    standardRequirement: "",
    measuredValue: "",
    unit: "",
    result: "待判定",
    method: "",
    sortOrder: "0",
    status: "启用",
    remark: "",
  };
}

export function validateQualityInspectionForm(form) {
  const errors = [];
  if (!cleanText(form.reportNo)) errors.push("请填写质检报告编号");
  if (!cleanText(form.inspectionType)) errors.push("请选择检验类型");
  if (!cleanText(form.inspectionObjectType)) errors.push("请选择检验对象类型");
  if (!cleanText(form.inspectionStatus)) errors.push("请选择检验状态");
  if (!cleanText(form.qualityConclusion)) errors.push("请选择质量结论");
  if (!cleanText(form.releaseStatus)) errors.push("请选择放行状态");
  return errors;
}

export function validateQualityInspectionItemForm(form) {
  const errors = [];
  if (!cleanText(form.itemName)) errors.push("请填写检验项目");
  if (form.sortOrder !== undefined && form.sortOrder !== "" && !Number.isInteger(Number(form.sortOrder))) {
    errors.push("排序必须是整数");
  }
  return errors;
}

export function buildQualityInspectionPayload(form) {
  return {
    reportNo: cleanText(form.reportNo),
    inspectionType: cleanText(form.inspectionType),
    inspectionObjectType: cleanText(form.inspectionObjectType),
    manualId: nullableText(form.manualId),
    batchCodeId: nullableText(form.batchCodeId),
    materialId: nullableText(form.materialId),
    productItemId: nullableText(form.productItemId),
    supplierId: nullableText(form.supplierId),
    importProcurementId: nullableText(form.importProcurementId),
    importBatchId: nullableText(form.importBatchId),
    productionRecordId: nullableText(form.productionRecordId),
    exportBatchId: nullableText(form.exportBatchId),
    relatedBusinessNoSnapshot: nullableText(form.relatedBusinessNoSnapshot),
    sampleDate: nullableDate(form.sampleDate),
    inspectionDate: nullableDate(form.inspectionDate),
    inspectorId: nullableText(form.inspectorId),
    reviewerId: nullableText(form.reviewerId),
    inspectionStatus: cleanText(form.inspectionStatus) || "待检",
    qualityConclusion: cleanText(form.qualityConclusion) || "待判定",
    qualityGrade: nullableText(form.qualityGrade),
    releaseStatus: cleanText(form.releaseStatus) || "未放行",
    reportFileNote: nullableText(form.reportFileNote),
    abnormalNote: nullableText(form.abnormalNote),
    disposalSuggestion: nullableText(form.disposalSuggestion),
    remark: nullableText(form.remark),
    status: cleanText(form.status) || "启用",
  };
}

export function buildQualityInspectionItemPayload(form) {
  return {
    itemName: cleanText(form.itemName),
    standardRequirement: nullableText(form.standardRequirement),
    measuredValue: nullableText(form.measuredValue),
    unit: nullableText(form.unit),
    result: cleanText(form.result) || "待判定",
    method: nullableText(form.method),
    sortOrder: Number.isInteger(Number(form.sortOrder)) ? Number(form.sortOrder) : 0,
    status: cleanText(form.status) || "启用",
    remark: nullableText(form.remark),
  };
}

export function mapQualityInspectionToForm(report = {}) {
  return {
    ...createEmptyQualityInspectionForm(),
    reportNo: report.reportNo || "",
    inspectionType: report.inspectionType || "原料 IQC",
    inspectionObjectType: report.inspectionObjectType || "进口料件",
    manualId: report.manualId || "",
    batchCodeId: report.batchCodeId || "",
    materialId: report.materialId || "",
    productItemId: report.productItemId || "",
    supplierId: report.supplierId || "",
    importProcurementId: report.importProcurementId || "",
    importBatchId: report.importBatchId || "",
    productionRecordId: report.productionRecordId || "",
    exportBatchId: report.exportBatchId || "",
    relatedBusinessNoSnapshot: report.relatedBusinessNoSnapshot || "",
    sampleDate: dateInput(report.sampleDate),
    inspectionDate: dateInput(report.inspectionDate),
    inspectorId: report.inspectorId || "",
    reviewerId: report.reviewerId || "",
    inspectionStatus: report.inspectionStatus || "待检",
    qualityConclusion: report.qualityConclusion || "待判定",
    qualityGrade: report.qualityGrade || "",
    releaseStatus: report.releaseStatus || "未放行",
    reportFileNote: report.reportFileNote || "",
    abnormalNote: report.abnormalNote || "",
    disposalSuggestion: report.disposalSuggestion || "",
    remark: report.remark || "",
    status: report.status || "启用",
  };
}

export function mapQualityInspectionItemToForm(item = {}) {
  return {
    ...createEmptyQualityInspectionItemForm(),
    itemName: item.itemName || "",
    standardRequirement: item.standardRequirement || "",
    measuredValue: item.measuredValue || "",
    unit: item.unit || "",
    result: item.result || "待判定",
    method: item.method || "",
    sortOrder: item.sortOrder ?? "0",
    status: item.status || "启用",
    remark: item.remark || "",
  };
}

export function getQualityConclusionClass(value) {
  if (["不合格", "冻结"].includes(value)) return "status-badge danger";
  if (["待判定", "未放行"].includes(value)) return "status-badge warning";
  if (["合格", "已放行", "让步接收", "让步放行", "不涉及"].includes(value)) return "status-badge success";
  return "status-badge";
}

export function getQualityReleaseWarning(summary) {
  if (!summary) return "";
  const releaseStatus = summary.releaseStatus || summary.report?.releaseStatus;
  if (["已放行", "让步放行", "不涉及"].includes(releaseStatus)) return "";
  const reportNo = summary.reportNo || summary.report?.reportNo || "最新质检报告";
  return `${reportNo} 质检未放行，出口或继续流转前需质量复核。`;
}

export function formatQualitySummary(summary, locale) {
  if (!summary || summary.status === "empty") {
    return { label: translateUI("未关联质检报告", locale), status: "empty", className: "status-badge muted" };
  }
  const reportNo = summary.reportNo || summary.report?.reportNo || translateUI("质检报告", locale);
  const qualityConclusion = summary.qualityConclusion || summary.report?.qualityConclusion || "待判定";
  const releaseStatus = summary.releaseStatus || summary.report?.releaseStatus || "未放行";
  const status = summary.status || (["不合格", "冻结"].includes(qualityConclusion) ? "danger" : releaseStatus === "已放行" ? "ready" : "warning");
  return {
    label: [reportNo, translateUI(qualityConclusion, locale), translateUI(releaseStatus, locale)].join(" / "),
    status,
    className: status === "danger" ? "status-badge danger" : status === "warning" ? "status-badge warning" : "status-badge success",
  };
}

export function formatDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}
