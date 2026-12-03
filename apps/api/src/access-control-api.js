const { prisma } = require("./db");
const { randomUUID } = require("node:crypto");
const { ok, fail } = require("./response");
const { getAuthenticatedUser, sanitizeUser } = require("./auth");
const {
  ROLE_DEFINITIONS,
  PERMISSION_CATALOG,
  DEFAULT_ROLE_PERMISSIONS,
  normalizeRoleCode,
} = require("./access-control-data");
const { buildDefaultRoleMatrix, requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");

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
  const value = String(body[field] || "").trim();
  return value || null;
}

function buildLikeWhere(keyword, fields) {
  const value = String(keyword || "").trim();
  if (!value) return { sql: "", params: [] };
  return {
    sql: ` AND (${fields.map((field) => `"${field}" LIKE ?`).join(" OR ")})`,
    params: fields.map(() => `%${value}%`),
  };
}

function buildDateWhere(url) {
  const createdAtFrom = url.searchParams.get("createdAtFrom")?.trim();
  const createdAtTo = url.searchParams.get("createdAtTo")?.trim();
  const clauses = [];
  const params = [];
  if (createdAtFrom) {
    clauses.push('"createdAt" >= ?');
    params.push(new Date(createdAtFrom).toISOString());
  }
  if (createdAtTo) {
    clauses.push('"createdAt" <= ?');
    params.push(new Date(createdAtTo).toISOString());
  }
  return {
    sql: clauses.length ? ` AND ${clauses.join(" AND ")}` : "",
    params,
  };
}

async function readBody(readJson, req) {
  return typeof readJson === "function" ? readJson(req) : {};
}

function serializeRole(role) {
  return {
    id: role.id,
    code: role.code,
    name: role.name,
    description: role.description,
    status: role.status,
    isSystem: role.isSystem,
    sortOrder: role.sortOrder,
    permissions: role.permissions?.map((item) => (typeof item === "string" ? item : item.permission?.code || item.code)).filter(Boolean) || [],
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

function serializePermission(permission) {
  return {
    id: permission.id || permission.code,
    code: permission.code,
    name: permission.name,
    category: permission.category,
    menuKey: permission.menuKey,
    actionKey: permission.actionKey,
    description: permission.description,
    status: permission.status || "启用",
    sortOrder: permission.sortOrder,
  };
}

async function loadRolePermissions(roleId) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT p."code"
     FROM "role_permissions" rp
     JOIN "permissions" p ON p."id" = rp."permissionId"
     WHERE rp."roleId" = ?
     ORDER BY p."category" ASC, p."sortOrder" ASC`,
    roleId,
  );
  return rows.map((row) => row.code);
}

async function findRoleByIdOrCode(idOrCode) {
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "id", "code", "name", "description", "status", "isSystem", "sortOrder", "createdAt", "updatedAt" FROM "roles" WHERE "id" = ? OR "code" = ? LIMIT 1',
    idOrCode,
    idOrCode,
  );
  return rows[0] || null;
}

async function getRoleForWrite(roleCodeOrName) {
  const roleCode = normalizeRoleCode(roleCodeOrName);
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "id", "code", "name", "description", "status", "isSystem", "sortOrder", "createdAt", "updatedAt" FROM "roles" WHERE "code" = ? LIMIT 1',
    roleCode,
  );
  const role = rows[0];
  if (!role || role.status === "停用") {
    const error = new Error("请选择有效角色");
    error.statusCode = 400;
    error.code = "INVALID_ROLE";
    throw error;
  }
  return role;
}

function buildUserData(body, role) {
  return {
    name: requiredString(body, "name", "姓名"),
    email: requiredString(body, "email", "邮箱").toLowerCase(),
    phone: optionalString(body, "phone"),
    department: optionalString(body, "department"),
    role: role.name,
    roleCode: role.code,
    roleId: role.id,
    status: optionalString(body, "status") || "启用",
  };
}

async function listUsers(req, res, url) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "system.users.manage");
  const { page, pageSize, skip, take } = parsePagination(url);
  const keyword = url.searchParams.get("keyword")?.trim();
  const roleCode = url.searchParams.get("roleCode")?.trim();
  const status = url.searchParams.get("status")?.trim();
  const where = {
    clauses: [],
    params: [],
  };
  if (roleCode) {
    where.clauses.push('"roleCode" = ?');
    where.params.push(roleCode);
  }
  if (status) {
    where.clauses.push('"status" = ?');
    where.params.push(status);
  }
  const keywordWhere = buildLikeWhere(keyword, ["name", "email", "department", "role"]);
  const whereSql = `${where.clauses.length ? `WHERE ${where.clauses.join(" AND ")}` : "WHERE 1 = 1"}${keywordWhere.sql}`;
  const params = [...where.params, ...keywordWhere.params];

  const [items, countRows] = await Promise.all([
    prisma.$queryRawUnsafe(
      `SELECT "id", "name", "email", "phone", "department", "role", "roleCode", "roleId", "status", "createdAt", "updatedAt" FROM "users" ${whereSql} ORDER BY "createdAt" ASC LIMIT ? OFFSET ?`,
      ...params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(`SELECT COUNT(*) AS total FROM "users" ${whereSql}`, ...params),
  ]);
  const total = Number(countRows[0]?.total || 0);

  ok(res, {
    items: items.map(sanitizeUser),
    page,
    pageSize,
    total,
  });
}

async function createUser(req, res, readJson) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "system.users.manage");
  const body = await readBody(readJson, req);
  const role = await getRoleForWrite(body.roleCode || body.role);
  const data = buildUserData(body, role);
  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    return fail(res, 409, "DUPLICATE_USER_EMAIL", "用户邮箱已存在");
  }
  const created = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      phone: data.phone,
      department: data.department,
      role: data.role,
      status: data.status,
    },
  });
  await prisma.$executeRawUnsafe(
    'UPDATE "users" SET "roleCode" = ?, "roleId" = ? WHERE "id" = ?',
    data.roleCode,
    data.roleId,
    created.id,
  );
  const createdWithRole = { ...created, roleCode: data.roleCode, roleId: data.roleId };
  await safeRecordOperationLog({
    req,
    user: currentUser,
    module: "system",
    operationType: "新增",
    actionCode: "system.users.create",
    actionName: "新增用户",
    targetType: "user",
    targetId: createdWithRole.id,
    targetCode: createdWithRole.email,
    result: "成功",
  });
  ok(res, sanitizeUser(createdWithRole), "用户已创建");
}

async function updateUser(req, res, id, readJson) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "system.users.manage");
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "用户不存在");

  const body = await readBody(readJson, req);
  const data = {};
  for (const field of ["name", "email", "phone", "department", "status"]) {
    if (body[field] !== undefined) {
      data[field] = field === "email" ? requiredString(body, field, "邮箱").toLowerCase() : optionalString(body, field);
    }
  }
  if (body.name !== undefined) data.name = requiredString(body, "name", "姓名");
  if (body.roleCode !== undefined || body.role !== undefined) {
    const role = await getRoleForWrite(body.roleCode || body.role);
    data.role = role.name;
    data.roleCode = role.code;
    data.roleId = role.id;
  }
  const prismaData = { ...data };
  const nextRoleCode = prismaData.roleCode;
  const nextRoleId = prismaData.roleId;
  delete prismaData.roleCode;
  delete prismaData.roleId;
  const updated = await prisma.user.update({ where: { id }, data: prismaData });
  if (nextRoleCode !== undefined || nextRoleId !== undefined) {
    await prisma.$executeRawUnsafe(
      'UPDATE "users" SET "roleCode" = ?, "roleId" = ? WHERE "id" = ?',
      nextRoleCode || null,
      nextRoleId || null,
      id,
    );
  }
  const updatedWithRole = { ...updated, roleCode: nextRoleCode || existing.roleCode, roleId: nextRoleId || existing.roleId };
  await safeRecordOperationLog({
    req,
    user: currentUser,
    module: "system",
    operationType: "编辑",
    actionCode: "system.users.update",
    actionName: "编辑用户",
    targetType: "user",
    targetId: updatedWithRole.id,
    targetCode: updatedWithRole.email,
    result: "成功",
  });
  ok(res, sanitizeUser(updatedWithRole), "用户已更新");
}

async function listRoles(req, res) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "system.roles.manage");
  const roles = await prisma.$queryRawUnsafe(
    'SELECT "id", "code", "name", "description", "status", "isSystem", "sortOrder", "createdAt", "updatedAt" FROM "roles" ORDER BY "sortOrder" ASC, "createdAt" ASC',
  );
  for (const role of roles) {
    role.permissions = await loadRolePermissions(role.id);
  }
  ok(res, {
    items: roles.map(serializeRole),
    defaults: ROLE_DEFINITIONS,
  });
}

async function getRoleDetail(req, res, idOrCode) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "system.roles.manage");
  const role = await findRoleByIdOrCode(idOrCode);
  if (!role) return fail(res, 404, "NOT_FOUND", "角色不存在");
  role.permissions = await loadRolePermissions(role.id);
  ok(res, serializeRole(role));
}

async function saveRole(req, res, readJson, idOrCode) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "system.roles.manage");
  const body = await readBody(readJson, req);
  const permissionCodes = Array.isArray(body.permissions) ? body.permissions : [];
  const permissionRecords = permissionCodes.length
    ? await prisma.$queryRawUnsafe(
        `SELECT "id", "code" FROM "permissions" WHERE "code" IN (${permissionCodes.map(() => "?").join(", ")})`,
        ...permissionCodes,
      )
    : [];

  let role;
  if (idOrCode) {
    const existing = await findRoleByIdOrCode(idOrCode);
    if (!existing) return fail(res, 404, "NOT_FOUND", "角色不存在");
    role = {
      ...existing,
      name: body.name !== undefined ? requiredString(body, "name", "角色名称") : existing.name,
      description: body.description !== undefined ? optionalString(body, "description") : existing.description,
      status: body.status !== undefined ? optionalString(body, "status") || "启用" : existing.status,
      updatedAt: new Date().toISOString(),
    };
    await prisma.$executeRawUnsafe(
      'UPDATE "roles" SET "name" = ?, "description" = ?, "status" = ?, "updatedAt" = ? WHERE "id" = ?',
      role.name,
      role.description,
      role.status,
      role.updatedAt,
      role.id,
    );
    if (body.permissions !== undefined) {
      await prisma.$executeRawUnsafe('DELETE FROM "role_permissions" WHERE "roleId" = ?', role.id);
    }
  } else {
    const code = requiredString(body, "code", "角色编码");
    const exists = await findRoleByIdOrCode(code);
    if (exists) return fail(res, 409, "DUPLICATE_ROLE_CODE", "角色编码已存在");
    const now = new Date().toISOString();
    role = {
      id: randomUUID(),
      code,
      name: requiredString(body, "name", "角色名称"),
      description: optionalString(body, "description"),
      status: optionalString(body, "status") || "启用",
      isSystem: false,
      sortOrder: Number(body.sortOrder || 999),
      createdAt: now,
      updatedAt: now,
    };
    await prisma.$executeRawUnsafe(
      'INSERT INTO "roles" ("id", "code", "name", "description", "status", "isSystem", "sortOrder", "createdAt", "updatedAt") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      role.id,
      role.code,
      role.name,
      role.description,
      role.status,
      0,
      role.sortOrder,
      role.createdAt,
      role.updatedAt,
    );
  }

  if (body.permissions !== undefined) {
    for (const permission of permissionRecords) {
      await prisma.$executeRawUnsafe(
        'INSERT INTO "role_permissions" ("id", "roleId", "permissionId", "createdAt") VALUES (?, ?, ?, ?)',
        randomUUID(),
        role.id,
        permission.id,
        new Date().toISOString(),
      );
    }
  }

  await safeRecordOperationLog({
    req,
    user: currentUser,
    module: "system",
    operationType: idOrCode ? "编辑" : "新增",
    actionCode: idOrCode ? "system.roles.update" : "system.roles.create",
    actionName: idOrCode ? "编辑角色" : "新增角色",
    targetType: "role",
    targetId: role.id,
    targetCode: role.code,
    result: "成功",
  });
  return getRoleDetail(req, res, role.id);
}

async function getPermissions(req, res) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "system.permissions.view");
  const permissions = await prisma.$queryRawUnsafe(
    'SELECT "id", "code", "name", "category", "menuKey", "actionKey", "description", "status", "sortOrder" FROM "permissions" ORDER BY "category" ASC, "sortOrder" ASC',
  );
  ok(res, {
    permissions: permissions.map(serializePermission),
    pagePermissions: permissions.filter((item) => item.category === "page").map(serializePermission),
    actionPermissions: permissions.filter((item) => item.category === "action").map(serializePermission),
    systemPermissions: permissions.filter((item) => item.category === "system").map(serializePermission),
    logPermissions: permissions.filter((item) => item.category === "log").map(serializePermission),
    defaultRoleMatrix: buildDefaultRoleMatrix(),
    defaults: {
      roles: ROLE_DEFINITIONS,
      permissions: PERMISSION_CATALOG,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    },
  });
}

async function queryAuditLogTable(tableName, url, skip, take, keywordFields) {
  const clauses = ["1 = 1"];
  const params = [];
  for (const [queryKey, columnName] of [
    ["userId", "userId"],
    ["roleCode", "roleCode"],
    ["module", "module"],
    ["actionCode", "actionCode"],
    ["result", "result"],
  ]) {
    const value = url.searchParams.get(queryKey)?.trim();
    if (value) {
      clauses.push(`"${columnName}" = ?`);
      params.push(value);
    }
  }
  const dateWhere = buildDateWhere(url);
  const keywordWhere = buildLikeWhere(url.searchParams.get("keyword"), keywordFields);
  const whereSql = `WHERE ${clauses.join(" AND ")}${dateWhere.sql}${keywordWhere.sql}`;
  const allParams = [...params, ...dateWhere.params, ...keywordWhere.params];
  const [items, countRows] = await Promise.all([
    prisma.$queryRawUnsafe(`SELECT * FROM "${tableName}" ${whereSql} ORDER BY "createdAt" DESC LIMIT ? OFFSET ?`, ...allParams, take, skip),
    prisma.$queryRawUnsafe(`SELECT COUNT(*) AS total FROM "${tableName}" ${whereSql}`, ...allParams),
  ]);
  return {
    items,
    total: Number(countRows[0]?.total || 0),
  };
}

async function listLoginLogs(req, res, url) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "log.login.view");
  const { page, pageSize, skip, take } = parsePagination(url);
  const keyword = url.searchParams.get("keyword")?.trim();
  const roleCode = url.searchParams.get("roleCode")?.trim();
  const userId = url.searchParams.get("userId")?.trim();
  const result = url.searchParams.get("result")?.trim();
  const createdAtFrom = url.searchParams.get("createdAtFrom")?.trim();
  const createdAtTo = url.searchParams.get("createdAtTo")?.trim();
  const clauses = ["1 = 1"];
  const params = [];
  if (userId) {
    clauses.push('"userId" = ?');
    params.push(userId);
  }
  if (roleCode) {
    clauses.push('"roleCode" = ?');
    params.push(roleCode);
  }
  if (result) {
    clauses.push('"loginResult" = ?');
    params.push(result);
  }
  if (createdAtFrom) {
    clauses.push('"createdAt" >= ?');
    params.push(new Date(createdAtFrom).toISOString());
  }
  if (createdAtTo) {
    clauses.push('"createdAt" <= ?');
    params.push(new Date(createdAtTo).toISOString());
  }
  const keywordWhere = buildLikeWhere(keyword, ["email", "roleName", "failureReason", "userAgent"]);
  const whereSql = `WHERE ${clauses.join(" AND ")}${keywordWhere.sql}`;
  const allParams = [...params, ...keywordWhere.params];
  const [items, countRows] = await Promise.all([
    prisma.$queryRawUnsafe(`SELECT * FROM "login_logs" ${whereSql} ORDER BY "createdAt" DESC LIMIT ? OFFSET ?`, ...allParams, take, skip),
    prisma.$queryRawUnsafe(`SELECT COUNT(*) AS total FROM "login_logs" ${whereSql}`, ...allParams),
  ]);
  const total = Number(countRows[0]?.total || 0);
  ok(res, { items, page, pageSize, total });
}

async function listOperationLogs(req, res, url) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "log.operation.view");
  const { page, pageSize, skip, take } = parsePagination(url);
  const result = await queryAuditLogTable("operation_logs", url, skip, take, ["email", "userNameSnapshot", "roleName", "actionName", "targetCode", "remark"]);
  const { items, total } = result;
  ok(res, { items, page, pageSize, total });
}

async function listBusinessLogs(req, res, url) {
  const currentUser = await getAuthenticatedUser(req);
  await requirePermission(currentUser, "log.business.view");
  const { page, pageSize, skip, take } = parsePagination(url);
  const result = await queryAuditLogTable("business_logs", url, skip, take, [
    "email",
    "userNameSnapshot",
    "roleName",
    "actionName",
    "targetCode",
    "remark",
    "businessEventType",
  ]);
  const { items, total } = result;
  ok(res, { items, page, pageSize, total });
}

async function handleAccessControlApi(req, res, path, url, readJson, apiPrefix) {
  const usersMatch = path.match(new RegExp(`^${apiPrefix}/users/?$`));
  if (usersMatch) {
    if (req.method === "GET") return listUsers(req, res, url);
    if (req.method === "POST") return createUser(req, res, readJson);
  }

  const userDetailMatch = path.match(new RegExp(`^${apiPrefix}/users/([^/]+)/?$`));
  if (userDetailMatch) {
    if (req.method === "GET") {
      const currentUser = await getAuthenticatedUser(req);
      await requirePermission(currentUser, "system.users.manage");
      const users = await prisma.$queryRawUnsafe(
        'SELECT "id", "name", "email", "phone", "department", "role", "roleCode", "roleId", "status", "createdAt", "updatedAt" FROM "users" WHERE "id" = ? LIMIT 1',
        userDetailMatch[1],
      );
      const user = users[0];
      if (!user) return fail(res, 404, "NOT_FOUND", "用户不存在");
      return ok(res, sanitizeUser(user));
    }
    if (req.method === "PATCH") return updateUser(req, res, userDetailMatch[1], readJson);
  }

  if (path === `${apiPrefix}/roles`) {
    if (req.method === "GET") return listRoles(req, res);
    if (req.method === "POST") return saveRole(req, res, readJson, null);
  }

  const roleDetailMatch = path.match(new RegExp(`^${apiPrefix}/roles/([^/]+)/?$`));
  if (roleDetailMatch) {
    if (req.method === "GET") return getRoleDetail(req, res, roleDetailMatch[1]);
    if (req.method === "PATCH") return saveRole(req, res, readJson, roleDetailMatch[1]);
  }

  if (path === `${apiPrefix}/permissions` && req.method === "GET") {
    return getPermissions(req, res);
  }

  if (path === `${apiPrefix}/audit/login-logs` && req.method === "GET") {
    return listLoginLogs(req, res, url);
  }

  if (path === `${apiPrefix}/audit/operation-logs` && req.method === "GET") {
    return listOperationLogs(req, res, url);
  }

  if (path === `${apiPrefix}/audit/business-logs` && req.method === "GET") {
    return listBusinessLogs(req, res, url);
  }

  return false;
}

module.exports = {
  handleAccessControlApi,
};
