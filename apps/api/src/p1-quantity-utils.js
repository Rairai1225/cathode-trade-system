const { prisma } = require("./db");
const { Prisma } = require("@prisma/client");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const P1_ITEM_KINDS = ["material", "product_item"];
const P1_DIRECTIONS = ["增加", "减少"];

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

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

function requiredString(body, field, label) {
  const value = String(body[field] || "").trim();
  if (!value) {
    const error = new Error(`请填写${label}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function optionalString(body, field) {
  if (body[field] === undefined) return undefined;
  if (body[field] === null) return null;
  const value = String(body[field]).trim();
  return value || null;
}

function decimalToNumber(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function parseNonNegativeNumber(value, label, required = false) {
  if (value === undefined || value === null || value === "") {
    if (!required) return undefined;
    const error = new Error(`请填写${label}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    const error = new Error(`${label}必须是大于或等于 0 的数字`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return number;
}

function parsePositiveNumber(value, label) {
  const number = parseNonNegativeNumber(value, label, true);
  if (number <= 0) {
    const error = new Error(`${label}必须大于 0`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return number;
}

function optionalDate(body, field, label) {
  if (body[field] === undefined) return undefined;
  if (body[field] === null || body[field] === "") return null;
  const parsed = new Date(body[field]);
  if (Number.isNaN(parsed.getTime())) {
    const error = new Error(`${label}不是有效日期`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return parsed;
}

function requiredDate(body, field, label) {
  const value = requiredString(body, field, label);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    const error = new Error(`${label}不是有效日期`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return parsed;
}

function getDateRangeFilter(url, field) {
  const dateFrom = url.searchParams.get("dateFrom");
  const dateTo = url.searchParams.get("dateTo");
  if (!dateFrom && !dateTo) return {};

  const range = {};
  if (dateFrom) {
    const from = new Date(dateFrom);
    if (Number.isNaN(from.getTime())) {
      const error = new Error("dateFrom 不是有效日期");
      error.statusCode = 400;
      error.code = "VALIDATION_ERROR";
      throw error;
    }
    range.gte = from;
  }
  if (dateTo) {
    const to = new Date(dateTo);
    if (Number.isNaN(to.getTime())) {
      const error = new Error("dateTo 不是有效日期");
      error.statusCode = 400;
      error.code = "VALIDATION_ERROR";
      throw error;
    }
    range.lte = to;
  }

  return { [field]: range };
}

function assertItemReference(itemKind, materialId, productItemId) {
  if (!P1_ITEM_KINDS.includes(itemKind)) {
    const error = new Error("物料对象类型必须是 material 或 product_item");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  if (itemKind === "material" && !materialId) {
    const error = new Error("料件维度请选择料件");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  if (itemKind === "product_item" && !productItemId) {
    const error = new Error("成品/中间品维度请选择成品或中间品");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

async function ensureManualExists(id, db = prisma) {
  const manual = await db.processingManual.findFirst({ where: { id, deletedAt: null } });
  if (!manual) {
    const error = new Error("所属手册不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_MANUAL";
    throw error;
  }
  return manual;
}

async function ensureMaterialExists(id) {
  if (!id) return null;
  const material = await prisma.material.findFirst({ where: { id, deletedAt: null } });
  if (!material) {
    const error = new Error("料件不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_MATERIAL";
    throw error;
  }
  return material;
}

async function ensureProductItemExists(id) {
  if (!id) return null;
  const productItem = await prisma.productItem.findFirst({ where: { id, deletedAt: null } });
  if (!productItem) {
    const error = new Error("成品/中间品不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_PRODUCT_ITEM";
    throw error;
  }
  return productItem;
}

async function ensureProjectExists(id) {
  if (!id) return null;
  const project = await prisma.project.findFirst({ where: { id, deletedAt: null } });
  if (!project) {
    const error = new Error("项目不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_PROJECT";
    throw error;
  }
  return project;
}

async function ensureSupplierExists(id) {
  if (!id) return null;
  const supplier = await prisma.supplier.findFirst({ where: { id, deletedAt: null, status: { not: "停用" } } });
  if (!supplier) {
    const error = new Error("供应商档案不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_SUPPLIER";
    throw error;
  }
  return supplier;
}

async function ensureCarrierExists(id) {
  if (!id) return null;
  const carrier = await prisma.carrier.findFirst({ where: { id, deletedAt: null, status: { not: "停用" } } });
  if (!carrier) {
    const error = new Error("承运商档案不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_CARRIER";
    throw error;
  }
  return carrier;
}

async function ensureWarehouseExists(id, db = prisma) {
  if (!id) return null;
  const warehouse = await db.warehouse.findFirst({ where: { id, deletedAt: null, status: { not: "停用" } } });
  if (!warehouse) {
    const error = new Error("仓库档案不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_WAREHOUSE";
    throw error;
  }
  return warehouse;
}

async function ensureStorageLocationExists(id, warehouseId, db = prisma) {
  if (!id) return null;
  const location = await db.storageLocation.findFirst({
    where: {
      id,
      deletedAt: null,
      status: { not: "停用" },
      ...(warehouseId ? { warehouseId } : {}),
    },
  });
  if (!location) {
    const error = new Error("货位档案不存在、已停用或不属于所选仓库");
    error.statusCode = 400;
    error.code = "INVALID_STORAGE_LOCATION";
    throw error;
  }
  return location;
}

async function ensureCustomerExists(id) {
  if (!id) return null;
  const customer = await prisma.customer.findFirst({ where: { id, deletedAt: null } });
  if (!customer) {
    const error = new Error("客户不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_CUSTOMER";
    throw error;
  }
  return customer;
}

async function ensureRouteTemplateExists(id) {
  if (!id) return null;
  const routeTemplate = await prisma.routeTemplate.findFirst({ where: { id, deletedAt: null } });
  if (!routeTemplate) {
    const error = new Error("加工路径模板不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_ROUTE_TEMPLATE";
    throw error;
  }
  return routeTemplate;
}

async function ensureConsumptionExists(id) {
  if (!id) return null;
  const consumption = await prisma.consumption.findFirst({ where: { id, deletedAt: null } });
  if (!consumption) {
    const error = new Error("单耗版本不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_CONSUMPTION";
    throw error;
  }
  return consumption;
}

async function ensureUserExists(id, label = "用户") {
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.status === "停用") {
    const error = new Error(`${label}不存在或已停用`);
    error.statusCode = 400;
    error.code = "INVALID_USER";
    throw error;
  }
  return user;
}

function serializeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    department: user.department,
    role: user.role,
    status: user.status,
  };
}

function serializeProject(project) {
  if (!project) return null;
  return {
    id: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
  };
}

function serializeCustomer(customer) {
  if (!customer) return null;
  return {
    id: customer.id,
    code: customer.code,
    name: customer.name,
    countryOrRegion: customer.countryOrRegion,
    customerType: customer.customerType,
    status: customer.status,
  };
}

function serializeRouteTemplate(routeTemplate) {
  if (!routeTemplate) return null;
  return {
    id: routeTemplate.id,
    name: routeTemplate.name,
    applicableProductId: routeTemplate.applicableProductId,
    status: routeTemplate.status,
    remark: routeTemplate.remark,
  };
}

function serializeManual(manual) {
  if (!manual) return null;
  return {
    id: manual.id,
    manualNo: manual.manualNo,
    unifiedNo: manual.unifiedNo,
    status: manual.status,
    dataStatus: manual.dataStatus,
    supervisingCustoms: manual.supervisingCustoms,
    validTo: manual.validTo,
    verificationDeadline: manual.verificationDeadline,
  };
}

function serializeMaterial(material) {
  if (!material) return null;
  return {
    id: material.id,
    code: material.code,
    name: material.name,
    materialType: material.materialType,
    materialSource: material.materialSource,
    hsCode: material.hsCode,
    unit: material.unit,
    includedInManual: material.includedInManual,
    status: material.status,
  };
}

function serializeProductItem(productItem) {
  if (!productItem) return null;
  return {
    id: productItem.id,
    code: productItem.code,
    name: productItem.name,
    itemType: productItem.itemType,
    particleType: productItem.particleType,
    unit: productItem.unit,
    includedInManual: productItem.includedInManual,
    isExportFinishedProduct: productItem.isExportFinishedProduct,
    status: productItem.status,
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
    isBondedMaterialSupplier: supplier.isBondedMaterialSupplier,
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
    contactPerson: carrier.contactPerson,
    contactPhone: carrier.contactPhone,
    serviceScope: carrier.serviceScope,
    status: carrier.status,
  };
}

function serializeWarehouse(warehouse) {
  if (!warehouse) return null;
  return {
    id: warehouse.id,
    warehouseCode: warehouse.warehouseCode,
    warehouseName: warehouse.warehouseName,
    warehouseType: warehouse.warehouseType,
    bondedFlag: warehouse.bondedFlag,
    ownerCompany: warehouse.ownerCompany,
    status: warehouse.status,
  };
}

function serializeStorageLocation(location) {
  if (!location) return null;
  return {
    id: location.id,
    warehouseId: location.warehouseId,
    locationCode: location.locationCode,
    locationName: location.locationName,
    locationType: location.locationType,
    bondedFlag: location.bondedFlag,
    status: location.status,
  };
}

function serializeConsumption(consumption) {
  if (!consumption) return null;
  return {
    id: consumption.id,
    manualId: consumption.manualId,
    productItemId: consumption.productItemId,
    productItem: serializeProductItem(consumption.productItem),
    materialId: consumption.materialId,
    material: serializeMaterial(consumption.material),
    declaredUnitConsumption: consumption.declaredUnitConsumption,
    netConsumption: consumption.netConsumption,
    lossReason: consumption.lossReason,
    declarationVersion: consumption.declarationVersion,
    status: consumption.status,
  };
}

function balanceInclude() {
  return {
    manual: true,
    material: true,
    productItem: true,
  };
}

function importBatchInclude() {
  return {
    manual: true,
    material: true,
    project: true,
    supplier: true,
    carrier: true,
    purchaseOwner: true,
    customsOwner: true,
    warehouseOwner: true,
    importProcurements: {
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 5,
    },
  };
}

function inventoryMovementInclude() {
  return {
    manual: true,
    material: true,
    productItem: true,
    warehouse: true,
    storageLocation: true,
    confirmedBy: true,
  };
}

async function buildWarehouseLocationData(body, db = prisma) {
  const warehouseId = optionalString(body, "warehouseId");
  const storageLocationId = optionalString(body, "storageLocationId");
  const storageLocation = await ensureStorageLocationExists(storageLocationId, warehouseId, db);
  const resolvedWarehouseId = warehouseId || storageLocation?.warehouseId || null;
  const warehouse = await ensureWarehouseExists(resolvedWarehouseId, db);
  return {
    warehouseId: resolvedWarehouseId,
    storageLocationId,
    warehouseNameSnapshot: warehouse?.warehouseName || optionalString(body, "warehouseNameSnapshot"),
    storageLocationNameSnapshot: storageLocation?.locationName || optionalString(body, "storageLocationNameSnapshot"),
  };
}

function serializeBalanceItem(item) {
  return {
    id: item.id,
    manualId: item.manualId,
    manual: serializeManual(item.manual),
    itemKind: item.itemKind,
    materialId: item.materialId,
    material: serializeMaterial(item.material),
    productItemId: item.productItemId,
    productItem: serializeProductItem(item.productItem),
    balanceDirection: item.balanceDirection,
    registeredUnit: item.registeredUnit || null,
    registeredQuantity: decimalToNumber(item.registeredQuantity),
    importedQuantity: decimalToNumber(item.importedQuantity),
    inboundQuantity: decimalToNumber(item.inboundQuantity),
    outsourcedQuantity: decimalToNumber(item.outsourcedQuantity),
    outsourcingPendingQuantity: decimalToNumber(item.outsourcingPendingQuantity),
    productionInputQuantity: decimalToNumber(item.productionInputQuantity),
    productionOutputQuantity: decimalToNumber(item.productionOutputQuantity),
    outboundQuantity: decimalToNumber(item.outboundQuantity),
    declaredExportQuantity: decimalToNumber(item.declaredExportQuantity),
    currentStockQuantity: decimalToNumber(item.currentStockQuantity),
    remainingQuantity: decimalToNumber(item.remainingQuantity),
    balanceStatus: item.balanceStatus,
    reconciliationNote: item.reconciliationNote,
    lastCalculatedAt: item.lastCalculatedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeImportBatch(item) {
  return {
    id: item.id,
    importBatchNo: item.importBatchNo,
    manualId: item.manualId,
    manual: serializeManual(item.manual),
    materialId: item.materialId,
    material: serializeMaterial(item.material),
    projectId: item.projectId,
    project: serializeProject(item.project),
    supplierId: item.supplierId,
    supplier: serializeSupplier(item.supplier),
    carrierId: item.carrierId,
    carrier: serializeCarrier(item.carrier),
    supplierName: item.supplierName,
    carrierNameSnapshot: item.carrierNameSnapshot,
    sourceCountry: item.sourceCountry,
    transportMode: item.transportMode,
    logisticsNo: item.logisticsNo,
    plannedQuantity: decimalToNumber(item.plannedQuantity),
    declaredQuantity: decimalToNumber(item.declaredQuantity),
    inboundQuantity: decimalToNumber(item.inboundQuantity),
    unit: item.unit,
    declarationNo: item.declarationNo,
    declaredAt: item.declaredAt,
    expectedArrivalAt: item.expectedArrivalAt,
    inboundAt: item.inboundAt,
    status: item.status,
    inboundStatus: item.inboundStatus,
    attachmentStatus: item.attachmentStatus,
    purchaseOwnerId: item.purchaseOwnerId,
    purchaseOwner: serializeUser(item.purchaseOwner),
    customsOwnerId: item.customsOwnerId,
    customsOwner: serializeUser(item.customsOwner),
    warehouseOwnerId: item.warehouseOwnerId,
    warehouseOwner: serializeUser(item.warehouseOwner),
    sourceImportProcurements: (item.importProcurements || []).map((procurement) => ({
      id: procurement.id,
      planNo: procurement.planNo,
      procurementStatus: procurement.procurementStatus,
      transportStatus: procurement.transportStatus,
      customsStatus: procurement.customsStatus,
      documentStatus: procurement.documentStatus,
      riskLevel: procurement.riskLevel,
    })),
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeInventoryMovement(item) {
  return {
    id: item.id,
    movementNo: item.movementNo,
    manualId: item.manualId,
    manual: serializeManual(item.manual),
    itemKind: item.itemKind,
    materialId: item.materialId,
    material: serializeMaterial(item.material),
    productItemId: item.productItemId,
    productItem: serializeProductItem(item.productItem),
    movementType: item.movementType,
    direction: item.direction,
    quantity: decimalToNumber(item.quantity),
    unit: item.unit,
    stockLocation: item.stockLocation,
    warehouseId: item.warehouseId,
    warehouse: serializeWarehouse(item.warehouse),
    storageLocationId: item.storageLocationId,
    storageLocation: serializeStorageLocation(item.storageLocation),
    warehouseNameSnapshot: item.warehouseNameSnapshot,
    storageLocationNameSnapshot: item.storageLocationNameSnapshot,
    sourceModule: item.sourceModule,
    sourceId: item.sourceId,
    sourceNo: item.sourceNo,
    movementAt: item.movementAt,
    confirmedById: item.confirmedById,
    confirmedBy: serializeUser(item.confirmedBy),
    confirmedAt: item.confirmedAt,
    affectsManualBalance: item.affectsManualBalance,
    status: item.status,
    adjustmentReason: item.adjustmentReason,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function getItemKey(itemKind, materialId, productItemId) {
  return itemKind === "material" ? `material:${materialId}` : `product_item:${productItemId}`;
}

function calculateBalanceStatus(registeredQuantity, remainingQuantity, fallbackStatus) {
  if (remainingQuantity < 0) return "超量";
  if (registeredQuantity > 0 && remainingQuantity / registeredQuantity <= 0.1) return "接近用完";
  if (registeredQuantity >= 0) return "正常";
  return fallbackStatus || "待核对";
}

const weightInKg = new Map([
  ["mg", "0.000001"], ["毫克", "0.000001"], ["g", "0.001"], ["克", "0.001"],
  ["kg", "1"], ["公斤", "1"], ["千克", "1"],
  ["t", "1000"], ["吨", "1000"], ["公吨", "1000"], ["tonne", "1000"], ["tonnes", "1000"],
  // Existing weighing screens use ton/tons for metric tonnes.
  ["ton", "1000"], ["tons", "1000"],
]);

function balanceConflict(message) {
  throw Object.assign(new Error(message), { statusCode: 409, code: "BALANCE_RECONCILIATION_REQUIRED" });
}

const missingUnits = new Set(["", "-", "—", "?", "n/a", "未知", "未填", "未填写", "待核", "不详"]);

function balanceAmount(raw, sourceUnit, registeredUnit, reference) {
  const from = String(sourceUnit || "").trim();
  const to = String(registeredUnit || "").trim();
  if (missingUnits.has(from.toLowerCase()) || missingUnits.has(to.toLowerCase())) balanceConflict(`${reference} 缺少来源单位或余额登记单位，请补齐后重算。`);
  if (raw === null || raw === undefined || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(String(raw).trim())) {
    balanceConflict(`${reference} 的原始数量缺失或无效，请核对单据。`);
  }
  const quantity = new Prisma.Decimal(raw);
  if (from === to) return quantity;
  const fromFactor = weightInKg.get(from.toLowerCase());
  const toFactor = weightInKg.get(to.toLowerCase());
  if (!fromFactor || !toFactor) balanceConflict(`${reference} 的来源单位“${from}”与登记单位“${to}”无法换算，请核对单据。`);
  return quantity.mul(fromFactor).div(toFactor);
}

async function recalculateManualBalances(manualId, db = prisma) {
  if (typeof db.$transaction === "function") {
    return db.$transaction((tx) => recalculateManualBalances(manualId, tx));
  }
  await ensureManualExists(manualId, db);
  const where = { manualId, deletedAt: null };
  const [items, batches, movements] = await Promise.all([
    db.manualBalanceItem.findMany({ where, include: balanceInclude() }),
    db.importBatch.findMany({ where }),
    db.inventoryMovement.findMany({ where: { ...where, affectsManualBalance: true, status: { not: "作废" } } }),
  ]);
  const sources = new Map();
  function sourcesFor(key) {
    if (!sources.has(key)) sources.set(key, { batches: [], movements: [] });
    return sources.get(key);
  }
  for (const row of batches) sourcesFor(getItemKey("material", row.materialId)).batches.push(row);
  for (const row of movements) sourcesFor(getItemKey(row.itemKind, row.materialId, row.productItemId)).movements.push(row);

  const calculatedAt = new Date();
  const updates = items.map((item) => {
    const records = sourcesFor(getItemKey(item.itemKind, item.materialId, item.productItemId));
    const unit = item.registeredUnit;
    const read = (value) => balanceAmount(value, unit, unit, `余额项 ${item.id}`);
    const registered = read(item.registeredQuantity);
    let importedQuantity = item.itemKind === "material" ? new Prisma.Decimal(0) : read(item.importedQuantity);
    let inboundQuantity = item.itemKind === "material" ? new Prisma.Decimal(0) : read(item.inboundQuantity);
    for (const batch of records.batches) {
      importedQuantity = importedQuantity.plus(balanceAmount(batch.declaredQuantity, batch.unit, unit, batch.importBatchNo));
      inboundQuantity = inboundQuantity.plus(balanceAmount(batch.inboundQuantity, batch.unit, unit, batch.importBatchNo));
    }
    let currentStockQuantity = new Prisma.Decimal(0);
    for (const movement of records.movements) {
      if (!P1_DIRECTIONS.includes(movement.direction)) balanceConflict(`${movement.movementNo} 的库存方向待核对。`);
      const qty = balanceAmount(movement.quantity, movement.unit, unit, movement.movementNo);
      currentStockQuantity = movement.direction === "减少" ? currentStockQuantity.minus(qty) : currentStockQuantity.plus(qty);
    }
    const isExport = ["export_product", "出口"].includes(item.balanceDirection);
    const remainingQuantity = registered.minus(isExport ? read(item.declaredExportQuantity) : importedQuantity);
    return { id: item.id, data: {
      importedQuantity, inboundQuantity, currentStockQuantity, remainingQuantity,
      balanceStatus: calculateBalanceStatus(registered.toNumber(), remainingQuantity.toNumber(), item.balanceStatus),
      lastCalculatedAt: calculatedAt,
    } };
  });
  const result = [];
  for (const { id, data } of updates) {
    result.push(await db.manualBalanceItem.update({ where: { id }, data, include: balanceInclude() }));
  }
  return { manualId, total: result.length, items: result.map(serializeBalanceItem) };
}

// A source amendment can move between two manuals. Both ledgers and the amendment commit together.
async function saveBalanceSource(model, args, recalculate = true) {
  if (!recalculate) return prisma[model].update(args);
  return prisma.$transaction(async (tx) => {
    const previous = args.where
      ? await tx[model].findUniqueOrThrow({ where: args.where, select: { manualId: true } })
      : null;
    const saved = args.where ? await tx[model].update(args) : await tx[model].create(args);
    for (const manualId of new Set([saved.manualId, previous?.manualId].filter(Boolean))) {
      await recalculateManualBalances(manualId, tx);
    }
    return saved;
  });
}

module.exports = {
  P1_DIRECTIONS,
  P1_ITEM_KINDS,
  assertItemReference,
  balanceAmount,
  balanceInclude,
  decimalToNumber,
  ensureConsumptionExists,
  ensureCustomerExists,
  ensureManualExists,
  ensureMaterialExists,
  ensureProductItemExists,
  ensureProjectExists,
  ensureRouteTemplateExists,
  ensureCarrierExists,
  ensureStorageLocationExists,
  ensureSupplierExists,
  ensureWarehouseExists,
  ensureUserExists,
  buildWarehouseLocationData,
  getDateRangeFilter,
  importBatchInclude,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  parseNonNegativeNumber,
  parsePagination,
  parsePositiveNumber,
  recalculateManualBalances,
  saveBalanceSource,
  requiredDate,
  requiredString,
  requireLogin,
  serializeBalanceItem,
  serializeConsumption,
  serializeCustomer,
  serializeImportBatch,
  serializeInventoryMovement,
  serializeManual,
  serializeMaterial,
  serializeProductItem,
  serializeProject,
  serializeRouteTemplate,
  serializeCarrier,
  serializeStorageLocation,
  serializeSupplier,
  serializeWarehouse,
  serializeUser,
};
