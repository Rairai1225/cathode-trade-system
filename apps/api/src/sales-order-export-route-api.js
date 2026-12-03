const { sumQuantities, quantityDifference } = require("./trade-quantity-summary");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { getAuthenticatedUser, ensureRole, USER_ROLES } = require("./auth");
const { requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const STATUS_ENABLED = "启用";
const STATUS_DISABLED = "停用";
const DEFAULT_ROUTE_STATUS = "待确认";
const SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE =
  "销售订单出口路径仅用于内部管理台账和路径留痕，不自动生成出口批次，不生成库存流水，不修改手册余额，不影响手册余额，不影响保税扣减，不影响业务异常提醒，也不改变进口、外发、生产、出口确认逻辑。";

const ROUTE_TYPE_LABELS = {
  direct_export: "直接出口",
  transfer_delivery: "结转交付",
  domestic_transfer_then_export: "国内流转后出口",
  other: "其他",
};

const ROUTE_STATUS_VALUES = ["草稿", "待确认", "已确认", "执行中", "部分出货", "已完成", "暂停", "取消", "异常关闭"];
const EXPORT_BATCH_CLOSED_STATUSES = ["异常", "作废"];
const MAX_LINKED_EXPORT_BATCHES = 20;
const ROUTE_QUANTITY_BOUNDARY_NOTE =
  "路径数量摘要为只读摘要和只读计算：已关联数量来自关联出口批次明细，已执行数量来自已生成出口出库库存流水的出口明细；不写回路径、销售订单或出口批次，不自动阻断出口出库。";

const FILTER_FIELDS = [
  "salesOrderId",
  "salesOrderItemId",
  "projectId",
  "manualId",
  "productItemId",
  "routeType",
  "routeStatus",
  "status",
  "buyerEntity",
  "payerEntity",
  "consigneeEntity",
  "finalCustomer",
  "finalUseFactory",
  "domesticReceiver",
  "domesticProcessor",
  "destinationCountry",
  "tradeTerm",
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
  "status",
];

const JSON_TEXT_FIELDS = new Set([
  "linkedExportBatchIdsJson",
  "linkedShipmentNodeIdsJson",
  "linkedInsuranceRecordIdsJson",
  "linkedQualityInspectionIdsJson",
  "linkedAttachmentIdsJson",
  "linkedExceptionCaseIdsJson",
  "riskTagsJson",
]);

// Historical batches also count after archival. Legacy rows may carry a dated outbound confirmation.
const OUTBOUND_HISTORY = {
  OR: [
    { items: { some: { inventoryMovementId: { not: null } } } },
    { outboundDate: { not: null }, exportStatus: { in: ["已出库", "已出口"] } },
  ],
};
const ROUTE_HISTORY_FIELDS = [
  "routeType", "unit", "salesOrderId", "salesOrderItemId", "projectId", "manualId", "productItemId",
  "sellerEntity", "buyerEntity", "payerEntity", "consigneeEntity", "finalCustomer", "finalUseFactory",
  "domesticReceiver", "domesticProcessor", "operatingEnterprise", "processingEnterprise",
  "customsDeclarationEntity", "destinationCountry", "destinationPort", "finalDestination", "tradeTerm",
];
const HISTORY_LOCK_MESSAGE = "这条路径已有出库记录，原业务关联已锁定。剩余数量可另建路径草稿。";

const SALES_ORDER_EXPORT_ROUTE_INCLUDE = {
  _count: { select: { exportBatches: { where: OUTBOUND_HISTORY } } },
  salesOrder: true,
  salesOrderItem: true,
  project: { include: { customer: true } },
  manual: true,
  productItem: true,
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
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function normalizeJsonText(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (Array.isArray(value) || (typeof value === "object" && value !== null)) return JSON.stringify(value);
  return nullableText(value);
}

function parseRequiredText(body, field, label, mode) {
  if (mode === "update" && body[field] === undefined) return undefined;
  const value = cleanText(body[field]);
  if (!value) businessError(`请填写${label}`);
  return value;
}

function parseOptionalText(body, field) {
  if (body[field] === undefined) return undefined;
  return JSON_TEXT_FIELDS.has(field) ? normalizeJsonText(body[field]) : nullableText(body[field]);
}

function parseRequiredSelection(body, field, label, mode) {
  if (mode === "update" && body[field] === undefined) return undefined;
  const value = cleanText(body[field]);
  if (!value) businessError(`请选择${label}`);
  return value;
}

function parseOptionalSelection(body, field) {
  if (body[field] === undefined) return undefined;
  return nullableText(body[field]);
}

function parseDateValue(value, label, { required = false } = {}) {
  if (value === undefined) return undefined;
  if (value === null || value === "") {
    if (required) businessError(`请选择${label}`);
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) businessError(`${label}不是有效日期`);
  return date;
}

function parseDateRangeEnd(value) {
  if (!value) return undefined;
  const text = cleanText(value);
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) businessError("计划出口日期结束值不是有效日期");
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return new Date(`${text}T23:59:59.999Z`);
  }
  return date;
}

function parsePositiveNumber(value, label, { required = false } = {}) {
  if (value === undefined) return undefined;
  if (value === null || value === "") {
    if (required) businessError(`请填写${label}`);
    return null;
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) businessError(`${label}必须大于 0`);
  return number;
}

function parseNonNegativeNumber(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) businessError(`${label}必须大于或等于 0`);
  return number;
}

function decimalToNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function activeExportBatches(exportBatches = []) {
  return (exportBatches || []).filter((batch) => !batch.deletedAt && !EXPORT_BATCH_CLOSED_STATUSES.includes(batch.exportStatus));
}

function activeExportBatchItems(items = []) {
  return (items || []).filter((item) => !item.deletedAt);
}

function serializeLinkedExportBatch(batch) {
  const items = activeExportBatchItems(batch?.items || []);
  return {
    id: batch.id,
    exportBatchNo: batch.exportBatchNo,
    exportStatus: batch.exportStatus,
    customsDeclarationStatus: batch.customsDeclarationStatus,
    documentStatus: batch.documentStatus,
    plannedExportDate: batch.plannedExportDate,
    actualExportDate: batch.actualExportDate,
    destinationCountryOrRegion: batch.destinationCountryOrRegion,
    tradeTerm: batch.tradeTerm,
    unit: items[0]?.unit || null,
    totalExportQuantity: sumQuantities(items, (item) => item.exportQuantity, items[0]?.unit),
  };
}

function calculateRouteExecutionSummary(route = {}, exportBatches = []) {
  const batches = activeExportBatches(exportBatches);
  const lines = batches.flatMap((batch) => activeExportBatchItems(batch.items));
  const scopedLines = lines.filter((line) =>
    (!route.productItemId || line.productItemId === route.productItemId) &&
    (!route.salesOrderItemId || !line.salesOrderItemId || line.salesOrderItemId === route.salesOrderItemId));
  const measure = (rows) => sumQuantities(rows, (item) => item.exportQuantity, route.unit);
  const linkedQuantityCalculated = measure(scopedLines);
  const executedQuantityCalculated = measure(scopedLines.filter((item) => item.inventoryMovementId));
  const plannedQuantity = decimalToNumber(route.plannedQuantity);
  const remainingQuantityCalculated = quantityDifference(plannedQuantity, executedQuantityCalculated);
  const linkedRemainingQuantityCalculated = quantityDifference(plannedQuantity, linkedQuantityCalculated);
  let quantityWarning = null;
  if (remainingQuantityCalculated !== null && remainingQuantityCalculated < 0) {
    quantityWarning = {
      code: "ROUTE_EXECUTED_QUANTITY_OVER_PLANNED",
      message: "路径已执行数量已超过路径计划数量，请业务和关务复核；该提示不会自动阻断出口出库。",
    };
  } else if (linkedRemainingQuantityCalculated !== null && linkedRemainingQuantityCalculated < 0) {
    quantityWarning = {
      code: "ROUTE_LINKED_QUANTITY_OVER_PLANNED",
      message: "关联出口批次数量已超过路径计划数量，请业务和关务复核；该提示不会自动阻断出口出库。",
    };
  }

  return {
    quantityUnit: route.unit || null,
    excludedLineCount: lines.length - scopedLines.length,
    exportBatchCount: batches.length,
    linkedQuantityCalculated,
    executedQuantityCalculated,
    remainingQuantityCalculated,
    linkedRemainingQuantityCalculated,
    quantityWarning,
    quantityBoundaryNote: ROUTE_QUANTITY_BOUNDARY_NOTE,
  };
}

function deriveRemainingQuantity(data, existing = {}) {
  if (data.remainingQuantitySnapshot !== undefined && data.remainingQuantitySnapshot !== null) return data.remainingQuantitySnapshot;
  const planned =
    data.plannedQuantity !== undefined && data.plannedQuantity !== null
      ? Number(data.plannedQuantity)
      : decimalToNumber(existing.plannedQuantity);
  const executed =
    data.executedQuantity !== undefined && data.executedQuantity !== null
      ? Number(data.executedQuantity)
      : decimalToNumber(existing.executedQuantity) || 0;
  if (!Number.isFinite(planned) || !Number.isFinite(executed)) return data.remainingQuantitySnapshot;
  return Math.max(planned - executed, 0);
}

function validateSalesOrderExportRoutePayload(body = {}, options = {}) {
  const mode = options.mode || "create";
  const existing = options.existing || {};
  const data = {};

  if (mode === "update" && body.routeNo !== undefined) {
    const nextRouteNo = cleanText(body.routeNo);
    if (nextRouteNo && nextRouteNo !== existing.routeNo) {
      businessError("路径编号创建后不可修改", 400, "ROUTE_NO_IMMUTABLE");
    }
  }

  data.salesOrderId = parseRequiredSelection(body, "salesOrderId", "销售订单", mode);
  for (const field of ["salesOrderItemId", "projectId", "manualId", "productItemId"]) {
    const value = parseOptionalSelection(body, field);
    if (value !== undefined) data[field] = value;
  }

  for (const [field, label] of [
    ["routeNo", "路径编号"],
    ["routeName", "路径名称"],
    ["routeType", "路径类型"],
    ["unit", "单位"],
    ["sellerEntity", "销售主体"],
    ["buyerEntity", "买方"],
    ["destinationCountry", "目的国"],
    ["tradeTerm", "贸易术语"],
    ["documentResponsibleParty", "单证责任方"],
    ["complianceNote", "合规说明"],
  ]) {
    const value = parseRequiredText(body, field, label, mode);
    if (value !== undefined) data[field] = value;
  }

  if (data.routeType && !ROUTE_TYPE_LABELS[data.routeType]) businessError("路径类型不在允许范围内");
  if (body.routeStatus !== undefined) {
    data.routeStatus = cleanText(body.routeStatus) || DEFAULT_ROUTE_STATUS;
  }
  if (data.routeStatus && !ROUTE_STATUS_VALUES.includes(data.routeStatus)) businessError("路径状态不在允许范围内");

  if (mode === "create") {
    data.routeStatus = data.routeStatus || DEFAULT_ROUTE_STATUS;
    data.status = STATUS_ENABLED;
  }

  const plannedQuantity = parsePositiveNumber(body.plannedQuantity, "计划数量", { required: mode === "create" });
  if (plannedQuantity !== undefined) data.plannedQuantity = plannedQuantity;
  const executedQuantity = parseNonNegativeNumber(body.executedQuantity, "已执行数量");
  if (executedQuantity !== undefined) data.executedQuantity = executedQuantity === null ? 0 : executedQuantity;
  if (mode === "create" && data.executedQuantity === undefined) data.executedQuantity = 0;
  const remainingQuantity = parseNonNegativeNumber(body.remainingQuantitySnapshot, "剩余数量快照");
  if (remainingQuantity !== undefined) data.remainingQuantitySnapshot = remainingQuantity;

  const plannedDeliveryDate = parseDateValue(body.plannedDeliveryDate, "计划交付日期");
  if (plannedDeliveryDate !== undefined) data.plannedDeliveryDate = plannedDeliveryDate;
  const plannedExportDate = parseDateValue(body.plannedExportDate, "计划出口日期", { required: mode === "create" });
  if (plannedExportDate !== undefined) data.plannedExportDate = plannedExportDate;

  for (const field of OPTIONAL_TEXT_FIELDS) {
    const value = parseOptionalText(body, field);
    if (value !== undefined) data[field] = value;
  }

  if (data.status !== undefined && ![STATUS_ENABLED, STATUS_DISABLED].includes(data.status)) businessError("状态必须是启用或停用");
  const quantityChanged = mode === "create" || body.plannedQuantity !== undefined || body.executedQuantity !== undefined || body.remainingQuantitySnapshot !== undefined;
  if (quantityChanged && data.remainingQuantitySnapshot == null) {
    data.remainingQuantitySnapshot = deriveRemainingQuantity(data, existing);
  }

  Object.keys(data).forEach((field) => {
    if (data[field] === undefined) delete data[field];
  });
  return data;
}

function parsePagination(url) {
  const page = Math.max(Number(url.searchParams.get("page") || 1), 1);
  const rawPageSize = Number(url.searchParams.get("pageSize") || url.searchParams.get("page_size") || DEFAULT_PAGE_SIZE);
  const pageSize = Math.min(Math.max(rawPageSize || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}

function buildSalesOrderExportRouteListWhere(url) {
  const where = { deletedAt: null };
  const keyword = cleanText(url.searchParams.get("keyword"));
  if (keyword) {
    where.OR = [
      { routeNo: { contains: keyword } },
      { routeName: { contains: keyword } },
      { routeType: { contains: keyword } },
      { routeStatus: { contains: keyword } },
      { sellerEntity: { contains: keyword } },
      { buyerEntity: { contains: keyword } },
      { payerEntity: { contains: keyword } },
      { consigneeEntity: { contains: keyword } },
      { finalCustomer: { contains: keyword } },
      { finalUseFactory: { contains: keyword } },
      { domesticReceiver: { contains: keyword } },
      { domesticProcessor: { contains: keyword } },
      { destinationCountry: { contains: keyword } },
      { tradeTerm: { contains: keyword } },
      { complianceNote: { contains: keyword } },
      { riskNote: { contains: keyword } },
      { remark: { contains: keyword } },
      { salesOrder: { is: { orderNo: { contains: keyword } } } },
      { project: { is: { name: { contains: keyword } } } },
      { project: { is: { code: { contains: keyword } } } },
      { manual: { is: { manualNo: { contains: keyword } } } },
      { productItem: { is: { name: { contains: keyword } } } },
      { productItem: { is: { code: { contains: keyword } } } },
    ];
  }

  for (const field of FILTER_FIELDS) {
    const value = nullableText(url.searchParams.get(field));
    if (value !== null) where[field] = value;
  }

  const plannedExportDate = {};
  const from = parseDateValue(url.searchParams.get("plannedExportDateFrom"), "计划出口日期开始值");
  const to = parseDateRangeEnd(url.searchParams.get("plannedExportDateTo"));
  if (from) plannedExportDate.gte = from;
  if (to) plannedExportDate.lte = to;
  if (Object.keys(plannedExportDate).length) where.plannedExportDate = plannedExportDate;

  return where;
}

function getSalesOrderExportRoutePermission(action = "view") {
  if (action === "view") return "page.sales-order-export-routes";
  return `action.salesOrderExportRoutes.${action}`;
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function ensureOptionalReference(model, id, label) {
  if (!id) return null;
  const item = await prisma[model].findFirst({ where: { id, deletedAt: null } });
  if (!item) businessError(`${label}不存在或已停用`, 400, "INVALID_REFERENCE");
  return item;
}

async function validateReferences(data, existing = {}) {
  const salesOrderId = data.salesOrderId || existing.salesOrderId;
  const salesOrder = await ensureOptionalReference("salesOrder", salesOrderId, "销售订单");
  if (!salesOrder) businessError("请选择销售订单");

  const salesOrderItemId = data.salesOrderItemId !== undefined ? data.salesOrderItemId : existing.salesOrderItemId;
  if (salesOrderItemId) {
    const item = await ensureOptionalReference("salesOrderItem", salesOrderItemId, "销售订单明细");
    if (item.salesOrderId !== salesOrderId) businessError("销售订单明细不属于所选销售订单", 400, "INVALID_SALES_ORDER_ITEM");
  }

  const projectId = data.projectId !== undefined ? data.projectId : existing.projectId;
  const manualId = data.manualId !== undefined ? data.manualId : existing.manualId;
  const productItemId = data.productItemId !== undefined ? data.productItemId : existing.productItemId;
  await ensureOptionalReference("project", projectId, "项目");
  await ensureOptionalReference("processingManual", manualId, "手册");
  await ensureOptionalReference("productItem", productItemId, "成品/中间品");
}

function serializeRelated(item, type) {
  if (!item) return null;
  if (type === "salesOrder") {
    return {
      id: item.id,
      orderNo: item.orderNo,
      buyerName: item.buyerName,
      finalCustomerName: item.finalCustomerName,
      destinationCountryOrRegion: item.destinationCountryOrRegion,
      tradeTerm: item.tradeTerm,
      orderStatus: item.orderStatus,
      status: item.status,
    };
  }
  if (type === "salesOrderItem") {
    return {
      id: item.id,
      productItemId: item.productItemId,
      orderQuantity: decimalToNumber(item.orderQuantity),
      occupiedQuantity: decimalToNumber(item.occupiedQuantity),
      unit: item.unit,
      itemStatus: item.itemStatus,
      status: item.status,
    };
  }
  if (type === "project") return { id: item.id, code: item.code, name: item.name, customerName: item.customer?.name || null, status: item.status };
  if (type === "manual") return { id: item.id, manualNo: item.manualNo, status: item.status };
  if (type === "productItem") return { id: item.id, code: item.code, name: item.name, unit: item.unit, includedInManual: item.includedInManual, status: item.status };
  if (type === "user") return { id: item.id, name: item.name, email: item.email };
  return { id: item.id };
}

function serializeSalesOrderExportRoute(item, options = {}) {
  if (!item) return null;
  const { _count, exportBatches, executionSummary: attachedExecutionSummary, linkedExportBatches: attachedLinkedExportBatches, ...safeItem } = item;
  const sourceBatches = options.exportBatches || exportBatches || attachedLinkedExportBatches || [];
  const executionSummary =
    options.executionSummary || attachedExecutionSummary || calculateRouteExecutionSummary(item, sourceBatches);
  const linkedExportBatches = activeExportBatches(sourceBatches).slice(0, MAX_LINKED_EXPORT_BATCHES).map(serializeLinkedExportBatch);
  const linkedExportBatchesTotal = activeExportBatches(sourceBatches).length;
  return {
    ...safeItem,
    historyLockedFields: _count?.exportBatches > 0 ? ROUTE_HISTORY_FIELDS : [],
    plannedQuantity: decimalToNumber(item.plannedQuantity),
    executedQuantity: decimalToNumber(item.executedQuantity),
    remainingQuantitySnapshot: decimalToNumber(item.remainingQuantitySnapshot),
    exportBatchCount: executionSummary.exportBatchCount,
    linkedQuantityCalculated: executionSummary.linkedQuantityCalculated,
    executedQuantityCalculated: executionSummary.executedQuantityCalculated,
    remainingQuantityCalculated: executionSummary.remainingQuantityCalculated,
    linkedRemainingQuantityCalculated: executionSummary.linkedRemainingQuantityCalculated,
    quantityWarning: executionSummary.quantityWarning,
    quantityBoundaryNote: executionSummary.quantityBoundaryNote,
    executionSummary,
    linkedExportBatches,
    linkedExportBatchesTotal,
    linkedExportBatchesTruncated: linkedExportBatchesTotal > linkedExportBatches.length,
    routeTypeLabel: ROUTE_TYPE_LABELS[item.routeType] || item.routeType,
    salesOrder: serializeRelated(item.salesOrder, "salesOrder"),
    salesOrderItem: serializeRelated(item.salesOrderItem, "salesOrderItem"),
    project: serializeRelated(item.project, "project"),
    manual: serializeRelated(item.manual, "manual"),
    productItem: serializeRelated(item.productItem, "productItem"),
    creator: serializeRelated(item.creator, "user"),
    updater: serializeRelated(item.updater, "user"),
    boundaryNote: SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE,
  };
}

function incrementGroup(group, key) {
  const safeKey = key || "未填写";
  group[safeKey] = (group[safeKey] || 0) + 1;
}

function buildSalesOrderExportRouteSummary(items = [], now = new Date()) {
  const summary = {
    total: items.length,
    byRouteType: {},
    byRouteStatus: {},
    byDestinationCountry: {},
    byTradeTerm: {},
    upcomingExports: [],
    linkedExportBatchCount: 0,
    routesWithLinkedBatches: 0,
    routesWithoutLinkedBatches: 0,
    routesOverPlannedQuantity: 0,
    upcomingRoutesWithoutBatch: [],
    routeExecutionSummary: [],
    riskSummary: {},
    boundaryNote: SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE,
    quantityBoundaryNote: ROUTE_QUANTITY_BOUNDARY_NOTE,
  };

  for (const item of items) {
    const executionSummary = item.executionSummary || calculateRouteExecutionSummary(item, item.exportBatches || []);
    incrementGroup(summary.byRouteType, item.routeType);
    incrementGroup(summary.byRouteStatus, item.routeStatus);
    incrementGroup(summary.byDestinationCountry, item.destinationCountry);
    incrementGroup(summary.byTradeTerm, item.tradeTerm);
    incrementGroup(summary.riskSummary, item.riskLevel);
    summary.linkedExportBatchCount += executionSummary.exportBatchCount || 0;
    if (executionSummary.exportBatchCount > 0) summary.routesWithLinkedBatches += 1;
    if (executionSummary.exportBatchCount === 0) summary.routesWithoutLinkedBatches += 1;
    if (executionSummary.quantityWarning) summary.routesOverPlannedQuantity += 1;
  }

  summary.upcomingExports = items
    .filter((item) => item.plannedExportDate && new Date(item.plannedExportDate).getTime() >= now.getTime())
    .sort((a, b) => new Date(a.plannedExportDate).getTime() - new Date(b.plannedExportDate).getTime())
    .slice(0, 10)
    .map((item) => ({
      id: item.id,
      routeNo: item.routeNo,
      routeName: item.routeName,
      routeType: item.routeType,
      routeStatus: item.routeStatus,
      destinationCountry: item.destinationCountry,
      tradeTerm: item.tradeTerm,
      plannedExportDate: item.plannedExportDate,
      status: item.status,
    }));

  summary.upcomingRoutesWithoutBatch = items
    .filter((item) => {
      const executionSummary = item.executionSummary || calculateRouteExecutionSummary(item, item.exportBatches || []);
      return executionSummary.exportBatchCount === 0 && item.plannedExportDate && new Date(item.plannedExportDate).getTime() >= now.getTime();
    })
    .sort((a, b) => new Date(a.plannedExportDate).getTime() - new Date(b.plannedExportDate).getTime())
    .slice(0, 10)
    .map((item) => ({
      id: item.id,
      routeNo: item.routeNo,
      routeName: item.routeName,
      plannedExportDate: item.plannedExportDate,
      destinationCountry: item.destinationCountry,
      tradeTerm: item.tradeTerm,
    }));

  summary.routeExecutionSummary = items
    .slice(0, 10)
    .map((item) => ({
      id: item.id,
      routeNo: item.routeNo,
      routeName: item.routeName,
      ...(item.executionSummary || calculateRouteExecutionSummary(item, item.exportBatches || [])),
    }));

  return summary;
}

async function getExportBatchesByRouteIds(routeIds = []) {
  const ids = Array.from(new Set(routeIds.filter(Boolean)));
  if (!ids.length) return new Map();
  const batches = await prisma.exportBatch.findMany({
    where: {
      deletedAt: null,
      salesOrderExportRouteId: { in: ids },
    },
    include: {
      items: {
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  const grouped = new Map(ids.map((id) => [id, []]));
  for (const batch of batches) {
    const group = grouped.get(batch.salesOrderExportRouteId) || [];
    group.push(batch);
    grouped.set(batch.salesOrderExportRouteId, group);
  }
  return grouped;
}

async function serializeRoutesWithExecution(items = []) {
  const grouped = await getExportBatchesByRouteIds(items.map((item) => item.id));
  return items.map((item) => serializeSalesOrderExportRoute(item, { exportBatches: grouped.get(item.id) || [] }));
}

async function findSalesOrderExportRouteById(id) {
  return prisma.salesOrderExportRoute.findFirst({
    where: { id, deletedAt: null },
    include: SALES_ORDER_EXPORT_ROUTE_INCLUDE,
  });
}

async function listItems(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderExportRoutePermission("view"));
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildSalesOrderExportRouteListWhere(url);
  const [items, total] = await Promise.all([
    prisma.salesOrderExportRoute.findMany({
      where,
      include: SALES_ORDER_EXPORT_ROUTE_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.salesOrderExportRoute.count({ where }),
  ]);
  const serializedItems = await serializeRoutesWithExecution(items);
  ok(res, {
    items: serializedItems,
    page,
    pageSize,
    total,
    boundaryNote: SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE,
  });
}

async function getItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderExportRoutePermission("view"));
  const item = await findSalesOrderExportRouteById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "销售订单出口路径不存在");
  const [serialized] = await serializeRoutesWithExecution([item]);
  ok(res, serialized);
}

async function ensureUniqueRouteNo(routeNo) {
  const existing = await prisma.salesOrderExportRoute.findFirst({
    where: { routeNo, deletedAt: null },
    select: { id: true },
  });
  if (existing) businessError("路径编号已存在", 409, "DUPLICATE_ROUTE_NO");
}

async function createItem(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderExportRoutePermission("create"));
  const data = validateSalesOrderExportRoutePayload(await readJson(req), { mode: "create" });
  await validateReferences(data);
  await ensureUniqueRouteNo(data.routeNo);
  data.createdBy = user.email;
  data.updatedBy = user.email;
  data.createdById = user.id;
  data.updatedById = user.id;

  const item = await prisma.salesOrderExportRoute.create({
    data,
    include: SALES_ORDER_EXPORT_ROUTE_INCLUDE,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "sales-order-export-routes",
    operationType: "新增",
    actionCode: getSalesOrderExportRoutePermission("create"),
    actionName: "新增销售订单出口路径",
    targetType: "salesOrderExportRoute",
    targetId: item.id,
    targetCode: item.routeNo,
    result: "成功",
  });
  const [serialized] = await serializeRoutesWithExecution([item]);
  ok(res, serialized, "销售订单出口路径已创建");
}

function discardUnchangedHistoryFields(data, existing) {
  // Legacy clients can submit the whole form, including unchanged nullable selections.
  for (const field of ROUTE_HISTORY_FIELDS) {
    if (data[field] !== undefined && nullableText(data[field]) === nullableText(existing[field])) delete data[field];
  }
  return ROUTE_HISTORY_FIELDS.some((field) => data[field] !== undefined);
}

async function updateItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderExportRoutePermission("edit"));
  const existing = await findSalesOrderExportRouteById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "销售订单出口路径不存在");
  const data = validateSalesOrderExportRoutePayload(await readJson(req), { mode: "update", existing });
  const changesHistory = discardUnchangedHistoryFields(data, existing);
  if (changesHistory && existing._count.exportBatches > 0) {
    businessError(HISTORY_LOCK_MESSAGE, 409, "ROUTE_OUTBOUND_HISTORY_LOCKED");
  }
  if (["salesOrderId", "salesOrderItemId", "projectId", "manualId", "productItemId"].some((field) => data[field] !== undefined)) {
    await validateReferences(data, existing);
  }
  data.updatedBy = user.email;
  data.updatedById = user.id;

  // Check for an outbound in the write statement as well, in case warehouse confirmation ran after the read.
  const updated = await prisma.salesOrderExportRoute.updateMany({
    where: { id, deletedAt: null, ...(changesHistory ? { exportBatches: { none: OUTBOUND_HISTORY } } : {}) },
    data,
  });
  if (!updated.count) {
    if (changesHistory) businessError(HISTORY_LOCK_MESSAGE, 409, "ROUTE_OUTBOUND_HISTORY_LOCKED");
    return fail(res, 404, "NOT_FOUND", "销售订单出口路径不存在");
  }
  const item = await findSalesOrderExportRouteById(id);
  await safeRecordOperationLog({
    req,
    user,
    module: "sales-order-export-routes",
    operationType: "编辑",
    actionCode: getSalesOrderExportRoutePermission("edit"),
    actionName: "编辑销售订单出口路径",
    targetType: "salesOrderExportRoute",
    targetId: item.id,
    targetCode: item.routeNo,
    result: "成功",
  });
  const [serialized] = await serializeRoutesWithExecution([item]);
  ok(res, serialized, "销售订单出口路径已更新");
}

async function disableItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderExportRoutePermission("disable"));
  const existing = await findSalesOrderExportRouteById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "销售订单出口路径不存在");
  const item = await prisma.salesOrderExportRoute.update({
    where: { id },
    data: {
      status: STATUS_DISABLED,
      deletedAt: new Date(),
      updatedBy: user.email,
      updatedById: user.id,
    },
    include: SALES_ORDER_EXPORT_ROUTE_INCLUDE,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "sales-order-export-routes",
    operationType: "停用",
    actionCode: getSalesOrderExportRoutePermission("disable"),
    actionName: "停用销售订单出口路径",
    targetType: "salesOrderExportRoute",
    targetId: item.id,
    targetCode: item.routeNo,
    result: "成功",
  });
  const [serialized] = await serializeRoutesWithExecution([item]);
  ok(res, serialized, "销售订单出口路径已停用");
}

async function summary(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderExportRoutePermission("view"));
  const items = await prisma.salesOrderExportRoute.findMany({
    where: buildSalesOrderExportRouteListWhere(url),
    orderBy: { plannedExportDate: "asc" },
    take: 1000,
  });
  const grouped = await getExportBatchesByRouteIds(items.map((item) => item.id));
  const itemsWithExecution = items.map((item) => ({
    ...item,
    executionSummary: calculateRouteExecutionSummary(item, grouped.get(item.id) || []),
  }));
  ok(res, buildSalesOrderExportRouteSummary(itemsWithExecution));
}

async function handleSalesOrderExportRouteApi(req, res, path, url, readJson, apiPrefix = "/api/v1") {
  const base = `${apiPrefix}/sales-order-export-routes`;
  if (path === base) {
    if (req.method === "GET") return listItems(req, res, url);
    if (req.method === "POST") return createItem(req, res, readJson);
  }
  if (path === `${base}/summary` && req.method === "GET") return summary(req, res, url);

  const match = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (match) {
    if (req.method === "GET") return getItem(req, res, match[1]);
    if (req.method === "PATCH") return updateItem(req, res, match[1], readJson);
    if (req.method === "DELETE") return disableItem(req, res, match[1]);
  }
  return false;
}

module.exports = {
  ROUTE_STATUS_VALUES,
  ROUTE_TYPE_LABELS,
  SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE,
  buildSalesOrderExportRouteListWhere,
  buildSalesOrderExportRouteSummary,
  calculateRouteExecutionSummary,
  getSalesOrderExportRoutePermission,
  handleSalesOrderExportRouteApi,
  serializeLinkedExportBatch,
  serializeSalesOrderExportRoute,
  validateSalesOrderExportRoutePayload,
};
