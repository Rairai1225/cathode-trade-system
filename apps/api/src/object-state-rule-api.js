const { randomUUID } = require("node:crypto");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { OBJECT_STATE_RULE_SEED_ITEMS } = require("./object-state-rule-data");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const RULE_CODE_PATTERN = /^[A-Z0-9-]{3,40}$/;
const OBJECT_TYPE_CODE_PATTERN = /^[A-Z0-9]{2,12}$/;
const ACTION_CODE_PATTERN = /^[a-z][a-z0-9_]{1,31}$/;

const OBJECT_STATE_RULE_SELECT = `
  SELECT
    "id", "ruleCode", "qrObjectCodeId", "objectTypeCode", "objectTypeName", "objectCategory",
    "actionCode", "actionName", "fromStatus", "toStatus", "isInventoryImpact", "isPdaEnabled",
    "isReadOnly", "requiresConfirmation", "requiresRemark", "isActive", "sortOrder",
    "description", "riskNote", "createdAt", "updatedAt"
  FROM "object_state_rules"
`;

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

function normalizeRuleCode(value) {
  return cleanText(value).toUpperCase();
}

function normalizeObjectTypeCode(value) {
  return cleanText(value).toUpperCase();
}

function normalizeActionCode(value) {
  return cleanText(value).toLowerCase();
}

function validateObjectStateRulePayload(body = {}) {
  const ruleCode = normalizeRuleCode(requiredString(body, "ruleCode", "规则编号"));
  if (!RULE_CODE_PATTERN.test(ruleCode)) {
    const error = new Error("规则编号只能使用 3-40 位大写字母、数字或横线");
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

  const actionCode = normalizeActionCode(requiredString(body, "actionCode", "动作编码"));
  if (!ACTION_CODE_PATTERN.test(actionCode)) {
    const error = new Error("动作编码只能使用小写英文、数字或下划线，且必须以小写英文开头");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  return {
    ruleCode,
    objectTypeCode,
    objectTypeName: cleanText(body.objectTypeName),
    objectCategory: cleanText(body.objectCategory),
    actionCode,
    actionName: requiredString(body, "actionName", "动作名称"),
    fromStatus: requiredString(body, "fromStatus", "前置状态"),
    toStatus: requiredString(body, "toStatus", "目标状态"),
    isInventoryImpact: optionalBoolean(body, "isInventoryImpact", "是否影响库存", false),
    isPdaEnabled: optionalBoolean(body, "isPdaEnabled", "是否 PDA 可用", true),
    isReadOnly: optionalBoolean(body, "isReadOnly", "是否只读", false),
    requiresConfirmation: optionalBoolean(body, "requiresConfirmation", "是否需要二次确认", true),
    requiresRemark: optionalBoolean(body, "requiresRemark", "是否需要备注", false),
    isActive: optionalBoolean(body, "isActive", "是否启用", true),
    sortOrder: optionalInteger(body, "sortOrder", "排序") ?? 0,
    description: requiredString(body, "description", "大白话说明"),
    riskNote: nullableText(body.riskNote),
  };
}

function validateObjectStateRulePatchPayload(body = {}, existing) {
  return validateObjectStateRulePayload({
    ruleCode: existing.ruleCode,
    objectTypeCode: existing.objectTypeCode,
    objectTypeName: existing.objectTypeName,
    objectCategory: existing.objectCategory,
    actionCode: existing.actionCode,
    actionName: existing.actionName,
    fromStatus: existing.fromStatus,
    toStatus: existing.toStatus,
    isInventoryImpact: Boolean(existing.isInventoryImpact),
    isPdaEnabled: Boolean(existing.isPdaEnabled),
    isReadOnly: Boolean(existing.isReadOnly),
    requiresConfirmation: Boolean(existing.requiresConfirmation),
    requiresRemark: Boolean(existing.requiresRemark),
    isActive: Boolean(existing.isActive),
    sortOrder: existing.sortOrder,
    description: existing.description,
    riskNote: existing.riskNote,
    ...body,
  });
}

function buildObjectStateRuleSqlWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const objectTypeCode = normalizeObjectTypeCode(url.searchParams.get("objectTypeCode"));
  const objectCategory = cleanText(url.searchParams.get("objectCategory"));
  const actionCode = normalizeActionCode(url.searchParams.get("actionCode"));
  const fromStatus = cleanText(url.searchParams.get("fromStatus"));
  const toStatus = cleanText(url.searchParams.get("toStatus"));
  const inventoryImpactParam = url.searchParams.get("isInventoryImpact");
  const pdaEnabledParam = url.searchParams.get("isPdaEnabled");
  const readOnlyParam = url.searchParams.get("isReadOnly");
  const active = getActiveParam(url, undefined);
  const clauses = [];
  const params = [];

  if (keyword) {
    clauses.push(
      '("ruleCode" LIKE ? OR "objectTypeCode" LIKE ? OR "objectTypeName" LIKE ? OR "objectCategory" LIKE ? OR "actionCode" LIKE ? OR "actionName" LIKE ? OR "description" LIKE ?)',
    );
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (objectTypeCode) {
    clauses.push('"objectTypeCode" = ?');
    params.push(objectTypeCode);
  }
  if (objectCategory) {
    clauses.push('"objectCategory" = ?');
    params.push(objectCategory);
  }
  if (actionCode) {
    clauses.push('"actionCode" = ?');
    params.push(actionCode);
  }
  if (fromStatus) {
    clauses.push('"fromStatus" = ?');
    params.push(fromStatus);
  }
  if (toStatus) {
    clauses.push('"toStatus" = ?');
    params.push(toStatus);
  }
  if (inventoryImpactParam !== null && inventoryImpactParam !== "") {
    clauses.push('"isInventoryImpact" = ?');
    params.push(parseBooleanValue(inventoryImpactParam, "isInventoryImpact") ? 1 : 0);
  }
  if (pdaEnabledParam !== null && pdaEnabledParam !== "") {
    clauses.push('"isPdaEnabled" = ?');
    params.push(parseBooleanValue(pdaEnabledParam, "isPdaEnabled") ? 1 : 0);
  }
  if (readOnlyParam !== null && readOnlyParam !== "") {
    clauses.push('"isReadOnly" = ?');
    params.push(parseBooleanValue(readOnlyParam, "isReadOnly") ? 1 : 0);
  }
  if (active !== undefined) {
    clauses.push('"isActive" = ?');
    params.push(active ? 1 : 0);
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

function serializeObjectStateRule(row) {
  if (!row) return null;
  const item = {
    id: row.id,
    value: row.id,
    ruleCode: row.ruleCode,
    qrObjectCodeId: row.qrObjectCodeId,
    objectTypeCode: row.objectTypeCode,
    objectTypeName: row.objectTypeName,
    objectCategory: row.objectCategory,
    actionCode: row.actionCode,
    actionName: row.actionName,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    transitionLabel: `${row.fromStatus} → ${row.toStatus}`,
    isInventoryImpact: Boolean(row.isInventoryImpact),
    isPdaEnabled: Boolean(row.isPdaEnabled),
    isReadOnly: Boolean(row.isReadOnly),
    requiresConfirmation: Boolean(row.requiresConfirmation),
    requiresRemark: Boolean(row.requiresRemark),
    isActive: Boolean(row.isActive),
    sortOrder: Number(row.sortOrder || 0),
    description: row.description,
    riskNote: row.riskNote,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  item.label = `${item.ruleCode} - ${item.objectTypeName} / ${item.actionName} / ${item.transitionLabel}`;
  return item;
}

async function findQrObjectCodeByCode(code) {
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "id", "code", "name", "category" FROM "qr_object_codes" WHERE "code" = ? LIMIT 1',
    code,
  );
  return rows[0] || null;
}

async function findObjectStateRuleById(id) {
  const rows = await prisma.$queryRawUnsafe(`${OBJECT_STATE_RULE_SELECT} WHERE "id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function ensureUniqueRuleCode(ruleCode, currentId) {
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "id" FROM "object_state_rules" WHERE "ruleCode" = ? LIMIT 1',
    ruleCode,
  );
  if (rows.length && rows[0].id !== currentId) {
    const error = new Error("规则编号已存在");
    error.statusCode = 409;
    error.code = "DUPLICATE_RULE_CODE";
    throw error;
  }
}

async function enrichObjectStateRuleData(data, currentId) {
  const qrObjectCode = await findQrObjectCodeByCode(data.objectTypeCode);
  if (!qrObjectCode) {
    const error = new Error("对象类型编码不存在");
    error.statusCode = 400;
    error.code = "QR_OBJECT_CODE_NOT_FOUND";
    throw error;
  }
  await ensureUniqueRuleCode(data.ruleCode, currentId);
  return {
    ...data,
    qrObjectCodeId: qrObjectCode.id,
    objectTypeCode: qrObjectCode.code,
    objectTypeName: qrObjectCode.name,
    objectCategory: qrObjectCode.category,
  };
}

async function listObjectStateRules(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildObjectStateRuleSqlWhere(url);

  const items = await prisma.$queryRawUnsafe(
    `${OBJECT_STATE_RULE_SELECT} ${where.sql} ORDER BY "sortOrder" ASC, "ruleCode" ASC LIMIT ? OFFSET ?`,
    ...where.params,
    take,
    skip,
  );
  const totalRows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS count FROM "object_state_rules" ${where.sql}`,
    ...where.params,
  );
  const total = Number(totalRows[0]?.count || 0);

  ok(res, {
    items: items.map(serializeObjectStateRule),
    page,
    pageSize,
    total,
  });
}

async function listObjectStateRuleOptions(req, res, url) {
  await requireLogin(req);
  const where = buildObjectStateRuleSqlWhere(new URL(`${url.origin}${url.pathname}${url.search}`));
  const activeClause = where.sql ? `${where.sql} AND "isActive" = 1` : 'WHERE "isActive" = 1';
  const items = await prisma.$queryRawUnsafe(
    `${OBJECT_STATE_RULE_SELECT} ${activeClause} ORDER BY "sortOrder" ASC, "ruleCode" ASC`,
    ...where.params,
  );
  ok(res, items.map(serializeObjectStateRule));
}

async function createObjectStateRule(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const data = await enrichObjectStateRuleData(validateObjectStateRulePayload(body));
  const id = randomUUID();
  const now = new Date().toISOString();

  await prisma.$executeRawUnsafe(
    `INSERT INTO "object_state_rules" (
      "id", "ruleCode", "qrObjectCodeId", "objectTypeCode", "objectTypeName", "objectCategory",
      "actionCode", "actionName", "fromStatus", "toStatus", "isInventoryImpact", "isPdaEnabled",
      "isReadOnly", "requiresConfirmation", "requiresRemark", "isActive", "sortOrder",
      "description", "riskNote", "createdAt", "updatedAt"
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    data.ruleCode,
    data.qrObjectCodeId,
    data.objectTypeCode,
    data.objectTypeName,
    data.objectCategory,
    data.actionCode,
    data.actionName,
    data.fromStatus,
    data.toStatus,
    data.isInventoryImpact ? 1 : 0,
    data.isPdaEnabled ? 1 : 0,
    data.isReadOnly ? 1 : 0,
    data.requiresConfirmation ? 1 : 0,
    data.requiresRemark ? 1 : 0,
    data.isActive ? 1 : 0,
    data.sortOrder,
    data.description,
    data.riskNote,
    now,
    now,
  );

  const item = await findObjectStateRuleById(id);
  ok(res, serializeObjectStateRule(item), "状态流转规则已创建");
}

async function getObjectStateRule(req, res, id) {
  await requireLogin(req);
  const item = await findObjectStateRuleById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "状态流转规则不存在");
  ok(res, serializeObjectStateRule(item));
}

async function updateObjectStateRule(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await findObjectStateRuleById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "状态流转规则不存在");

  const data = await enrichObjectStateRuleData(validateObjectStateRulePatchPayload(body, existing), id);
  await prisma.$executeRawUnsafe(
    `UPDATE "object_state_rules" SET
      "ruleCode" = ?, "qrObjectCodeId" = ?, "objectTypeCode" = ?, "objectTypeName" = ?, "objectCategory" = ?,
      "actionCode" = ?, "actionName" = ?, "fromStatus" = ?, "toStatus" = ?, "isInventoryImpact" = ?,
      "isPdaEnabled" = ?, "isReadOnly" = ?, "requiresConfirmation" = ?, "requiresRemark" = ?, "isActive" = ?,
      "sortOrder" = ?, "description" = ?, "riskNote" = ?, "updatedAt" = ? WHERE "id" = ?`,
    data.ruleCode,
    data.qrObjectCodeId,
    data.objectTypeCode,
    data.objectTypeName,
    data.objectCategory,
    data.actionCode,
    data.actionName,
    data.fromStatus,
    data.toStatus,
    data.isInventoryImpact ? 1 : 0,
    data.isPdaEnabled ? 1 : 0,
    data.isReadOnly ? 1 : 0,
    data.requiresConfirmation ? 1 : 0,
    data.requiresRemark ? 1 : 0,
    data.isActive ? 1 : 0,
    data.sortOrder,
    data.description,
    data.riskNote,
    new Date().toISOString(),
    id,
  );

  const item = await findObjectStateRuleById(id);
  ok(res, serializeObjectStateRule(item), "状态流转规则已更新");
}

async function disableObjectStateRule(req, res, id) {
  await requireLogin(req);
  const existing = await findObjectStateRuleById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "状态流转规则不存在");

  await prisma.$executeRawUnsafe(
    'UPDATE "object_state_rules" SET "isActive" = 0, "updatedAt" = ? WHERE "id" = ?',
    new Date().toISOString(),
    id,
  );
  const item = await findObjectStateRuleById(id);
  ok(res, serializeObjectStateRule(item), "状态流转规则已停用");
}

async function handleObjectStateRuleApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/object-state-rules`) {
    if (req.method === "GET") return listObjectStateRules(req, res, url);
    if (req.method === "POST") return createObjectStateRule(req, res, readJson);
  }

  if (path === `${apiPrefix}/object-state-rules/options` && req.method === "GET") {
    return listObjectStateRuleOptions(req, res, url);
  }

  const objectStateRuleMatch = path.match(new RegExp(`^${apiPrefix}/object-state-rules/([^/]+)$`));
  if (objectStateRuleMatch) {
    if (req.method === "GET") return getObjectStateRule(req, res, objectStateRuleMatch[1]);
    if (req.method === "PATCH") return updateObjectStateRule(req, res, objectStateRuleMatch[1], readJson);
    if (req.method === "DELETE") return disableObjectStateRule(req, res, objectStateRuleMatch[1]);
  }

  return false;
}

module.exports = {
  OBJECT_STATE_RULE_SEED_ITEMS,
  buildObjectStateRuleSqlWhere,
  handleObjectStateRuleApi,
  serializeObjectStateRule,
  validateObjectStateRulePayload,
};
