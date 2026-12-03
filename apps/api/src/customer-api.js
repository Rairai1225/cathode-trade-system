const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");

const ACTIVE_FILTER = { deletedAt: null };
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
    OR: fields.map((field) => ({
      [field]: { contains: value },
    })),
  };
}

function getBooleanParam(url, name) {
  const value = url.searchParams.get(name);
  if (value === null || value === "") return undefined;
  if (["true", "1", "是"].includes(value)) return true;
  if (["false", "0", "否"].includes(value)) return false;
  const error = new Error(`${name} 参数必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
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
    const error = new Error("客户不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_CUSTOMER";
    throw error;
  }

  return customer;
}

async function ensureUserExists(id) {
  if (!id) return;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.status === "停用") {
    const error = new Error("负责人员不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_OWNER";
    throw error;
  }
}

function serializeOwner(owner) {
  if (!owner) return null;
  return {
    id: owner.id,
    name: owner.name,
    email: owner.email,
    department: owner.department,
    role: owner.role,
    status: owner.status,
  };
}

function serializeCustomer(customer) {
  return {
    id: customer.id,
    code: customer.code,
    name: customer.name,
    countryOrRegion: customer.countryOrRegion,
    customerType: customer.customerType,
    ownerId: customer.ownerId,
    owner: serializeOwner(customer.owner),
    status: customer.status,
    remark: customer.remark,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

function serializeContact(contact) {
  return {
    id: contact.id,
    customerId: contact.customerId,
    customer: contact.customer
      ? {
          id: contact.customer.id,
          code: contact.customer.code,
          name: contact.customer.name,
          customerType: contact.customer.customerType,
        }
      : undefined,
    name: contact.name,
    role: contact.role,
    phone: contact.phone,
    email: contact.email,
    isPrimary: contact.isPrimary,
    status: contact.status,
    remark: contact.remark,
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
  };
}

function serializeCustomerEntity(entity) {
  return {
    id: entity.id,
    mainCustomerId: entity.mainCustomerId,
    mainCustomer: entity.mainCustomer
      ? {
          id: entity.mainCustomer.id,
          code: entity.mainCustomer.code,
          name: entity.mainCustomer.name,
          customerType: entity.mainCustomer.customerType,
        }
      : undefined,
    subjectName: entity.subjectName,
    subjectCountryOrRegion: entity.subjectCountryOrRegion,
    subjectType: entity.subjectType,
    isFinalUserOrActualFactory: entity.isFinalUserOrActualFactory,
    isDomesticRelatedProcessor: entity.isDomesticRelatedProcessor,
    inconsistencyReason: entity.inconsistencyReason,
    riskNote: entity.riskNote,
    status: entity.status,
    remark: entity.remark,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}

async function listCustomers(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), ["code", "name", "countryOrRegion", "remark"]);

  const where = {
    ...ACTIVE_FILTER,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("customerType") ? { customerType: url.searchParams.get("customerType") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(url.searchParams.get("ownerId") ? { ownerId: url.searchParams.get("ownerId") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      include: { owner: true },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.customer.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeCustomer),
    page,
    pageSize,
    total,
  });
}

async function createCustomer(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const code = requiredString(body, "code", "客户编号");
  const name = requiredString(body, "name", "客户名称");
  const countryOrRegion = requiredString(body, "countryOrRegion", "国家/地区");
  const customerType = requiredString(body, "customerType", "客户类型");
  const ownerId = optionalString(body, "ownerId");

  await ensureUserExists(ownerId);

  const existing = await prisma.customer.findUnique({ where: { code } });
  if (existing) {
    return fail(res, 409, "DUPLICATE_CODE", "客户编号已存在");
  }

  const customer = await prisma.customer.create({
    data: {
      code,
      name,
      countryOrRegion,
      customerType,
      ownerId,
      status: optionalString(body, "status") || "潜在",
      remark: optionalString(body, "remark"),
    },
    include: { owner: true },
  });

  ok(res, serializeCustomer(customer), "客户已创建");
}

async function getCustomer(req, res, id) {
  await requireLogin(req);
  const customer = await prisma.customer.findFirst({
    where: { id, deletedAt: null },
    include: { owner: true },
  });

  if (!customer) return fail(res, 404, "NOT_FOUND", "客户不存在");
  ok(res, serializeCustomer(customer));
}

async function updateCustomer(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.customer.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "客户不存在");

  const data = {};
  for (const field of ["code", "name", "countryOrRegion", "customerType", "status"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  if (body.ownerId !== undefined) {
    data.ownerId = optionalString(body, "ownerId");
    await ensureUserExists(data.ownerId);
  }

  if (data.code && data.code !== existing.code) {
    const duplicate = await prisma.customer.findUnique({ where: { code: data.code } });
    if (duplicate) return fail(res, 409, "DUPLICATE_CODE", "客户编号已存在");
  }

  const customer = await prisma.customer.update({
    where: { id },
    data,
    include: { owner: true },
  });

  ok(res, serializeCustomer(customer), "客户已更新");
}

async function deleteCustomer(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.customer.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "客户不存在");

  const customer = await prisma.customer.update({
    where: { id },
    data: {
      status: "终止",
      deletedAt: new Date(),
    },
    include: { owner: true },
  });

  ok(res, serializeCustomer(customer), "客户已停用");
}

async function listContacts(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), ["name", "role", "phone", "email", "remark"]);
  const where = {
    ...ACTIVE_FILTER,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("customerId") ? { customerId: url.searchParams.get("customerId") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.contact.findMany({
      where,
      include: { customer: true },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.contact.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeContact),
    page,
    pageSize,
    total,
  });
}

async function createContact(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const customerId = requiredString(body, "customerId", "所属客户/主体");
  await ensureCustomerExists(customerId);

  const contact = await prisma.contact.create({
    data: {
      customerId,
      name: requiredString(body, "name", "联系人姓名"),
      role: requiredString(body, "role", "联系人角色"),
      phone: optionalString(body, "phone"),
      email: optionalString(body, "email"),
      isPrimary: optionalBoolean(body, "isPrimary") || false,
      status: optionalString(body, "status") || "启用",
      remark: optionalString(body, "remark"),
    },
    include: { customer: true },
  });

  ok(res, serializeContact(contact), "联系人已创建");
}

async function getContact(req, res, id) {
  await requireLogin(req);
  const contact = await prisma.contact.findFirst({
    where: { id, deletedAt: null },
    include: { customer: true },
  });

  if (!contact) return fail(res, 404, "NOT_FOUND", "联系人不存在");
  ok(res, serializeContact(contact));
}

async function updateContact(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.contact.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "联系人不存在");

  const data = {};
  for (const field of ["name", "role", "status"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["phone", "email", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.isPrimary !== undefined) data.isPrimary = optionalBoolean(body, "isPrimary");
  if (body.customerId !== undefined) {
    data.customerId = requiredString(body, "customerId", "所属客户/主体");
    await ensureCustomerExists(data.customerId);
  }

  const contact = await prisma.contact.update({
    where: { id },
    data,
    include: { customer: true },
  });

  ok(res, serializeContact(contact), "联系人已更新");
}

async function deleteContact(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.contact.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "联系人不存在");

  const contact = await prisma.contact.update({
    where: { id },
    data: {
      status: "停用",
      deletedAt: new Date(),
    },
    include: { customer: true },
  });

  ok(res, serializeContact(contact), "联系人已停用");
}

async function listCustomerEntities(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), [
    "subjectName",
    "subjectCountryOrRegion",
    "subjectType",
    "inconsistencyReason",
    "riskNote",
    "remark",
  ]);
  const isDomesticRelatedProcessor = getBooleanParam(url, "isDomesticRelatedProcessor");

  const where = {
    ...ACTIVE_FILTER,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("mainCustomerId") ? { mainCustomerId: url.searchParams.get("mainCustomerId") } : {}),
    ...(url.searchParams.get("subjectType") ? { subjectType: url.searchParams.get("subjectType") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(isDomesticRelatedProcessor === undefined ? {} : { isDomesticRelatedProcessor }),
  };

  const [items, total] = await Promise.all([
    prisma.customerSubjectRelation.findMany({
      where,
      include: { mainCustomer: true },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.customerSubjectRelation.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeCustomerEntity),
    page,
    pageSize,
    total,
  });
}

async function createCustomerEntity(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const mainCustomerId = requiredString(body, "mainCustomerId", "主客户");
  await ensureCustomerExists(mainCustomerId);

  const entity = await prisma.customerSubjectRelation.create({
    data: {
      mainCustomerId,
      subjectName: requiredString(body, "subjectName", "关联主体名称"),
      subjectCountryOrRegion: requiredString(body, "subjectCountryOrRegion", "主体国家/地区"),
      subjectType: requiredString(body, "subjectType", "主体类型"),
      isFinalUserOrActualFactory: optionalBoolean(body, "isFinalUserOrActualFactory") || false,
      isDomesticRelatedProcessor: optionalBoolean(body, "isDomesticRelatedProcessor") || false,
      inconsistencyReason: optionalString(body, "inconsistencyReason"),
      riskNote: optionalString(body, "riskNote"),
      status: optionalString(body, "status") || "启用",
      remark: optionalString(body, "remark"),
    },
    include: { mainCustomer: true },
  });

  ok(res, serializeCustomerEntity(entity), "客户主体关系已创建");
}

async function getCustomerEntity(req, res, id) {
  await requireLogin(req);
  const entity = await prisma.customerSubjectRelation.findFirst({
    where: { id, deletedAt: null },
    include: { mainCustomer: true },
  });

  if (!entity) return fail(res, 404, "NOT_FOUND", "客户主体关系不存在");
  ok(res, serializeCustomerEntity(entity));
}

async function updateCustomerEntity(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.customerSubjectRelation.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "客户主体关系不存在");

  const data = {};
  for (const field of [
    "subjectName",
    "subjectCountryOrRegion",
    "subjectType",
    "status",
  ]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of [
    "inconsistencyReason",
    "riskNote",
    "remark",
  ]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.isFinalUserOrActualFactory !== undefined) {
    data.isFinalUserOrActualFactory = optionalBoolean(body, "isFinalUserOrActualFactory");
  }
  if (body.isDomesticRelatedProcessor !== undefined) {
    data.isDomesticRelatedProcessor = optionalBoolean(body, "isDomesticRelatedProcessor");
  }
  if (body.mainCustomerId !== undefined) {
    data.mainCustomerId = requiredString(body, "mainCustomerId", "主客户");
    await ensureCustomerExists(data.mainCustomerId);
  }

  const entity = await prisma.customerSubjectRelation.update({
    where: { id },
    data,
    include: { mainCustomer: true },
  });

  ok(res, serializeCustomerEntity(entity), "客户主体关系已更新");
}

async function deleteCustomerEntity(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.customerSubjectRelation.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "客户主体关系不存在");

  const entity = await prisma.customerSubjectRelation.update({
    where: { id },
    data: {
      status: "停用",
      deletedAt: new Date(),
    },
    include: { mainCustomer: true },
  });

  ok(res, serializeCustomerEntity(entity), "客户主体关系已停用");
}

async function handleCustomerApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/customers`) {
    if (req.method === "GET") return listCustomers(req, res, url);
    if (req.method === "POST") return createCustomer(req, res, readJson);
  }

  const customerMatch = path.match(new RegExp(`^${apiPrefix}/customers/([^/]+)$`));
  if (customerMatch) {
    if (req.method === "GET") return getCustomer(req, res, customerMatch[1]);
    if (req.method === "PATCH") return updateCustomer(req, res, customerMatch[1], readJson);
    if (req.method === "DELETE") return deleteCustomer(req, res, customerMatch[1]);
  }

  if (path === `${apiPrefix}/contacts`) {
    if (req.method === "GET") return listContacts(req, res, url);
    if (req.method === "POST") return createContact(req, res, readJson);
  }

  const contactMatch = path.match(new RegExp(`^${apiPrefix}/contacts/([^/]+)$`));
  if (contactMatch) {
    if (req.method === "GET") return getContact(req, res, contactMatch[1]);
    if (req.method === "PATCH") return updateContact(req, res, contactMatch[1], readJson);
    if (req.method === "DELETE") return deleteContact(req, res, contactMatch[1]);
  }

  if (path === `${apiPrefix}/customer-entities`) {
    if (req.method === "GET") return listCustomerEntities(req, res, url);
    if (req.method === "POST") return createCustomerEntity(req, res, readJson);
  }

  const entityMatch = path.match(new RegExp(`^${apiPrefix}/customer-entities/([^/]+)$`));
  if (entityMatch) {
    if (req.method === "GET") return getCustomerEntity(req, res, entityMatch[1]);
    if (req.method === "PATCH") return updateCustomerEntity(req, res, entityMatch[1], readJson);
    if (req.method === "DELETE") return deleteCustomerEntity(req, res, entityMatch[1]);
  }

  return false;
}

module.exports = {
  handleCustomerApi,
};
