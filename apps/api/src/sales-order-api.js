const { reconcileOccupancy, returnKinds } = require("./sales-order-occupancy");
const { sumQuantities, quantityDifference } = require("./trade-quantity-summary");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");
const {
  decimalToNumber,
  ensureCustomerExists,
  ensureManualExists,
  ensureProductItemExists,
  ensureProjectExists,
  ensureUserExists,
  optionalDate,
  optionalString,
  parsePagination,
  parsePositiveNumber,
  requireLogin,
  requiredString,
  serializeCustomer,
  serializeManual,
  serializeProductItem,
  serializeProject,
  serializeUser,
} = require("./p1-quantity-utils");

const DEFAULT_SALES_ORDER_PAGE_PERMISSION = "page.sales-orders";
const CLOSED_ORDER_STATUSES = ["已取消", "异常关闭"];
const CLOSED_ITEM_STATUSES = ["已取消"];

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

function nullableTextValue(value) {
  const text = cleanText(value);
  return text || null;
}

function requiredSelection(body, field, label) {
  const value = cleanText(body[field]);
  if (!value) businessError(`请选择${label}`);
  return value;
}

function getSalesOrderPermission(action = "view") {
  if (action === "view") return DEFAULT_SALES_ORDER_PAGE_PERMISSION;
  return `action.salesOrders.${action}`;
}

function validateSalesOrderPayload(body = {}, requireAll = true) {
  const data = {};
  if (requireAll || body.orderNo !== undefined) data.orderNo = requiredString(body, "orderNo", "销售订单编号");
  if (requireAll || body.customerId !== undefined) data.customerId = requiredSelection(body, "customerId", "客户");

  for (const field of [
    "projectId",
    "manualId",
    "buyerName",
    "finalCustomerName",
    "destinationCountryOrRegion",
    "deliveryMode",
    "tradeTerm",
    "ownerId",
    "customsOwnerId",
    "warehouseOwnerId",
    "remark",
    "status",
  ]) {
    if (body[field] !== undefined) data[field] = nullableTextValue(body[field]);
  }

  if (body.plannedDeliveryDate !== undefined) {
    data.plannedDeliveryDate = optionalDate(body, "plannedDeliveryDate", "计划交付日期");
  }

  if (requireAll || body.orderStatus !== undefined) data.orderStatus = nullableTextValue(body.orderStatus) || "草稿";
  if (requireAll || body.reviewStatus !== undefined) data.reviewStatus = nullableTextValue(body.reviewStatus) || "未评审";
  if (requireAll || body.documentStatus !== undefined) data.documentStatus = nullableTextValue(body.documentStatus) || "待补充";
  if (requireAll || body.priority !== undefined) data.priority = nullableTextValue(body.priority) || "中";
  if (requireAll || body.unit !== undefined) data.unit = nullableTextValue(body.unit) || "千克";
  return data;
}

function validateSalesOrderItemPayload(body = {}, requireAll = true) {
  const data = {};
  if (requireAll || body.productItemId !== undefined) {
    const productItemId = nullableTextValue(body.productItemId);
    if (!productItemId) businessError("请选择订单产品");
    data.productItemId = productItemId;
  }
  if (body.manualId !== undefined) data.manualId = nullableTextValue(body.manualId);
  if (requireAll || body.orderQuantity !== undefined) data.orderQuantity = parsePositiveNumber(body.orderQuantity, "订单数量");
  if (requireAll || body.occupiedQuantity !== undefined) {
    if (body.occupiedQuantity === undefined || body.occupiedQuantity === null || body.occupiedQuantity === "") {
      data.occupiedQuantity = data.orderQuantity;
    } else {
      data.occupiedQuantity = parsePositiveNumber(body.occupiedQuantity, "预计占用数量");
    }
  }
  if (data.occupiedQuantity === undefined && data.orderQuantity !== undefined && requireAll) {
    data.occupiedQuantity = data.orderQuantity;
  }
  if (requireAll || body.unit !== undefined) data.unit = requiredString(body, "unit", "单位");
  if (body.specificationNote !== undefined) data.specificationNote = nullableTextValue(body.specificationNote);
  if (body.customerRequirementNote !== undefined) data.customerRequirementNote = nullableTextValue(body.customerRequirementNote);
  if (body.plannedDeliveryDate !== undefined) data.plannedDeliveryDate = optionalDate(body, "plannedDeliveryDate", "明细计划交期");
  if (requireAll || body.itemStatus !== undefined) data.itemStatus = nullableTextValue(body.itemStatus) || "待确认";
  if (body.remark !== undefined) data.remark = nullableTextValue(body.remark);
  if (body.status !== undefined) data.status = nullableTextValue(body.status) || "启用";
  return data;
}

function getKeywordWhere(keyword) {
  const value = cleanText(keyword);
  if (!value) return undefined;
  return {
    OR: [
      { orderNo: { contains: value } },
      { buyerName: { contains: value } },
      { finalCustomerName: { contains: value } },
      { destinationCountryOrRegion: { contains: value } },
      { remark: { contains: value } },
      { customer: { name: { contains: value } } },
      { project: { name: { contains: value } } },
      { manual: { manualNo: { contains: value } } },
    ],
  };
}

function getDateRangeFilter(url, field, fromName, toName, label) {
  const fromValue = url.searchParams.get(fromName);
  const toValue = url.searchParams.get(toName);
  if (!fromValue && !toValue) return {};
  const range = {};
  if (fromValue) {
    const parsed = new Date(fromValue);
    if (Number.isNaN(parsed.getTime())) businessError(`${label}开始日期不是有效日期`);
    range.gte = parsed;
  }
  if (toValue) {
    const parsed = new Date(toValue);
    if (Number.isNaN(parsed.getTime())) businessError(`${label}结束日期不是有效日期`);
    range.lte = parsed;
  }
  return { [field]: range };
}

function getNumber(value) {
  return decimalToNumber(value);
}

function addTip(tips, level, message) {
  if (!tips.some((tip) => tip.level === level && tip.message === message)) {
    tips.push({ level, message });
  }
}

function compareRisk(current, candidate) {
  const order = { 无: 0, 低: 1, 中: 2, 高: 3 };
  return order[candidate] > order[current] ? candidate : current;
}

function isItemOpen(item) {
  if (!item || item.deletedAt) return false;
  if (item.status === "停用") return false;
  if (CLOSED_ITEM_STATUSES.includes(item.itemStatus)) return false;
  if (item.salesOrder?.deletedAt || item.salesOrder?.status === "停用") return false;
  if (CLOSED_ORDER_STATUSES.includes(item.salesOrder?.orderStatus)) return false;
  return true;
}

function getEffectiveManualId(order, item) {
  return item.manualId || order.manualId || null;
}

function calculateSalesOrderOccupancySummary({ order, balanceItems = [], allOpenItems = [], declarationRows = [], returns = [], shipments, today = new Date() }) {
  const tips = [];
  let riskLevel = "无";
  const items = (order.items || []).filter((item) => !item.deletedAt && item.status !== "停用");
  const quantityUnit = items[0]?.unit || order.unit || null;
  const outboundRows = shipments || (order.exportBatches || []).filter((batch) => !batch.deletedAt)
    .flatMap((batch) => (batch.items || []).filter((line) => !line.deletedAt && (line.inventoryMovementId || batch.outboundDate)));
  const exportedQuantity = sumQuantities(outboundRows, (item) => item.exportQuantity, quantityUnit);
  const occupiedQuantity = sumQuantities(items, (item) => item.occupiedQuantity ?? item.orderQuantity, quantityUnit);
  const orderQuantity = sumQuantities(items, (item) => item.orderQuantity, quantityUnit);
  const remainingUnshipped = quantityDifference(orderQuantity, exportedQuantity);

  if (order.orderStatus === "已确认" && !order.manualId) {
    addTip(tips, "高", "订单已确认但未绑定手册，无法判断手册成品占用风险。");
    riskLevel = compareRisk(riskLevel, "高");
  }

  if (order.documentStatus === "待补充") {
    addTip(tips, "低", "订单资料状态为待补充，出口准备前需补齐资料。");
    riskLevel = compareRisk(riskLevel, "低");
  }

  const plannedDate = order.plannedDeliveryDate ? new Date(order.plannedDeliveryDate) : null;
  if (plannedDate && !Number.isNaN(plannedDate.getTime())) {
    const days = Math.ceil((plannedDate.getTime() - today.getTime()) / 86400000);
    if (days >= 0 && days <= 14 && (order.exportBatches || []).filter((batch) => !batch.deletedAt).length === 0) {
      addTip(tips, "中", "计划交付日期 14 天内且没有关联出口批次。");
      riskLevel = compareRisk(riskLevel, "中");
    }
  }

  const productOccupancy = new Map();
  for (const item of allOpenItems.filter(isItemOpen)) {
    const manualId = item.manualId || item.salesOrder?.manualId || order.manualId || null;
    if (!manualId || !item.productItemId) continue;
    const key = `${manualId}:${item.productItemId}`;
    if (!productOccupancy.has(key)) productOccupancy.set(key, []);
    productOccupancy.get(key).push(item);
  }

  const occupancyByProduct = [];
  const checked = new Set();
  for (const item of items) {
    const product = item.productItem;
    const manualId = getEffectiveManualId(order, item);
    if (product && product.isExportFinishedProduct === false) {
      addTip(tips, "高", `产品 ${product.name || item.productItemId} 不是最终出口成品，请关务复核。`);
      riskLevel = compareRisk(riskLevel, "高");
    }
    if (product && product.includedInManual === false) {
      addTip(tips, "高", `产品 ${product.name || item.productItemId} 未纳入手册。`);
      riskLevel = compareRisk(riskLevel, "高");
    }
    if (!manualId) continue;

    const key = `${manualId}:${item.productItemId}`;
    if (checked.has(key)) continue;
    checked.add(key);
    const matches = balanceItems.filter((balance) =>
      balance.manualId === manualId && balance.productItemId === item.productItemId);
    if (matches.length !== 1) {
      const reason = matches.length ? "手册余额项不唯一" : "未找到对应手册余额项";
      addTip(tips, "复核", `产品 ${product?.name || item.productItemId} ${reason}，需关务复核。`);
      continue;
    }
    const balanceItem = matches[0];
    const result = reconcileOccupancy(productOccupancy.get(key) || [item], balanceItem, declarationRows, returns);
    occupancyByProduct.push({ ...result, productName: product?.name || item.productItemId });
    if (result.state === "待核") {
      addTip(tips, "复核", `${product?.name || item.productItemId}：${result.reason}`);
      continue;
    }
    const remainingQuantity = result.available;
    const totalOccupiedForProduct = result.outstanding;
    if (remainingQuantity >= 0 && totalOccupiedForProduct > remainingQuantity) {
      addTip(
        tips,
        "高",
        `产品 ${product?.name || item.productItemId} 待覆盖占用 ${totalOccupiedForProduct} ${balanceItem.registeredUnit}，超过手册剩余数量 ${remainingQuantity} ${balanceItem.registeredUnit}。`,
      );
      riskLevel = compareRisk(riskLevel, "高");
    } else if (remainingQuantity > 0 && totalOccupiedForProduct / remainingQuantity >= 0.8) {
      addTip(
        tips,
        "中",
        `产品 ${product?.name || item.productItemId} 待覆盖占用已达到手册剩余数量 80% 及以上。`,
      );
      riskLevel = compareRisk(riskLevel, "中");
    }
  }

  return {
    riskLevel: tips.some((tip) => tip.level === "复核") && ["无", "低"].includes(riskLevel) ? "待核" : riskLevel,
    occupancyByProduct,
    quantityUnit,
    totalOrderQuantity: orderQuantity,
    totalOccupiedQuantity: occupiedQuantity,
    shippedQuantity: exportedQuantity,
    remainingUnshippedQuantity: remainingUnshipped === null ? null : Math.max(remainingUnshipped, 0),
    tips,
  };
}

function salesOrderInclude(detail = false) {
  const include = {
    customer: true,
    project: true,
    manual: true,
    owner: true,
    customsOwner: true,
    warehouseOwner: true,
    items: {
      where: { deletedAt: null },
      include: { productItem: true, manual: true },
      orderBy: { createdAt: "asc" },
    },
  };
  if (detail) {
    include.exportBatches = {
      where: { deletedAt: null },
      include: {
        items: {
          where: { deletedAt: null },
          include: { productItem: true },
        },
      },
      orderBy: { createdAt: "desc" },
    };
  }
  return include;
}

function serializeSalesOrderItem(item, shippedQuantity = 0) {
  const orderQuantity = getNumber(item.orderQuantity);
  return {
    id: item.id,
    salesOrderId: item.salesOrderId,
    productItemId: item.productItemId,
    productItem: serializeProductItem(item.productItem),
    manualId: item.manualId,
    manual: serializeManual(item.manual),
    orderQuantity,
    occupiedQuantity: getNumber(item.occupiedQuantity),
    shippedQuantity,
    remainingQuantity: shippedQuantity === null ? null : Math.max(quantityDifference(orderQuantity, shippedQuantity), 0),
    unit: item.unit,
    specificationNote: item.specificationNote,
    customerRequirementNote: item.customerRequirementNote,
    plannedDeliveryDate: item.plannedDeliveryDate,
    itemStatus: item.itemStatus,
    remark: item.remark,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeSalesOrder(order, { detail = false, occupancySummary = null, shippedByItemId = new Map() } = {}) {
  const items = order.items || [];
  const activeItems = items.filter((item) => !item.deletedAt && item.status !== "停用");
  const quantityUnit = activeItems[0]?.unit || order.unit || null;
  const totalPlannedQuantity = sumQuantities(activeItems, (item) => item.orderQuantity, quantityUnit);
  return {
    id: order.id,
    orderNo: order.orderNo,
    customerId: order.customerId,
    customer: serializeCustomer(order.customer),
    projectId: order.projectId,
    project: serializeProject(order.project),
    manualId: order.manualId,
    manual: serializeManual(order.manual),
    buyerName: order.buyerName,
    finalCustomerName: order.finalCustomerName,
    destinationCountryOrRegion: order.destinationCountryOrRegion,
    deliveryMode: order.deliveryMode,
    tradeTerm: order.tradeTerm,
    plannedDeliveryDate: order.plannedDeliveryDate,
    orderStatus: order.orderStatus,
    reviewStatus: order.reviewStatus,
    documentStatus: order.documentStatus,
    priority: order.priority,
    ownerId: order.ownerId,
    owner: serializeUser(order.owner),
    customsOwnerId: order.customsOwnerId,
    customsOwner: serializeUser(order.customsOwner),
    warehouseOwnerId: order.warehouseOwnerId,
    warehouseOwner: serializeUser(order.warehouseOwner),
    quantityUnit,
    totalPlannedQuantity,
    unit: order.unit,
    remark: order.remark,
    status: order.status,
    occupancyRiskLevel: occupancySummary?.riskLevel ?? null,
    occupancySummary,
    items: items.map((item) => serializeSalesOrderItem(item, shippedByItemId.get(item.id))),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    ...(detail
      ? {
          exportBatches: (order.exportBatches || []).map((batch) => ({
            id: batch.id,
            exportBatchNo: batch.exportBatchNo,
            exportStatus: batch.exportStatus,
            customsDeclarationStatus: batch.customsDeclarationStatus,
            documentStatus: batch.documentStatus,
            plannedExportDate: batch.plannedExportDate,
            outboundDate: batch.outboundDate,
            actualExportDate: batch.actualExportDate,
          })),
        }
      : {}),
  };
}

async function ensureUniqueOrderNo(orderNo, currentId) {
  const existing = await prisma.salesOrder.findUnique({ where: { orderNo } });
  if (existing && existing.id !== currentId) businessError("销售订单编号已存在", 409, "DUPLICATE_SALES_ORDER_NO");
}

async function validateSalesOrderRefs(data) {
  if (data.customerId) await ensureCustomerExists(data.customerId);
  if (data.projectId !== undefined) await ensureProjectExists(data.projectId);
  if (data.manualId) await ensureManualExists(data.manualId);
  if (data.ownerId !== undefined) await ensureUserExists(data.ownerId, "业务负责人");
  if (data.customsOwnerId !== undefined) await ensureUserExists(data.customsOwnerId, "关务负责人");
  if (data.warehouseOwnerId !== undefined) await ensureUserExists(data.warehouseOwnerId, "仓库负责人");
}

async function validateSalesOrderItemRefs(data) {
  if (data.productItemId) await ensureProductItemExists(data.productItemId);
  if (data.manualId) await ensureManualExists(data.manualId);
}

async function loadOrderOccupancyContext(order) {
  const productIds = (order.items || []).map((item) => item.productItemId).filter(Boolean);
  const manualIds = Array.from(new Set([order.manualId, ...(order.items || []).map((item) => item.manualId)].filter(Boolean)));
  if (!manualIds.length || !productIds.length) return { balanceItems: [], allOpenItems: [], declarationRows: [], returns: [] };
  const scope = { manualId: { in: manualIds }, productItemId: { in: productIds } };
  const openLineScope = {
    productItemId: scope.productItemId, deletedAt: null, status: { not: "停用" },
    itemStatus: { notIn: CLOSED_ITEM_STATUSES },
    salesOrder: { deletedAt: null, status: { not: "停用" }, orderStatus: { notIn: CLOSED_ORDER_STATUSES } },
    OR: [{ manualId: scope.manualId }, { manualId: null, salesOrder: { manualId: scope.manualId } }],
  };
  const [balanceItems, allOpenItems, declarationRows, returns] = await Promise.all([
    prisma.manualBalanceItem.findMany({ where: { ...scope, itemKind: "product_item", deletedAt: null } }),
    prisma.salesOrderItem.findMany({ where: openLineScope, include: { salesOrder: true } }),
    prisma.exportBatchItem.findMany({
      where: { OR: [{ productItemId: scope.productItemId, exportBatch: { manualId: scope.manualId } },
        { salesOrderItem: openLineScope }] },
      include: {
        salesOrderItem: { include: { salesOrder: { select: { manualId: true } } } },
        exportBatch: { include: { exceptionCases: { where: { deletedAt: null, status: "启用" },
          select: { exceptionType: true, nonconformingDisposition: true } } } },
        inventoryMovement: { include: { originalReversalRecords: { select: { status: true, reversalInventoryMovementId: true } } } },
      },
    }),
    prisma.inventoryMovement.findMany({ where: { ...scope, deletedAt: null, status: "已确认",
      OR: returnKinds.map((word) => ({ movementType: { contains: word } })) }, select: { manualId: true, productItemId: true } }),
  ]);
  return { balanceItems, allOpenItems, declarationRows, returns };
}

async function buildOrderDetailPayload(order) {
  const occupancyContext = await loadOrderOccupancyContext(order);
  const exportItems = await prisma.exportBatchItem.findMany({
    where: {
      deletedAt: null,
      salesOrderItemId: { in: (order.items || []).map((item) => item.id) },
      exportBatch: { deletedAt: null },
    },
    include: { exportBatch: true },
  });
  const shipments = new Map();
  const linkedItems = new Map((order.items || []).map((item) => [item.id, []]));
  for (const batch of order.exportBatches || []) {
    for (const row of batch.items || []) {
      if (row.deletedAt || (!row.inventoryMovementId && !batch.outboundDate)) continue;
      if (!row.salesOrderItemId || linkedItems.has(row.salesOrderItemId)) shipments.set(row.id, row);
    }
  }
  for (const row of exportItems) {
    if (!row.inventoryMovementId && !row.exportBatch?.outboundDate) continue;
    shipments.set(row.id, row);
    linkedItems.get(row.salesOrderItemId)?.push(row);
  }
  const shippedByItemId = new Map(order.items.map((item) => [
    item.id, sumQuantities(linkedItems.get(item.id), (row) => row.exportQuantity, item.unit),
  ]));
  const occupancySummary = calculateSalesOrderOccupancySummary({
    order, ...occupancyContext, shipments: [...shipments.values()],
  });
  return serializeSalesOrder(order, { detail: true, occupancySummary, shippedByItemId });
}

async function findSalesOrder(id, detail = true) {
  return prisma.salesOrder.findFirst({
    where: { id, deletedAt: null },
    include: salesOrderInclude(detail),
  });
}

async function listSalesOrders(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_SALES_ORDER_PAGE_PERMISSION);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = {
    deletedAt: null,
    ...(getKeywordWhere(url.searchParams.get("keyword")) || {}),
    ...getDateRangeFilter(url, "plannedDeliveryDate", "plannedDeliveryDateFrom", "plannedDeliveryDateTo", "计划交付日期"),
    ...(url.searchParams.get("customerId") ? { customerId: url.searchParams.get("customerId") } : {}),
    ...(url.searchParams.get("projectId") ? { projectId: url.searchParams.get("projectId") } : {}),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("orderStatus") ? { orderStatus: url.searchParams.get("orderStatus") } : {}),
    ...(url.searchParams.get("reviewStatus") ? { reviewStatus: url.searchParams.get("reviewStatus") } : {}),
    ...(url.searchParams.get("documentStatus") ? { documentStatus: url.searchParams.get("documentStatus") } : {}),
    ...(url.searchParams.get("destinationCountryOrRegion")
      ? { destinationCountryOrRegion: url.searchParams.get("destinationCountryOrRegion") }
      : {}),
    ...(url.searchParams.get("priority") ? { priority: url.searchParams.get("priority") } : {}),
    ...(url.searchParams.get("ownerId") ? { ownerId: url.searchParams.get("ownerId") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.salesOrder.findMany({
      where,
      include: salesOrderInclude(false),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.salesOrder.count({ where }),
  ]);

  ok(res, {
    items: items.map((item) => serializeSalesOrder(item)),
    page,
    pageSize,
    total,
  });
}

async function createSalesOrder(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderPermission("create"));
  const body = await readJson(req);
  const data = validateSalesOrderPayload(body, true);
  await ensureUniqueOrderNo(data.orderNo);
  await validateSalesOrderRefs(data);
  const item = await prisma.salesOrder.create({
    data,
    include: salesOrderInclude(true),
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "salesOrder",
    operationType: "新增",
    actionCode: getSalesOrderPermission("create"),
    actionName: "新增销售订单",
    targetType: "salesOrder",
    targetId: item.id,
    targetCode: item.orderNo,
    result: "成功",
  });
  ok(res, await buildOrderDetailPayload(item), "销售订单已创建");
}

async function getSalesOrder(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_SALES_ORDER_PAGE_PERMISSION);
  const item = await findSalesOrder(id, true);
  if (!item) return fail(res, 404, "NOT_FOUND", "销售订单不存在");
  ok(res, await buildOrderDetailPayload(item));
}

async function updateSalesOrder(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderPermission("edit"));
  const body = await readJson(req);
  const existing = await findSalesOrder(id, true);
  if (!existing) return fail(res, 404, "NOT_FOUND", "销售订单不存在");
  const data = validateSalesOrderPayload(body, false);
  if (data.orderNo) await ensureUniqueOrderNo(data.orderNo, id);
  await validateSalesOrderRefs(data);
  const item = await prisma.salesOrder.update({
    where: { id },
    data,
    include: salesOrderInclude(true),
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "salesOrder",
    operationType: "编辑",
    actionCode: getSalesOrderPermission("edit"),
    actionName: "编辑销售订单",
    targetType: "salesOrder",
    targetId: item.id,
    targetCode: item.orderNo,
    result: "成功",
  });
  ok(res, await buildOrderDetailPayload(item), "销售订单已更新");
}

async function deleteSalesOrder(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderPermission("disable"));
  const existing = await findSalesOrder(id, true);
  if (!existing) return fail(res, 404, "NOT_FOUND", "销售订单不存在");
  const now = new Date();
  const [order] = await prisma.$transaction([
    prisma.salesOrder.update({
      where: { id },
      data: { deletedAt: now, status: "停用", orderStatus: "已取消" },
      include: salesOrderInclude(true),
    }),
    prisma.salesOrderItem.updateMany({
      where: { salesOrderId: id, deletedAt: null },
      data: { deletedAt: now, status: "停用", itemStatus: "已取消" },
    }),
  ]);
  await safeRecordOperationLog({
    req,
    user,
    module: "salesOrder",
    operationType: "停用",
    actionCode: getSalesOrderPermission("disable"),
    actionName: "停用销售订单",
    targetType: "salesOrder",
    targetId: order.id,
    targetCode: order.orderNo,
    result: "成功",
  });
  ok(res, { id, deletedAt: now }, "销售订单已停用");
}

async function listSalesOrderItems(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_SALES_ORDER_PAGE_PERMISSION);
  const order = await findSalesOrder(id, false);
  if (!order) return fail(res, 404, "NOT_FOUND", "销售订单不存在");
  const items = await prisma.salesOrderItem.findMany({
    where: { salesOrderId: id, deletedAt: null },
    include: { productItem: true, manual: true },
    orderBy: { createdAt: "asc" },
  });
  ok(res, items.map((item) => serializeSalesOrderItem(item)));
}

async function createSalesOrderItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderPermission("itemCreate"));
  const order = await findSalesOrder(id, false);
  if (!order) return fail(res, 404, "NOT_FOUND", "销售订单不存在");
  const body = await readJson(req);
  const data = validateSalesOrderItemPayload(body, true);
  await validateSalesOrderItemRefs(data);
  const item = await prisma.salesOrderItem.create({
    data: {
      salesOrderId: id,
      ...data,
      manualId: data.manualId || order.manualId || null,
    },
    include: { productItem: true, manual: true },
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "salesOrder",
    operationType: "新增明细",
    actionCode: getSalesOrderPermission("itemCreate"),
    actionName: "新增销售订单明细",
    targetType: "salesOrderItem",
    targetId: item.id,
    targetCode: order.orderNo,
    result: "成功",
  });
  ok(res, serializeSalesOrderItem(item), "销售订单明细已创建");
}

async function updateSalesOrderItem(req, res, itemId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderPermission("itemEdit"));
  const existing = await prisma.salesOrderItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: { salesOrder: true, productItem: true, manual: true },
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "销售订单明细不存在");
  const body = await readJson(req);
  const data = validateSalesOrderItemPayload(body, false);
  await validateSalesOrderItemRefs(data);
  const item = await prisma.salesOrderItem.update({
    where: { id: itemId },
    data,
    include: { productItem: true, manual: true },
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "salesOrder",
    operationType: "编辑明细",
    actionCode: getSalesOrderPermission("itemEdit"),
    actionName: "编辑销售订单明细",
    targetType: "salesOrderItem",
    targetId: item.id,
    targetCode: existing.salesOrder.orderNo,
    result: "成功",
  });
  ok(res, serializeSalesOrderItem(item), "销售订单明细已更新");
}

async function deleteSalesOrderItem(req, res, itemId) {
  const user = await requireLogin(req);
  await requirePermission(user, getSalesOrderPermission("itemDisable"));
  const existing = await prisma.salesOrderItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: { salesOrder: true },
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "销售订单明细不存在");
  const now = new Date();
  const item = await prisma.salesOrderItem.update({
    where: { id: itemId },
    data: { deletedAt: now, status: "停用", itemStatus: "已取消" },
    include: { productItem: true, manual: true },
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "salesOrder",
    operationType: "停用明细",
    actionCode: getSalesOrderPermission("itemDisable"),
    actionName: "停用销售订单明细",
    targetType: "salesOrderItem",
    targetId: item.id,
    targetCode: existing.salesOrder.orderNo,
    result: "成功",
  });
  ok(res, serializeSalesOrderItem(item), "销售订单明细已停用");
}

async function getSalesOrderOccupancy(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_SALES_ORDER_PAGE_PERMISSION);
  const order = await findSalesOrder(id, true);
  if (!order) return fail(res, 404, "NOT_FOUND", "销售订单不存在");
  const occupancyContext = await loadOrderOccupancyContext(order);
  ok(res, calculateSalesOrderOccupancySummary({ order, balanceItems, allOpenItems }));
}

async function handleSalesOrderApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/sales-orders`;
  const itemBase = `${apiPrefix}/sales-order-items`;

  if (path === base) {
    if (req.method === "GET") return listSalesOrders(req, res, url);
    if (req.method === "POST") return createSalesOrder(req, res, readJson);
  }

  const itemsMatch = path.match(new RegExp(`^${base}/([^/]+)/items$`));
  if (itemsMatch) {
    if (req.method === "GET") return listSalesOrderItems(req, res, itemsMatch[1]);
    if (req.method === "POST") return createSalesOrderItem(req, res, itemsMatch[1], readJson);
  }

  const occupancyMatch = path.match(new RegExp(`^${base}/([^/]+)/occupancy$`));
  if (occupancyMatch && req.method === "GET") return getSalesOrderOccupancy(req, res, occupancyMatch[1]);

  const orderMatch = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (orderMatch) {
    if (req.method === "GET") return getSalesOrder(req, res, orderMatch[1]);
    if (req.method === "PATCH") return updateSalesOrder(req, res, orderMatch[1], readJson);
    if (req.method === "DELETE") return deleteSalesOrder(req, res, orderMatch[1]);
  }

  const itemMatch = path.match(new RegExp(`^${itemBase}/([^/]+)$`));
  if (itemMatch) {
    if (req.method === "PATCH") return updateSalesOrderItem(req, res, itemMatch[1], readJson);
    if (req.method === "DELETE") return deleteSalesOrderItem(req, res, itemMatch[1]);
  }

  return false;
}

module.exports = {
  calculateSalesOrderOccupancySummary,
  DEFAULT_SALES_ORDER_PAGE_PERMISSION,
  getSalesOrderPermission,
  handleSalesOrderApi,
  serializeSalesOrder,
  serializeSalesOrderItem,
  validateSalesOrderItemPayload,
  validateSalesOrderPayload,
};
