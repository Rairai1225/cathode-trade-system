export const SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG = {
  routeKey: "sales-order-export-routes",
  title: "销售订单出口路径",
  endpoint: "/sales-order-export-routes",
  pagePermission: "page.sales-order-export-routes",
};

export const SALES_ORDER_EXPORT_ROUTE_BOUNDARY_TEXT =
  "销售订单出口路径用于解释销售订单到出口批次之间的执行路径、主体关系、目的国、贸易术语、单证责任和内部合规说明。本页面只做内部路径台账，不自动生成出口批次，不生成库存流水，不修改手册余额，不影响保税扣减，不代表合同、收汇、税务或海关最终结论。";

export const SALES_ORDER_EXPORT_ROUTE_DETAIL_BOUNDARY_TEXT =
  "出口路径本身不生成库存流水，不修改手册余额，不自动生成出口批次；实际出库、报关、出口完成仍在出口批次页面按原规则执行。";

export const ROUTE_TYPE_OPTIONS = [
  { value: "direct_export", label: "直接出口" },
  { value: "transfer_delivery", label: "结转交付" },
  { value: "domestic_transfer_then_export", label: "国内流转后出口" },
  { value: "other", label: "其他" },
];

export const ROUTE_STATUS_OPTIONS = ["草稿", "待确认", "已确认", "执行中", "部分出货", "已完成", "暂停", "取消", "异常关闭"];
export const ROUTE_RECORD_STATUS_OPTIONS = ["启用", "停用"];
export const ROUTE_RISK_LEVEL_OPTIONS = ["", "低", "中", "高"];

export const SALES_ORDER_EXPORT_ROUTE_REQUIRED_FIELDS = [
  ["routeNo", "请填写路径编号"],
  ["routeName", "请填写路径名称"],
  ["salesOrderId", "请选择销售订单"],
  ["routeType", "请选择路径类型"],
  ["plannedQuantity", "请填写计划数量"],
  ["unit", "请填写单位"],
  ["sellerEntity", "请填写销售主体"],
  ["buyerEntity", "请填写买方"],
  ["destinationCountry", "请填写目的国"],
  ["tradeTerm", "请填写贸易术语"],
  ["plannedExportDate", "请选择计划出口日期"],
  ["documentResponsibleParty", "请填写单证责任方"],
  ["complianceNote", "请填写合规说明"],
];

const OPTIONAL_TEXT_FIELDS = [
  "payerEntity",
  "consigneeEntity",
  "notifyParty",
  "finalCustomer",
  "finalUseFactory",
  "domesticReceiver",
  "domesticProcessor",
  "operatingEnterprise",
  "processingEnterprise",
  "customsDeclarationEntity",
  "insuranceResponsibleParty",
  "logisticsResponsibleParty",
  "originCountry",
  "originPlace",
  "domesticDeliveryPlace",
  "exportPort",
  "destinationPort",
  "finalDestination",
  "transportMode",
  "currency",
  "pricingNote",
  "incotermRiskNote",
  "insuranceRequirement",
  "documentRequirement",
  "shippingRequirement",
  "linkedExportBatchIdsJson",
  "linkedShipmentNodeIdsJson",
  "linkedInsuranceRecordIdsJson",
  "linkedQualityInspectionIdsJson",
  "linkedAttachmentIdsJson",
  "linkedExceptionCaseIdsJson",
  "linkedAuditPackageSection",
  "riskLevel",
  "riskTagsJson",
  "riskNote",
  "remark",
];

const OPTIONAL_SELECTION_FIELDS = ["salesOrderItemId", "projectId", "manualId", "productItemId"];
const NUMBER_FIELDS = ["plannedQuantity", "executedQuantity", "remainingQuantitySnapshot"];
const DATE_FIELDS = ["plannedDeliveryDate", "plannedExportDate"];
const FORM_TEXT_FIELDS = [
  "routeNo",
  "routeName",
  "salesOrderId",
  "routeType",
  "routeStatus",
  "unit",
  "sellerEntity",
  "buyerEntity",
  "destinationCountry",
  "tradeTerm",
  "documentResponsibleParty",
  "complianceNote",
  "status",
  ...OPTIONAL_SELECTION_FIELDS,
  ...OPTIONAL_TEXT_FIELDS,
];

function trimText(value) {
  return String(value ?? "").trim();
}

function emptyToNull(value) {
  const text = trimText(value);
  return text || null;
}

function toNullableNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toPositiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function numberOrZero(value) {
  if (value === undefined || value === null || value === "") return 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function getRouteActionPermission(action) {
  return `action.salesOrderExportRoutes.${action}`;
}

export function getRouteTypeLabel(value) {
  return ROUTE_TYPE_OPTIONS.find((item) => item.value === value)?.label || value || "—";
}

export function displayRouteValue(value) {
  if (value === undefined || value === null || value === "") return "—";
  return value;
}

export function formatRouteNumber(value, digits = 2) {
  if (value === undefined || value === null || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return number.toLocaleString("zh-CN", { maximumFractionDigits: digits });
}

export function formatRouteQuantity(value, unit) {
  const quantity = formatRouteNumber(value, 9);
  return quantity === "—" ? quantity : `${quantity} ${trimText(unit) || "单位待核"}`;
}

export function formatRouteDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toISOString().slice(0, 10);
}

export function dateInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function getRiskBadgeClass(level) {
  if (level === "高") return "status-badge danger";
  if (level === "中") return "status-badge warning";
  if (level === "低") return "status-badge success";
  return "status-badge";
}

export function createSalesOrderExportRouteForm(initial = {}) {
  return {
    routeNo: "",
    routeName: "",
    salesOrderId: "",
    salesOrderItemId: "",
    projectId: "",
    manualId: "",
    productItemId: "",
    routeType: "direct_export",
    routeStatus: "待确认",
    plannedQuantity: "",
    executedQuantity: "",
    remainingQuantitySnapshot: "",
    unit: "千克",
    plannedDeliveryDate: "",
    plannedExportDate: "",
    sellerEntity: "运营工厂",
    buyerEntity: "",
    destinationCountry: "",
    tradeTerm: "CIF",
    documentResponsibleParty: "运营工厂关务 / 业务协同",
    complianceNote: "",
    status: "启用",
    ...Object.fromEntries(OPTIONAL_TEXT_FIELDS.map((field) => [field, ""])),
    ...initial,
  };
}

export function createRemainingRouteDraft(route) {
  if (!route?.historyLockedFields?.length) return null;
  const { remainingQuantityCalculated, linkedRemainingQuantityCalculated, quantityUnit } = getRouteExecutionSummary(route);
  if (remainingQuantityCalculated == null || linkedRemainingQuantityCalculated == null || !quantityUnit) return null;
  const remainder = Math.min(remainingQuantityCalculated, linkedRemainingQuantityCalculated);
  if (!(remainder > 0)) return null;
  return createSalesOrderExportRouteForm({
    salesOrderId: route.salesOrderId, salesOrderItemId: route.salesOrderItemId || "",
    projectId: route.projectId || "", manualId: route.manualId || "", productItemId: route.productItemId || "",
    sellerEntity: route.sellerEntity, buyerEntity: route.buyerEntity, payerEntity: route.payerEntity || "",
    documentResponsibleParty: route.documentResponsibleParty, plannedQuantity: remainder, unit: quantityUnit,
    routeStatus: "草稿", routeType: "", tradeTerm: "",
    remark: `原路径 ${route.routeNo} 尚未关联批次的余量，作为备选方案单列。`,
  });
}

export function createSalesOrderExportRouteFormFromItem(item = {}) {
  const next = createSalesOrderExportRouteForm({
    ...item,
    salesOrderId: item.salesOrderId || item.salesOrder?.id || "",
    salesOrderItemId: item.salesOrderItemId || item.salesOrderItem?.id || "",
    projectId: item.projectId || item.project?.id || "",
    manualId: item.manualId || item.manual?.id || "",
    productItemId: item.productItemId || item.productItem?.id || "",
    plannedDeliveryDate: dateInputValue(item.plannedDeliveryDate),
    plannedExportDate: dateInputValue(item.plannedExportDate),
  });
  for (const field of NUMBER_FIELDS) {
    next[field] = item[field] ?? "";
  }
  for (const field of FORM_TEXT_FIELDS) {
    next[field] = next[field] ?? "";
  }
  return next;
}

export function validateSalesOrderExportRouteForm(form = {}) {
  const errors = [];
  for (const [field, message] of SALES_ORDER_EXPORT_ROUTE_REQUIRED_FIELDS) {
    if (!trimText(form[field])) errors.push(message);
  }
  if (trimText(form.plannedQuantity) && !toPositiveNumber(form.plannedQuantity)) errors.push("计划数量必须大于 0");
  for (const [field, label] of [
    ["executedQuantity", "已执行数量"],
    ["remainingQuantitySnapshot", "剩余数量"],
  ]) {
    const raw = form[field];
    if (raw !== undefined && raw !== null && raw !== "") {
      const number = Number(raw);
      if (!Number.isFinite(number) || number < 0) errors.push(`${label}必须大于或等于 0`);
    }
  }
  return errors;
}

export function mapSalesOrderExportRouteFormToPayload(form = {}, original = null) {
  const payload = {
    routeNo: trimText(form.routeNo),
    routeName: trimText(form.routeName),
    salesOrderId: trimText(form.salesOrderId),
    routeType: trimText(form.routeType),
    routeStatus: trimText(form.routeStatus) || "待确认",
    unit: trimText(form.unit) || "千克",
    sellerEntity: trimText(form.sellerEntity),
    buyerEntity: trimText(form.buyerEntity),
    destinationCountry: trimText(form.destinationCountry),
    tradeTerm: trimText(form.tradeTerm),
    documentResponsibleParty: trimText(form.documentResponsibleParty),
    complianceNote: trimText(form.complianceNote),
    status: trimText(form.status) || "启用",
  };

  for (const field of OPTIONAL_SELECTION_FIELDS) {
    payload[field] = emptyToNull(form[field]);
  }
  for (const field of OPTIONAL_TEXT_FIELDS) {
    payload[field] = emptyToNull(form[field]);
  }
  for (const field of NUMBER_FIELDS) {
    payload[field] = toNullableNumber(form[field]);
  }
  for (const field of DATE_FIELDS) {
    payload[field] = emptyToNull(form[field]);
  }
  if (original) {
    const before = mapSalesOrderExportRouteFormToPayload(createSalesOrderExportRouteFormFromItem(original));
    return Object.fromEntries(Object.entries(payload).filter(([field, value]) => value !== before[field]));
  }
  return payload;
}

export function normalizeRouteSummary(summary = {}) {
  return {
    total: summary.total || 0,
    byRouteType: summary.byRouteType || {},
    byRouteStatus: summary.byRouteStatus || {},
    byDestinationCountry: summary.byDestinationCountry || {},
    byTradeTerm: summary.byTradeTerm || {},
    upcomingExports: Array.isArray(summary.upcomingExports) ? summary.upcomingExports : [],
    linkedExportBatchCount: summary.linkedExportBatchCount || 0,
    routesWithLinkedBatches: summary.routesWithLinkedBatches || 0,
    routesWithoutLinkedBatches: summary.routesWithoutLinkedBatches || 0,
    routesOverPlannedQuantity: summary.routesOverPlannedQuantity || 0,
    upcomingRoutesWithoutBatch: Array.isArray(summary.upcomingRoutesWithoutBatch) ? summary.upcomingRoutesWithoutBatch : [],
    routeExecutionSummary: Array.isArray(summary.routeExecutionSummary) ? summary.routeExecutionSummary : [],
    riskSummary: summary.riskSummary || {},
    boundaryNote: summary.boundaryNote || "",
    quantityBoundaryNote: summary.quantityBoundaryNote || "",
  };
}

export function normalizeRouteExecutionSummary(summary = {}) {
  return {
    exportBatchCount: numberOrZero(summary.exportBatchCount),
    quantityUnit: summary.quantityUnit,
    excludedLineCount: numberOrZero(summary.excludedLineCount),
    linkedQuantityCalculated: toNullableNumber(summary.linkedQuantityCalculated),
    executedQuantityCalculated: toNullableNumber(summary.executedQuantityCalculated),
    remainingQuantityCalculated: toNullableNumber(summary.remainingQuantityCalculated),
    linkedRemainingQuantityCalculated: toNullableNumber(summary.linkedRemainingQuantityCalculated),
    quantityWarning: summary.quantityWarning || null,
    quantityBoundaryNote: summary.quantityBoundaryNote || "",
  };
}

export function getRouteExecutionSummary(route = {}) {
  return normalizeRouteExecutionSummary(route.executionSummary || route);
}

export function getRouteQuantityWarningText(route = {}) {
  const summary = getRouteExecutionSummary(route);
  const warning = route.quantityWarning || summary.quantityWarning;
  return warning?.message || "";
}

export function getRouteUnlinkedBatchWarningText(route = {}, now = new Date()) {
  const summary = getRouteExecutionSummary(route);
  if (summary.exportBatchCount > 0 || !route.plannedExportDate) return "";
  const planned = new Date(route.plannedExportDate);
  if (Number.isNaN(planned.getTime())) return "";
  const diffDays = (planned.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);
  if (diffDays < 0 || diffDays > 7) return "";
  return "该路径尚未关联出口批次，请确认是否需要创建或关联出口批次。系统不会自动生成出口批次。";
}

export function getSalesOrderExportRouteSaveWarnings(form = {}, now = new Date()) {
  const warnings = [];
  const buyer = trimText(form.buyerEntity);
  const payer = trimText(form.payerEntity);
  const consignee = trimText(form.consigneeEntity);
  if (buyer && payer && buyer !== payer) warnings.push("买方与付款主体不一致，请确认已完成内部留痕。");
  if (buyer && consignee && buyer !== consignee) warnings.push("买方与收货主体不一致，请确认路径说明充分。");
  if (trimText(form.domesticProcessor)) warnings.push("存在国内加工主体，请确认国内流转或加工说明已补充。");
  if (!trimText(form.insuranceResponsibleParty)) warnings.push("保险责任方缺失，建议保存前确认。");
  if (!trimText(form.documentResponsibleParty)) warnings.push("单证责任方缺失，后端会阻断保存。");
  if (trimText(form.complianceNote).length < 6) warnings.push("合规说明偏短，建议补充内部复核口径。");
  const exportDate = form.plannedExportDate ? new Date(form.plannedExportDate) : null;
  if (exportDate && !Number.isNaN(exportDate.getTime())) {
    const diffDays = (exportDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);
    if (diffDays >= 0 && diffDays <= 7) warnings.push("计划出口日期已临近，请确认出口批次、单证和 OQC 后续安排。");
  }
  return warnings;
}

export function getSalesOrderExportRouteDisableConfirmText(item = {}) {
  return `确认停用出口路径 ${item.routeNo || item.routeName || ""}？停用出口路径只会将路径状态设为停用，不会删除历史记录，不会影响销售订单、出口批次、库存流水或手册余额。`;
}

export function routeOptionLabel(item = {}, fallback = "未命名") {
  if (item.orderNo) return `${item.orderNo} / ${item.customer?.name || item.buyerName || fallback}`;
  if (item.manualNo) return item.manualNo;
  if (item.code || item.name) return `${item.code || ""}${item.code && item.name ? " / " : ""}${item.name || ""}`;
  return item.name || item.label || fallback;
}
