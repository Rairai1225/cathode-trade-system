function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function nullableDate(value) {
  const text = cleanText(value);
  return text || null;
}

function dateInput(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

export const EXCEPTION_CASE_BOUNDARY_TEXT =
  "异常处置仅用于内部登记、分派、处理、复核和关闭留痕，不自动冻结库存，不自动阻断出入库，不做库存冲正，不做正式 8D，不自动生成 COA，不接 OA 审批，不自动生成客户投诉或供应商索赔，也不改变进口、外发、生产、出口、库存流水、手册余额、业务异常提醒或卡点规则。";

export const exceptionTypeOptions = ["质量异常", "数量异常", "资料异常", "库存异常", "进口异常", "外发异常", "生产异常", "出口异常", "系统数据异常", "其他"];
export const exceptionSourceOptions = ["人工登记", "质检报告", "批次号档案", "进口采购与在途", "进口批次", "库存流水", "外发加工", "生产记录", "出口批次", "倒挂预警", "卡点", "任务/风险", "其他"];
export const severityLevelOptions = ["高", "中", "低"];
export const exceptionCaseStatusOptions = ["草稿", "待分派", "处理中", "待复核", "已关闭", "已取消"];
export const nonconformingDispositionOptions = ["人工复核", "复检", "让步接收", "返工", "退回供应商", "补资料", "数量复核", "单证复核", "报废建议", "不涉及"];
export const impactLevelOptions = ["无", "低", "中", "高"];
export const actionTypeOptions = ["登记", "分派", "原因分析", "临时措施", "纠正措施", "预防措施", "复核", "关闭", "取消", "补充说明"];
export const actionResultOptions = ["已完成", "处理中", "待跟进", "需复核", "未通过", "不适用"];

export function createEmptyExceptionCaseForm() {
  return {
    caseNo: "",
    caseTitle: "",
    exceptionType: "质量异常",
    exceptionSource: "人工登记",
    severityLevel: "中",
    manualId: "",
    salesOrderId: "",
    qualityInspectionId: "",
    batchCodeId: "",
    importProcurementId: "",
    importBatchId: "",
    inventoryMovementId: "",
    outsourcingOrderId: "",
    productionRecordId: "",
    exportBatchId: "",
    materialId: "",
    productItemId: "",
    relatedBusinessNoSnapshot: "",
    discoveredAt: "",
    discoveredById: "",
    responsibleDepartment: "",
    responsibleUserId: "",
    requiredResolutionDate: "",
    caseStatus: "草稿",
    nonconformingDisposition: "人工复核",
    qualityImpactLevel: "中",
    customsImpactLevel: "无",
    inventoryImpactLevel: "无",
    customerImpactLevel: "无",
    description: "",
    rootCauseAnalysis: "",
    temporaryMeasure: "",
    correctiveMeasure: "",
    preventiveMeasure: "",
    finalConclusion: "",
    closeReason: "",
    status: "启用",
    remark: "",
  };
}

export function createEmptyExceptionActionForm() {
  return {
    actionType: "登记",
    actionDate: "",
    operatorId: "",
    department: "",
    actionContent: "",
    resultStatus: "已完成",
    nextAction: "",
    attachmentNote: "",
    status: "启用",
    remark: "",
  };
}

export function validateExceptionCaseForm(form = {}) {
  const errors = [];
  if (!cleanText(form.caseNo)) errors.push("请填写异常处置单号");
  if (!cleanText(form.caseTitle)) errors.push("请填写异常标题");
  if (!cleanText(form.responsibleDepartment)) errors.push("请填写责任部门");
  if (!cleanText(form.exceptionType)) errors.push("请选择异常类型");
  if (!cleanText(form.exceptionSource)) errors.push("请选择异常来源");
  if (!cleanText(form.severityLevel)) errors.push("请选择严重等级");
  if (!cleanText(form.caseStatus)) errors.push("请选择处置状态");
  return errors;
}

export function validateExceptionActionForm(form = {}) {
  const errors = [];
  if (!cleanText(form.actionContent)) errors.push("请填写处理内容");
  if (!cleanText(form.actionType)) errors.push("请选择动作类型");
  if (!cleanText(form.resultStatus)) errors.push("请选择处理结果");
  return errors;
}

export function buildExceptionCasePayload(form = {}) {
  return {
    caseNo: cleanText(form.caseNo),
    caseTitle: cleanText(form.caseTitle),
    exceptionType: cleanText(form.exceptionType) || "质量异常",
    exceptionSource: cleanText(form.exceptionSource) || "人工登记",
    severityLevel: cleanText(form.severityLevel) || "中",
    manualId: nullableText(form.manualId),
    salesOrderId: nullableText(form.salesOrderId),
    qualityInspectionId: nullableText(form.qualityInspectionId),
    batchCodeId: nullableText(form.batchCodeId),
    importProcurementId: nullableText(form.importProcurementId),
    importBatchId: nullableText(form.importBatchId),
    inventoryMovementId: nullableText(form.inventoryMovementId),
    outsourcingOrderId: nullableText(form.outsourcingOrderId),
    productionRecordId: nullableText(form.productionRecordId),
    exportBatchId: nullableText(form.exportBatchId),
    materialId: nullableText(form.materialId),
    productItemId: nullableText(form.productItemId),
    relatedBusinessNoSnapshot: nullableText(form.relatedBusinessNoSnapshot),
    discoveredAt: nullableDate(form.discoveredAt),
    discoveredById: nullableText(form.discoveredById),
    responsibleDepartment: cleanText(form.responsibleDepartment),
    responsibleUserId: nullableText(form.responsibleUserId),
    requiredResolutionDate: nullableDate(form.requiredResolutionDate),
    caseStatus: cleanText(form.caseStatus) || "草稿",
    nonconformingDisposition: cleanText(form.nonconformingDisposition) || "人工复核",
    qualityImpactLevel: cleanText(form.qualityImpactLevel) || "中",
    customsImpactLevel: cleanText(form.customsImpactLevel) || "无",
    inventoryImpactLevel: cleanText(form.inventoryImpactLevel) || "无",
    customerImpactLevel: cleanText(form.customerImpactLevel) || "无",
    description: nullableText(form.description),
    rootCauseAnalysis: nullableText(form.rootCauseAnalysis),
    temporaryMeasure: nullableText(form.temporaryMeasure),
    correctiveMeasure: nullableText(form.correctiveMeasure),
    preventiveMeasure: nullableText(form.preventiveMeasure),
    finalConclusion: nullableText(form.finalConclusion),
    closeReason: nullableText(form.closeReason),
    status: cleanText(form.status) || "启用",
    remark: nullableText(form.remark),
  };
}

export function buildExceptionActionPayload(form = {}) {
  return {
    actionType: cleanText(form.actionType) || "登记",
    actionDate: nullableDate(form.actionDate),
    operatorId: nullableText(form.operatorId),
    department: nullableText(form.department),
    actionContent: cleanText(form.actionContent),
    resultStatus: cleanText(form.resultStatus) || "已完成",
    nextAction: nullableText(form.nextAction),
    attachmentNote: nullableText(form.attachmentNote),
    status: cleanText(form.status) || "启用",
    remark: nullableText(form.remark),
  };
}

export function mapExceptionCaseToForm(item = {}) {
  return {
    ...createEmptyExceptionCaseForm(),
    caseNo: item.caseNo || "",
    caseTitle: item.caseTitle || "",
    exceptionType: item.exceptionType || "质量异常",
    exceptionSource: item.exceptionSource || "人工登记",
    severityLevel: item.severityLevel || "中",
    manualId: item.manualId || "",
    salesOrderId: item.salesOrderId || "",
    qualityInspectionId: item.qualityInspectionId || "",
    batchCodeId: item.batchCodeId || "",
    importProcurementId: item.importProcurementId || "",
    importBatchId: item.importBatchId || "",
    inventoryMovementId: item.inventoryMovementId || "",
    outsourcingOrderId: item.outsourcingOrderId || "",
    productionRecordId: item.productionRecordId || "",
    exportBatchId: item.exportBatchId || "",
    materialId: item.materialId || "",
    productItemId: item.productItemId || "",
    relatedBusinessNoSnapshot: item.relatedBusinessNoSnapshot || "",
    discoveredAt: dateInput(item.discoveredAt),
    discoveredById: item.discoveredById || "",
    responsibleDepartment: item.responsibleDepartment || "",
    responsibleUserId: item.responsibleUserId || "",
    requiredResolutionDate: dateInput(item.requiredResolutionDate),
    caseStatus: item.caseStatus || "草稿",
    nonconformingDisposition: item.nonconformingDisposition || "人工复核",
    qualityImpactLevel: item.qualityImpactLevel || "中",
    customsImpactLevel: item.customsImpactLevel || "无",
    inventoryImpactLevel: item.inventoryImpactLevel || "无",
    customerImpactLevel: item.customerImpactLevel || "无",
    description: item.description || "",
    rootCauseAnalysis: item.rootCauseAnalysis || "",
    temporaryMeasure: item.temporaryMeasure || "",
    correctiveMeasure: item.correctiveMeasure || "",
    preventiveMeasure: item.preventiveMeasure || "",
    finalConclusion: item.finalConclusion || "",
    closeReason: item.closeReason || "",
    status: item.status || "启用",
    remark: item.remark || "",
  };
}

export function mapExceptionActionToForm(item = {}) {
  return {
    ...createEmptyExceptionActionForm(),
    actionType: item.actionType || "登记",
    actionDate: dateInput(item.actionDate),
    operatorId: item.operatorId || "",
    department: item.department || "",
    actionContent: item.actionContent || "",
    resultStatus: item.resultStatus || "已完成",
    nextAction: item.nextAction || "",
    attachmentNote: item.attachmentNote || "",
    status: item.status || "启用",
    remark: item.remark || "",
  };
}

export function getExceptionSeverityClass(value) {
  if (value === "高") return "status-badge danger";
  if (value === "中") return "status-badge warning";
  if (value === "低") return "status-badge success";
  return "status-badge muted";
}

export function getExceptionStatusClass(value) {
  if (["已关闭"].includes(value)) return "status-badge success";
  if (["已取消", "停用", "异常关闭"].includes(value)) return "status-badge danger";
  if (["待复核", "处理中"].includes(value)) return "status-badge warning";
  return "status-badge muted";
}

export function formatDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}

export function formatExceptionCaseSummary(summary) {
  if (!summary || summary.status === "empty" || !Number(summary.total)) {
    return { label: "未关联异常处置单", status: "empty", className: "status-badge muted" };
  }
  const total = Number(summary.total || 0);
  const openCount = Number(summary.openCount || 0);
  const highSeverityCount = Number(summary.highSeverityCount || 0);
  const overdueCount = Number(summary.overdueCount || 0);
  const parts = [`${total} 单`];
  if (openCount) parts.push(`${openCount} 未关闭`);
  if (highSeverityCount) parts.push(`${highSeverityCount} 高风险`);
  if (overdueCount) parts.push(`${overdueCount} 逾期`);
  const status = summary.status || (highSeverityCount || overdueCount ? "danger" : openCount ? "warning" : "ready");
  return {
    label: parts.join(" / "),
    status,
    className: status === "danger" ? "status-badge danger" : status === "warning" ? "status-badge warning" : "status-badge success",
  };
}

export function getExceptionActionPermission(action) {
  return `action.exceptionCases.${action}`;
}
