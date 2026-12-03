const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { requirePermission } = require("./access-control-service");
const { safeRecordBusinessLog } = require("./audit-log-service");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const CLOSED_TASK_STATUSES = ["已完成", "取消"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解"];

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
  if (body[field] === undefined) return undefined;
  if (body[field] === null) return null;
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

function getBooleanParam(url, name) {
  const value = url.searchParams.get(name);
  if (value === null || value === "") return undefined;
  return parseBooleanValue(value, name);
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

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function ensureUserExists(id, label) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.status === "停用") {
    const error = new Error(`${label}不存在或已停用`);
    error.statusCode = 400;
    error.code = "INVALID_USER";
    throw error;
  }
}

function getOwnerId(body, required = false) {
  const value = body.assigneeId ?? body.ownerId;
  if (!required && (value === undefined || value === null || value === "")) return undefined;
  const id = String(value || "").trim();
  if (!id) {
    const error = new Error("请填写负责人");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return id;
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

function serializeTask(item) {
  return {
    id: item.id,
    title: item.title,
    relatedEntityType: item.relatedEntityType,
    relatedEntityId: item.relatedEntityId,
    taskType: item.taskType,
    assigneeId: item.assigneeId,
    assignee: serializeUser(item.assignee),
    dueDate: item.dueDate,
    priority: item.priority,
    status: item.status,
    completionNote: item.completionNote,
    attachmentNote: item.attachmentNote,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeRisk(item) {
  return {
    id: item.id,
    title: item.title,
    relatedEntityType: item.relatedEntityType,
    relatedEntityId: item.relatedEntityId,
    riskType: item.riskType,
    riskLevel: item.riskLevel,
    description: item.description,
    ownerId: item.ownerId,
    owner: serializeUser(item.owner),
    discoveredAt: item.discoveredAt,
    requiredResolutionDate: item.requiredResolutionDate,
    mitigationAction: item.mitigationAction,
    status: item.status,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function buildOverdueWhere(dateField, closedStatuses, overdue) {
  if (overdue === undefined) return {};

  const now = new Date();
  if (overdue) {
    return {
      [dateField]: { lt: now },
      status: { notIn: closedStatuses },
    };
  }

  return {
    OR: [
      { [dateField]: { gte: now } },
      { status: { in: closedStatuses } },
    ],
  };
}

async function listTasks(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), [
    "title",
    "relatedEntityType",
    "relatedEntityId",
    "taskType",
    "priority",
    "status",
    "completionNote",
    "attachmentNote",
    "remark",
  ]);
  const overdue = getBooleanParam(url, "overdue");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...buildOverdueWhere("dueDate", CLOSED_TASK_STATUSES, overdue),
    ...(url.searchParams.get("entityType") ? { relatedEntityType: url.searchParams.get("entityType") } : {}),
    ...(url.searchParams.get("entityId") ? { relatedEntityId: url.searchParams.get("entityId") } : {}),
    ...(url.searchParams.get("type") ? { taskType: url.searchParams.get("type") } : {}),
    ...(url.searchParams.get("taskType") ? { taskType: url.searchParams.get("taskType") } : {}),
    ...(url.searchParams.get("ownerId") ? { assigneeId: url.searchParams.get("ownerId") } : {}),
    ...(url.searchParams.get("assigneeId") ? { assigneeId: url.searchParams.get("assigneeId") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(url.searchParams.get("priority") ? { priority: url.searchParams.get("priority") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.taskItem.findMany({
      where,
      include: { assignee: true },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      skip,
      take,
    }),
    prisma.taskItem.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeTask),
    page,
    pageSize,
    total,
  });
}

async function createTask(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.task.create");
  const body = await readJson(req);
  const assigneeId = getOwnerId(body, true);
  await ensureUserExists(assigneeId, "负责人");

  const item = await prisma.taskItem.create({
    data: {
      title: requiredString(body, "title", "任务标题"),
      relatedEntityType: requiredString(body, "relatedEntityType", "关联对象类型"),
      relatedEntityId: requiredString(body, "relatedEntityId", "关联对象 ID"),
      taskType: requiredString(body, "taskType", "任务类型"),
      assigneeId,
      dueDate: requiredDate(body, "dueDate", "截止日期"),
      priority: requiredString(body, "priority", "优先级"),
      status: requiredString(body, "status", "任务状态"),
      completionNote: optionalString(body, "completionNote"),
      attachmentNote: optionalString(body, "attachmentNote"),
      remark: optionalString(body, "remark"),
    },
    include: { assignee: true },
  });

  ok(res, serializeTask(item), "任务已创建");
}

async function getTask(req, res, id) {
  await requireLogin(req);
  const item = await prisma.taskItem.findFirst({
    where: { id, deletedAt: null },
    include: { assignee: true },
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "任务不存在");
  ok(res, serializeTask(item));
}

async function updateTask(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.task.edit");
  const body = await readJson(req);
  const existing = await prisma.taskItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "任务不存在");

  const data = {};
  for (const field of ["title", "relatedEntityType", "relatedEntityId", "taskType", "priority", "status"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["completionNote", "attachmentNote", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.assigneeId !== undefined || body.ownerId !== undefined) {
    data.assigneeId = getOwnerId(body, true);
    await ensureUserExists(data.assigneeId, "负责人");
  }
  if (body.dueDate !== undefined) data.dueDate = requiredDate(body, "dueDate", "截止日期");

  const item = await prisma.taskItem.update({
    where: { id },
    data,
    include: { assignee: true },
  });

  ok(res, serializeTask(item), "任务已更新");
}

async function completeTask(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.task.complete");
  const body = await readJson(req);
  const existing = await prisma.taskItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "任务不存在");

  const completionNote = requiredString(body, "completionNote", "完成说明");
  const data = {
    status: "已完成",
    completionNote,
  };
  if (body.attachmentNote !== undefined) data.attachmentNote = optionalString(body, "attachmentNote");

  const item = await prisma.taskItem.update({
    where: { id },
    data,
    include: { assignee: true },
  });

  await safeRecordBusinessLog({
    req,
    user,
    module: "task",
    businessEventType: "任务闭环",
    actionCode: "action.task.complete",
    actionName: "完成任务",
    targetType: "task",
    targetId: item.id,
    targetCode: item.taskNo,
    result: "成功",
    afterSnapshot: serializeTask(item),
  });
  ok(res, serializeTask(item), "任务已完成");
}

async function deleteTask(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.task.cancel");
  const existing = await prisma.taskItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "任务不存在");

  const item = await prisma.taskItem.update({
    where: { id },
    data: {
      status: "取消",
      deletedAt: new Date(),
    },
    include: { assignee: true },
  });

  ok(res, serializeTask(item), "任务已停用");
}

async function listRisks(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), [
    "title",
    "relatedEntityType",
    "relatedEntityId",
    "riskType",
    "riskLevel",
    "description",
    "mitigationAction",
    "status",
    "remark",
  ]);
  const overdue = getBooleanParam(url, "overdue");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...buildOverdueWhere("requiredResolutionDate", CLOSED_RISK_STATUSES, overdue),
    ...(url.searchParams.get("entityType") ? { relatedEntityType: url.searchParams.get("entityType") } : {}),
    ...(url.searchParams.get("entityId") ? { relatedEntityId: url.searchParams.get("entityId") } : {}),
    ...(url.searchParams.get("type") ? { riskType: url.searchParams.get("type") } : {}),
    ...(url.searchParams.get("riskType") ? { riskType: url.searchParams.get("riskType") } : {}),
    ...(url.searchParams.get("level") ? { riskLevel: url.searchParams.get("level") } : {}),
    ...(url.searchParams.get("riskLevel") ? { riskLevel: url.searchParams.get("riskLevel") } : {}),
    ...(url.searchParams.get("ownerId") ? { ownerId: url.searchParams.get("ownerId") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.riskItem.findMany({
      where,
      include: { owner: true },
      orderBy: [{ requiredResolutionDate: "asc" }, { createdAt: "desc" }],
      skip,
      take,
    }),
    prisma.riskItem.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeRisk),
    page,
    pageSize,
    total,
  });
}

async function createRisk(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.risk.create");
  const body = await readJson(req);
  const ownerId = getOwnerId(body, true);
  await ensureUserExists(ownerId, "责任人");

  const item = await prisma.riskItem.create({
    data: {
      title: requiredString(body, "title", "风险标题"),
      relatedEntityType: requiredString(body, "relatedEntityType", "关联对象类型"),
      relatedEntityId: requiredString(body, "relatedEntityId", "关联对象 ID"),
      riskType: requiredString(body, "riskType", "风险类型"),
      riskLevel: requiredString(body, "riskLevel", "风险等级"),
      description: requiredString(body, "description", "风险描述"),
      ownerId,
      discoveredAt: requiredDate(body, "discoveredAt", "发现日期"),
      requiredResolutionDate: requiredDate(body, "requiredResolutionDate", "要求解决日期"),
      mitigationAction: optionalString(body, "mitigationAction"),
      status: requiredString(body, "status", "风险状态"),
      remark: optionalString(body, "remark"),
    },
    include: { owner: true },
  });

  ok(res, serializeRisk(item), "风险已创建");
}

async function getRisk(req, res, id) {
  await requireLogin(req);
  const item = await prisma.riskItem.findFirst({
    where: { id, deletedAt: null },
    include: { owner: true },
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "风险不存在");
  ok(res, serializeRisk(item));
}

async function updateRisk(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.risk.edit");
  const body = await readJson(req);
  const existing = await prisma.riskItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "风险不存在");

  const data = {};
  for (const field of ["title", "relatedEntityType", "relatedEntityId", "riskType", "riskLevel", "description", "status"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["mitigationAction", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.ownerId !== undefined || body.assigneeId !== undefined) {
    data.ownerId = getOwnerId(body, true);
    await ensureUserExists(data.ownerId, "责任人");
  }
  if (body.discoveredAt !== undefined) data.discoveredAt = requiredDate(body, "discoveredAt", "发现日期");
  if (body.requiredResolutionDate !== undefined) {
    data.requiredResolutionDate = requiredDate(body, "requiredResolutionDate", "要求解决日期");
  }

  const item = await prisma.riskItem.update({
    where: { id },
    data,
    include: { owner: true },
  });

  ok(res, serializeRisk(item), "风险已更新");
}

async function closeRisk(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.risk.close");
  const body = await readJson(req);
  const existing = await prisma.riskItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "风险不存在");

  const mitigationAction =
    body.mitigationAction !== undefined ? optionalString(body, "mitigationAction") : optionalString(body, "closeNote");
  const data = {
    status: "已关闭",
    ...(mitigationAction !== undefined ? { mitigationAction } : {}),
    ...(body.remark !== undefined ? { remark: optionalString(body, "remark") } : {}),
  };

  const item = await prisma.riskItem.update({
    where: { id },
    data,
    include: { owner: true },
  });

  await safeRecordBusinessLog({
    req,
    user,
    module: "risk",
    businessEventType: "风险闭环",
    actionCode: "action.risk.close",
    actionName: "关闭风险",
    targetType: "risk",
    targetId: item.id,
    targetCode: item.riskNo,
    result: "成功",
    afterSnapshot: serializeRisk(item),
  });
  ok(res, serializeRisk(item), "风险已关闭");
}

async function deleteRisk(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.risk.disable");
  const existing = await prisma.riskItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "风险不存在");

  const item = await prisma.riskItem.update({
    where: { id },
    data: {
      status: "已关闭",
      deletedAt: new Date(),
    },
    include: { owner: true },
  });

  ok(res, serializeRisk(item), "风险已停用");
}

async function handleTaskRiskApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/tasks`) {
    if (req.method === "GET") return listTasks(req, res, url);
    if (req.method === "POST") return createTask(req, res, readJson);
  }

  const taskCompleteMatch = path.match(new RegExp(`^${apiPrefix}/tasks/([^/]+)/complete$`));
  if (taskCompleteMatch && req.method === "POST") {
    return completeTask(req, res, taskCompleteMatch[1], readJson);
  }

  const taskMatch = path.match(new RegExp(`^${apiPrefix}/tasks/([^/]+)$`));
  if (taskMatch) {
    if (req.method === "GET") return getTask(req, res, taskMatch[1]);
    if (req.method === "PATCH") return updateTask(req, res, taskMatch[1], readJson);
    if (req.method === "DELETE") return deleteTask(req, res, taskMatch[1]);
  }

  if (path === `${apiPrefix}/risks`) {
    if (req.method === "GET") return listRisks(req, res, url);
    if (req.method === "POST") return createRisk(req, res, readJson);
  }

  const riskCloseMatch = path.match(new RegExp(`^${apiPrefix}/risks/([^/]+)/close$`));
  if (riskCloseMatch && req.method === "POST") {
    return closeRisk(req, res, riskCloseMatch[1], readJson);
  }

  const riskMatch = path.match(new RegExp(`^${apiPrefix}/risks/([^/]+)$`));
  if (riskMatch) {
    if (req.method === "GET") return getRisk(req, res, riskMatch[1]);
    if (req.method === "PATCH") return updateRisk(req, res, riskMatch[1], readJson);
    if (req.method === "DELETE") return deleteRisk(req, res, riskMatch[1]);
  }

  return false;
}

module.exports = {
  handleTaskRiskApi,
};
