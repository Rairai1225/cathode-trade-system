const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { getAuthenticatedUser, ensureRole, USER_ROLES } = require("./auth");
const { requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const STATUS_ENABLED = "启用";
const STATUS_DISABLED = "停用";

const MASTER_DATA_RESOURCE_CONFIGS = {
  suppliers: {
    model: "supplier",
    label: "供应商档案",
    targetType: "supplier",
    codeField: "supplierCode",
    nameField: "supplierName",
    pagePermission: "page.suppliers",
    actionPrefix: "action.suppliers",
    keywordFields: ["supplierCode", "supplierName", "supplierShortName", "countryOrRegion", "mainMaterials", "contactPerson"],
    filters: {
      supplierType: "supplierType",
      countryOrRegion: "countryOrRegion",
      status: "status",
      bondedFlag: "isBondedMaterialSupplier",
      isBondedMaterialSupplier: "isBondedMaterialSupplier",
    },
  },
  carriers: {
    model: "carrier",
    label: "承运商档案",
    targetType: "carrier",
    codeField: "carrierCode",
    nameField: "carrierName",
    pagePermission: "page.carriers",
    actionPrefix: "action.carriers",
    keywordFields: ["carrierCode", "carrierName", "carrierType", "transportMode", "serviceScope", "contactPerson"],
    filters: {
      carrierType: "carrierType",
      transportMode: "transportMode",
      status: "status",
    },
  },
  warehouses: {
    model: "warehouse",
    label: "仓库档案",
    targetType: "warehouse",
    codeField: "warehouseCode",
    nameField: "warehouseName",
    pagePermission: "page.warehouses",
    actionPrefix: "action.warehouses",
    keywordFields: ["warehouseCode", "warehouseName", "warehouseType", "ownerCompany", "managerName"],
    filters: {
      warehouseType: "warehouseType",
      bondedFlag: "bondedFlag",
      ownerCompany: "ownerCompany",
      status: "status",
    },
    include: {
      locations: {
        where: { deletedAt: null },
        orderBy: { locationCode: "asc" },
        take: 20,
      },
    },
  },
  "storage-locations": {
    model: "storageLocation",
    label: "货位档案",
    targetType: "storageLocation",
    codeField: "locationCode",
    nameField: "locationName",
    pagePermission: "page.storage-locations",
    actionPrefix: "action.storageLocations",
    keywordFields: ["locationCode", "locationName", "locationType", "remark"],
    filters: {
      warehouseId: "warehouseId",
      locationType: "locationType",
      bondedFlag: "bondedFlag",
      status: "status",
    },
    include: {
      warehouse: true,
    },
  },
  "batch-codes": {
    model: "batchCode",
    label: "批次号档案",
    targetType: "batchCode",
    codeField: "batchCode",
    nameField: "batchName",
    pagePermission: "page.batch-codes",
    actionPrefix: "action.batchCodes",
    keywordFields: ["batchCode", "batchName", "sourceType", "qualityStatus", "bondedStatus", "remark"],
    filters: {
      manualId: "manualId",
      materialId: "materialId",
      productItemId: "productItemId",
      supplierId: "supplierId",
      sourceType: "sourceType",
      qualityStatus: "qualityStatus",
      bondedStatus: "bondedStatus",
      status: "status",
    },
    include: {
      manual: true,
      material: true,
      productItem: true,
      supplier: true,
    },
  },
};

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

function getResourceConfig(resourceKey) {
  const config = MASTER_DATA_RESOURCE_CONFIGS[resourceKey];
  if (!config) {
    const error = new Error("基础档案资源不存在");
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  return config;
}

function getMasterDataPermission(resourceKey, action = "view") {
  const config = getResourceConfig(resourceKey);
  if (action === "view") return config.pagePermission;
  return `${config.actionPrefix}.${action}`;
}

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function parseBooleanValue(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return false;
  if (typeof value === "boolean") return value;
  if (["true", "1", "是", "yes", "Y"].includes(String(value))) return true;
  if (["false", "0", "否", "no", "N"].includes(String(value))) return false;
  const error = new Error(`${label}必须是是/否或 true/false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

function optionalDateValue(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    const error = new Error(`${label}不是有效日期`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return date;
}

function requireText(data, field, label, mode) {
  if (mode === "update" && data[field] === undefined) return undefined;
  const value = cleanText(data[field]);
  if (!value) {
    const error = new Error(`请填写${label}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function requireSelection(data, field, label, mode) {
  if (mode === "update" && data[field] === undefined) return undefined;
  const value = cleanText(data[field]);
  if (!value) {
    const error = new Error(`请选择${label}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function optionalField(data, field) {
  if (data[field] === undefined) return undefined;
  return nullableText(data[field]);
}

function validateMasterDataPayload(resourceKey, body = {}, options = {}) {
  const mode = options.mode || "create";
  const data = {};

  if (resourceKey === "suppliers") {
    data.supplierCode = requireText(body, "supplierCode", "供应商编码", mode);
    data.supplierName = requireText(body, "supplierName", "供应商名称", mode);
    for (const field of [
      "supplierShortName",
      "supplierType",
      "countryOrRegion",
      "unifiedSocialCreditCode",
      "contactPerson",
      "contactPhone",
      "contactEmail",
      "address",
      "mainMaterials",
      "status",
      "remark",
    ]) {
      const value = optionalField(body, field);
      if (value !== undefined) data[field] = value;
    }
    if (body.isBondedMaterialSupplier !== undefined) {
      data.isBondedMaterialSupplier = parseBooleanValue(body.isBondedMaterialSupplier, "是否保税料供应商");
    }
  }

  if (resourceKey === "carriers") {
    data.carrierCode = requireText(body, "carrierCode", "承运商编码", mode);
    data.carrierName = requireText(body, "carrierName", "承运商名称", mode);
    for (const field of ["carrierType", "contactPerson", "contactPhone", "contactEmail", "transportMode", "serviceScope", "status", "remark"]) {
      const value = optionalField(body, field);
      if (value !== undefined) data[field] = value;
    }
  }

  if (resourceKey === "warehouses") {
    data.warehouseCode = requireText(body, "warehouseCode", "仓库编码", mode);
    data.warehouseName = requireText(body, "warehouseName", "仓库名称", mode);
    for (const field of ["warehouseType", "ownerCompany", "locationAddress", "managerName", "managerPhone", "status", "remark"]) {
      const value = optionalField(body, field);
      if (value !== undefined) data[field] = value;
    }
    if (body.bondedFlag !== undefined) data.bondedFlag = parseBooleanValue(body.bondedFlag, "是否保税相关");
  }

  if (resourceKey === "storage-locations") {
    data.warehouseId = requireSelection(body, "warehouseId", "所属仓库", mode);
    data.locationCode = requireText(body, "locationCode", "货位编码", mode);
    data.locationName = requireText(body, "locationName", "货位名称", mode);
    for (const field of ["locationType", "status", "remark"]) {
      const value = optionalField(body, field);
      if (value !== undefined) data[field] = value;
    }
    if (body.bondedFlag !== undefined) data.bondedFlag = parseBooleanValue(body.bondedFlag, "是否保税相关");
  }

  if (resourceKey === "batch-codes") {
    data.batchCode = requireText(body, "batchCode", "批次号", mode);
    for (const field of [
      "batchName",
      "manualId",
      "materialId",
      "productItemId",
      "supplierId",
      "sourceType",
      "qualityStatus",
      "bondedStatus",
      "status",
      "remark",
    ]) {
      const value = optionalField(body, field);
      if (value !== undefined) data[field] = value;
    }
    const productionDate = optionalDateValue(body.productionDate, "生产日期");
    const receivedDate = optionalDateValue(body.receivedDate, "到货日期");
    if (productionDate !== undefined) data.productionDate = productionDate;
    if (receivedDate !== undefined) data.receivedDate = receivedDate;
  }

  Object.keys(data).forEach((field) => {
    if (data[field] === undefined) delete data[field];
  });
  if (mode === "create") data.status = data.status || STATUS_ENABLED;
  return data;
}

function parseFilterValue(field, value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (field === "bondedFlag" || field === "isBondedMaterialSupplier") return parseBooleanValue(value, field);
  return cleanText(value);
}

function buildMasterDataListWhere(resourceKey, url) {
  const config = getResourceConfig(resourceKey);
  const where = { deletedAt: null };
  const keyword = cleanText(url.searchParams.get("keyword"));

  if (keyword) {
    where.OR = config.keywordFields.map((field) => ({ [field]: { contains: keyword } }));
  }

  for (const [param, field] of Object.entries(config.filters || {})) {
    const parsed = parseFilterValue(field, url.searchParams.get(param));
    if (parsed !== undefined) where[field] = parsed;
  }

  return where;
}

function reportDuplicateCode(error, label) {
  if (error.code === "P2002") {
    throw Object.assign(new Error(label + "编码已存在"), { statusCode: 409, code: "DUPLICATE_CODE" });
  }
  throw error;
}

async function ensureWarehouseActive(warehouseId) {
  if (!warehouseId) return null;
  const warehouse = await prisma.warehouse.findFirst({ where: { id: warehouseId, deletedAt: null, status: { not: STATUS_DISABLED } } });
  if (!warehouse) {
    const error = new Error("所属仓库不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_WAREHOUSE";
    throw error;
  }
  return warehouse;
}

async function ensureOptionalReference(model, id, label) {
  if (!id) return null;
  const item = await prisma[model].findFirst({ where: { id, deletedAt: null } });
  if (!item) {
    const error = new Error(`${label}不存在或已停用`);
    error.statusCode = 400;
    error.code = "INVALID_REFERENCE";
    throw error;
  }
  return item;
}

async function validateReferences(resourceKey, data) {
  if (resourceKey === "storage-locations" && data.warehouseId !== undefined) {
    await ensureWarehouseActive(data.warehouseId);
  }
  if (resourceKey === "batch-codes") {
    await ensureOptionalReference("processingManual", data.manualId, "关联手册");
    await ensureOptionalReference("material", data.materialId, "关联料件");
    await ensureOptionalReference("productItem", data.productItemId, "关联成品/中间品");
    await ensureOptionalReference("supplier", data.supplierId, "关联供应商");
  }
}

function serializeRelatedSummary(item) {
  if (!item) return null;
  if (item.manualNo) return { id: item.id, manualNo: item.manualNo, status: item.status };
  if (item.code) return { id: item.id, code: item.code, name: item.name, status: item.status };
  if (item.supplierCode) return { id: item.id, supplierCode: item.supplierCode, supplierName: item.supplierName, status: item.status };
  if (item.warehouseCode) return { id: item.id, warehouseCode: item.warehouseCode, warehouseName: item.warehouseName, status: item.status };
  return { id: item.id };
}

function serializeMasterDataItem(resourceKey, item) {
  if (!item) return null;
  const base = { ...item };
  if (resourceKey === "warehouses") {
    base.locations = (item.locations || []).map((location) => ({
      id: location.id,
      warehouseId: location.warehouseId,
      locationCode: location.locationCode,
      locationName: location.locationName,
      locationType: location.locationType,
      bondedFlag: location.bondedFlag,
      status: location.status,
    }));
  }
  if (resourceKey === "storage-locations") {
    base.warehouse = serializeRelatedSummary(item.warehouse);
  }
  if (resourceKey === "batch-codes") {
    base.manual = serializeRelatedSummary(item.manual);
    base.material = serializeRelatedSummary(item.material);
    base.productItem = serializeRelatedSummary(item.productItem);
    base.supplier = serializeRelatedSummary(item.supplier);
  }
  return base;
}

async function listItems(req, res, resourceKey, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getMasterDataPermission(resourceKey, "view"));
  const config = getResourceConfig(resourceKey);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildMasterDataListWhere(resourceKey, url);
  const [items, total] = await Promise.all([
    prisma[config.model].findMany({
      where,
      include: config.include,
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma[config.model].count({ where }),
  ]);
  ok(res, {
    items: items.map((item) => serializeMasterDataItem(resourceKey, item)),
    page,
    pageSize,
    total,
  });
}

async function getItem(req, res, resourceKey, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getMasterDataPermission(resourceKey, "view"));
  const config = getResourceConfig(resourceKey);
  const item = await prisma[config.model].findFirst({
    where: { id, deletedAt: null },
    include: config.include,
  });
  if (!item) return fail(res, 404, "NOT_FOUND", `${config.label}不存在`);
  ok(res, serializeMasterDataItem(resourceKey, item));
}

async function createItem(req, res, resourceKey, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getMasterDataPermission(resourceKey, "create"));
  const config = getResourceConfig(resourceKey);
  const body = await readJson(req);
  const data = validateMasterDataPayload(resourceKey, body, { mode: "create" });
  await validateReferences(resourceKey, data);
  data.createdBy = user.email;
  data.updatedBy = user.email;

  const item = await prisma[config.model].create({
    data,
    include: config.include,
  }).catch((error) => reportDuplicateCode(error, config.label));
  await safeRecordOperationLog({
    req,
    user,
    module: "master-data",
    operationType: "新增",
    actionCode: getMasterDataPermission(resourceKey, "create"),
    actionName: `新增${config.label}`,
    targetType: config.targetType,
    targetId: item.id,
    targetCode: item[config.codeField],
    result: "成功",
  });
  ok(res, serializeMasterDataItem(resourceKey, item), `${config.label}已创建`);
}

async function updateItem(req, res, resourceKey, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getMasterDataPermission(resourceKey, "edit"));
  const config = getResourceConfig(resourceKey);
  const existing = await prisma[config.model].findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", `${config.label}不存在`);
  const body = await readJson(req);
  const data = validateMasterDataPayload(resourceKey, body, { mode: "update" });
  await validateReferences(resourceKey, data);
  data.updatedBy = user.email;

  const item = await prisma[config.model].update({
    where: { id },
    data,
    include: config.include,
  }).catch((error) => reportDuplicateCode(error, config.label));
  await safeRecordOperationLog({
    req,
    user,
    module: "master-data",
    operationType: "编辑",
    actionCode: getMasterDataPermission(resourceKey, "edit"),
    actionName: `编辑${config.label}`,
    targetType: config.targetType,
    targetId: item.id,
    targetCode: item[config.codeField],
    result: "成功",
  });
  ok(res, serializeMasterDataItem(resourceKey, item), `${config.label}已更新`);
}

async function disableItem(req, res, resourceKey, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getMasterDataPermission(resourceKey, "disable"));
  const config = getResourceConfig(resourceKey);
  const existing = await prisma[config.model].findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", `${config.label}不存在`);

  const item = await prisma[config.model].update({
    where: { id },
    data: {
      status: STATUS_DISABLED,
      deletedAt: new Date(),
      updatedBy: user.email,
    },
    include: config.include,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "master-data",
    operationType: "停用",
    actionCode: getMasterDataPermission(resourceKey, "disable"),
    actionName: `停用${config.label}`,
    targetType: config.targetType,
    targetId: item.id,
    targetCode: item[config.codeField],
    result: "成功",
  });
  ok(res, serializeMasterDataItem(resourceKey, item), `${config.label}已停用`);
}

async function handleMasterDataApi(req, res, path, url, readJson, apiPrefix) {
  for (const resourceKey of Object.keys(MASTER_DATA_RESOURCE_CONFIGS)) {
    const base = `${apiPrefix}/${resourceKey}`;
    if (path === base) {
      if (req.method === "GET") return listItems(req, res, resourceKey, url);
      if (req.method === "POST") return createItem(req, res, resourceKey, readJson);
    }

    const match = path.match(new RegExp(`^${base}/([^/]+)$`));
    if (match) {
      if (req.method === "GET") return getItem(req, res, resourceKey, match[1]);
      if (req.method === "PATCH") return updateItem(req, res, resourceKey, match[1], readJson);
      if (req.method === "DELETE") return disableItem(req, res, resourceKey, match[1]);
    }
  }

  return false;
}

module.exports = {
  MASTER_DATA_RESOURCE_CONFIGS,
  buildMasterDataListWhere,
  getMasterDataPermission,
  handleMasterDataApi,
  serializeMasterDataItem,
  validateMasterDataPayload,
};
