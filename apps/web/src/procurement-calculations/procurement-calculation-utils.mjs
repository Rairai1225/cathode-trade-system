export const PROCUREMENT_CALCULATION_PAGE_CONFIG = {
  routeKey: "procurement-calculations",
  title: "采购量测算",
  endpoint: "/procurement-calculations/preview",
  pagePermission: "page.procurement-calculations",
};

export const PROCUREMENT_CALCULATION_BOUNDARY_TEXT =
  "采购量测算仅用于内部采购准备参考，不自动生成采购订单，不自动生成进口采购/在途，不自动生成进口批次，不生成库存流水，不冻结库存或手册余额，不修改手册余额，也不是正式 MRP、财务成本、供应商选择或海关结论。";

export const PROCUREMENT_CALCULATION_MODE_OPTIONS = [
  { value: "salesOrder", label: "按销售订单测算" },
  { value: "manualProduct", label: "按手册 + 成品测算" },
];

function trimText(value) {
  return String(value ?? "").trim();
}

function toNonNegativeNumber(value) {
  if (value === undefined || value === null || value === "") return 0;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function toPositiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function getProcurementCalculationActionPermission(action) {
  return `action.procurementCalculations.${action}`;
}

export function createProcurementCalculationForm(initial = {}) {
  return {
    mode: "salesOrder",
    salesOrderId: "",
    manualId: "",
    productItemId: "",
    targetQuantity: "",
    safetyBufferQuantity: "0",
    confirmedConsumptionOnly: false,
    includeInTransit: true,
    includeDeclaredNotInbound: true,
    ...initial,
  };
}

export function validateProcurementCalculationForm(form = {}) {
  const errors = [];
  const mode = trimText(form.mode) || "salesOrder";
  if (mode === "salesOrder" && !trimText(form.salesOrderId)) errors.push("请选择销售订单");
  if (mode === "manualProduct") {
    if (!trimText(form.manualId)) errors.push("请选择手册");
    if (!trimText(form.productItemId)) errors.push("请选择成品 / 中间品");
    if (!toPositiveNumber(form.targetQuantity)) errors.push("请填写大于 0 的目标成品数量");
  }
  if (toNonNegativeNumber(form.safetyBufferQuantity) === null) errors.push("安全余量必须大于或等于 0");
  return errors;
}

export function mapProcurementCalculationFormToPayload(form = {}) {
  const mode = trimText(form.mode) || "salesOrder";
  return {
    mode,
    salesOrderId: mode === "salesOrder" ? trimText(form.salesOrderId) : null,
    manualId: mode === "manualProduct" ? trimText(form.manualId) : null,
    productItemId: mode === "manualProduct" ? trimText(form.productItemId) : null,
    targetQuantity: mode === "manualProduct" ? toPositiveNumber(form.targetQuantity) || 0 : 0,
    safetyBufferQuantity: toNonNegativeNumber(form.safetyBufferQuantity) ?? 0,
    confirmedConsumptionOnly: Boolean(form.confirmedConsumptionOnly),
    includeInTransit: Boolean(form.includeInTransit),
    includeDeclaredNotInbound: Boolean(form.includeDeclaredNotInbound),
  };
}

export function formatCalculationQuantity(value, digits = 2) {
  if (value === undefined || value === null || value === "") return "-";
  const number = Number(value);
  if (!Number.isFinite(number)) return "-";
  return number.toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function getProcurementCalculationRiskClass(level) {
  if (level === "高") return "status-badge danger";
  if (level === "中") return "status-badge warning";
  if (level === "低") return "status-badge";
  return "status-badge success";
}

export function summarizeProcurementCalculationResult(result = {}) {
  if (!result) {
    return {
      itemCount: 0,
      domesticProjectMaterialCount: 0,
      highRiskCount: 0,
      mediumRiskCount: 0,
      suggestedPurchaseTotal: 0,
      suggestedDomesticPurchaseTotal: 0,
    };
  }
  const summary = result.summary || {};
  return {
    itemCount: Array.isArray(result.items) ? result.items.length : 0,
    domesticProjectMaterialCount: summary.domesticProjectMaterialCount || (Array.isArray(result.domesticProjectMaterials) ? result.domesticProjectMaterials.length : 0),
    demandLineCount: summary.demandLineCount || 0,
    materialCount: summary.materialCount || 0,
    requiredQuantityTotal: summary.requiredQuantityTotal || 0,
    currentStockTotal: summary.currentStockTotal || 0,
    inTransitTotal: summary.inTransitTotal || 0,
    declaredNotInboundTotal: summary.declaredNotInboundTotal || 0,
    suggestedPurchaseTotal: summary.suggestedPurchaseTotal || 0,
    suggestedDomesticPurchaseTotal: summary.suggestedDomesticPurchaseTotal || 0,
    highRiskCount: summary.highRiskCount || 0,
    mediumRiskCount: summary.mediumRiskCount || 0,
    lowRiskCount: summary.lowRiskCount || 0,
  };
}
