const { randomUUID } = require("node:crypto");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { QR_OBJECT_CODE_SEED_ITEMS } = require("./qr-object-code-data");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const QR_OBJECT_CODE_PATTERN = /^[A-Z0-9]{2,12}$/;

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

function parseBooleanValue(value, label) {
  if (typeof value === "boolean") return value;
  if (["true", "1", "是"].includes(String(value))) return true;
  if (["false", "0", "否"].includes(String(value))) return false;
  const error = new Error(`${label}必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

function getActiveParam(url, defaultValue) {
  const value = url.searchParams.get("active") ?? url.searchParams.get("isActive");
  if (value === null || value === "") return defaultValue;
  if (value === "all") return undefined;
  return parseBooleanValue(value, "active");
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

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

function normalizeCode(value) {
  return cleanText(value).toUpperCase();
}

function validateQrObjectCodePayload(body = {}) {
  const code = normalizeCode(requiredString(body, "code", "编码"));
  if (!QR_OBJECT_CODE_PATTERN.test(code)) {
    const error = new Error("编码只能使用 2-12 位大写字母或数字");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  return {
    code,
    name: requiredString(body, "name", "中文名称"),
    category: requiredString(body, "category", "分类"),
    description: requiredString(body, "description", "大白话说明"),
    examples: nullableText(body.examples),
    sortOrder: optionalInteger(body, "sortOrder", "排序") ?? 0,
    isActive: body.isActive === undefined ? true : parseBooleanValue(body.isActive, "isActive"),
  };
}

function validateQrObjectCodePatchPayload(body = {}, existing) {
  const merged = {
    code: existing.code,
    name: existing.name,
    category: existing.category,
    description: existing.description,
    examples: existing.examples,
    sortOrder: existing.sortOrder,
    isActive: existing.isActive,
    ...body,
  };
  const validated = validateQrObjectCodePayload(merged);
  const data = {};

  for (const field of ["code", "name", "category", "description", "examples", "sortOrder", "isActive"]) {
    if (body[field] !== undefined) data[field] = validated[field];
  }

  return data;
}

function buildQrObjectCodeListWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const category = cleanText(url.searchParams.get("category"));
  const active = getActiveParam(url, undefined);

  return {
    ...(keyword
      ? {
          OR: [
            { code: { contains: keyword } },
            { name: { contains: keyword } },
            { category: { contains: keyword } },
            { description: { contains: keyword } },
            { examples: { contains: keyword } },
          ],
        }
      : {}),
    ...(category ? { category } : {}),
    ...(active === undefined ? {} : { isActive: active }),
  };
}

function buildQrObjectCodeSqlWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const category = cleanText(url.searchParams.get("category"));
  const active = getActiveParam(url, undefined);
  const clauses = [];
  const params = [];

  if (keyword) {
    clauses.push('("code" LIKE ? OR "name" LIKE ? OR "category" LIKE ? OR "description" LIKE ? OR "examples" LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (category) {
    clauses.push('"category" = ?');
    params.push(category);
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

function serializeQrObjectCode(item) {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    category: item.category,
    description: item.description,
    examples: item.examples,
    sortOrder: item.sortOrder,
    isActive: Boolean(item.isActive),
    value: item.code,
    label: `${item.code} - ${item.name}`,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

async function ensureUniqueQrObjectCode(code, currentId) {
  const rows = await prisma.$queryRawUnsafe(
    'SELECT * FROM "qr_object_codes" WHERE "code" = ? LIMIT 1',
    code,
  );
  const existing = rows[0];
  if (existing && existing.id !== currentId) {
    const error = new Error("编码已存在");
    error.statusCode = 409;
    error.code = "DUPLICATE_QR_OBJECT_CODE";
    throw error;
  }
}

async function listQrObjectCodes(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildQrObjectCodeSqlWhere(url);

  const [items, totalRows] = await Promise.all([
    prisma.$queryRawUnsafe(
      `SELECT * FROM "qr_object_codes" ${where.sql} ORDER BY "sortOrder" ASC, "code" ASC LIMIT ? OFFSET ?`,
      ...where.params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS total FROM "qr_object_codes" ${where.sql}`,
      ...where.params,
    ),
  ]);
  const total = Number(totalRows[0]?.total || 0);

  ok(res, {
    items: items.map(serializeQrObjectCode),
    page,
    pageSize,
    total,
  });
}

async function listQrObjectCodeOptions(req, res) {
  await requireLogin(req);
  const items = await prisma.$queryRawUnsafe(
    'SELECT * FROM "qr_object_codes" WHERE "isActive" = 1 ORDER BY "sortOrder" ASC, "code" ASC',
  );

  ok(res, {
    items: items.map(serializeQrObjectCode),
    total: items.length,
  });
}

async function createQrObjectCode(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const data = validateQrObjectCodePayload(body);
  await ensureUniqueQrObjectCode(data.code);
  const id = randomUUID();
  const updatedAt = new Date().toISOString();
  await prisma.$executeRawUnsafe(
    'INSERT INTO "qr_object_codes" ("id", "code", "name", "category", "description", "examples", "sortOrder", "isActive", "updatedAt") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    data.code,
    data.name,
    data.category,
    data.description,
    data.examples,
    data.sortOrder,
    data.isActive ? 1 : 0,
    updatedAt,
  );
  const item = await findQrObjectCodeById(id);
  ok(res, serializeQrObjectCode(item), "标签扫码编码已创建");
}

async function findQrObjectCodeById(id) {
  const rows = await prisma.$queryRawUnsafe(
    'SELECT * FROM "qr_object_codes" WHERE "id" = ? LIMIT 1',
    id,
  );
  return rows[0] || null;
}

async function getQrObjectCode(req, res, id) {
  await requireLogin(req);
  const item = await findQrObjectCodeById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "标签扫码编码不存在");
  ok(res, serializeQrObjectCode(item));
}

async function updateQrObjectCode(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await findQrObjectCodeById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "标签扫码编码不存在");

  const data = validateQrObjectCodePatchPayload(body, existing);
  if (data.code !== undefined) await ensureUniqueQrObjectCode(data.code, id);
  const updates = [];
  const params = [];
  for (const [field, value] of Object.entries(data)) {
    updates.push(`"${field}" = ?`);
    params.push(field === "isActive" ? (value ? 1 : 0) : value);
  }
  updates.push('"updatedAt" = ?');
  params.push(new Date().toISOString(), id);

  await prisma.$executeRawUnsafe(
    `UPDATE "qr_object_codes" SET ${updates.join(", ")} WHERE "id" = ?`,
    ...params,
  );
  const item = await findQrObjectCodeById(id);
  ok(res, serializeQrObjectCode(item), "标签扫码编码已更新");
}

async function disableQrObjectCode(req, res, id) {
  await requireLogin(req);
  const existing = await findQrObjectCodeById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "标签扫码编码不存在");

  await prisma.$executeRawUnsafe(
    'UPDATE "qr_object_codes" SET "isActive" = 0, "updatedAt" = ? WHERE "id" = ?',
    new Date().toISOString(),
    id,
  );
  const item = await findQrObjectCodeById(id);
  ok(res, serializeQrObjectCode(item), "标签扫码编码已停用");
}

async function handleQrObjectCodeApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/qr-object-codes`) {
    if (req.method === "GET") return listQrObjectCodes(req, res, url);
    if (req.method === "POST") return createQrObjectCode(req, res, readJson);
  }

  if (path === `${apiPrefix}/qr-object-codes/options` && req.method === "GET") {
    return listQrObjectCodeOptions(req, res);
  }

  const qrObjectCodeMatch = path.match(new RegExp(`^${apiPrefix}/qr-object-codes/([^/]+)$`));
  if (qrObjectCodeMatch) {
    if (req.method === "GET") return getQrObjectCode(req, res, qrObjectCodeMatch[1]);
    if (req.method === "PATCH") return updateQrObjectCode(req, res, qrObjectCodeMatch[1], readJson);
    if (req.method === "DELETE") return disableQrObjectCode(req, res, qrObjectCodeMatch[1]);
  }

  return false;
}

module.exports = {
  QR_OBJECT_CODE_SEED_ITEMS,
  buildQrObjectCodeListWhere,
  handleQrObjectCodeApi,
  serializeQrObjectCode,
  validateQrObjectCodePayload,
};
