const { getShipmentKind } = require("./shipment-kind");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const {
  decimalToNumber,
  ensureCustomerExists,
  ensureManualExists,
  ensureProductItemExists,
  ensureProjectExists,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  parseNonNegativeNumber,
  parsePagination,
  parsePositiveNumber,
  requireLogin,
  requiredString,
  serializeCustomer,
  serializeInventoryMovement,
  serializeManual,
  serializeProductItem,
  serializeProject,
  serializeUser,
} = require("./p1-quantity-utils");
const {
  buildExportMovementNo,
  confirmExportOutboundWithInventory,
} = require("./p1-export-outbound-service");
const { requirePermission } = require("./access-control-service");
const { safeRecordBusinessLog } = require("./audit-log-service");

const CLOSED_STATUSES = ["异常", "作废"];
const EXPORT_BATCH_LEDGER_PERMISSIONS = {
  create: "action.common.create",
  edit: "action.common.edit",
  disable: "action.common.disable",
};

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function getExportBatchLedgerPermission(action) {
  return EXPORT_BATCH_LEDGER_PERMISSIONS[action] || EXPORT_BATCH_LEDGER_PERMISSIONS.edit;
}

function getKeywordWhere(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: [
      { exportBatchNo: { contains: value } },
      { salesOrderNoSnapshot: { contains: value } },
      { salesOrderExportRouteNoSnapshot: { contains: value } },
      { buyerName: { contains: value } },
      { declarationNo: { contains: value } },
      { logisticsNo: { contains: value } },
      { remark: { contains: value } },
      { salesOrderExportRoute: { is: { routeNo: { contains: value } } } },
      { salesOrderExportRoute: { is: { routeName: { contains: value } } } },
    ],
  };
}

function getNamedDateRangeFilter(url, field, fromName, toName, label) {
  const dateFrom = url.searchParams.get(fromName);
  const dateTo = url.searchParams.get(toName);
  if (!dateFrom && !dateTo) return {};

  const range = {};
  if (dateFrom) {
    const from = new Date(dateFrom);
    if (Number.isNaN(from.getTime())) businessError(`${label}开始日期不是有效日期`);
    range.gte = from;
  }
  if (dateTo) {
    const to = new Date(dateTo);
    if (Number.isNaN(to.getTime())) businessError(`${label}结束日期不是有效日期`);
    range.lte = to;
  }
  return { [field]: range };
}

function parseOptionalInteger(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) businessError(`${label}必须是大于或等于 0 的整数`);
  return number;
}

function activeItems(items = []) {
  return items.filter((item) => !item.deletedAt);
}

function calculateExportSummary(batch) {
  const items = activeItems(batch.items || []);
  const units = new Set(items.map((item) => item.unit?.trim() || ""));
  const canTotal = units.size === 1 && (items.length === 1 || !units.has("")) &&
    items.every((item) => item.exportQuantity != null && item.exportQuantity !== "" && Number.isFinite(Number(item.exportQuantity)));
  return {
    exportItemCount: items.length,
    exportQuantitySummary: canTotal ? items.reduce((sum, item) => sum + decimalToNumber(item.exportQuantity), 0) : null,
    exportQuantityUnit: canTotal ? [...units][0] : null,
  };
}

function exportActionCreatesInventoryMovement(action) {
  return action === "confirm-outbound";
}

function validateExportBatchPayload(body, requireAll = true) {
  const data = {};
  if (requireAll || body.exportBatchNo !== undefined) data.exportBatchNo = requiredString(body, "exportBatchNo", "出口批次号");
  if (requireAll || body.manualId !== undefined) data.manualId = requiredString(body, "manualId", "所属手册");
  if (body.projectId !== undefined) data.projectId = optionalString(body, "projectId");
  if (body.customerId !== undefined) data.customerId = optionalString(body, "customerId");
  if (body.salesOrderId !== undefined) data.salesOrderId = optionalString(body, "salesOrderId");
  if (body.salesOrderNoSnapshot !== undefined) data.salesOrderNoSnapshot = optionalString(body, "salesOrderNoSnapshot");
  if (body.salesOrderExportRouteId !== undefined) data.salesOrderExportRouteId = optionalString(body, "salesOrderExportRouteId");
  if (body.salesOrderExportRouteNoSnapshot !== undefined) {
    data.salesOrderExportRouteNoSnapshot = optionalString(body, "salesOrderExportRouteNoSnapshot");
  }
  if (body.buyerName !== undefined) data.buyerName = optionalString(body, "buyerName");
  if (body.destinationCountryOrRegion !== undefined) {
    data.destinationCountryOrRegion = optionalString(body, "destinationCountryOrRegion");
  }
  if (body.tradeTerm !== undefined) data.tradeTerm = optionalString(body, "tradeTerm");
  if (body.exportStatus !== undefined || requireAll) data.exportStatus = optionalString(body, "exportStatus") || "待出库";
  if (body.customsDeclarationStatus !== undefined || requireAll) {
    data.customsDeclarationStatus = optionalString(body, "customsDeclarationStatus") || "待报关";
  }
  if (body.documentStatus !== undefined || requireAll) data.documentStatus = optionalString(body, "documentStatus") || "待准备";
  if (body.plannedExportDate !== undefined) data.plannedExportDate = optionalDate(body, "plannedExportDate", "计划出口日期");
  if (body.actualExportDate !== undefined) data.actualExportDate = optionalDate(body, "actualExportDate", "实际出口日期");
  if (body.outboundDate !== undefined) data.outboundDate = optionalDate(body, "outboundDate", "成品出库日期");
  if (body.declarationNo !== undefined) data.declarationNo = optionalString(body, "declarationNo");
  if (body.transportMode !== undefined) data.transportMode = optionalString(body, "transportMode");
  if (body.logisticsNo !== undefined) data.logisticsNo = optionalString(body, "logisticsNo");
  if (body.stockLocation !== undefined) data.stockLocation = optionalString(body, "stockLocation");
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  return data;
}

function parseExportItemSupplement(body) {
  const data = {};
  if (body.grossWeight !== undefined) data.grossWeight = parseNonNegativeNumber(body.grossWeight, "毛重") ?? null;
  if (body.netWeight !== undefined) data.netWeight = parseNonNegativeNumber(body.netWeight, "净重") ?? null;
  if (body.packageCount !== undefined) data.packageCount = parseOptionalInteger(body.packageCount, "包装数量");
  if (body.packageType !== undefined) data.packageType = optionalString(body, "packageType");
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  return data;
}

function validateExportBatchItemPayload(body, requireAll = true) {
  const data = {};
  if (requireAll || body.productItemId !== undefined) {
    const productItemId = optionalString(body, "productItemId");
    if (!productItemId) businessError("请选择出口产品");
    data.productItemId = productItemId;
  }
  if (requireAll || body.exportQuantity !== undefined) data.exportQuantity = parsePositiveNumber(body.exportQuantity, "出口数量");
  if (requireAll || body.unit !== undefined) data.unit = requiredString(body, "unit", "单位");
  if (requireAll || body.stockLocation !== undefined) data.stockLocation = requiredString(body, "stockLocation", "出库库存地点");
  if (body.salesOrderItemId !== undefined) data.salesOrderItemId = optionalString(body, "salesOrderItemId");
  if (body.salesOrderItemProductSnapshot !== undefined) {
    data.salesOrderItemProductSnapshot = optionalString(body, "salesOrderItemProductSnapshot");
  }
  return { ...data, ...parseExportItemSupplement(body) };
}

function assertExportItemCanChange(existing, body) {
  if (!existing.inventoryMovementId) return;
  const unsafeFields = ["productItemId", "exportQuantity", "unit", "stockLocation", "salesOrderItemId", "salesOrderItemProductSnapshot"];
  if (unsafeFields.some((field) => body[field] !== undefined)) {
    businessError("已生成库存流水的出口明细不能修改关键字段", 409, "EXPORT_ITEM_HAS_MOVEMENT");
  }
}

function exportBatchInclude() {
  return {
    manual: true,
    project: true,
    customer: true,
    customsConfirmedBy: true,
    salesOrder: true,
    salesOrderExportRoute: true,
    items: {
      where: { deletedAt: null },
      include: {
        productItem: true,
        salesOrderItem: { include: { productItem: true, salesOrder: true } },
        inventoryMovement: { include: inventoryMovementInclude() },
      },
      orderBy: { createdAt: "asc" },
    },
  };
}

function serializeSalesOrderExportRouteForBatch(route) {
  if (!route) return null;
  return {
    id: route.id,
    routeNo: route.routeNo,
    routeName: route.routeName,
    routeType: route.routeType,
    routeStatus: route.routeStatus,
    destinationCountry: route.destinationCountry,
    tradeTerm: route.tradeTerm,
    plannedQuantity: decimalToNumber(route.plannedQuantity),
    executedQuantity: decimalToNumber(route.executedQuantity),
    remainingQuantitySnapshot: decimalToNumber(route.remainingQuantitySnapshot),
    unit: route.unit,
  };
}

function exportBatchItemInclude() {
  return {
    exportBatch: true,
    productItem: true,
    salesOrderItem: { include: { productItem: true, salesOrder: true } },
    inventoryMovement: { include: inventoryMovementInclude() },
  };
}

function serializeExportBatchItem(item) {
  return {
    id: item.id,
    exportBatchId: item.exportBatchId,
    productItemId: item.productItemId,
    productItem: serializeProductItem(item.productItem),
    salesOrderItemId: item.salesOrderItemId,
    salesOrderItemProductSnapshot: item.salesOrderItemProductSnapshot,
    salesOrderItem: item.salesOrderItem
      ? {
          id: item.salesOrderItem.id,
          salesOrderId: item.salesOrderItem.salesOrderId,
          productItemId: item.salesOrderItem.productItemId,
          productItem: serializeProductItem(item.salesOrderItem.productItem),
          orderQuantity: decimalToNumber(item.salesOrderItem.orderQuantity),
          occupiedQuantity: decimalToNumber(item.salesOrderItem.occupiedQuantity),
          unit: item.salesOrderItem.unit,
          itemStatus: item.salesOrderItem.itemStatus,
          salesOrder: item.salesOrderItem.salesOrder
            ? {
                id: item.salesOrderItem.salesOrder.id,
                orderNo: item.salesOrderItem.salesOrder.orderNo,
                orderStatus: item.salesOrderItem.salesOrder.orderStatus,
              }
            : null,
        }
      : null,
    exportQuantity: decimalToNumber(item.exportQuantity),
    unit: item.unit,
    stockLocation: item.stockLocation,
    grossWeight: item.grossWeight === null || item.grossWeight === undefined ? null : decimalToNumber(item.grossWeight),
    netWeight: item.netWeight === null || item.netWeight === undefined ? null : decimalToNumber(item.netWeight),
    packageCount: item.packageCount,
    packageType: item.packageType,
    inventoryMovementId: item.inventoryMovementId,
    inventoryMovement: item.inventoryMovement ? serializeInventoryMovement(item.inventoryMovement) : null,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeExportBatch(batch, detail = false) {
  const summary = calculateExportSummary(batch);
  return {
    id: batch.id,
    exportBatchNo: batch.exportBatchNo,
    shipmentKind: getShipmentKind(batch.salesOrderExportRoute?.routeType),
    manualId: batch.manualId,
    manual: serializeManual(batch.manual),
    projectId: batch.projectId,
    project: serializeProject(batch.project),
    customerId: batch.customerId,
    customer: serializeCustomer(batch.customer),
    salesOrderId: batch.salesOrderId,
    salesOrderNoSnapshot: batch.salesOrderNoSnapshot,
    salesOrderExportRouteId: batch.salesOrderExportRouteId,
    salesOrderExportRouteNoSnapshot: batch.salesOrderExportRouteNoSnapshot,
    salesOrderExportRoute: serializeSalesOrderExportRouteForBatch(batch.salesOrderExportRoute),
    salesOrder: batch.salesOrder
      ? {
          id: batch.salesOrder.id,
          orderNo: batch.salesOrder.orderNo,
          orderStatus: batch.salesOrder.orderStatus,
          reviewStatus: batch.salesOrder.reviewStatus,
          documentStatus: batch.salesOrder.documentStatus,
          plannedDeliveryDate: batch.salesOrder.plannedDeliveryDate,
        }
      : null,
    buyerName: batch.buyerName,
    destinationCountryOrRegion: batch.destinationCountryOrRegion,
    tradeTerm: batch.tradeTerm,
    exportStatus: batch.exportStatus,
    customsDeclarationStatus: batch.customsDeclarationStatus,
    documentStatus: batch.documentStatus,
    plannedExportDate: batch.plannedExportDate,
    actualExportDate: batch.actualExportDate,
    outboundDate: batch.outboundDate,
    declarationNo: batch.declarationNo,
    transportMode: batch.transportMode,
    logisticsNo: batch.logisticsNo,
    stockLocation: batch.stockLocation,
    customsConfirmedById: batch.customsConfirmedById,
    customsConfirmedBy: serializeUser(batch.customsConfirmedBy),
    customsConfirmedAt: batch.customsConfirmedAt,
    ...summary,
    remark: batch.remark,
    createdAt: batch.createdAt,
    updatedAt: batch.updatedAt,
    ...(detail
      ? {
          items: (batch.items || []).map(serializeExportBatchItem),
        }
      : {}),
  };
}

async function findExportBatch(id) {
  return prisma.exportBatch.findFirst({
    where: { id, deletedAt: null },
    include: exportBatchInclude(),
  });
}

async function ensureUniqueExportBatchNo(exportBatchNo, currentId) {
  const existing = await prisma.exportBatch.findUnique({ where: { exportBatchNo } });
  if (existing && existing.id !== currentId) {
    businessError("出口批次号已存在", 409, "DUPLICATE_EXPORT_BATCH_NO");
  }
}

async function buildSalesOrderLinkData(data) {
  if (data.salesOrderId === undefined) return data;
  if (!data.salesOrderId) {
    return { ...data, salesOrderId: null, salesOrderNoSnapshot: null };
  }
  const order = await prisma.salesOrder.findFirst({ where: { id: data.salesOrderId, deletedAt: null } });
  if (!order) businessError("关联销售订单不存在或已停用", 400, "INVALID_SALES_ORDER");
  return {
    ...data,
    salesOrderNoSnapshot: data.salesOrderNoSnapshot || order.orderNo,
  };
}

function assertDomesticDeliveryData(route, data, existing = {}) {
  if (getShipmentKind(route?.routeType) !== "domestic") return;
  // Preserve historical entries on unrelated edits, while preventing new false export confirmations.
  const sameRoute = route.id === existing.salesOrderExportRouteId;
  const status = data.exportStatus === undefined ? existing.exportStatus : data.exportStatus;
  const date = data.actualExportDate === undefined ? existing.actualExportDate : data.actualExportDate;
  const changedStatus = status === "已出口" && (!sameRoute || existing.exportStatus !== status);
  const changedDate = date && (!sameRoute || !existing.actualExportDate || Number(new Date(existing.actualExportDate)) !== Number(new Date(date)));
  if (changedStatus || changedDate) {
    businessError("这批货交给境内收货方，不能登记为本企业已出口。", 409, "DOMESTIC_DELIVERY_NOT_EXPORT");
  }
}

async function buildSalesOrderExportRouteLinkData(data, existing = {}) {
  if (data.salesOrderExportRouteId === undefined) {
    assertDomesticDeliveryData(existing.salesOrderExportRoute, data, existing);
    return data;
  }
  if (!data.salesOrderExportRouteId) {
    return {
      ...data,
      salesOrderExportRouteId: null,
      salesOrderExportRouteNoSnapshot: null,
    };
  }

  const route = await prisma.salesOrderExportRoute.findFirst({
    where: {
      id: data.salesOrderExportRouteId,
      deletedAt: null,
      status: "启用",
    },
    include: { salesOrder: true },
  });
  if (!route) businessError("来源出口路径不存在或已停用", 400, "INVALID_SALES_ORDER_EXPORT_ROUTE");

  assertDomesticDeliveryData(route, data, existing);
  const batchSalesOrderId = data.salesOrderId !== undefined ? data.salesOrderId : existing.salesOrderId;
  if (batchSalesOrderId && route.salesOrderId !== batchSalesOrderId) {
    businessError("来源出口路径不属于当前出口批次关联的销售订单", 400, "EXPORT_ROUTE_SALES_ORDER_MISMATCH");
  }

  const batchManualId = data.manualId !== undefined ? data.manualId : existing.manualId;
  if (route.manualId && batchManualId && route.manualId !== batchManualId) {
    businessError("来源出口路径绑定手册与出口批次所属手册不一致", 400, "EXPORT_ROUTE_MANUAL_MISMATCH");
  }

  const next = {
    ...data,
    salesOrderExportRouteNoSnapshot: route.routeNo,
  };
  if (!batchSalesOrderId) {
    next.salesOrderId = route.salesOrderId;
    next.salesOrderNoSnapshot = route.salesOrder?.orderNo || data.salesOrderNoSnapshot || null;
  }
  return next;
}

async function buildSalesOrderItemLinkData(data, batch) {
  if (data.salesOrderItemId === undefined) return data;
  if (!data.salesOrderItemId) {
    return { ...data, salesOrderItemId: null, salesOrderItemProductSnapshot: null };
  }
  const orderItem = await prisma.salesOrderItem.findFirst({
    where: { id: data.salesOrderItemId, deletedAt: null, status: { not: "停用" } },
    include: { productItem: true, salesOrder: true },
  });
  if (!orderItem) businessError("关联销售订单明细不存在或已停用", 400, "INVALID_SALES_ORDER_ITEM");
  if (batch?.salesOrderId && orderItem.salesOrderId !== batch.salesOrderId) {
    businessError("销售订单明细不属于当前出口批次关联的销售订单", 400, "SALES_ORDER_ITEM_MISMATCH");
  }
  if (data.productItemId && orderItem.productItemId !== data.productItemId) {
    businessError("销售订单明细产品与出口产品不一致", 400, "SALES_ORDER_ITEM_PRODUCT_MISMATCH");
  }
  return {
    ...data,
    productItemId: data.productItemId || orderItem.productItemId,
    unit: data.unit || orderItem.unit,
    salesOrderItemProductSnapshot: data.salesOrderItemProductSnapshot || orderItem.productItem?.name || null,
  };
}

function hasLinkedInventoryMovement(batch) {
  return (batch.items || []).some((item) => item.inventoryMovementId);
}

function assertBatchCanAcceptItems(batch) {
  if (CLOSED_STATUSES.includes(batch.exportStatus)) {
    businessError("出口批次已异常或作废，不能维护明细", 409, "EXPORT_BATCH_CLOSED");
  }
}

function assertBatchCanRunAction(batch) {
  if (CLOSED_STATUSES.includes(batch.exportStatus)) {
    businessError("出口批次已异常或作废，不能继续操作", 409, "EXPORT_BATCH_CLOSED");
  }
}

async function buildCreateBatchData(body) {
  const data = validateExportBatchPayload(body, true);
  await ensureUniqueExportBatchNo(data.exportBatchNo);
  await ensureManualExists(data.manualId);
  await ensureProjectExists(data.projectId);
  await ensureCustomerExists(data.customerId);
  const linkedSalesOrderData = await buildSalesOrderLinkData(data);
  return buildSalesOrderExportRouteLinkData(linkedSalesOrderData);
}

async function buildUpdateBatchData(body, existing) {
  const locked = hasLinkedInventoryMovement(existing);
  const lockedFields = [
    "exportBatchNo",
    "manualId",
    "projectId",
    "customerId",
    "salesOrderExportRouteId",
    "exportStatus",
    "plannedExportDate",
    "outboundDate",
    "stockLocation",
  ];
  if (locked && lockedFields.some((field) => body[field] !== undefined)) {
    businessError("出口批次已生成库存流水，不允许修改批次号、手册、项目、客户、出库日期或手动变更出库状态", 409, "EXPORT_BATCH_LOCKED");
  }

  const data = validateExportBatchPayload(body, false);
  if (data.exportBatchNo) await ensureUniqueExportBatchNo(data.exportBatchNo, existing.id);
  if (data.manualId) await ensureManualExists(data.manualId);
  if (data.projectId !== undefined) await ensureProjectExists(data.projectId);
  if (data.customerId !== undefined) await ensureCustomerExists(data.customerId);
  const linkedSalesOrderData = await buildSalesOrderLinkData(data);
  return buildSalesOrderExportRouteLinkData(linkedSalesOrderData, existing);
}

async function listExportBatches(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = {
    deletedAt: null,
    ...(getKeywordWhere(url.searchParams.get("keyword")) || {}),
    ...(url.searchParams.get("exportBatchId") ? { id: url.searchParams.get("exportBatchId") } : {}),
    ...getNamedDateRangeFilter(url, "plannedExportDate", "plannedExportDateFrom", "plannedExportDateTo", "计划出口日期"),
    ...getNamedDateRangeFilter(url, "actualExportDate", "actualExportDateFrom", "actualExportDateTo", "实际出口日期"),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("projectId") ? { projectId: url.searchParams.get("projectId") } : {}),
    ...(url.searchParams.get("customerId") ? { customerId: url.searchParams.get("customerId") } : {}),
    ...(url.searchParams.get("salesOrderId") ? { salesOrderId: url.searchParams.get("salesOrderId") } : {}),
    ...(url.searchParams.get("salesOrderExportRouteId") ? { salesOrderExportRouteId: url.searchParams.get("salesOrderExportRouteId") } : {}),
    ...(url.searchParams.get("destinationCountryOrRegion") ? { destinationCountryOrRegion: url.searchParams.get("destinationCountryOrRegion") } : {}),
    ...(url.searchParams.get("tradeTerm") ? { tradeTerm: url.searchParams.get("tradeTerm") } : {}),
    ...(url.searchParams.get("exportStatus") ? { exportStatus: url.searchParams.get("exportStatus") } : {}),
    ...(url.searchParams.get("customsDeclarationStatus") ? { customsDeclarationStatus: url.searchParams.get("customsDeclarationStatus") } : {}),
    ...(url.searchParams.get("documentStatus") ? { documentStatus: url.searchParams.get("documentStatus") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.exportBatch.findMany({
      where,
      include: exportBatchInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.exportBatch.count({ where }),
  ]);

  ok(res, {
    items: items.map((item) => serializeExportBatch(item)),
    page,
    pageSize,
    total,
  });
}

async function createExportBatch(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getExportBatchLedgerPermission("create"));
  const body = await readJson(req);
  try {
    const item = await prisma.exportBatch.create({
      data: await buildCreateBatchData(body),
      include: exportBatchInclude(),
    });
    ok(res, serializeExportBatch(item, true), "出口批次已创建");
  } catch (error) {
    if (error?.code === "P2002") {
      businessError("编号重复，请检查出口批次号或库存流水编号生成规则。", 409, "EXPORT_BATCH_NO_DUPLICATED");
    }
    throw error;
  }
}

async function getExportBatch(req, res, id) {
  await requireLogin(req);
  const item = await findExportBatch(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "出口批次不存在");
  ok(res, serializeExportBatch(item, true));
}

async function updateExportBatch(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getExportBatchLedgerPermission("edit"));
  const body = await readJson(req);
  const existing = await findExportBatch(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "出口批次不存在");

  try {
    const item = await prisma.exportBatch.update({
      where: { id },
      data: await buildUpdateBatchData(body, existing),
      include: exportBatchInclude(),
    });
    ok(res, serializeExportBatch(item, true), "出口批次已更新");
  } catch (error) {
    if (error?.code === "P2002") {
      businessError("编号重复，请检查出口批次号或库存流水编号生成规则。", 409, "EXPORT_BATCH_NO_DUPLICATED");
    }
    throw error;
  }
}

async function deleteExportBatch(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getExportBatchLedgerPermission("disable"));
  const existing = await findExportBatch(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "出口批次不存在");
  if (hasLinkedInventoryMovement(existing)) {
    return fail(res, 409, "EXPORT_BATCH_HAS_MOVEMENTS", "该出口批次已生成库存流水，不能直接删除，请通过异常关闭或后续冲正处理。");
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.exportBatchItem.updateMany({ where: { exportBatchId: id, deletedAt: null }, data: { deletedAt: now } }),
    prisma.exportBatch.update({ where: { id }, data: { deletedAt: now } }),
  ]);
  ok(res, { id, deletedAt: now }, "出口批次已停用");
}

async function listExportBatchItems(req, res, batchId) {
  await requireLogin(req);
  const batch = await prisma.exportBatch.findFirst({ where: { id: batchId, deletedAt: null } });
  if (!batch) return fail(res, 404, "NOT_FOUND", "出口批次不存在");
  const items = await prisma.exportBatchItem.findMany({
    where: { exportBatchId: batchId, deletedAt: null },
    include: exportBatchItemInclude(),
    orderBy: { createdAt: "asc" },
  });
  ok(res, items.map(serializeExportBatchItem));
}

async function createExportBatchItem(req, res, batchId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getExportBatchLedgerPermission("create"));
  const body = await readJson(req);
  const batch = await prisma.exportBatch.findFirst({ where: { id: batchId, deletedAt: null } });
  if (!batch) return fail(res, 404, "NOT_FOUND", "出口批次不存在");
  assertBatchCanAcceptItems(batch);
  const data = validateExportBatchItemPayload(body);
  await ensureProductItemExists(data.productItemId);
  const finalData = await buildSalesOrderItemLinkData(data, batch);

  const item = await prisma.exportBatchItem.create({
    data: { exportBatchId: batchId, ...finalData },
    include: exportBatchItemInclude(),
  });
  ok(res, serializeExportBatchItem(item), "出口明细已创建");
}

async function updateUnpostedExportItem(itemId, data) {
  try {
    return await prisma.exportBatchItem.update({
      where: { id: itemId, inventoryMovementId: null, deletedAt: null },
      data,
      include: exportBatchItemInclude(),
    });
  } catch (error) {
    if (error.code !== "P2025") throw error;
    businessError("出口明细已过账或已停用，请刷新后核对。", 409, "EXPORT_ITEM_CHANGED");
  }
}

async function updateExportBatchItem(req, res, itemId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getExportBatchLedgerPermission("edit"));
  const body = await readJson(req);
  const existing = await prisma.exportBatchItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: exportBatchItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "出口明细不存在");
  assertExportItemCanChange(existing, body);
  if (existing.inventoryMovementId) {
    const item = await prisma.exportBatchItem.update({
      where: { id: itemId },
      data: parseExportItemSupplement(body),
      include: exportBatchItemInclude(),
    });
    return ok(res, serializeExportBatchItem(item), "出口明细补充资料已更新");
  }
  assertBatchCanAcceptItems(existing.exportBatch);
  const data = validateExportBatchItemPayload(body, false);
  await ensureProductItemExists(data.productItemId);
  const finalData = await buildSalesOrderItemLinkData(data, existing.exportBatch);

  const item = await updateUnpostedExportItem(itemId, finalData);
  ok(res, serializeExportBatchItem(item), "出口明细已更新");
}

async function deleteExportBatchItem(req, res, itemId) {
  const user = await requireLogin(req);
  await requirePermission(user, getExportBatchLedgerPermission("disable"));
  const existing = await prisma.exportBatchItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: exportBatchItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "出口明细不存在");
  if (existing.inventoryMovementId) {
    return fail(res, 409, "EXPORT_ITEM_HAS_MOVEMENT", "已生成库存流水的出口明细不能删除");
  }
  const item = await updateUnpostedExportItem(itemId, { deletedAt: new Date() });
  ok(res, serializeExportBatchItem(item), "出口明细已停用");
}

async function confirmOutbound(req, res, batchId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.export.confirmOutbound");
  const body = await readJson(req);
  let result;
  try {
    result = await prisma.$transaction((tx) =>
      confirmExportOutboundWithInventory({
        db: tx,
        exportBatchId: batchId,
        body,
        currentUserId: user.id,
      }),
    );
  } catch (error) {
    if (error?.code === "P2002") {
      businessError("编号重复，请检查出口批次号或库存流水编号生成规则。", 409, "EXPORT_MOVEMENT_NO_DUPLICATED");
    }
    throw error;
  }

  await safeRecordBusinessLog({
    req,
    user,
    module: "export",
    businessEventType: "库存动作",
    actionCode: "action.export.confirmOutbound",
    actionName: "确认出口出库并生成库存流水",
    targetType: "exportBatch",
    targetId: result.exportBatch.id,
    targetCode: result.exportBatch.exportBatchNo,
    result: "成功",
    afterSnapshot: {
      exportBatch: serializeExportBatch(result.exportBatch, true),
      generatedMovements: result.generatedMovements.map(serializeInventoryMovement),
    },
  });
  ok(res, {
    exportBatch: serializeExportBatch(result.exportBatch, true),
    generatedMovements: result.generatedMovements.map(serializeInventoryMovement),
  }, "出口出库已确认");
}

async function confirmDeclared(req, res, batchId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.export.confirmDeclared");
  const body = await readJson(req);
  const batch = await findExportBatch(batchId);
  if (!batch) return fail(res, 404, "NOT_FOUND", "出口批次不存在");
  assertBatchCanRunAction(batch);

  const customsDeclarationStatus = optionalString(body, "customsDeclarationStatus") || "已报关";
  const customsConfirmedAt = optionalDate(body, "declaredAt", "报关日期") || new Date();
  const item = await prisma.exportBatch.update({
    where: { id: batch.id },
    data: {
      customsDeclarationStatus,
      customsConfirmedById: user.id,
      customsConfirmedAt,
      ...(body.declarationNo !== undefined ? { declarationNo: optionalString(body, "declarationNo") } : {}),
      ...(batch.exportStatus === "待报关" ? { exportStatus: "已报关" } : {}),
      ...(body.remark !== undefined ? { remark: optionalString(body, "remark") } : {}),
    },
    include: exportBatchInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "export",
    businessEventType: "状态确认",
    actionCode: "action.export.confirmDeclared",
    actionName: "出口确认报关",
    targetType: "exportBatch",
    targetId: item.id,
    targetCode: item.exportBatchNo,
    result: "成功",
    afterSnapshot: serializeExportBatch(item, true),
  });
  ok(res, serializeExportBatch(item, true), "出口报关已确认");
}

async function confirmExported(req, res, batchId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.export.confirmExported");
  const body = await readJson(req);
  const batch = await findExportBatch(batchId);
  if (!batch) return fail(res, 404, "NOT_FOUND", "出口批次不存在");
  assertBatchCanRunAction(batch);
  if (getShipmentKind(batch.salesOrderExportRoute?.routeType) === "domestic") {
    businessError("这批货交给境内收货方，不能登记为本企业已出口。", 409, "DOMESTIC_DELIVERY_NOT_EXPORT");
  }

  const item = await prisma.exportBatch.update({
    where: { id: batch.id },
    data: {
      actualExportDate: optionalDate(body, "actualExportDate", "实际出口日期") || batch.actualExportDate || new Date(),
      exportStatus: optionalString(body, "exportStatus") || "已出口",
      ...(body.logisticsNo !== undefined ? { logisticsNo: optionalString(body, "logisticsNo") } : {}),
      ...(body.transportMode !== undefined ? { transportMode: optionalString(body, "transportMode") } : {}),
      ...(body.remark !== undefined ? { remark: optionalString(body, "remark") } : {}),
    },
    include: exportBatchInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "export",
    businessEventType: "状态确认",
    actionCode: "action.export.confirmExported",
    actionName: "确认出口完成",
    targetType: "exportBatch",
    targetId: item.id,
    targetCode: item.exportBatchNo,
    result: "成功",
    afterSnapshot: serializeExportBatch(item, true),
  });
  ok(res, serializeExportBatch(item, true), "出口完成已确认");
}

async function updateDocuments(req, res, batchId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.export.updateDocuments");
  const body = await readJson(req);
  const batch = await findExportBatch(batchId);
  if (!batch) return fail(res, 404, "NOT_FOUND", "出口批次不存在");
  const documentStatus = requiredString(body, "documentStatus", "单证状态");
  const item = await prisma.exportBatch.update({
    where: { id: batch.id },
    data: {
      documentStatus,
      ...(body.remark !== undefined ? { remark: optionalString(body, "remark") } : {}),
    },
    include: exportBatchInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "export",
    businessEventType: "状态确认",
    actionCode: "action.export.updateDocuments",
    actionName: "更新出口单证状态",
    targetType: "exportBatch",
    targetId: item.id,
    targetCode: item.exportBatchNo,
    result: "成功",
    afterSnapshot: serializeExportBatch(item, true),
  });
  ok(res, serializeExportBatch(item, true), "出口单证状态已更新");
}

async function abnormalClose(req, res, batchId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.export.abnormalClose");
  const body = await readJson(req);
  const batch = await findExportBatch(batchId);
  if (!batch) return fail(res, 404, "NOT_FOUND", "出口批次不存在");
  const reason = requiredString(body, "reason", "异常关闭原因");
  const remark = optionalString(body, "remark");
  const item = await prisma.exportBatch.update({
    where: { id: batch.id },
    data: {
      exportStatus: "异常",
      remark: remark ? `异常关闭原因：${reason}；${remark}` : `异常关闭原因：${reason}`,
    },
    include: exportBatchInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "export",
    businessEventType: "危险动作",
    actionCode: "action.export.abnormalClose",
    actionName: "出口异常关闭",
    targetType: "exportBatch",
    targetId: item.id,
    targetCode: item.exportBatchNo,
    result: "成功",
    afterSnapshot: serializeExportBatch(item, true),
  });
  ok(res, serializeExportBatch(item, true), "出口批次已异常关闭");
}

async function handleP1ExportApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/p1/export-batches`;
  const itemBase = `${apiPrefix}/p1/export-batch-items`;

  if (path === base) {
    if (req.method === "GET") return listExportBatches(req, res, url);
    if (req.method === "POST") return createExportBatch(req, res, readJson);
  }

  const itemsMatch = path.match(new RegExp(`^${base}/([^/]+)/items$`));
  if (itemsMatch) {
    if (req.method === "GET") return listExportBatchItems(req, res, itemsMatch[1]);
    if (req.method === "POST") return createExportBatchItem(req, res, itemsMatch[1], readJson);
  }

  for (const [action, handler] of [
    ["confirm-outbound", confirmOutbound],
    ["confirm-declared", confirmDeclared],
    ["confirm-exported", confirmExported],
    ["update-documents", updateDocuments],
    ["abnormal-close", abnormalClose],
  ]) {
    const match = path.match(new RegExp(`^${base}/([^/]+)/${action}$`));
    if (match && req.method === "POST") return handler(req, res, match[1], readJson);
  }

  const itemMatch = path.match(new RegExp(`^${itemBase}/([^/]+)$`));
  if (itemMatch) {
    if (req.method === "PATCH") return updateExportBatchItem(req, res, itemMatch[1], readJson);
    if (req.method === "DELETE") return deleteExportBatchItem(req, res, itemMatch[1]);
  }

  const batchMatch = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (batchMatch) {
    if (req.method === "GET") return getExportBatch(req, res, batchMatch[1]);
    if (req.method === "PATCH") return updateExportBatch(req, res, batchMatch[1], readJson);
    if (req.method === "DELETE") return deleteExportBatch(req, res, batchMatch[1]);
  }

  return false;
}

module.exports = {
  assertDomesticDeliveryData,
  assertExportItemCanChange,
  buildExportMovementNo,
  calculateExportSummary,
  exportActionCreatesInventoryMovement,
  getExportBatchLedgerPermission,
  handleP1ExportApi,
  serializeExportBatch,
  validateExportBatchItemPayload,
  validateExportBatchPayload,
};
