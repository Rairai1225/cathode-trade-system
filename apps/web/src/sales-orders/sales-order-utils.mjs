export const SALES_ORDER_PAGE_CONFIG = {
  routeKey: "sales-orders",
  title: "销售订单",
  endpoint: "/sales-orders",
  pagePermission: "page.sales-orders",
};

export const SALES_ORDER_STATUS_OPTIONS = ["草稿", "待评审", "已确认", "备货中", "部分出货", "已完成", "已取消", "异常关闭"];
export const SALES_ORDER_REVIEW_STATUS_OPTIONS = ["未评审", "评审中", "已通过", "需补充", "暂缓", "不通过"];
export const SALES_ORDER_DOCUMENT_STATUS_OPTIONS = ["待补充", "准备中", "基本齐全", "已归档", "不涉及"];
export const SALES_ORDER_PRIORITY_OPTIONS = ["高", "中", "低"];
export const SALES_ORDER_ITEM_STATUS_OPTIONS = ["待确认", "已确认", "备货中", "部分出货", "已完成", "已取消"];

export function getSalesOrderActionPermission(action) {
  return `action.salesOrders.${action}`;
}

export function createSalesOrderForm(initial = {}) {
  return {
    orderNo: "",
    customerId: "",
    projectId: "",
    manualId: "",
    buyerName: "",
    finalCustomerName: "",
    destinationCountryOrRegion: "",
    deliveryMode: "CIF",
    tradeTerm: "CIF",
    plannedDeliveryDate: "",
    orderStatus: "草稿",
    reviewStatus: "未评审",
    documentStatus: "待补充",
    priority: "中",
    ownerId: "",
    customsOwnerId: "",
    warehouseOwnerId: "",
    unit: "千克",
    remark: "",
    status: "启用",
    ...initial,
  };
}

export function createSalesOrderItemForm(initial = {}) {
  return {
    productItemId: "",
    manualId: initial.manualId || "",
    orderQuantity: "",
    occupiedQuantity: "",
    unit: "千克",
    specificationNote: "",
    customerRequirementNote: "",
    plannedDeliveryDate: "",
    itemStatus: "待确认",
    remark: "",
    status: "启用",
    ...initial,
  };
}

function trimText(value) {
  return String(value ?? "").trim();
}

function nullableText(value) {
  const text = trimText(value);
  return text || null;
}

function toPositiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function validateSalesOrderForm(form = {}) {
  const errors = [];
  if (!trimText(form.orderNo)) errors.push("请填写销售订单编号");
  if (!trimText(form.customerId)) errors.push("请选择客户");
  return errors;
}

export function validateSalesOrderItemForm(form = {}) {
  const errors = [];
  if (!trimText(form.productItemId)) errors.push("请选择订单产品");
  if (!toPositiveNumber(form.orderQuantity)) errors.push("订单数量必须大于 0");
  if (!trimText(form.unit)) errors.push("请填写单位");
  if (trimText(form.occupiedQuantity) && !toPositiveNumber(form.occupiedQuantity)) errors.push("预计占用数量必须大于 0");
  return errors;
}

export function mapSalesOrderFormToPayload(form = {}) {
  return {
    orderNo: trimText(form.orderNo),
    customerId: trimText(form.customerId),
    projectId: nullableText(form.projectId),
    manualId: nullableText(form.manualId),
    buyerName: nullableText(form.buyerName),
    finalCustomerName: nullableText(form.finalCustomerName),
    destinationCountryOrRegion: nullableText(form.destinationCountryOrRegion),
    deliveryMode: nullableText(form.deliveryMode),
    tradeTerm: nullableText(form.tradeTerm),
    plannedDeliveryDate: nullableText(form.plannedDeliveryDate),
    orderStatus: trimText(form.orderStatus) || "草稿",
    reviewStatus: trimText(form.reviewStatus) || "未评审",
    documentStatus: trimText(form.documentStatus) || "待补充",
    priority: trimText(form.priority) || "中",
    ownerId: nullableText(form.ownerId),
    customsOwnerId: nullableText(form.customsOwnerId),
    warehouseOwnerId: nullableText(form.warehouseOwnerId),
    unit: trimText(form.unit) || "千克",
    remark: nullableText(form.remark),
    status: trimText(form.status) || "启用",
  };
}

export function mapSalesOrderItemFormToPayload(form = {}) {
  const orderQuantity = toPositiveNumber(form.orderQuantity) || 0;
  const occupiedQuantity = toPositiveNumber(form.occupiedQuantity) || orderQuantity;
  return {
    productItemId: trimText(form.productItemId),
    manualId: nullableText(form.manualId),
    orderQuantity,
    occupiedQuantity,
    unit: trimText(form.unit) || "千克",
    specificationNote: nullableText(form.specificationNote),
    customerRequirementNote: nullableText(form.customerRequirementNote),
    plannedDeliveryDate: nullableText(form.plannedDeliveryDate),
    itemStatus: trimText(form.itemStatus) || "待确认",
    remark: nullableText(form.remark),
    status: trimText(form.status) || "启用",
  };
}

export function getOccupancyRiskClass(level) {
  if (level === "高") return "status-badge danger";
  if (level === "中") return "status-badge warning";
  if (level === "无") return "status-badge success";
  return "status-badge";
}

export function getOccupancyRiskLabel(summary) {
  if (!summary) return "待计算";
  return summary.riskLevel || "无";
}

export function getSalesOrderEmptyText(hasFilters) {
  return hasFilters ? "没有符合筛选条件的销售订单。" : "暂无销售订单，请新增订单后查看手册成品占用。";
}

// The summary adds the stored numbers without converting units. Batch line
// units are not included in the order detail response.
export function getOccupancyDisplayUnits(order) {
  if (order.occupancySummary && "quantityUnit" in order.occupancySummary) {
    const unit = order.occupancySummary.quantityUnit || "";
    return { orderUnit: unit, balanceUnit: unit };
  }
  const active = order.items.filter((item) => item.status !== "停用");
  const units = new Set(active.map((item) => trimText(item.unit)));
  const orderUnit = active.length ? (units.size === 1 ? [...units][0] : "") : trimText(order.unit);
  const hasShipments = Number(order.occupancySummary?.shippedQuantity) !== 0;
  return { orderUnit, balanceUnit: orderUnit && hasShipments ? "单位待核" : orderUnit };
}
