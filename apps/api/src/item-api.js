const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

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

function getKeywordWhere(keyword, fields) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: fields.map((field) => ({ [field]: { contains: value } })),
  };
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
  if (body[field] === undefined || body[field] === null) return undefined;
  const value = String(body[field]).trim();
  return value || null;
}

function parseBooleanValue(value, label) {
  if (typeof value === "boolean") return value;
  if (["true", "1", "是"].includes(String(value))) return true;
  if (["false", "0", "否"].includes(String(value))) return false;
  const error = new Error(`${label}必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

function requiredBoolean(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") {
    const error = new Error(`请填写${label}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return parseBooleanValue(body[field], label);
}

function optionalBoolean(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return undefined;
  return parseBooleanValue(body[field], label);
}

function getBooleanParam(url, name) {
  const value = url.searchParams.get(name);
  if (value === null || value === "") return undefined;
  return parseBooleanValue(value, name);
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

function serializeMaterial(item) {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    materialType: item.materialType,
    materialSource: item.materialSource,
    specification: item.specification,
    hsCode: item.hsCode,
    unit: item.unit,
    includedInManual: item.includedInManual,
    status: item.status,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeProductItem(item) {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    itemType: item.itemType,
    particleType: item.particleType,
    specification: item.specification,
    hsCode: item.hsCode,
    unit: item.unit,
    includedInManual: item.includedInManual,
    isExportFinishedProduct: item.isExportFinishedProduct,
    status: item.status,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

async function ensureUniqueCode(model, code, currentId, label) {
  if (!code) return;
  const existing = await prisma[model].findUnique({ where: { code } });
  if (existing && existing.id !== currentId) {
    const error = new Error(`${label}编号已存在`);
    error.statusCode = 409;
    error.code = "DUPLICATE_CODE";
    throw error;
  }
}

function assertExportProductHsCode(isExportFinishedProduct, hsCode) {
  if (isExportFinishedProduct && !String(hsCode || "").trim()) {
    const error = new Error("出口成品请填写 HS 编码");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

async function listMaterials(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), [
    "code",
    "name",
    "materialType",
    "materialSource",
    "specification",
    "hsCode",
    "unit",
    "remark",
  ]);
  const includedInManual = getBooleanParam(url, "includedInManual");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("type") ? { materialType: url.searchParams.get("type") } : {}),
    ...(url.searchParams.get("source") ? { materialSource: url.searchParams.get("source") } : {}),
    ...(includedInManual === undefined ? {} : { includedInManual }),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.material.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.material.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeMaterial),
    page,
    pageSize,
    total,
  });
}

async function createMaterial(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const code = requiredString(body, "code", "料件编号");

  await ensureUniqueCode("material", code, null, "料件");

  const item = await prisma.material.create({
    data: {
      code,
      name: requiredString(body, "name", "料件名称"),
      materialType: requiredString(body, "materialType", "料件类型"),
      materialSource: requiredString(body, "materialSource", "料件来源"),
      specification: optionalString(body, "specification"),
      hsCode: requiredString(body, "hsCode", "HS 编码"),
      unit: requiredString(body, "unit", "计量单位"),
      includedInManual: requiredBoolean(body, "includedInManual", "是否纳入手册"),
      status: requiredString(body, "status", "状态"),
      remark: optionalString(body, "remark"),
    },
  });

  ok(res, serializeMaterial(item), "料件已创建");
}

async function getMaterial(req, res, id) {
  await requireLogin(req);
  const item = await prisma.material.findFirst({
    where: { id, deletedAt: null },
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "料件不存在");
  ok(res, serializeMaterial(item));
}

async function updateMaterial(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.material.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "料件不存在");

  const data = {};
  for (const field of ["code", "name", "materialType", "materialSource", "hsCode", "unit", "status"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["specification", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.includedInManual !== undefined) {
    data.includedInManual = optionalBoolean(body, "includedInManual", "是否纳入手册");
  }
  if (data.code) await ensureUniqueCode("material", data.code, id, "料件");

  const item = await prisma.material.update({
    where: { id },
    data,
  });

  ok(res, serializeMaterial(item), "料件已更新");
}

async function deleteMaterial(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.material.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "料件不存在");

  const item = await prisma.material.update({
    where: { id },
    data: {
      status: "停用",
      deletedAt: new Date(),
    },
  });

  ok(res, serializeMaterial(item), "料件已停用");
}

async function listProductItems(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), [
    "code",
    "name",
    "itemType",
    "particleType",
    "specification",
    "hsCode",
    "unit",
    "remark",
  ]);
  const includedInManual = getBooleanParam(url, "includedInManual");
  const isExportProduct =
    getBooleanParam(url, "isExportProduct") ?? getBooleanParam(url, "isExportFinishedProduct");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("type") ? { itemType: url.searchParams.get("type") } : {}),
    ...(url.searchParams.get("particleType") ? { particleType: url.searchParams.get("particleType") } : {}),
    ...(includedInManual === undefined ? {} : { includedInManual }),
    ...(isExportProduct === undefined ? {} : { isExportFinishedProduct: isExportProduct }),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.productItem.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.productItem.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeProductItem),
    page,
    pageSize,
    total,
  });
}

async function createProductItem(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const code = requiredString(body, "code", "物料编号");
  const isExportFinishedProduct = requiredBoolean(body, "isExportFinishedProduct", "是否出口成品");
  const hsCode = optionalString(body, "hsCode");

  assertExportProductHsCode(isExportFinishedProduct, hsCode);
  await ensureUniqueCode("productItem", code, null, "成品/中间品");

  const item = await prisma.productItem.create({
    data: {
      code,
      name: requiredString(body, "name", "物料名称"),
      itemType: requiredString(body, "itemType", "物料类型"),
      particleType: requiredString(body, "particleType", "大小颗粒类型"),
      specification: optionalString(body, "specification"),
      hsCode,
      unit: requiredString(body, "unit", "计量单位"),
      includedInManual: requiredBoolean(body, "includedInManual", "是否纳入手册"),
      isExportFinishedProduct,
      status: requiredString(body, "status", "状态"),
      remark: optionalString(body, "remark"),
    },
  });

  ok(res, serializeProductItem(item), "成品/中间品已创建");
}

async function getProductItem(req, res, id) {
  await requireLogin(req);
  const item = await prisma.productItem.findFirst({
    where: { id, deletedAt: null },
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "成品/中间品不存在");
  ok(res, serializeProductItem(item));
}

async function updateProductItem(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.productItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "成品/中间品不存在");

  const data = {};
  for (const field of ["code", "name", "itemType", "particleType", "unit", "status"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["specification", "hsCode", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.includedInManual !== undefined) {
    data.includedInManual = optionalBoolean(body, "includedInManual", "是否纳入手册");
  }
  if (body.isExportFinishedProduct !== undefined) {
    data.isExportFinishedProduct = optionalBoolean(body, "isExportFinishedProduct", "是否出口成品");
  }

  const nextHsCode = data.hsCode !== undefined ? data.hsCode : existing.hsCode;
  const nextIsExportFinishedProduct =
    data.isExportFinishedProduct !== undefined ? data.isExportFinishedProduct : existing.isExportFinishedProduct;
  assertExportProductHsCode(nextIsExportFinishedProduct, nextHsCode);

  if (data.code) await ensureUniqueCode("productItem", data.code, id, "成品/中间品");

  const item = await prisma.productItem.update({
    where: { id },
    data,
  });

  ok(res, serializeProductItem(item), "成品/中间品已更新");
}

async function deleteProductItem(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.productItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "成品/中间品不存在");

  const item = await prisma.productItem.update({
    where: { id },
    data: {
      status: "停用",
      deletedAt: new Date(),
    },
  });

  ok(res, serializeProductItem(item), "成品/中间品已停用");
}

async function handleItemApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/materials`) {
    if (req.method === "GET") return listMaterials(req, res, url);
    if (req.method === "POST") return createMaterial(req, res, readJson);
  }

  const materialMatch = path.match(new RegExp(`^${apiPrefix}/materials/([^/]+)$`));
  if (materialMatch) {
    if (req.method === "GET") return getMaterial(req, res, materialMatch[1]);
    if (req.method === "PATCH") return updateMaterial(req, res, materialMatch[1], readJson);
    if (req.method === "DELETE") return deleteMaterial(req, res, materialMatch[1]);
  }

  if (path === `${apiPrefix}/product-items`) {
    if (req.method === "GET") return listProductItems(req, res, url);
    if (req.method === "POST") return createProductItem(req, res, readJson);
  }

  const productItemMatch = path.match(new RegExp(`^${apiPrefix}/product-items/([^/]+)$`));
  if (productItemMatch) {
    if (req.method === "GET") return getProductItem(req, res, productItemMatch[1]);
    if (req.method === "PATCH") return updateProductItem(req, res, productItemMatch[1], readJson);
    if (req.method === "DELETE") return deleteProductItem(req, res, productItemMatch[1]);
  }

  return false;
}

module.exports = {
  handleItemApi,
};
