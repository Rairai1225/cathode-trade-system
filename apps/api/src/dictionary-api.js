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

function parseBooleanValue(value, label) {
  if (typeof value === "boolean") return value;
  if (["true", "1", "是"].includes(String(value))) return true;
  if (["false", "0", "否"].includes(String(value))) return false;
  const error = new Error(`${label}必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

function getEnabledParam(url, defaultValue) {
  const value = url.searchParams.get("enabled");
  if (value === null || value === "") return defaultValue;
  if (value === "all") return undefined;
  return parseBooleanValue(value, "enabled");
}

function getKeywordWhere(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: [
      { category: { contains: value } },
      { label: { contains: value } },
      { value: { contains: value } },
      { remark: { contains: value } },
    ],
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
  if (body[field] === undefined) return undefined;
  if (body[field] === null) return null;
  const value = String(body[field]).trim();
  return value || null;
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

function serializeDictionaryItem(item) {
  return {
    id: item.id,
    category: item.category,
    label: item.label,
    value: item.value,
    isEnabled: item.isEnabled,
    sortOrder: item.sortOrder,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

async function ensureUniqueDictionaryValue(category, value, currentId) {
  const existing = await prisma.dictionaryItem.findUnique({
    where: {
      category_value: {
        category,
        value,
      },
    },
  });

  if (existing && existing.id !== currentId) {
    const error = new Error("同一字典类别下的字典值已存在");
    error.statusCode = 409;
    error.code = "DUPLICATE_DICTIONARY_VALUE";
    throw error;
  }
}

async function listDictionaries(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));
  const enabled = getEnabledParam(url, undefined);

  const where = {
    ...(keywordWhere || {}),
    ...(url.searchParams.get("type") ? { category: url.searchParams.get("type") } : {}),
    ...(url.searchParams.get("category") ? { category: url.searchParams.get("category") } : {}),
    ...(enabled === undefined ? {} : { isEnabled: enabled }),
  };

  const [items, total] = await Promise.all([
    prisma.dictionaryItem.findMany({
      where,
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      skip,
      take,
    }),
    prisma.dictionaryItem.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeDictionaryItem),
    page,
    pageSize,
    total,
  });
}

async function listDictionariesByType(req, res, url, type) {
  await requireLogin(req);
  const category = decodeURIComponent(type);
  const enabled = getEnabledParam(url, true);

  const where = {
    category,
    ...(enabled === undefined ? {} : { isEnabled: enabled }),
  };

  const items = await prisma.dictionaryItem.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  ok(res, {
    category,
    items: items.map(serializeDictionaryItem),
    total: items.length,
  });
}

async function createDictionary(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const category = requiredString(body, "category", "字典类别");
  const value = requiredString(body, "value", "字典值");

  await ensureUniqueDictionaryValue(category, value);

  const item = await prisma.dictionaryItem.create({
    data: {
      category,
      label: requiredString(body, "label", "字典名称"),
      value,
      isEnabled: requiredBoolean(body, "isEnabled", "是否启用"),
      sortOrder: optionalInteger(body, "sortOrder", "排序") ?? 0,
      remark: optionalString(body, "remark"),
    },
  });

  ok(res, serializeDictionaryItem(item), "字典项已创建");
}

async function getDictionary(req, res, id) {
  await requireLogin(req);
  const item = await prisma.dictionaryItem.findUnique({ where: { id } });
  if (!item) return fail(res, 404, "NOT_FOUND", "字典项不存在");
  ok(res, serializeDictionaryItem(item));
}

async function updateDictionary(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.dictionaryItem.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "字典项不存在");

  const data = {};
  for (const field of ["category", "label", "value"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  if (body.isEnabled !== undefined) data.isEnabled = optionalBoolean(body, "isEnabled", "是否启用");
  if (body.sortOrder !== undefined) data.sortOrder = optionalInteger(body, "sortOrder", "排序");
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");

  const nextCategory = data.category !== undefined ? data.category : existing.category;
  const nextValue = data.value !== undefined ? data.value : existing.value;
  await ensureUniqueDictionaryValue(nextCategory, nextValue, id);

  const item = await prisma.dictionaryItem.update({
    where: { id },
    data,
  });

  ok(res, serializeDictionaryItem(item), "字典项已更新");
}

async function deleteDictionary(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.dictionaryItem.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "字典项不存在");

  const item = await prisma.dictionaryItem.update({
    where: { id },
    data: {
      isEnabled: false,
    },
  });

  ok(res, serializeDictionaryItem(item), "字典项已停用");
}

async function handleDictionaryApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/dictionaries`) {
    if (req.method === "GET") return listDictionaries(req, res, url);
    if (req.method === "POST") return createDictionary(req, res, readJson);
  }

  const byTypeMatch = path.match(new RegExp(`^${apiPrefix}/dictionaries/by-type/([^/]+)$`));
  if (byTypeMatch && req.method === "GET") {
    return listDictionariesByType(req, res, url, byTypeMatch[1]);
  }

  const dictionaryMatch = path.match(new RegExp(`^${apiPrefix}/dictionaries/([^/]+)$`));
  if (dictionaryMatch) {
    if (req.method === "GET") return getDictionary(req, res, dictionaryMatch[1]);
    if (req.method === "PATCH") return updateDictionary(req, res, dictionaryMatch[1], readJson);
    if (req.method === "DELETE") return deleteDictionary(req, res, dictionaryMatch[1]);
  }

  return false;
}

module.exports = {
  handleDictionaryApi,
};
