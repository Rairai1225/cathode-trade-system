const { allocateLine, candidateBatches, readAllocations } = require("./import-procurement-allocations");
const { sumQuantities } = require("./trade-quantity-summary");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { hasPermission, requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");
const {
  decimalToNumber,
  ensureCarrierExists,
  ensureManualExists,
  ensureMaterialExists,
  ensureSupplierExists,
  ensureUserExists,
  optionalDate,
  parseNonNegativeNumber,
  parsePagination,
  parsePositiveNumber,
  requireLogin,
  requiredString,
  serializeManual,
  serializeMaterial,
  serializeUser,
} = require("./p1-quantity-utils");

const DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION = "page.import-procurements";
const IMPORT_PROCUREMENT_RISK_BOUNDARY_NOTE =
  "进口采购与在途风险仅用于内部过程提醒，不自动生成风险事项，不代表采购、物流、海关或危化合规结论。";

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

function getImportProcurementPermission(action = "view") {
  if (action === "view") return DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION;
  return `action.importProcurements.${action}`;
}

function parseOptionalNonNegative(value, label) {
  if (value === undefined || value === null || value === "") return 0;
  return parseNonNegativeNumber(value, label, true);
}

function optionalIntegerValue(value, label) {
  if (value === undefined || value === null || value === "") return undefined;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) businessError(`${label}必须是非负整数`);
  return number;
}

function validateImportProcurementPayload(body = {}, requireAll = true) {
  const data = {};
  if (requireAll || body.planNo !== undefined) data.planNo = requiredString(body, "planNo", "采购/在途编号");
  if (requireAll || body.manualId !== undefined) data.manualId = requiredSelection(body, "manualId", "关联手册");
  if (requireAll || body.supplierId !== undefined) data.supplierId = requiredSelection(body, "supplierId", "供应商");

  for (const field of [
    "salesOrderId",
    "carrierId",
    "buyerName",
    "supplierContractNo",
    "logisticsNo",
    "transportMode",
    "departurePort",
    "destinationPort",
    "ownerId",
    "customsOwnerId",
    "warehouseOwnerId",
    "priority",
    "remark",
    "status",
  ]) {
    if (body[field] !== undefined) data[field] = nullableTextValue(body[field]);
  }

  for (const [field, label] of [
    ["expectedDepartureDate", "预计发运日期"],
    ["actualDepartureDate", "实际发运日期"],
    ["expectedArrivalPortDate", "预计到港日期"],
    ["actualArrivalPortDate", "实际到港日期"],
    ["expectedFactoryArrivalDate", "预计到厂日期"],
    ["actualFactoryArrivalDate", "实际到厂日期"],
  ]) {
    if (body[field] !== undefined) data[field] = optionalDate(body, field, label);
  }

  if (requireAll || body.procurementStatus !== undefined) data.procurementStatus = nullableTextValue(body.procurementStatus) || "草稿";
  if (requireAll || body.transportStatus !== undefined) data.transportStatus = nullableTextValue(body.transportStatus) || "未发运";
  if (requireAll || body.customsStatus !== undefined) data.customsStatus = nullableTextValue(body.customsStatus) || "未开始";
  if (requireAll || body.documentStatus !== undefined) data.documentStatus = nullableTextValue(body.documentStatus) || "待补充";
  if (requireAll || body.priority !== undefined) data.priority = nullableTextValue(body.priority) || "中";
  Object.keys(data).forEach((field) => data[field] === undefined && delete data[field]);
  return data;
}

function validateImportProcurementItemPayload(body = {}, requireAll = true) {
  const data = {};
  if (requireAll || body.materialId !== undefined) data.materialId = requiredSelection(body, "materialId", "采购料件");
  if (body.salesOrderItemId !== undefined) data.salesOrderItemId = nullableTextValue(body.salesOrderItemId);
  if (body.batchCodeId !== undefined) data.batchCodeId = nullableTextValue(body.batchCodeId);
  if (requireAll || body.plannedQuantity !== undefined) data.plannedQuantity = parsePositiveNumber(body.plannedQuantity, "计划采购数量");
  if (requireAll || body.shippedQuantity !== undefined) data.shippedQuantity = parseOptionalNonNegative(body.shippedQuantity, "已发运数量");
  if (requireAll || body.arrivedQuantity !== undefined) data.arrivedQuantity = parseOptionalNonNegative(body.arrivedQuantity, "已到厂数量");
  if (requireAll || body.linkedImportQuantity !== undefined) {
    data.linkedImportQuantity = parseOptionalNonNegative(body.linkedImportQuantity, "已关联进口批次数量");
  }
  if (requireAll || body.unit !== undefined) data.unit = requiredString(body, "unit", "单位");
  if (body.supplierBatchNo !== undefined) data.supplierBatchNo = nullableTextValue(body.supplierBatchNo);
  if (body.packageCount !== undefined) {
    const packageCount = optionalIntegerValue(body.packageCount, "包装件数");
    if (packageCount !== undefined) data.packageCount = packageCount;
  }
  if (body.packageSpec !== undefined) data.packageSpec = nullableTextValue(body.packageSpec);
  if (requireAll || body.itemStatus !== undefined) data.itemStatus = nullableTextValue(body.itemStatus) || "待采购";
  if (body.remark !== undefined) data.remark = nullableTextValue(body.remark);
  if (body.status !== undefined) data.status = nullableTextValue(body.status) || "启用";
  Object.keys(data).forEach((field) => data[field] === undefined && delete data[field]);
  return data;
}

function compareRisk(current, candidate) {
  const order = { 无: 0, 低: 1, 中: 2, 高: 3 };
  return order[candidate] > order[current] ? candidate : current;
}

function addTip(tips, level, message) {
  if (!tips.some((tip) => tip.level === level && tip.message === message)) tips.push({ level, message });
}

function daysUntil(dateValue, today) {
  if (!dateValue) return null;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  const base = new Date(today);
  return Math.ceil((date.getTime() - base.getTime()) / 86400000);
}

function isDatePast(dateValue, today) {
  const days = daysUntil(dateValue, today);
  return days !== null && days < 0;
}

function getItemNumber(item, field) {
  return decimalToNumber(item?.[field]);
}

function calculateImportProcurementRiskSummary({ procurement, today = new Date() }) {
  const tips = [];
  let riskLevel = "无";
  const items = (procurement?.items || []).filter((item) => !item.deletedAt && item.status !== "停用");
  const quantityUnit = items[0]?.unit || null;
  const total = (field) => sumQuantities(items, (item) => item[field] ?? 0, quantityUnit);
  const anyPositive = (field) => items.some((item) => getItemNumber(item, field) > 0);
  const totalPlannedQuantity = total("plannedQuantity");
  const totalShippedQuantity = total("shippedQuantity");
  const totalArrivedQuantity = total("arrivedQuantity");
  const totalLinkedImportQuantity = sumQuantities(items.flatMap((item) => item.allocations || []), (row) => row.quantity, quantityUnit);


  if (!procurement?.manualId) {
    addTip(tips, "高", "未绑定手册，无法判断料件是否纳入手册。");
    riskLevel = compareRisk(riskLevel, "高");
  }

  if (isDatePast(procurement?.expectedArrivalPortDate, today) && !procurement?.actualArrivalPortDate) {
    addTip(tips, "高", "预计到港日期已过，但尚未记录实际到港。");
    riskLevel = compareRisk(riskLevel, "高");
  }
  if (isDatePast(procurement?.expectedFactoryArrivalDate, today) && !procurement?.actualFactoryArrivalDate) {
    addTip(tips, "高", "预计到厂日期已过，但尚未记录实际到厂。");
    riskLevel = compareRisk(riskLevel, "高");
  }
  if (
    (procurement?.transportStatus === "已到厂" || procurement?.actualFactoryArrivalDate || anyPositive("arrivedQuantity")) &&
    !procurement?.linkedImportBatchId && !items.some((item) => item.allocations?.length)
  ) {
    addTip(tips, "高", "已到厂但尚未关联进口批次，请采购、关务和仓库复核。");
    riskLevel = compareRisk(riskLevel, "高");
  }
  if ((anyPositive("shippedQuantity") || ["已发运", "运输中", "已到港", "报关中"].includes(procurement?.procurementStatus)) && procurement?.documentStatus === "待补充") {
    addTip(tips, "高", "已发运或到港，但资料仍待补充。");
    riskLevel = compareRisk(riskLevel, "高");
  }
  for (const item of items) {
    if (item.material && item.material.includedInManual === false) {
      addTip(tips, "高", `料件 ${item.material.name || item.materialId} 未纳入手册。`);
      riskLevel = compareRisk(riskLevel, "高");
    }
  }

  const portDays = daysUntil(procurement?.expectedArrivalPortDate, today);
  if (portDays !== null && portDays >= 0 && portDays <= 7 && !["基本齐全", "已归档", "不涉及"].includes(procurement?.documentStatus)) {
    addTip(tips, "中", "7 天内预计到港，但资料尚未基本齐全。");
    riskLevel = compareRisk(riskLevel, "中");
  }
  const factoryDays = daysUntil(procurement?.expectedFactoryArrivalDate, today);
  if (factoryDays !== null && factoryDays >= 0 && factoryDays <= 7 && !procurement?.customsOwnerId) {
    addTip(tips, "中", "7 天内预计到厂，但未指定关务负责人。");
    riskLevel = compareRisk(riskLevel, "中");
  }
  if ((anyPositive("shippedQuantity") || ["已发运", "运输中", "已到港"].includes(procurement?.transportStatus)) && !procurement?.logisticsNo) {
    addTip(tips, "中", "已发运但物流单号为空。");
    riskLevel = compareRisk(riskLevel, "中");
  }
  if (procurement?.salesOrderId && !anyPositive("plannedQuantity")) {
    addTip(tips, "中", "已关联销售订单，但采购数量为空或 0。");
    riskLevel = compareRisk(riskLevel, "中");
  }
  if (procurement?.procurementStatus === "草稿") {
    addTip(tips, "低", "记录仍为草稿，请补充采购、运输和资料状态。");
    riskLevel = compareRisk(riskLevel, "低");
  }
  if (procurement?.documentStatus === "准备中") {
    addTip(tips, "低", "资料仍在准备中。");
    riskLevel = compareRisk(riskLevel, "低");
  }
  if (!procurement?.carrierId) {
    addTip(tips, "低", "未选择承运商，运输跟踪信息不完整。");
    riskLevel = compareRisk(riskLevel, "低");
  }

  return {
    riskLevel,
    quantityUnit,
    totalPlannedQuantity,
    totalShippedQuantity,
    totalArrivedQuantity,
    totalLinkedImportQuantity,
    tips,
    boundaryNote: IMPORT_PROCUREMENT_RISK_BOUNDARY_NOTE,
  };
}

function serializeSupplier(supplier) {
  if (!supplier) return null;
  return {
    id: supplier.id,
    supplierCode: supplier.supplierCode,
    supplierName: supplier.supplierName,
    supplierShortName: supplier.supplierShortName,
    supplierType: supplier.supplierType,
    countryOrRegion: supplier.countryOrRegion,
    contactPerson: supplier.contactPerson,
    contactPhone: supplier.contactPhone,
    mainMaterials: supplier.mainMaterials,
    status: supplier.status,
  };
}

function serializeCarrier(carrier) {
  if (!carrier) return null;
  return {
    id: carrier.id,
    carrierCode: carrier.carrierCode,
    carrierName: carrier.carrierName,
    carrierType: carrier.carrierType,
    transportMode: carrier.transportMode,
    serviceScope: carrier.serviceScope,
    contactPerson: carrier.contactPerson,
    contactPhone: carrier.contactPhone,
    status: carrier.status,
  };
}

function serializeSalesOrderSummary(order) {
  if (!order) return null;
  return {
    id: order.id,
    orderNo: order.orderNo,
    buyerName: order.buyerName,
    orderStatus: order.orderStatus,
    plannedDeliveryDate: order.plannedDeliveryDate,
  };
}

function serializeImportBatchSummary(batch) {
  if (!batch) return null;
  return {
    id: batch.id,
    importBatchNo: batch.importBatchNo,
    status: batch.status,
    inboundStatus: batch.inboundStatus,
    declarationNo: batch.declarationNo,
    expectedArrivalAt: batch.expectedArrivalAt,
    inboundAt: batch.inboundAt,
  };
}

function serializeBatchCode(batchCode) {
  if (!batchCode) return null;
  return {
    id: batchCode.id,
    batchCode: batchCode.batchCode,
    batchName: batchCode.batchName,
    sourceType: batchCode.sourceType,
    qualityStatus: batchCode.qualityStatus,
    bondedStatus: batchCode.bondedStatus,
    status: batchCode.status,
  };
}

function importProcurementInclude(detail = false) {
  return {
    manual: true,
    salesOrder: true,
    supplier: true,
    carrier: true,
    linkedImportBatch: true,
    owner: true,
    customsOwner: true,
    warehouseOwner: true,
    items: {
      where: { deletedAt: null },
      include: {
        material: true,
        allocations: { select: { quantity: true, unit: true } },
        salesOrderItem: { include: { productItem: true } },
        batchCode: true,
      },
      orderBy: { createdAt: "asc" },

    },
  };
}

function serializeImportProcurementItem(item) {
  return {
    id: item.id,
    procurementId: item.procurementId,
    materialId: item.materialId,
    material: serializeMaterial(item.material),
    salesOrderItemId: item.salesOrderItemId,
    salesOrderItem: item.salesOrderItem
      ? {
          id: item.salesOrderItem.id,
          productItemId: item.salesOrderItem.productItemId,
          productItem: item.salesOrderItem.productItem ? { id: item.salesOrderItem.productItem.id, code: item.salesOrderItem.productItem.code, name: item.salesOrderItem.productItem.name } : null,
          orderQuantity: decimalToNumber(item.salesOrderItem.orderQuantity),
          occupiedQuantity: decimalToNumber(item.salesOrderItem.occupiedQuantity),
          unit: item.salesOrderItem.unit,
        }
      : null,
    batchCodeId: item.batchCodeId,
    batchCode: serializeBatchCode(item.batchCode),
    plannedQuantity: decimalToNumber(item.plannedQuantity),
    shippedQuantity: decimalToNumber(item.shippedQuantity),
    arrivedQuantity: decimalToNumber(item.arrivedQuantity),
    linkedImportQuantity: decimalToNumber(item.linkedImportQuantity),
    unit: item.unit,
    supplierBatchNo: item.supplierBatchNo,
    packageCount: item.packageCount,
    packageSpec: item.packageSpec,
    itemStatus: item.itemStatus,
    remark: item.remark,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeImportProcurement(procurement, { riskSummary = null } = {}) {
  return {
    id: procurement.id,
    planNo: procurement.planNo,
    manualId: procurement.manualId,
    manual: serializeManual(procurement.manual),
    salesOrderId: procurement.salesOrderId,
    salesOrder: serializeSalesOrderSummary(procurement.salesOrder),
    supplierId: procurement.supplierId,
    supplier: serializeSupplier(procurement.supplier),
    carrierId: procurement.carrierId,
    carrier: serializeCarrier(procurement.carrier),
    buyerName: procurement.buyerName,
    supplierContractNo: procurement.supplierContractNo,
    logisticsNo: procurement.logisticsNo,
    transportMode: procurement.transportMode,
    departurePort: procurement.departurePort,
    destinationPort: procurement.destinationPort,
    expectedDepartureDate: procurement.expectedDepartureDate,
    actualDepartureDate: procurement.actualDepartureDate,
    expectedArrivalPortDate: procurement.expectedArrivalPortDate,
    actualArrivalPortDate: procurement.actualArrivalPortDate,
    expectedFactoryArrivalDate: procurement.expectedFactoryArrivalDate,
    actualFactoryArrivalDate: procurement.actualFactoryArrivalDate,
    procurementStatus: procurement.procurementStatus,
    transportStatus: procurement.transportStatus,
    customsStatus: procurement.customsStatus,
    documentStatus: procurement.documentStatus,
    linkedImportBatchId: procurement.linkedImportBatchId,
    linkedImportBatch: serializeImportBatchSummary(procurement.linkedImportBatch),
    ownerId: procurement.ownerId,
    owner: serializeUser(procurement.owner),
    customsOwnerId: procurement.customsOwnerId,
    customsOwner: serializeUser(procurement.customsOwner),
    warehouseOwnerId: procurement.warehouseOwnerId,
    warehouseOwner: serializeUser(procurement.warehouseOwner),
    priority: procurement.priority,
    riskLevel: riskSummary?.riskLevel || procurement.riskLevel || "无",
    riskSummary,
    remark: procurement.remark,
    status: procurement.status,
    items: (procurement.items || []).map(serializeImportProcurementItem),
    createdAt: procurement.createdAt,
    updatedAt: procurement.updatedAt,
  };
}

function getKeywordWhere(keyword) {
  const value = cleanText(keyword);
  if (!value) return undefined;
  return {
    OR: [
      { planNo: { contains: value } },
      { buyerName: { contains: value } },
      { supplierContractNo: { contains: value } },
      { logisticsNo: { contains: value } },
      { departurePort: { contains: value } },
      { destinationPort: { contains: value } },
      { remark: { contains: value } },
      { manual: { manualNo: { contains: value } } },
      { salesOrder: { orderNo: { contains: value } } },
      { supplier: { supplierName: { contains: value } } },
      { carrier: { carrierName: { contains: value } } },
      { linkedImportBatch: { importBatchNo: { contains: value } } },
      { items: { some: { allocations: { some: { importBatch: { importBatchNo: { contains: value } } } } } } },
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

async function ensureUniquePlanNo(planNo, currentId) {
  const existing = await prisma.importProcurement.findUnique({ where: { planNo } });
  if (existing && existing.id !== currentId) businessError("采购/在途编号已存在", 409, "DUPLICATE_PLAN_NO");
}

async function ensureOptionalActive(model, id, label) {
  if (!id) return null;
  const item = await prisma[model].findFirst({ where: { id, deletedAt: null } });
  if (!item) businessError(`${label}不存在或已停用`, 400, "INVALID_REFERENCE");
  return item;
}

async function validateImportProcurementRefs(data) {
  if (data.manualId) await ensureManualExists(data.manualId);
  if (data.salesOrderId !== undefined) await ensureOptionalActive("salesOrder", data.salesOrderId, "关联销售订单");
  if (data.supplierId) await ensureSupplierExists(data.supplierId);
  if (data.carrierId !== undefined) await ensureCarrierExists(data.carrierId);
  if (data.ownerId !== undefined) await ensureUserExists(data.ownerId, "采购负责人");
  if (data.customsOwnerId !== undefined) await ensureUserExists(data.customsOwnerId, "关务负责人");
  if (data.warehouseOwnerId !== undefined) await ensureUserExists(data.warehouseOwnerId, "仓库负责人");
}

async function validateImportProcurementItemRefs(data) {
  if (data.materialId) await ensureMaterialExists(data.materialId);
  if (data.salesOrderItemId !== undefined) await ensureOptionalActive("salesOrderItem", data.salesOrderItemId, "销售订单明细");
  if (data.batchCodeId !== undefined) await ensureOptionalActive("batchCode", data.batchCodeId, "批次号档案");
}

async function findImportProcurement(id, detail = true) {
  return prisma.importProcurement.findFirst({
    where: { id, deletedAt: null },
    include: importProcurementInclude(detail),
  });
}

async function refreshProcurementRisk(id) {
  const procurement = await findImportProcurement(id, true);
  if (!procurement) return null;
  const riskSummary = calculateImportProcurementRiskSummary({ procurement });
  if (procurement.riskLevel !== riskSummary.riskLevel) {
    await prisma.importProcurement.update({ where: { id }, data: { riskLevel: riskSummary.riskLevel } });
    procurement.riskLevel = riskSummary.riskLevel;
  }
  return { procurement, riskSummary };
}

async function listImportProcurements(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = {
    deletedAt: null,
    ...(getKeywordWhere(url.searchParams.get("keyword")) || {}),
    ...getDateRangeFilter(url, "expectedArrivalPortDate", "expectedArrivalPortDateFrom", "expectedArrivalPortDateTo", "预计到港日期"),
    ...getDateRangeFilter(url, "expectedFactoryArrivalDate", "expectedFactoryArrivalDateFrom", "expectedFactoryArrivalDateTo", "预计到厂日期"),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("salesOrderId") ? { salesOrderId: url.searchParams.get("salesOrderId") } : {}),
    ...(url.searchParams.get("supplierId") ? { supplierId: url.searchParams.get("supplierId") } : {}),
    ...(url.searchParams.get("carrierId") ? { carrierId: url.searchParams.get("carrierId") } : {}),
    ...(url.searchParams.get("procurementStatus") ? { procurementStatus: url.searchParams.get("procurementStatus") } : {}),
    ...(url.searchParams.get("transportStatus") ? { transportStatus: url.searchParams.get("transportStatus") } : {}),
    ...(url.searchParams.get("customsStatus") ? { customsStatus: url.searchParams.get("customsStatus") } : {}),
    ...(url.searchParams.get("documentStatus") ? { documentStatus: url.searchParams.get("documentStatus") } : {}),
    ...(url.searchParams.get("priority") ? { priority: url.searchParams.get("priority") } : {}),

  };
  const riskLevel = url.searchParams.get("riskLevel");
  if (riskLevel) {
    // Date-based alerts can change even when nobody edits the purchase.
    let total = 0;
    const items = [];
    let cursor;
    for (;;) {
      const batch = await prisma.importProcurement.findMany({ where, include: importProcurementInclude(false),
        orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 100, ...(cursor && { cursor: { id: cursor }, skip: 1 }) });
      for (const procurement of batch) {
        const riskSummary = calculateImportProcurementRiskSummary({ procurement });
        if (riskSummary.riskLevel !== riskLevel) continue;
        if (total >= skip && items.length < take) items.push(serializeImportProcurement(procurement, { riskSummary }));
        total++;
      }
      if (batch.length < 100) break;
      cursor = batch[batch.length - 1].id;
    }
    return ok(res, { items, page, pageSize, total });
  }
  const [items, total] = await Promise.all([
    prisma.importProcurement.findMany({
      where,
      include: importProcurementInclude(false),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.importProcurement.count({ where }),
  ]);
  ok(res, {
    items: items.map((item) => serializeImportProcurement(item, { riskSummary: calculateImportProcurementRiskSummary({ procurement: item }) })),
    page,
    pageSize,
    total,
  });
}

async function createImportProcurement(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getImportProcurementPermission("create"));
  const body = await readJson(req);
  const data = validateImportProcurementPayload(body, true);
  await ensureUniquePlanNo(data.planNo);
  await validateImportProcurementRefs(data);
  const item = await prisma.importProcurement.create({
    data,
    include: importProcurementInclude(true),
  });
  const riskSummary = calculateImportProcurementRiskSummary({ procurement: item });
  if (item.riskLevel !== riskSummary.riskLevel) {
    await prisma.importProcurement.update({ where: { id: item.id }, data: { riskLevel: riskSummary.riskLevel } });
    item.riskLevel = riskSummary.riskLevel;
  }
  await safeRecordOperationLog({
    req,
    user,
    module: "importProcurement",
    operationType: "新增",
    actionCode: getImportProcurementPermission("create"),
    actionName: "新增进口采购与在途",
    targetType: "importProcurement",
    targetId: item.id,
    targetCode: item.planNo,
    result: "成功",
  });
  ok(res, serializeImportProcurement(item, { riskSummary }), "进口采购与在途已创建");
}

async function getImportProcurement(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION);
  const procurement = await findImportProcurement(id, true);
  if (!procurement) return fail(res, 404, "NOT_FOUND", "进口采购与在途记录不存在");
  ok(res, serializeImportProcurement(procurement, { riskSummary: calculateImportProcurementRiskSummary({ procurement }) }));
}

async function updateImportProcurement(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getImportProcurementPermission("edit"));
  const existing = await findImportProcurement(id, true);
  if (!existing) return fail(res, 404, "NOT_FOUND", "进口采购与在途记录不存在");
  const body = await readJson(req);
  const data = validateImportProcurementPayload(body, false);
  if (data.planNo) await ensureUniquePlanNo(data.planNo, id);
  await validateImportProcurementRefs(data);
  const changedSource = (data.manualId !== undefined && data.manualId !== existing.manualId) ||
    (data.status !== undefined && data.status !== existing.status);
  const item = await prisma.importProcurement.update({
    where: { id, ...(changedSource ? { items: { none: { allocations: { some: {} } } } } : {}) },
    data,
    include: importProcurementInclude(true),
  }).catch(allocationWriteConflict);
  const riskSummary = calculateImportProcurementRiskSummary({ procurement: item });
  if (item.riskLevel !== riskSummary.riskLevel) {
    await prisma.importProcurement.update({ where: { id }, data: { riskLevel: riskSummary.riskLevel } });
    item.riskLevel = riskSummary.riskLevel;
  }
  await safeRecordOperationLog({
    req,
    user,
    module: "importProcurement",
    operationType: "编辑",
    actionCode: getImportProcurementPermission("edit"),
    actionName: "编辑进口采购与在途",
    targetType: "importProcurement",
    targetId: item.id,
    targetCode: item.planNo,
    result: "成功",
  });
  ok(res, serializeImportProcurement(item, { riskSummary }), "进口采购与在途已更新");
}

async function deleteImportProcurement(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getImportProcurementPermission("disable"));
  const existing = await findImportProcurement(id, true);
  if (!existing) return fail(res, 404, "NOT_FOUND", "进口采购与在途记录不存在");
  const now = new Date();
  await prisma.$transaction([
    prisma.importProcurement.update({
      where: { id, items: { none: { allocations: { some: {} } } } },
      data: { deletedAt: now, status: "停用", procurementStatus: "已取消" },
    }),
    prisma.importProcurementItem.updateMany({
      where: { procurementId: id, deletedAt: null },
      data: { deletedAt: now, status: "停用", itemStatus: "已取消" },
    }),
  ]).catch(allocationWriteConflict);
  await safeRecordOperationLog({
    req,
    user,
    module: "importProcurement",
    operationType: "停用",
    actionCode: getImportProcurementPermission("disable"),
    actionName: "停用进口采购与在途",
    targetType: "importProcurement",
    targetId: id,
    targetCode: existing.planNo,
    result: "成功",
  });
  ok(res, { id, deletedAt: now }, "进口采购与在途已停用");
}

async function listImportProcurementItems(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION);
  const procurement = await findImportProcurement(id, false);
  if (!procurement) return fail(res, 404, "NOT_FOUND", "进口采购与在途记录不存在");
  const items = await prisma.importProcurementItem.findMany({
    where: { procurementId: id, deletedAt: null },
    include: { material: true, salesOrderItem: { include: { productItem: true } }, batchCode: true },
    orderBy: { createdAt: "asc" },
  });
  ok(res, items.map(serializeImportProcurementItem));
}

async function createImportProcurementItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getImportProcurementPermission("itemCreate"));
  const procurement = await findImportProcurement(id, false);
  if (!procurement) return fail(res, 404, "NOT_FOUND", "进口采购与在途记录不存在");
  const body = await readJson(req);
  const data = validateImportProcurementItemPayload(body, true);
  await validateImportProcurementItemRefs(data);
  const item = await prisma.importProcurementItem.create({
    data: { procurementId: id, ...data },
    include: { material: true, salesOrderItem: { include: { productItem: true } }, batchCode: true },
  });
  await refreshProcurementRisk(id);
  await safeRecordOperationLog({
    req,
    user,
    module: "importProcurement",
    operationType: "新增明细",
    actionCode: getImportProcurementPermission("itemCreate"),
    actionName: "新增进口采购明细",
    targetType: "importProcurementItem",
    targetId: item.id,
    targetCode: procurement.planNo,
    result: "成功",
  });
  ok(res, serializeImportProcurementItem(item), "进口采购明细已创建");
}

function allocationWriteConflict(error) {
  if (error.code === "P2025") businessError("采购记录已有分摊或已变更，请刷新后核对。", 409, "ALLOCATION_LOCKED");
  throw error;
}

async function updateImportProcurementItem(req, res, itemId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getImportProcurementPermission("itemEdit"));
  const existing = await prisma.importProcurementItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: { procurement: true },
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "进口采购明细不存在");
  const body = await readJson(req);
  const data = validateImportProcurementItemPayload(body, false);
  await validateImportProcurementItemRefs(data);
  const changedSource = ["unit", "materialId", "status"].some((key) => data[key] !== undefined && data[key] !== existing[key]) ||
    (data.plannedQuantity !== undefined && !existing.plannedQuantity.eq(data.plannedQuantity));
  const item = await prisma.importProcurementItem.update({
    where: { id: itemId, ...(changedSource ? { allocations: { none: {} } } : {}) },
    data,
    include: { material: true, salesOrderItem: { include: { productItem: true } }, batchCode: true },
  }).catch(allocationWriteConflict);
  await refreshProcurementRisk(existing.procurementId);
  await safeRecordOperationLog({
    req,
    user,
    module: "importProcurement",
    operationType: "编辑明细",
    actionCode: getImportProcurementPermission("itemEdit"),
    actionName: "编辑进口采购明细",
    targetType: "importProcurementItem",
    targetId: item.id,
    targetCode: existing.procurement.planNo,
    result: "成功",
  });
  ok(res, serializeImportProcurementItem(item), "进口采购明细已更新");
}

async function deleteImportProcurementItem(req, res, itemId) {
  const user = await requireLogin(req);
  await requirePermission(user, getImportProcurementPermission("itemDisable"));
  const existing = await prisma.importProcurementItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: { procurement: true },
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "进口采购明细不存在");
  const item = await prisma.importProcurementItem.update({
    where: { id: itemId, allocations: { none: {} } },
    data: { deletedAt: new Date(), status: "停用", itemStatus: "已取消" },
    include: { material: true, salesOrderItem: { include: { productItem: true } }, batchCode: true },
  }).catch(allocationWriteConflict);
  await refreshProcurementRisk(existing.procurementId);
  await safeRecordOperationLog({
    req,
    user,
    module: "importProcurement",
    operationType: "停用明细",
    actionCode: getImportProcurementPermission("itemDisable"),
    actionName: "停用进口采购明细",
    targetType: "importProcurementItem",
    targetId: item.id,
    targetCode: existing.procurement.planNo,
    result: "成功",
  });
  ok(res, serializeImportProcurementItem(item), "进口采购明细已停用");
}

async function linkImportBatch(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getImportProcurementPermission("linkImportBatch"));
  const body = await readJson(req);
  const result = await allocateLine(prisma, id, body);
  if (!result.replayed) await safeRecordOperationLog({
    req, user, module: "importProcurement", operationType: "分摊进口批次",
    actionCode: getImportProcurementPermission("linkImportBatch"), actionName: "采购明细分摊已有进口批次",
    targetType: "importProcurement", targetId: id, targetCode: String(result.id), result: "成功",
  });
  return ok(res, result, result.replayed ? "已复用原分摊" : "已登记采购分摊");
}

async function getRiskSummary(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION);
  const procurement = await findImportProcurement(id, true);
  if (!procurement) return fail(res, 404, "NOT_FOUND", "进口采购与在途记录不存在");
  ok(res, calculateImportProcurementRiskSummary({ procurement }));
}

async function handleImportProcurementApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/import-procurements`;
  const itemBase = `${apiPrefix}/import-procurement-items`;

  if (path === base) {
    if (req.method === "GET") return listImportProcurements(req, res, url);
    if (req.method === "POST") return createImportProcurement(req, res, readJson);
  }

  const itemsMatch = path.match(new RegExp(`^${base}/([^/]+)/items$`));
  if (itemsMatch) {
    if (req.method === "GET") return listImportProcurementItems(req, res, itemsMatch[1]);
    if (req.method === "POST") return createImportProcurementItem(req, res, itemsMatch[1], readJson);
  }

  const allocationMatch = path.match(new RegExp(`^${base}/([^/]+)/(allocations|allocation-batches)$`));
  if (allocationMatch && req.method === "GET") {
    const user = await requireLogin(req);
    await requirePermission(user, DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION);
    if (allocationMatch[2] === "allocations") {
      const ledger = await prisma.$transaction((tx) => readAllocations(tx, allocationMatch[1]));
      if (!(await hasPermission(user, "page.p1-inventory-movements"))) {
        for (const line of ledger.items) {
          for (const allocation of line.allocations) {
            allocation.receipts = [];
            allocation.receiptsRestricted = true;
          }
        }
      }
      return ok(res, ledger);
    }
    await requirePermission(user, "page.p1-import-batches");
    return ok(res, await candidateBatches(prisma, allocationMatch[1], url.searchParams.get("procurementItemId"),
      url.searchParams.get("keyword")?.trim(), parsePagination(url)));
  }

  const linkMatch = path.match(new RegExp(`^${base}/([^/]+)/link-import-batch$`));
  if (linkMatch && req.method === "POST") return linkImportBatch(req, res, linkMatch[1], readJson);

  const riskMatch = path.match(new RegExp(`^${base}/([^/]+)/risk-summary$`));
  if (riskMatch && req.method === "GET") return getRiskSummary(req, res, riskMatch[1]);

  const procurementMatch = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (procurementMatch) {
    if (req.method === "GET") return getImportProcurement(req, res, procurementMatch[1]);
    if (req.method === "PATCH") return updateImportProcurement(req, res, procurementMatch[1], readJson);
    if (req.method === "DELETE") return deleteImportProcurement(req, res, procurementMatch[1]);
  }

  const itemMatch = path.match(new RegExp(`^${itemBase}/([^/]+)$`));
  if (itemMatch) {
    if (req.method === "PATCH") return updateImportProcurementItem(req, res, itemMatch[1], readJson);
    if (req.method === "DELETE") return deleteImportProcurementItem(req, res, itemMatch[1]);
  }

  return false;
}

module.exports = {
  DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION,
  IMPORT_PROCUREMENT_RISK_BOUNDARY_NOTE,
  calculateImportProcurementRiskSummary,
  getImportProcurementPermission,
  handleImportProcurementApi,
  serializeImportProcurement,
  serializeImportProcurementItem,
  validateImportProcurementItemPayload,
  validateImportProcurementPayload,
};
