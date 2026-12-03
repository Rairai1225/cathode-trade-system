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

function getKeywordWhere(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: [
      { code: { contains: value } },
      { name: { contains: value } },
      { involvedProductNote: { contains: value } },
      { futureExportOrderNote: { contains: value } },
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
  if (body[field] === undefined || body[field] === null) return undefined;
  const value = String(body[field]).trim();
  return value || null;
}

function optionalBoolean(body, field) {
  if (body[field] === undefined || body[field] === null) return undefined;
  if (typeof body[field] === "boolean") return body[field];
  if (["true", "1", "是"].includes(String(body[field]))) return true;
  if (["false", "0", "否"].includes(String(body[field]))) return false;
  const error = new Error(`${field} 必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function ensureCustomerExists(id) {
  const customer = await prisma.customer.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });

  if (!customer) {
    const error = new Error("关联客户不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_CUSTOMER";
    throw error;
  }
}

async function ensureUserExists(id) {
  if (!id) return;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.status === "停用") {
    const error = new Error("项目负责人不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_OWNER";
    throw error;
  }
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

function serializeManual(manual) {
  return {
    id: manual.id,
    manualNo: manual.manualNo,
    unifiedNo: manual.unifiedNo,
    status: manual.status,
    dataStatus: manual.dataStatus,
    supervisingCustoms: manual.supervisingCustoms,
    validFrom: manual.validFrom,
    validTo: manual.validTo,
    verificationDeadline: manual.verificationDeadline,
  };
}

function serializeProject(project) {
  return {
    id: project.id,
    code: project.code,
    name: project.name,
    customerId: project.customerId,
    customer: serializeCustomer(project.customer),
    ownerId: project.ownerId,
    owner: serializeUser(project.owner),
    status: project.status,
    involvedProductNote: project.involvedProductNote,
    productSummary: {
      note: project.involvedProductNote,
    },
    futureExportOrderExpected: project.futureExportOrderExpected,
    futureExportOrderNote: project.futureExportOrderNote,
    manuals: project.manuals ? project.manuals.map(serializeManual) : undefined,
    remark: project.remark,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

function getProjectInclude() {
  return {
    customer: true,
    owner: true,
    manuals: {
      orderBy: { createdAt: "desc" },
    },
  };
}

async function listProjects(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("customerId") ? { customerId: url.searchParams.get("customerId") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(url.searchParams.get("ownerId") ? { ownerId: url.searchParams.get("ownerId") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.project.findMany({
      where,
      include: getProjectInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.project.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeProject),
    page,
    pageSize,
    total,
  });
}

async function createProject(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const code = requiredString(body, "code", "项目编号");
  const customerId = requiredString(body, "customerId", "关联客户");
  const ownerId = optionalString(body, "ownerId");

  await ensureCustomerExists(customerId);
  await ensureUserExists(ownerId);

  const duplicate = await prisma.project.findUnique({ where: { code } });
  if (duplicate) return fail(res, 409, "DUPLICATE_CODE", "项目编号已存在");

  const project = await prisma.project.create({
    data: {
      code,
      name: requiredString(body, "name", "项目名称"),
      customerId,
      ownerId,
      status: optionalString(body, "status") || "准备中",
      involvedProductNote: requiredString(body, "involvedProductNote", "涉及产品"),
      futureExportOrderExpected: optionalBoolean(body, "futureExportOrderExpected") || false,
      futureExportOrderNote: optionalString(body, "futureExportOrderNote"),
      remark: optionalString(body, "remark"),
    },
    include: getProjectInclude(),
  });

  ok(res, serializeProject(project), "项目已创建");
}

async function getProject(req, res, id) {
  await requireLogin(req);
  const project = await prisma.project.findFirst({
    where: { id, deletedAt: null },
    include: getProjectInclude(),
  });

  if (!project) return fail(res, 404, "NOT_FOUND", "项目不存在");
  ok(res, serializeProject(project));
}

async function updateProject(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.project.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "项目不存在");

  const data = {};
  for (const field of ["code", "name", "status", "involvedProductNote"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["futureExportOrderNote", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.futureExportOrderExpected !== undefined) {
    data.futureExportOrderExpected = optionalBoolean(body, "futureExportOrderExpected");
  }
  if (body.customerId !== undefined) {
    data.customerId = requiredString(body, "customerId", "关联客户");
    await ensureCustomerExists(data.customerId);
  }
  if (body.ownerId !== undefined) {
    data.ownerId = optionalString(body, "ownerId");
    await ensureUserExists(data.ownerId);
  }

  if (data.code && data.code !== existing.code) {
    const duplicate = await prisma.project.findUnique({ where: { code: data.code } });
    if (duplicate) return fail(res, 409, "DUPLICATE_CODE", "项目编号已存在");
  }

  const project = await prisma.project.update({
    where: { id },
    data,
    include: getProjectInclude(),
  });

  ok(res, serializeProject(project), "项目已更新");
}

async function deleteProject(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.project.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "项目不存在");

  const project = await prisma.project.update({
    where: { id },
    data: {
      status: "暂停",
      deletedAt: new Date(),
    },
    include: getProjectInclude(),
  });

  ok(res, serializeProject(project), "项目已停用");
}

async function handleProjectApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/projects`) {
    if (req.method === "GET") return listProjects(req, res, url);
    if (req.method === "POST") return createProject(req, res, readJson);
  }

  const projectMatch = path.match(new RegExp(`^${apiPrefix}/projects/([^/]+)$`));
  if (projectMatch) {
    if (req.method === "GET") return getProject(req, res, projectMatch[1]);
    if (req.method === "PATCH") return updateProject(req, res, projectMatch[1], readJson);
    if (req.method === "DELETE") return deleteProject(req, res, projectMatch[1]);
  }

  return false;
}

module.exports = {
  handleProjectApi,
};

