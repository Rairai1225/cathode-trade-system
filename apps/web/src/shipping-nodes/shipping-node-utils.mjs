export const SHIPPING_NODE_PAGE_CONFIG = {
  routeKey: "shipping-nodes",
  endpoint: "/shipping-nodes",
  pagePermission: "page.shipping-nodes",
};

export const SHIPPING_NODE_ACTION_PERMISSIONS = {
  create: "action.shippingNodes.create",
  edit: "action.shippingNodes.edit",
  disable: "action.shippingNodes.disable",
};

export const NODE_TYPE_LABELS = {
  booking_requested: "订舱申请",
  booking_confirmed: "订舱确认",
  container_released: "放箱",
  container_picked_up: "提柜",
  stuffing_completed: "装柜完成",
  document_cutoff: "截单",
  customs_cutoff: "截关",
  gate_in: "进港",
  customs_declared: "已报关",
  customs_released: "海关放行",
  vessel_departed: "已开船",
  transshipment: "中转",
  arrived: "到港",
  bill_of_lading_issued: "提单签发",
  cargo_released: "放单 / 放货",
  destination_delivered: "目的地交付",
  other: "其他",
};

export const LEG_TYPE_LABELS = {
  domestic_precarriage: "国内前段运输",
  international_main_carriage: "国际主运输",
  destination_delivery: "目的地交付",
  other: "其他",
};

export const NODE_STATUS_OPTIONS = ["未开始", "待确认", "进行中", "已完成", "已延期", "已取消", "异常"];
export const RISK_LEVEL_OPTIONS = ["低", "中", "高"];
export const RECORD_STATUS_OPTIONS = ["启用", "停用"];
export const SHIPPING_NODE_BOUNDARY_TEXT =
  "船务节点只是内部计划和执行节点台账。节点完成不等于出口批次已出库、已报关或已出口；实际动作仍在出口批次页面按原规则执行。";
export const SHIPPING_NODE_DISABLE_CONFIRM_TEXT =
  "停用船务节点只会将该节点设为停用，不会删除历史记录，不会修改出口路径、出口批次、库存流水或手册余额，也不会撤销已经完成的出口出库、报关或出口状态。";

export function displayShippingValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function formatShippingDate(value) {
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

export function getNodeTypeLabel(value) {
  return NODE_TYPE_LABELS[value] || displayShippingValue(value);
}

export function getLegTypeLabel(value) {
  return LEG_TYPE_LABELS[value] || displayShippingValue(value);
}

export function getShippingNodeActionPermission(action) {
  return SHIPPING_NODE_ACTION_PERMISSIONS[action] || SHIPPING_NODE_ACTION_PERMISSIONS.edit;
}

export function normalizeShippingSummary(summary = {}) {
  return {
    total: Number(summary.total || 0),
    activeCount: Number(summary.activeCount || 0),
    completedCount: Number(summary.completedCount || 0),
    overdueCount: Number(summary.overdueCount || 0),
    upcoming3DaysCount: Number(summary.upcoming3DaysCount || 0),
    delayedCount: Number(summary.delayedCount || 0),
    highRiskCount: Number(summary.highRiskCount || 0),
    withoutResponsibleUserCount: Number(summary.withoutResponsibleUserCount || 0),
    byNodeType: summary.byNodeType || {},
    byNodeStatus: summary.byNodeStatus || {},
    byLegType: summary.byLegType || {},
    nextCriticalNodes: Array.isArray(summary.nextCriticalNodes) ? summary.nextCriticalNodes : [],
    recentCompletedNodes: Array.isArray(summary.recentCompletedNodes) ? summary.recentCompletedNodes : [],
    shipmentRefNos: Array.isArray(summary.shipmentRefNos) ? summary.shipmentRefNos : [],
    boundaryNote: summary.boundaryNote || "",
  };
}

export function createShippingNodeForm() {
  return {
    nodeNo: "",
    shipmentRefNo: "",
    salesOrderExportRouteId: "",
    exportBatchId: "",
    nodeType: "booking_requested",
    nodeName: "",
    legType: "international_main_carriage",
    sequence: "1",
    nodeStatus: "未开始",
    plannedAt: "",
    actualAt: "",
    timeZone: "Asia/Shanghai",
    responsibleDepartment: "",
    responsibleUserId: "",
    responsibleParty: "",
    carrierId: "",
    transportMode: "",
    originPort: "",
    destinationPort: "",
    transitPort: "",
    location: "",
    bookingNo: "",
    vesselName: "",
    voyageNo: "",
    billOfLadingNo: "",
    containerNo: "",
    sealNo: "",
    logisticsNo: "",
    documentStatus: "",
    documentRequirement: "",
    isCritical: false,
    riskLevel: "低",
    riskNote: "",
    delayReason: "",
    exceptionNote: "",
    remark: "",
  };
}

export function createShippingNodeFormFromItem(item = {}) {
  const form = createShippingNodeForm();
  for (const key of Object.keys(form)) {
    if (key === "plannedAt" || key === "actualAt") form[key] = toDateTimeLocal(item[key]);
    else if (key === "isCritical") form[key] = Boolean(item[key]);
    else form[key] = item[key] ?? "";
  }
  return form;
}

export function validateShippingNodeForm(form) {
  const errors = [];
  const required = [
    ["nodeNo", "请填写节点编号"],
    ["shipmentRefNo", "请填写船务归组编号"],
    ["salesOrderExportRouteId", "请选择销售订单出口路径"],
    ["nodeType", "请选择节点类型"],
    ["nodeName", "请填写节点名称"],
    ["legType", "请选择运输段类型"],
    ["nodeStatus", "请选择节点状态"],
    ["plannedAt", "请填写计划时间"],
    ["responsibleDepartment", "请填写责任部门"],
  ];
  for (const [field, message] of required) if (!String(form[field] ?? "").trim()) errors.push(message);
  if (!Number.isInteger(Number(form.sequence)) || Number(form.sequence) <= 0) errors.push("节点顺序必须是正整数");
  if (!String(form.responsibleUserId || "").trim() && !String(form.responsibleParty || "").trim()) {
    errors.push("责任人和责任主体至少填写一项");
  }
  if (form.nodeStatus === "已完成" && !form.actualAt) errors.push("已完成节点必须填写实际时间");
  if (form.nodeStatus === "已延期" && !String(form.delayReason || "").trim()) errors.push("已延期节点必须填写延期原因");
  return errors;
}

export function getShippingNodeSaveWarnings(form, route = null) {
  const warnings = [];
  if (["草稿", "待确认"].includes(route?.routeStatus)) warnings.push("当前出口路径尚未确认。");
  if (!form.exportBatchId) warnings.push("未选择出口批次，将作为路径级船务计划保存。");
  if (form.nodeType === "booking_confirmed" && !form.bookingNo) warnings.push("订舱确认节点未填订舱号。");
  if (["stuffing_completed", "gate_in"].includes(form.nodeType) && !form.containerNo) warnings.push("装柜/进港节点未填集装箱号。");
  if (form.nodeType === "vessel_departed" && (!form.vesselName || !form.voyageNo)) warnings.push("开船节点未完整填写船名航次。");
  if (form.nodeType === "bill_of_lading_issued" && !form.billOfLadingNo) warnings.push("提单签发节点未填提单号。");
  if (form.nodeType === "arrived" && !form.destinationPort) warnings.push("到港节点未填目的港。");
  if (form.riskLevel === "高") warnings.push("高风险节点需要内部复核。");
  if (form.actualAt && form.plannedAt && new Date(form.actualAt) > new Date(form.plannedAt)) warnings.push("实际时间晚于计划时间。");
  return warnings;
}

export function mapShippingNodeFormToPayload(form, { editing = false } = {}) {
  const payload = {};
  for (const [key, value] of Object.entries(form)) {
    if (editing && key === "nodeNo") continue;
    if (key === "sequence") payload[key] = Number(value);
    else if (key === "isCritical") payload[key] = Boolean(value);
    else if (["plannedAt", "actualAt"].includes(key)) payload[key] = value ? new Date(value).toISOString() : null;
    else payload[key] = typeof value === "string" ? value.trim() : value;
  }
  return payload;
}

export function routeOptionLabel(route) {
  return [route.routeNo, route.routeName, route.destinationCountry, route.tradeTerm].filter(Boolean).join(" / ");
}

export function batchOptionLabel(batch) {
  return [batch.exportBatchNo, batch.destinationCountryOrRegion, batch.tradeTerm].filter(Boolean).join(" / ");
}

export function carrierOptionLabel(carrier) {
  return [carrier.carrierCode, carrier.carrierName, carrier.transportMode].filter(Boolean).join(" / ");
}
