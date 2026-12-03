const { randomUUID } = require("node:crypto");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { PACKAGE_RULE_SEED_ITEMS } = require("./package-rule-data");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const RULE_CODE_PATTERN = /^[A-Z0-9-]{3,32}$/;
const OBJECT_TYPE_CODE_PATTERN = /^[A-Z0-9]{2,12}$/;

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

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function requiredString(body, field, label) {
  const value = cleanText(body[field]);
  if (!value) {
    const error = new Error(`请填写${label}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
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

function optionalBoolean(body, field, label, defaultValue) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return defaultValue;
  return parseBooleanValue(body[field], label);
}

function optionalInteger(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return undefined;
  const value = Number(body[field]);
  if (!Number.isInteger(value)) {
    const error = new Error(`${label}必须是整数`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function optionalNumber(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return null;
  const value = Number(body[field]);
  if (!Number.isFinite(value) || value < 0) {
    const error = new Error(`${label}必须是大于等于 0 的数字`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function normalizeRuleCode(value) {
  return cleanText(value).toUpperCase();
}

function normalizeObjectTypeCode(value) {
  return cleanText(value).toUpperCase();
}

function getActiveParam(url, defaultValue) {
  const value = url.searchParams.get("active") ?? url.searchParams.get("isActive");
  if (value === null || value === "") return defaultValue;
  if (value === "all") return undefined;
  return parseBooleanValue(value, "active");
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

function validatePackageRulePayload(body = {}) {
  const ruleCode = normalizeRuleCode(requiredString(body, "ruleCode", "规则编号"));
  if (!RULE_CODE_PATTERN.test(ruleCode)) {
    const error = new Error("规则编号只能使用 3-32 位大写字母、数字或横线");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const objectTypeCode = normalizeObjectTypeCode(requiredString(body, "objectTypeCode", "对象类型编码"));
  if (!OBJECT_TYPE_CODE_PATTERN.test(objectTypeCode)) {
    const error = new Error("对象类型编码只能使用 2-12 位大写字母或数字");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const materialId = nullableText(body.materialId);
  const productItemId = nullableText(body.productItemId);
  if (materialId && productItemId) {
    const error = new Error("包装规则不能同时关联料件和成品");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const itemNameSnapshot = cleanText(body.itemNameSnapshot);
  if (!materialId && !productItemId && !itemNameSnapshot) {
    const error = new Error("未关联料件或成品时，请填写物料名称快照");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const packageType = requiredString(body, "packageType", "包装类型");
  const packageUnit = requiredString(body, "packageUnit", "包装单位");

  return {
    ruleCode,
    objectTypeCode,
    objectTypeName: cleanText(body.objectTypeName),
    materialId,
    productItemId,
    itemNameSnapshot,
    packageType,
    packageUnit,
    defaultGrossWeight: optionalNumber(body, "defaultGrossWeight", "默认毛重"),
    defaultNetWeight: optionalNumber(body, "defaultNetWeight", "默认净重"),
    weightUnit: cleanText(body.weightUnit) || "kg",
    quantityPerPackage: optionalNumber(body, "quantityPerPackage", "每包装默认数量"),
    quantityUnit: cleanText(body.quantityUnit) || "kg",
    isDefault: optionalBoolean(body, "isDefault", "是否默认规则", true),
    isBondedRelated: optionalBoolean(body, "isBondedRelated", "是否保税相关", true),
    allowWeightOverride: optionalBoolean(body, "allowWeightOverride", "是否允许修改重量", true),
    isActive: optionalBoolean(body, "isActive", "是否启用", true),
    sortOrder: optionalInteger(body, "sortOrder", "排序") ?? 0,
    remark: nullableText(body.remark),
  };
}

function validatePackageRulePatchPayload(body = {}, existing) {
  return validatePackageRulePayload({
    ruleCode: existing.ruleCode,
    objectTypeCode: existing.objectTypeCode,
    objectTypeName: existing.objectTypeName,
    materialId: existing.materialId,
    productItemId: existing.productItemId,
    itemNameSnapshot: existing.itemNameSnapshot,
    packageType: existing.packageType,
    packageUnit: existing.packageUnit,
    defaultGrossWeight: existing.defaultGrossWeight,
    defaultNetWeight: existing.defaultNetWeight,
    weightUnit: existing.weightUnit,
    quantityPerPackage: existing.quantityPerPackage,
    quantityUnit: existing.quantityUnit,
    isDefault: Boolean(existing.isDefault),
    isBondedRelated: Boolean(existing.isBondedRelated),
    allowWeightOverride: Boolean(existing.allowWeightOverride),
    isActive: Boolean(existing.isActive),
    sortOrder: existing.sortOrder,
    remark: existing.remark,
    ...body,
  });
}

function buildPackageRuleSqlWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const objectTypeCode = normalizeObjectTypeCode(url.searchParams.get("objectTypeCode"));
  const packageType = cleanText(url.searchParams.get("packageType"));
  const materialId = cleanText(url.searchParams.get("materialId"));
  const productItemId = cleanText(url.searchParams.get("productItemId"));
  const isBondedRelatedParam = url.searchParams.get("isBondedRelated");
  const active = getActiveParam(url, undefined);
  const clauses = [];
  const params = [];

  if (keyword) {
    clauses.push('("ruleCode" LIKE ? OR "objectTypeCode" LIKE ? OR "objectTypeName" LIKE ? OR "itemNameSnapshot" LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (objectTypeCode) {
    clauses.push('"objectTypeCode" = ?');
    params.push(objectTypeCode);
  }
  if (packageType) {
    clauses.push('"packageType" = ?');
    params.push(packageType);
  }
  if (active !== undefined) {
    clauses.push('"isActive" = ?');
    params.push(active ? 1 : 0);
  }
  if (materialId) {
    clauses.push('"materialId" = ?');
    params.push(materialId);
  }
  if (productItemId) {
    clauses.push('"productItemId" = ?');
    params.push(productItemId);
  }
  if (isBondedRelatedParam !== null && isBondedRelatedParam !== "") {
    clauses.push('"isBondedRelated" = ?');
    params.push(parseBooleanValue(isBondedRelatedParam, "isBondedRelated") ? 1 : 0);
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

function numberOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function weightLabel(value, unit) {
  const numberValue = numberOrNull(value);
  return numberValue === null ? "待确认" : `${numberValue} ${unit || ""}`.trim();
}

function serializePackageRule(row) {
  const material =
    row.materialId && row.materialCode
      ? {
          id: row.materialId,
          code: row.materialCode,
          name: row.materialName,
        }
      : null;
  const productItem =
    row.productItemId && row.productItemCode
      ? {
          id: row.productItemId,
          code: row.productItemCode,
          name: row.productItemName,
        }
      : null;
  const itemSummary =
    material ? `${material.code} / ${material.name}` : productItem ? `${productItem.code} / ${productItem.name}` : row.itemNameSnapshot;

  return {
    id: row.id,
    ruleCode: row.ruleCode,
    qrObjectCodeId: row.qrObjectCodeId,
    objectTypeCode: row.objectTypeCode,
    objectTypeName: row.objectTypeName,
    materialId: row.materialId,
    productItemId: row.productItemId,
    itemNameSnapshot: row.itemNameSnapshot,
    itemSummary,
    material,
    productItem,
    packageType: row.packageType,
    packageUnit: row.packageUnit,
    defaultGrossWeight: numberOrNull(row.defaultGrossWeight),
    defaultNetWeight: numberOrNull(row.defaultNetWeight),
    defaultGrossWeightLabel: weightLabel(row.defaultGrossWeight, row.weightUnit),
    defaultNetWeightLabel: weightLabel(row.defaultNetWeight, row.weightUnit),
    weightUnit: row.weightUnit,
    quantityPerPackage: numberOrNull(row.quantityPerPackage),
    quantityUnit: row.quantityUnit,
    isDefault: Boolean(row.isDefault),
    isBondedRelated: Boolean(row.isBondedRelated),
    allowWeightOverride: Boolean(row.allowWeightOverride),
    isActive: Boolean(row.isActive),
    sortOrder: row.sortOrder,
    remark: row.remark,
    value: row.id,
    label: `${row.ruleCode} - ${row.itemNameSnapshot} / ${row.packageType}`,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const PACKAGE_RULE_SELECT = `
  SELECT
    package_rules.*,
    materials.code AS materialCode,
    materials.name AS materialName,
    product_items.code AS productItemCode,
    product_items.name AS productItemName
  FROM package_rules
  LEFT JOIN materials ON package_rules."materialId" = materials.id
  LEFT JOIN product_items ON package_rules."productItemId" = product_items.id
`;

async function findPackageRuleById(id) {
  const rows = await prisma.$queryRawUnsafe(
    `${PACKAGE_RULE_SELECT} WHERE package_rules.id = ? LIMIT 1`,
    id,
  );
  return rows[0] || null;
}

async function findQrObjectCodeByCode(code, requireActive = false) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT * FROM "qr_object_codes" WHERE "code" = ? ${requireActive ? 'AND "isActive" = 1' : ""} LIMIT 1`,
    code,
  );
  return rows[0] || null;
}

async function findMaterialById(id) {
  if (!id) return null;
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "id", "code", "name" FROM "materials" WHERE "id" = ? AND "deletedAt" IS NULL LIMIT 1',
    id,
  );
  return rows[0] || null;
}

async function findProductItemById(id) {
  if (!id) return null;
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "id", "code", "name" FROM "product_items" WHERE "id" = ? AND "deletedAt" IS NULL LIMIT 1',
    id,
  );
  return rows[0] || null;
}

async function ensureUniqueRuleCode(ruleCode, currentId) {
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "id" FROM "package_rules" WHERE "ruleCode" = ? LIMIT 1',
    ruleCode,
  );
  const existing = rows[0];
  if (existing && existing.id !== currentId) {
    const error = new Error("规则编号已存在");
    error.statusCode = 409;
    error.code = "DUPLICATE_PACKAGE_RULE";
    throw error;
  }
}

async function enrichPackageRuleData(data, currentId) {
  const qrObjectCode = await findQrObjectCodeByCode(data.objectTypeCode, true);
  if (!qrObjectCode) {
    const error = new Error("对象类型编码不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_QR_OBJECT_CODE";
    throw error;
  }

  const material = await findMaterialById(data.materialId);
  if (data.materialId && !material) {
    const error = new Error("关联料件不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_MATERIAL";
    throw error;
  }

  const productItem = await findProductItemById(data.productItemId);
  if (data.productItemId && !productItem) {
    const error = new Error("关联成品/中间品不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_PRODUCT_ITEM";
    throw error;
  }

  const itemNameSnapshot = data.itemNameSnapshot || material?.name || productItem?.name;
  if (!itemNameSnapshot) {
    const error = new Error("请填写物料名称快照");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const enriched = {
    ...data,
    qrObjectCodeId: qrObjectCode.id,
    objectTypeCode: qrObjectCode.code,
    objectTypeName: qrObjectCode.name,
    itemNameSnapshot,
  };

  await ensureUniqueRuleCode(enriched.ruleCode, currentId);
  await ensureSingleDefaultRule(enriched, currentId);
  return enriched;
}

async function ensureSingleDefaultRule(data, currentId) {
  if (!data.isDefault || !data.isActive) return;

  const clauses = ['"objectTypeCode" = ?', '"isDefault" = 1', '"isActive" = 1'];
  const params = [data.objectTypeCode];
  if (currentId) {
    clauses.push('"id" <> ?');
    params.push(currentId);
  }
  if (data.materialId) {
    clauses.push('"materialId" = ?');
    params.push(data.materialId);
  } else {
    clauses.push('"materialId" IS NULL');
  }
  if (data.productItemId) {
    clauses.push('"productItemId" = ?');
    params.push(data.productItemId);
  } else {
    clauses.push('"productItemId" IS NULL');
  }
  if (!data.materialId && !data.productItemId) {
    clauses.push('"itemNameSnapshot" = ?');
    params.push(data.itemNameSnapshot);
  }

  const rows = await prisma.$queryRawUnsafe(
    `SELECT "id" FROM "package_rules" WHERE ${clauses.join(" AND ")} LIMIT 1`,
    ...params,
  );
  if (rows.length) {
    const error = new Error("同一物料或成品只能保留一个启用默认包装规则");
    error.statusCode = 409;
    error.code = "DUPLICATE_DEFAULT_PACKAGE_RULE";
    throw error;
  }
}

async function listPackageRules(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildPackageRuleSqlWhere(url);

  const [items, totalRows] = await Promise.all([
    prisma.$queryRawUnsafe(
      `${PACKAGE_RULE_SELECT} ${where.sql} ORDER BY package_rules."sortOrder" ASC, package_rules."ruleCode" ASC LIMIT ? OFFSET ?`,
      ...where.params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS total FROM "package_rules" ${where.sql}`,
      ...where.params,
    ),
  ]);
  const total = Number(totalRows[0]?.total || 0);

  ok(res, {
    items: items.map(serializePackageRule),
    page,
    pageSize,
    total,
  });
}

async function listPackageRuleOptions(req, res, url) {
  await requireLogin(req);
  const where = buildPackageRuleSqlWhere(url);
  const activeClause = where.sql ? `${where.sql} AND "isActive" = 1` : 'WHERE "isActive" = 1';
  const items = await prisma.$queryRawUnsafe(
    `${PACKAGE_RULE_SELECT} ${activeClause} ORDER BY package_rules."sortOrder" ASC, package_rules."ruleCode" ASC`,
    ...where.params,
  );

  ok(res, {
    items: items.map(serializePackageRule),
    total: items.length,
  });
}

async function createPackageRule(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const data = await enrichPackageRuleData(validatePackageRulePayload(body));
  const id = randomUUID();
  const now = new Date().toISOString();

  await prisma.$executeRawUnsafe(
    `INSERT INTO "package_rules" (
      "id", "ruleCode", "qrObjectCodeId", "objectTypeCode", "objectTypeName", "materialId", "productItemId",
      "itemNameSnapshot", "packageType", "packageUnit", "defaultGrossWeight", "defaultNetWeight", "weightUnit",
      "quantityPerPackage", "quantityUnit", "isDefault", "isBondedRelated", "allowWeightOverride", "isActive",
      "sortOrder", "remark", "createdAt", "updatedAt"
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    data.ruleCode,
    data.qrObjectCodeId,
    data.objectTypeCode,
    data.objectTypeName,
    data.materialId,
    data.productItemId,
    data.itemNameSnapshot,
    data.packageType,
    data.packageUnit,
    data.defaultGrossWeight,
    data.defaultNetWeight,
    data.weightUnit,
    data.quantityPerPackage,
    data.quantityUnit,
    data.isDefault ? 1 : 0,
    data.isBondedRelated ? 1 : 0,
    data.allowWeightOverride ? 1 : 0,
    data.isActive ? 1 : 0,
    data.sortOrder,
    data.remark,
    now,
    now,
  );

  const item = await findPackageRuleById(id);
  ok(res, serializePackageRule(item), "物料包装规则已创建");
}

async function getPackageRule(req, res, id) {
  await requireLogin(req);
  const item = await findPackageRuleById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "物料包装规则不存在");
  ok(res, serializePackageRule(item));
}

async function updatePackageRule(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await findPackageRuleById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "物料包装规则不存在");

  const data = await enrichPackageRuleData(validatePackageRulePatchPayload(body, existing), id);
  await prisma.$executeRawUnsafe(
    `UPDATE "package_rules" SET
      "ruleCode" = ?, "qrObjectCodeId" = ?, "objectTypeCode" = ?, "objectTypeName" = ?, "materialId" = ?,
      "productItemId" = ?, "itemNameSnapshot" = ?, "packageType" = ?, "packageUnit" = ?, "defaultGrossWeight" = ?,
      "defaultNetWeight" = ?, "weightUnit" = ?, "quantityPerPackage" = ?, "quantityUnit" = ?, "isDefault" = ?,
      "isBondedRelated" = ?, "allowWeightOverride" = ?, "isActive" = ?, "sortOrder" = ?, "remark" = ?,
      "updatedAt" = ? WHERE "id" = ?`,
    data.ruleCode,
    data.qrObjectCodeId,
    data.objectTypeCode,
    data.objectTypeName,
    data.materialId,
    data.productItemId,
    data.itemNameSnapshot,
    data.packageType,
    data.packageUnit,
    data.defaultGrossWeight,
    data.defaultNetWeight,
    data.weightUnit,
    data.quantityPerPackage,
    data.quantityUnit,
    data.isDefault ? 1 : 0,
    data.isBondedRelated ? 1 : 0,
    data.allowWeightOverride ? 1 : 0,
    data.isActive ? 1 : 0,
    data.sortOrder,
    data.remark,
    new Date().toISOString(),
    id,
  );

  const item = await findPackageRuleById(id);
  ok(res, serializePackageRule(item), "物料包装规则已更新");
}

async function disablePackageRule(req, res, id) {
  await requireLogin(req);
  const existing = await findPackageRuleById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "物料包装规则不存在");

  await prisma.$executeRawUnsafe(
    'UPDATE "package_rules" SET "isActive" = 0, "updatedAt" = ? WHERE "id" = ?',
    new Date().toISOString(),
    id,
  );
  const item = await findPackageRuleById(id);
  ok(res, serializePackageRule(item), "物料包装规则已停用");
}

async function handlePackageRuleApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/package-rules`) {
    if (req.method === "GET") return listPackageRules(req, res, url);
    if (req.method === "POST") return createPackageRule(req, res, readJson);
  }

  if (path === `${apiPrefix}/package-rules/options` && req.method === "GET") {
    return listPackageRuleOptions(req, res, url);
  }

  const packageRuleMatch = path.match(new RegExp(`^${apiPrefix}/package-rules/([^/]+)$`));
  if (packageRuleMatch) {
    if (req.method === "GET") return getPackageRule(req, res, packageRuleMatch[1]);
    if (req.method === "PATCH") return updatePackageRule(req, res, packageRuleMatch[1], readJson);
    if (req.method === "DELETE") return disablePackageRule(req, res, packageRuleMatch[1]);
  }

  return false;
}

module.exports = {
  PACKAGE_RULE_SEED_ITEMS,
  buildPackageRuleSqlWhere,
  handlePackageRuleApi,
  serializePackageRule,
  validatePackageRulePayload,
};
