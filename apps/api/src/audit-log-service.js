const { prisma } = require("./db");
const { randomUUID } = require("node:crypto");
const { normalizeRoleCode, ROLE_DEFINITIONS } = require("./access-control-data");

function getRequestIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "";
}

function getUserAgent(req) {
  return req.headers["user-agent"] || "";
}

function roleSnapshot(user) {
  const roleCode = normalizeRoleCode(user?.roleCode || user?.role);
  const role = ROLE_DEFINITIONS.find((item) => item.code === roleCode);
  return {
    roleCode,
    roleName: role?.name || user?.role || "",
  };
}

function userSnapshot(user) {
  const role = roleSnapshot(user);
  return {
    userId: user?.id || null,
    userNameSnapshot: user?.name || null,
    email: user?.email || null,
    roleCode: role.roleCode,
    roleName: role.roleName,
  };
}

async function recordLoginLog({ req, user = null, email = "", result, failureReason = "" }) {
  const role = roleSnapshot(user);
  const item = {
    id: randomUUID(),
    userId: user?.id || null,
    email: user?.email || email || "",
    roleCode: user ? role.roleCode : null,
    roleName: user ? role.roleName : null,
    loginResult: result,
    failureReason,
    ipAddress: getRequestIp(req),
    userAgent: getUserAgent(req),
    createdAt: new Date().toISOString(),
  };
  await prisma.$executeRawUnsafe(
    'INSERT INTO "login_logs" ("id", "userId", "email", "roleCode", "roleName", "loginResult", "failureReason", "ipAddress", "userAgent", "createdAt") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    item.id,
    item.userId,
    item.email,
    item.roleCode,
    item.roleName,
    item.loginResult,
    item.failureReason,
    item.ipAddress,
    item.userAgent,
    item.createdAt,
  );
  return item;
}

async function safeRecordLoginLog(args) {
  try {
    return await recordLoginLog(args);
  } catch (error) {
    console.warn("[audit] 登录日志写入失败", error.message);
    return null;
  }
}

async function recordOperationLog({
  req,
  user,
  module = "",
  operationType = "",
  actionCode = "",
  actionName = "",
  targetType = "",
  targetId = "",
  targetCode = "",
  result = "成功",
  failureReason = "",
  remark = "",
}) {
  const item = {
    id: randomUUID(),
    ...userSnapshot(user),
    module,
    operationType,
    actionCode,
    actionName,
    targetType,
    targetId,
    targetCode,
    result,
    failureReason,
    remark: remark || `${getRequestIp(req)} ${getUserAgent(req)}`.trim(),
    createdAt: new Date().toISOString(),
  };
  await prisma.$executeRawUnsafe(
    'INSERT INTO "operation_logs" ("id", "userId", "userNameSnapshot", "email", "roleCode", "roleName", "module", "operationType", "actionCode", "actionName", "targetType", "targetId", "targetCode", "result", "failureReason", "remark", "createdAt") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    item.id,
    item.userId,
    item.userNameSnapshot,
    item.email,
    item.roleCode,
    item.roleName,
    item.module,
    item.operationType,
    item.actionCode,
    item.actionName,
    item.targetType,
    item.targetId,
    item.targetCode,
    item.result,
    item.failureReason,
    item.remark,
    item.createdAt,
  );
  return item;
}

async function safeRecordOperationLog(args) {
  try {
    return await recordOperationLog(args);
  } catch (error) {
    console.warn("[audit] 操作日志写入失败", error.message);
    return null;
  }
}

async function recordBusinessLog({
  req,
  user,
  module = "",
  businessEventType = "",
  actionCode = "",
  actionName = "",
  targetType = "",
  targetId = "",
  targetCode = "",
  result = "成功",
  failureReason = "",
  beforeSnapshot = null,
  afterSnapshot = null,
  remark = "",
}) {
  const item = {
    id: randomUUID(),
    ...userSnapshot(user),
    module,
    businessEventType,
    actionCode,
    actionName,
    targetType,
    targetId,
    targetCode,
    result,
    failureReason,
    beforeSnapshot: beforeSnapshot ? JSON.stringify(beforeSnapshot) : null,
    afterSnapshot: afterSnapshot ? JSON.stringify(afterSnapshot) : null,
    remark: remark || `${getRequestIp(req)} ${getUserAgent(req)}`.trim(),
    createdAt: new Date().toISOString(),
  };
  await prisma.$executeRawUnsafe(
    'INSERT INTO "business_logs" ("id", "userId", "userNameSnapshot", "email", "roleCode", "roleName", "module", "businessEventType", "actionCode", "actionName", "targetType", "targetId", "targetCode", "result", "failureReason", "beforeSnapshot", "afterSnapshot", "remark", "createdAt") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    item.id,
    item.userId,
    item.userNameSnapshot,
    item.email,
    item.roleCode,
    item.roleName,
    item.module,
    item.businessEventType,
    item.actionCode,
    item.actionName,
    item.targetType,
    item.targetId,
    item.targetCode,
    item.result,
    item.failureReason,
    item.beforeSnapshot,
    item.afterSnapshot,
    item.remark,
    item.createdAt,
  );
  return item;
}

async function safeRecordBusinessLog(args) {
  try {
    return await recordBusinessLog(args);
  } catch (error) {
    console.warn("[audit] 业务日志写入失败", error.message);
    return null;
  }
}

function buildAuditWhere(url, extraFields = []) {
  const where = {};
  const keyword = url.searchParams.get("keyword")?.trim();
  const userId = url.searchParams.get("userId")?.trim();
  const roleCode = url.searchParams.get("roleCode")?.trim();
  const module = url.searchParams.get("module")?.trim();
  const actionCode = url.searchParams.get("actionCode")?.trim();
  const result = url.searchParams.get("result")?.trim();
  const createdAtFrom = url.searchParams.get("createdAtFrom")?.trim();
  const createdAtTo = url.searchParams.get("createdAtTo")?.trim();

  if (userId) where.userId = userId;
  if (roleCode) where.roleCode = roleCode;
  if (module) where.module = module;
  if (actionCode) where.actionCode = actionCode;
  if (result) where.result = result;
  if (createdAtFrom || createdAtTo) {
    where.createdAt = {};
    if (createdAtFrom) where.createdAt.gte = new Date(createdAtFrom);
    if (createdAtTo) where.createdAt.lte = new Date(createdAtTo);
  }
  if (keyword) {
    where.OR = [
      { email: { contains: keyword } },
      { userNameSnapshot: { contains: keyword } },
      { roleName: { contains: keyword } },
      { actionName: { contains: keyword } },
      { targetCode: { contains: keyword } },
      { remark: { contains: keyword } },
      ...extraFields.map((field) => ({ [field]: { contains: keyword } })),
    ];
  }
  return where;
}

module.exports = {
  getRequestIp,
  getUserAgent,
  roleSnapshot,
  userSnapshot,
  recordLoginLog,
  safeRecordLoginLog,
  recordOperationLog,
  safeRecordOperationLog,
  recordBusinessLog,
  safeRecordBusinessLog,
  buildAuditWhere,
};
