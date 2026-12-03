export const QUALITY_INSPECTION_RELEASE_PAGE_CONFIG = {
  routeKey: "quality-inspection-releases",
  endpoint: "/quality-inspection-releases",
  pagePermission: "page.quality-inspection-releases",
};

export const QUALITY_INSPECTION_RELEASE_ACTIONS = {
  create: "action.qualityInspectionReleases.create",
  edit: "action.qualityInspectionReleases.edit",
  disable: "action.qualityInspectionReleases.disable",
  submitReview: "action.qualityInspectionReleases.submitReview",
  decide: "action.qualityInspectionReleases.decide",
  revoke: "action.qualityInspectionReleases.revoke",
};

export const RELEASE_TYPE_OPTIONS = ["IQC", "OQC"];
export const RELEASE_STATUS_OPTIONS = ["草稿", "待复核", "已决定", "已撤销"];
export const RELEASE_DECISION_OPTIONS = ["未决定", "已放行", "有条件放行", "不放行"];
export const FORMAL_RELEASE_DECISIONS = ["已放行", "有条件放行", "不放行"];
export const RISK_LEVEL_OPTIONS = ["低", "中", "高"];
export const RECORD_STATUS_OPTIONS = ["启用", "停用"];

export const RELEASE_TYPE_LABELS = {
  IQC: "IQC 来料放行",
  OQC: "OQC 出口放行",
};

export const QUALITY_INSPECTION_RELEASE_BOUNDARY_TEXT =
  "质量放行用于记录基于质检报告作出的内部 IQC / OQC 放行决定，包括提交复核、决定、撤销、责任人和历史。该台账不自动冻结库存，不阻断入库、生产、出口出库或报关，也不代表海关放行、客户最终验收或正式 COA。";
export const QUALITY_INSPECTION_RELEASE_FACT_TEXT =
  "质检报告记录检验事实；质量放行记录内部决定。已放行不等于库存已解冻或出口批次已出库，不放行也不会自动冻结库存，后续处置仍需人工按公司制度执行。";
export const QUALITY_INSPECTION_RELEASE_AUDIT_TEXT =
  "作出决定和撤销会形成 OperationLog 与 BusinessLog 审计事实，但日志不会触发库存、入库、出库、报关或其他业务状态变化。";
export const QUALITY_INSPECTION_RELEASE_DISABLE_TEXT =
  "停用只隐藏该记录的正常使用，不删除历史。已决定且未撤销记录不能直接停用。";

export function getReleaseActionPermission(action) {
  return QUALITY_INSPECTION_RELEASE_ACTIONS[action] || QUALITY_INSPECTION_RELEASE_PAGE_CONFIG.pagePermission;
}

export function getReleaseTypeLabel(value) {
  return RELEASE_TYPE_LABELS[value] || displayReleaseValue(value);
}

export function displayReleaseValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function getReleaseBadgeClass(value) {
  if (["已放行", "已决定", "启用", "低"].includes(value)) return "status-badge success";
  if (["待复核", "有条件放行", "草稿", "中"].includes(value)) return "status-badge warning";
  if (["不放行", "已撤销", "停用", "高"].includes(value)) return "status-badge danger";
  return "status-badge neutral";
}
