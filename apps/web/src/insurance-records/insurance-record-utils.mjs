export const INSURANCE_RECORD_PAGE_CONFIG = {
  routeKey: "insurance-records",
  endpoint: "/insurance-records",
  pagePermission: "page.insurance-records",
};

export const INSURANCE_RECORD_ACTION_PERMISSIONS = {
  create: "action.insuranceRecords.create",
  edit: "action.insuranceRecords.edit",
  disable: "action.insuranceRecords.disable",
};

export const INSURANCE_TYPE_LABELS = {
  marine_cargo: "海运货物保险",
  domestic_transit: "国内运输保险",
  air_cargo: "航空货物保险",
  multimodal: "多式联运保险",
  other: "其他保险",
};

export const INSURANCE_STATUS_OPTIONS = ["草稿", "待确认", "待投保", "已投保", "保单已出", "已生效", "已到期", "已取消", "异常"];
export const DOCUMENT_STATUS_OPTIONS = ["未准备", "准备中", "待核对", "已齐全", "已归档"];
export const CLAIM_STATUS_OPTIONS = ["无索赔", "待评估", "索赔中", "已结案"];
export const RISK_LEVEL_OPTIONS = ["低", "中", "高"];
export const RECORD_STATUS_OPTIONS = ["启用", "停用"];

export const INSURANCE_RECORD_BOUNDARY_TEXT =
  "保险台账只做内部保险协同和资料追溯，不自动投保，不连接保险公司，不生成正式保单，不自动付款，不做财务结算或正式理赔，不生成库存流水，不修改手册余额，也不改变出口路径、出口批次或船务节点状态。";
export const INSURANCE_RECORD_SHORT_NOTICE =
  "保险状态、金额和资料仅为内部台账记录。正式保险责任、保单效力、保费和索赔结论应以合同、正式保单、保险凭证及保险公司确认为准。";
export const INSURANCE_FINANCE_BOUNDARY_TEXT =
  "保险金额和参考保费仅作内部台账记录，不代表财务确认，不执行付款、应付、核销或会计处理。";
export const INSURANCE_CLAIM_BOUNDARY_TEXT =
  "本区只记录索赔摘要，不代表系统已建立正式理赔案件，也不执行报案、定损、审批、赔款确认或财务入账。";
export const INSURANCE_DOCUMENT_BOUNDARY_TEXT =
  "当前仅保存资料名称、共享盘路径、URL、资料编号或文字说明，不代表文件已经真实上传。";
export const INSURANCE_SAVE_REVIEW_TEXT =
  "提示仅用于内部复核，不代表保险公司承保确认、合同责任判断、法律意见、保险专业意见或财务结算结论，也不自动阻断出口业务动作。";
export const INSURANCE_RECORD_DISABLE_CONFIRM_TEXT =
  "停用保险记录只会将该内部台账设为停用，不会删除历史记录，不会撤销正式保单，不会修改出口路径、出口批次、船务节点、库存流水或手册余额，也不会改变已经完成的出口出库、报关或出口状态。";

const DATE_FIELDS = ["policyIssuedAt", "policyEffectiveAt", "coverageStartAt", "coverageEndAt"];
const NUMBER_FIELDS = ["insuredAmount", "coverageRate", "premiumAmount", "claimAmount"];
const SERVER_SNAPSHOT_FIELDS = ["salesOrderExportRouteNoSnapshot", "exportBatchNoSnapshot", "shippingNodeNoSnapshot"];

export function displayInsuranceValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function getInsuranceTypeLabel(value) {
  return INSURANCE_TYPE_LABELS[value] || displayInsuranceValue(value);
}

export function formatInsuranceDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function toDateTimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function formatInsuranceMoney(amount, currency) {
  if (amount === null || amount === undefined || amount === "") return "—";
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return "—";
  const formatted = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(numeric);
  return currency ? `${currency} ${formatted}` : formatted;
}

export function formatCoverageRate(value) {
  if (value === null || value === undefined || value === "") return "—";
  const numeric = Number(value);
  return Number.isFinite(numeric) ? `${numeric}%` : "—";
}

export function getExpiryDisplay(item = {}) {
  if (item.isExpired) return item.daysUntilExpiry === null || item.daysUntilExpiry === undefined ? "已过期" : `已过期 ${Math.abs(item.daysUntilExpiry)} 天`;
  if (item.isExpiringSoon) return item.daysUntilExpiry === null || item.daysUntilExpiry === undefined ? "即将到期" : `${item.daysUntilExpiry} 天后到期`;
  if (item.daysUntilExpiry !== null && item.daysUntilExpiry !== undefined) return `剩余 ${item.daysUntilExpiry} 天`;
  return "—";
}

export function normalizeInsuranceSummary(summary = {}) {
  const number = (field) => Number(summary?.[field] || 0);
  return {
    total: number("total"),
    activeCount: number("activeCount"),
    draftCount: number("draftCount"),
    pendingInsuranceCount: number("pendingInsuranceCount"),
    insuredCount: number("insuredCount"),
    policyIssuedCount: number("policyIssuedCount"),
    inForceCount: number("inForceCount"),
    expiredCount: number("expiredCount"),
    expiring7DaysCount: number("expiring7DaysCount"),
    highRiskCount: number("highRiskCount"),
    missingPolicyNoCount: number("missingPolicyNoCount"),
    missingDocumentCount: number("missingDocumentCount"),
    openClaimCount: number("openClaimCount"),
    insuredAmountByCurrency: summary?.insuredAmountByCurrency && typeof summary.insuredAmountByCurrency === "object" ? summary.insuredAmountByCurrency : {},
    premiumAmountByCurrency: summary?.premiumAmountByCurrency && typeof summary.premiumAmountByCurrency === "object" ? summary.premiumAmountByCurrency : {},
    nextExpiringRecords: Array.isArray(summary?.nextExpiringRecords) ? summary.nextExpiringRecords : [],
    recentIssuedRecords: Array.isArray(summary?.recentIssuedRecords) ? summary.recentIssuedRecords : [],
    boundaryNote: summary?.boundaryNote || "",
  };
}

export function createInsuranceRecordForm() {
  return {
    insuranceRecordNo: "",
    salesOrderExportRouteId: "",
    exportBatchId: "",
    shippingNodeId: "",
    shipmentRefNoSnapshot: "",
    insuranceType: "marine_cargo",
    insuranceStatus: "草稿",
    documentStatus: "未准备",
    claimStatus: "无索赔",
    isCritical: false,
    riskLevel: "低",
    responsibleDepartment: "",
    responsibleUserId: "",
    insuranceResponsibleParty: "",
    insurerName: "",
    brokerName: "",
    applicantParty: "",
    insuredParty: "",
    beneficiaryParty: "",
    policyNo: "",
    certificateNo: "",
    policyIssuedAt: "",
    policyEffectiveAt: "",
    coverageStartAt: "",
    coverageEndAt: "",
    insuredAmount: "",
    insuredCurrency: "",
    coverageRate: "",
    premiumAmount: "",
    premiumCurrency: "",
    deductibleNote: "",
    coverageClause: "",
    coverageScope: "",
    additionalCoverage: "",
    originPlace: "",
    destinationPlace: "",
    transportMode: "",
    vesselName: "",
    voyageNo: "",
    billOfLadingNo: "",
    containerNo: "",
    policyDocumentRef: "",
    certificateDocumentRef: "",
    invoiceDocumentRef: "",
    claimDocumentRef: "",
    documentRequirement: "",
    claimAmount: "",
    claimCurrency: "",
    claimNote: "",
    riskNote: "",
    exceptionNote: "",
    remark: "",
  };
}

export function createInsuranceRecordFormFromItem(item = {}) {
  const form = createInsuranceRecordForm();
  for (const key of Object.keys(form)) {
    if (DATE_FIELDS.includes(key)) form[key] = toDateTimeLocal(item[key]);
    else if (key === "isCritical") form[key] = Boolean(item[key]);
    else form[key] = item[key] ?? "";
  }
  return form;
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === "";
}

function validateAmountPair(form, amountField, currencyField, label, { positive = false } = {}) {
  const errors = [];
  const amountBlank = isBlank(form[amountField]);
  const currencyBlank = isBlank(form[currencyField]);
  if (amountBlank !== currencyBlank) errors.push(`${label}和币种必须同时填写或同时留空`);
  if (!amountBlank) {
    const number = Number(form[amountField]);
    if (!Number.isFinite(number) || (positive ? number <= 0 : number < 0)) {
      errors.push(positive ? `${label}必须大于 0` : `${label}不能小于 0`);
    }
  }
  return errors;
}

export function validateInsuranceRecordForm(form) {
  const errors = [];
  const required = [
    ["insuranceRecordNo", "请填写保险台账编号"],
    ["salesOrderExportRouteId", "请选择销售订单出口路径"],
    ["insuranceType", "请选择保险类型"],
    ["insuranceStatus", "请选择保险状态"],
    ["documentStatus", "请选择资料状态"],
    ["claimStatus", "请选择索赔状态"],
    ["responsibleDepartment", "请填写责任部门"],
  ];
  for (const [field, message] of required) if (isBlank(form[field])) errors.push(message);
  if (isBlank(form.responsibleUserId) && isBlank(form.insuranceResponsibleParty)) errors.push("责任人和保险责任主体至少填写一项");

  if (["已投保", "保单已出", "已生效"].includes(form.insuranceStatus)) {
    if (isBlank(form.insurerName)) errors.push("当前保险状态要求填写保险公司");
    if (isBlank(form.insuredAmount) || isBlank(form.insuredCurrency)) errors.push("当前保险状态要求填写保险金额和币种");
    if (isBlank(form.applicantParty)) errors.push("当前保险状态要求填写投保人");
    if (isBlank(form.insuredParty)) errors.push("当前保险状态要求填写被保险人");
  }
  if (["保单已出", "已生效"].includes(form.insuranceStatus)) {
    if (isBlank(form.policyNo)) errors.push("当前保险状态要求填写保单号");
    if (isBlank(form.policyIssuedAt)) errors.push("当前保险状态要求填写保单签发时间");
  }
  if (form.insuranceStatus === "已生效" && (isBlank(form.coverageStartAt) || isBlank(form.coverageEndAt))) {
    errors.push("已生效保险记录必须填写保险起止时间");
  }
  if (form.insuranceStatus === "已到期" && isBlank(form.coverageEndAt)) errors.push("已到期保险记录必须填写保险终止时间");

  errors.push(...validateAmountPair(form, "insuredAmount", "insuredCurrency", "保险金额", { positive: true }));
  errors.push(...validateAmountPair(form, "premiumAmount", "premiumCurrency", "参考保费"));
  errors.push(...validateAmountPair(form, "claimAmount", "claimCurrency", "索赔金额"));
  if (!isBlank(form.coverageRate)) {
    const rate = Number(form.coverageRate);
    if (!Number.isFinite(rate) || rate <= 0) errors.push("承保比例必须大于 0");
  }
  if (form.coverageStartAt && form.coverageEndAt && new Date(form.coverageStartAt) > new Date(form.coverageEndAt)) {
    errors.push("保险起始时间不能晚于保险终止时间");
  }
  if (form.claimStatus !== "无索赔" && isBlank(form.claimNote)) errors.push("存在索赔状态时必须填写索赔说明");
  return Array.from(new Set(errors));
}

export function mapInsuranceRecordFormToPayload(form, { editing = false } = {}) {
  const payload = {};
  for (const [key, value] of Object.entries(form)) {
    if (SERVER_SNAPSHOT_FIELDS.includes(key) || key === "status" || (editing && key === "insuranceRecordNo")) continue;
    if (NUMBER_FIELDS.includes(key)) payload[key] = isBlank(value) ? null : Number(value);
    else if (DATE_FIELDS.includes(key)) payload[key] = value ? new Date(value).toISOString() : null;
    else if (key === "isCritical") payload[key] = Boolean(value);
    else payload[key] = typeof value === "string" ? value.trim() : value;
  }
  return payload;
}

export function fillEmptyInsuranceFields(form, suggestions = {}) {
  const next = { ...form };
  for (const [field, value] of Object.entries(suggestions)) {
    if (isBlank(next[field]) && !isBlank(value)) next[field] = value;
  }
  return next;
}

export function applyRouteSuggestion(form, route) {
  const next = { ...form, salesOrderExportRouteId: route?.id || "" };
  if (form.salesOrderExportRouteId !== next.salesOrderExportRouteId) {
    next.exportBatchId = "";
    next.shippingNodeId = "";
  }
  return fillEmptyInsuranceFields(next, {
    insuranceResponsibleParty: route?.insuranceResponsibleParty,
    destinationPlace: route?.destinationCountry,
    transportMode: route?.transportMode,
  });
}

export function applyBatchSuggestion(form, batch) {
  const next = { ...form, exportBatchId: batch?.id || "" };
  if (form.exportBatchId !== next.exportBatchId) next.shippingNodeId = "";
  return fillEmptyInsuranceFields(next, {
    destinationPlace: batch?.destinationCountryOrRegion,
    transportMode: batch?.transportMode,
  });
}

export function applyShippingNodeSuggestion(form, node) {
  return fillEmptyInsuranceFields({ ...form, shippingNodeId: node?.id || "" }, {
    shipmentRefNoSnapshot: node?.shipmentRefNo,
    transportMode: node?.transportMode,
    originPlace: node?.originPort,
    destinationPlace: node?.destinationPort,
    vesselName: node?.vesselName,
    voyageNo: node?.voyageNo,
    billOfLadingNo: node?.billOfLadingNo,
    containerNo: node?.containerNo,
  });
}

export function filterInsuranceBatches(batches = [], routeId = "") {
  if (!routeId) return [];
  return batches.filter((item) => item.salesOrderExportRouteId === routeId && item.exportStatus !== "异常" && item.exportStatus !== "作废");
}

export function filterInsuranceShippingNodes(nodes = [], routeId = "", batchId = "") {
  if (!routeId) return [];
  return nodes.filter((item) => item.salesOrderExportRouteId === routeId && (!batchId || item.exportBatchId === batchId));
}

export function getInsuranceRecordSaveWarnings(form, { route = null, shippingNodes = [], now = new Date() } = {}) {
  const warnings = [];
  if (["草稿", "待确认"].includes(route?.routeStatus)) warnings.push("当前出口路径尚未确认。");
  const tradeTerm = String(route?.tradeTerm || "").toUpperCase();
  if (["CIF", "CIP"].includes(tradeTerm) && ["草稿", "待确认", "待投保"].includes(form.insuranceStatus)) {
    warnings.push("CIF/CIP 路径的保险记录仍处于准备状态，请复核保险责任和投保安排。");
  }
  if (!form.exportBatchId) warnings.push("未关联出口批次，当前为路径级保险准备记录。");
  if (!form.shippingNodeId) warnings.push("未关联具体船务节点，系统不会自动创建船务节点。");
  if (form.insuranceStatus === "已投保" && !form.policyNo) warnings.push("已投保但尚未填写保单号。");
  if (["保单已出", "已生效"].includes(form.insuranceStatus) && !["已齐全", "已归档"].includes(form.documentStatus)) {
    warnings.push("保单已出但资料状态尚未齐全。");
  }

  const scopedNodes = shippingNodes.filter((item) =>
    item.salesOrderExportRouteId === form.salesOrderExportRouteId &&
    (!form.shipmentRefNoSnapshot || item.shipmentRefNo === form.shipmentRefNoSnapshot));
  const departures = scopedNodes.filter((item) => item.nodeType === "vessel_departed" && item.plannedAt).map((item) => new Date(item.plannedAt));
  const arrivals = scopedNodes.filter((item) => item.nodeType === "arrived" && item.plannedAt).map((item) => new Date(item.plannedAt));
  const plannedDeparture = departures.length ? new Date(Math.min(...departures)) : null;
  const plannedArrival = arrivals.length ? new Date(Math.max(...arrivals)) : null;
  if (plannedDeparture && form.policyIssuedAt && new Date(form.policyIssuedAt) > plannedDeparture) warnings.push("保单签发时间晚于计划开船时间。");
  if (plannedDeparture && form.coverageStartAt && new Date(form.coverageStartAt) > plannedDeparture) warnings.push("保险起始时间晚于计划开船时间。");
  if (plannedArrival && form.coverageEndAt && new Date(form.coverageEndAt) < plannedArrival) warnings.push("保险终止时间早于预计到港时间。");
  if (form.coverageEndAt) {
    const days = (new Date(form.coverageEndAt).getTime() - now.getTime()) / 86400000;
    if (days < 0) warnings.push("保险已经到期。");
    else if (days <= 7) warnings.push("保险将在 7 天内到期。");
  }
  if (form.riskLevel === "高") warnings.push("当前记录为高风险，请内部复核。");
  if (form.claimStatus !== "无索赔") warnings.push("当前记录存在索赔摘要，不代表已建立正式理赔案件。");
  if (!isBlank(form.premiumAmount)) warnings.push("已填写参考保费，该金额不代表财务应付或付款确认。");
  return Array.from(new Set(warnings));
}

export function mapInsuranceFiltersToParams(filters = {}) {
  const params = {};
  for (const [key, value] of Object.entries(filters)) {
    if (isBlank(value)) continue;
    if (key === "coverageEndAtFrom") params[key] = new Date(`${value}T00:00:00`).toISOString();
    else if (key === "coverageEndAtTo") params[key] = new Date(`${value}T23:59:59.999`).toISOString();
    else params[key] = typeof value === "string" ? value.trim() : value;
  }
  return params;
}

export function getInsuranceRecordActionPermission(action) {
  return INSURANCE_RECORD_ACTION_PERMISSIONS[action] || INSURANCE_RECORD_ACTION_PERMISSIONS.edit;
}

export function routeOptionLabel(route = {}) {
  return [route.routeNo, route.routeName, route.destinationCountry, route.tradeTerm].filter(Boolean).join(" / ");
}

export function batchOptionLabel(batch = {}) {
  return [batch.exportBatchNo, batch.destinationCountryOrRegion, batch.tradeTerm].filter(Boolean).join(" / ");
}

export function shippingNodeOptionLabel(node = {}) {
  return [node.nodeNo, node.nodeName, node.shipmentRefNo, node.nodeStatus].filter(Boolean).join(" / ");
}

export function getFriendlyInsuranceError(error, fallback = "操作失败") {
  if (error?.status === 403) return "当前账号没有执行该保险台账操作的权限。";
  if (error?.status === 404) return "保险记录或关联对象不存在，请刷新后重试。";
  if (error?.status === 409) return error.message || "当前记录存在冲突，请核对编号或状态。";
  return error?.message || fallback;
}
