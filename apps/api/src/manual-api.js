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
      { manualNo: { contains: value } },
      { unifiedNo: { contains: value } },
      { supervisingCustoms: { contains: value } },
      { operatingEnterprise: { contains: value } },
      { operatingEnterpriseCustomsCode: { contains: value } },
      { processingEnterprise: { contains: value } },
      { processingEnterpriseCustomsCode: { contains: value } },
      { returnOrCorrectionNotes: { contains: value } },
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
  if (body[field] === undefined || body[field] === null || body[field] === "") return undefined;
  const parsed = new Date(body[field]);
  if (Number.isNaN(parsed.getTime())) {
    const error = new Error(`${label}不是有效日期`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return parsed;
}

function optionalInt(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return undefined;
  const value = Number(body[field]);
  if (!Number.isInteger(value) || value < 0) {
    const error = new Error(`${label}必须是非负整数`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function validateDates(validFrom, validTo, verificationDeadline) {
  if (validFrom && validTo && validTo < validFrom) {
    const error = new Error("有效期止不能早于有效期起");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  if (validFrom && verificationDeadline && verificationDeadline < validFrom) {
    const error = new Error("核销截止日期不能早于有效期起");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function ensureProjectExists(id) {
  if (!id) return;
  const project = await prisma.project.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });

  if (!project) {
    const error = new Error("关联项目不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_PROJECT";
    throw error;
  }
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

function serializeProject(project) {
  if (!project) return null;
  return {
    id: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
    involvedProductNote: project.involvedProductNote,
    futureExportOrderExpected: project.futureExportOrderExpected,
    futureExportOrderNote: project.futureExportOrderNote,
    customer: serializeCustomer(project.customer),
  };
}

function serializeManual(manual) {
  return {
    id: manual.id,
    manualNo: manual.manualNo,
    unifiedNo: manual.unifiedNo,
    dataStatus: manual.dataStatus,
    supervisingCustoms: manual.supervisingCustoms,
    operatingEnterprise: manual.operatingEnterprise,
    operatingEnterpriseCustomsCode: manual.operatingEnterpriseCustomsCode,
    processingEnterprise: manual.processingEnterprise,
    processingEnterpriseCustomsCode: manual.processingEnterpriseCustomsCode,
    validFrom: manual.validFrom,
    validTo: manual.validTo,
    verificationDeadline: manual.verificationDeadline,
    involvesDomesticMaterials: manual.involvesDomesticMaterials,
    involvesOutsourcedProcessing: manual.involvesOutsourcedProcessing,
    outsourcedFilingStatus: manual.outsourcedFilingStatus,
    consumptionDeclarationStatus: manual.consumptionDeclarationStatus,
    changeCount: manual.changeCount,
    returnOrCorrectionNotes: manual.returnOrCorrectionNotes,
    status: manual.status,
    futureExportOrderExpected: manual.futureExportOrderExpected,
    remark: manual.remark,
    projectId: manual.projectId,
    project: serializeProject(manual.project),
    createdAt: manual.createdAt,
    updatedAt: manual.updatedAt,
  };
}

function getManualInclude() {
  return {
    project: {
      include: {
        customer: true,
      },
    },
  };
}

function buildCreateData(body) {
  const validFrom = requiredDate(body, "validFrom", "有效期起");
  const validTo = requiredDate(body, "validTo", "有效期止");
  const verificationDeadline = requiredDate(body, "verificationDeadline", "核销截止日期");
  validateDates(validFrom, validTo, verificationDeadline);

  const involvesOutsourcedProcessing = optionalBoolean(body, "involvesOutsourcedProcessing") || false;
  const outsourcedFilingStatus = optionalString(body, "outsourcedFilingStatus") || (involvesOutsourcedProcessing ? null : "不涉及");
  if (involvesOutsourcedProcessing && !outsourcedFilingStatus) {
    const error = new Error("涉及外发加工时，请填写外发加工备案状态");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  return {
    manualNo: requiredString(body, "manualNo", "手册编号"),
    unifiedNo: requiredString(body, "unifiedNo", "手册统一编号"),
    dataStatus: requiredString(body, "dataStatus", "数据状态"),
    supervisingCustoms: requiredString(body, "supervisingCustoms", "主管海关"),
    operatingEnterprise: requiredString(body, "operatingEnterprise", "经营企业"),
    operatingEnterpriseCustomsCode: requiredString(body, "operatingEnterpriseCustomsCode", "经营企业海关编码"),
    processingEnterprise: requiredString(body, "processingEnterprise", "加工企业"),
    processingEnterpriseCustomsCode: requiredString(body, "processingEnterpriseCustomsCode", "加工企业海关编码"),
    validFrom,
    validTo,
    verificationDeadline,
    involvesDomesticMaterials: optionalBoolean(body, "involvesDomesticMaterials") || false,
    involvesOutsourcedProcessing,
    outsourcedFilingStatus,
    consumptionDeclarationStatus: requiredString(body, "consumptionDeclarationStatus", "单耗申报状态"),
    changeCount: optionalInt(body, "changeCount", "手册变更次数") || 0,
    returnOrCorrectionNotes: optionalString(body, "returnOrCorrectionNotes"),
    status: requiredString(body, "status", "手册状态"),
    futureExportOrderExpected: optionalBoolean(body, "futureExportOrderExpected") || false,
    remark: optionalString(body, "remark"),
    projectId: optionalString(body, "projectId"),
  };
}

function buildUpdateData(body, existing) {
  const data = {};
  const requiredTextFields = [
    "manualNo",
    "unifiedNo",
    "dataStatus",
    "supervisingCustoms",
    "operatingEnterprise",
    "operatingEnterpriseCustomsCode",
    "processingEnterprise",
    "processingEnterpriseCustomsCode",
    "consumptionDeclarationStatus",
    "status",
  ];
  for (const field of requiredTextFields) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["returnOrCorrectionNotes", "remark", "outsourcedFilingStatus"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.projectId !== undefined) data.projectId = optionalString(body, "projectId");
  if (body.validFrom !== undefined) data.validFrom = optionalDate(body, "validFrom", "有效期起");
  if (body.validTo !== undefined) data.validTo = optionalDate(body, "validTo", "有效期止");
  if (body.verificationDeadline !== undefined) {
    data.verificationDeadline = optionalDate(body, "verificationDeadline", "核销截止日期");
  }
  if (body.involvesDomesticMaterials !== undefined) {
    data.involvesDomesticMaterials = optionalBoolean(body, "involvesDomesticMaterials");
  }
  if (body.involvesOutsourcedProcessing !== undefined) {
    data.involvesOutsourcedProcessing = optionalBoolean(body, "involvesOutsourcedProcessing");
  }
  if (body.futureExportOrderExpected !== undefined) {
    data.futureExportOrderExpected = optionalBoolean(body, "futureExportOrderExpected");
  }
  if (body.changeCount !== undefined) data.changeCount = optionalInt(body, "changeCount", "手册变更次数");

  const validFrom = data.validFrom || existing.validFrom;
  const validTo = data.validTo || existing.validTo;
  const verificationDeadline = data.verificationDeadline || existing.verificationDeadline;
  validateDates(validFrom, validTo, verificationDeadline);

  const involvesOutsourcedProcessing =
    data.involvesOutsourcedProcessing === undefined
      ? existing.involvesOutsourcedProcessing
      : data.involvesOutsourcedProcessing;
  const outsourcedFilingStatus =
    data.outsourcedFilingStatus === undefined ? existing.outsourcedFilingStatus : data.outsourcedFilingStatus;

  if (involvesOutsourcedProcessing && !outsourcedFilingStatus) {
    const error = new Error("涉及外发加工时，请填写外发加工备案状态");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  if (!involvesOutsourcedProcessing && data.outsourcedFilingStatus === undefined) {
    data.outsourcedFilingStatus = "不涉及";
  }

  return data;
}

async function listManuals(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));
  const hasOutsourcedProcessing = getBooleanParam(url, "hasOutsourcedProcessing");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("projectId") ? { projectId: url.searchParams.get("projectId") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(url.searchParams.get("dataStatus") ? { dataStatus: url.searchParams.get("dataStatus") } : {}),
    ...(url.searchParams.get("customsOffice") ? { supervisingCustoms: url.searchParams.get("customsOffice") } : {}),
    ...(hasOutsourcedProcessing === undefined ? {} : { involvesOutsourcedProcessing: hasOutsourcedProcessing }),
    ...(url.searchParams.get("outsourcedFilingStatus")
      ? { outsourcedFilingStatus: url.searchParams.get("outsourcedFilingStatus") }
      : {}),
    ...(url.searchParams.get("consumptionDeclarationStatus")
      ? { consumptionDeclarationStatus: url.searchParams.get("consumptionDeclarationStatus") }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.processingManual.findMany({
      where,
      include: getManualInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.processingManual.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeManual),
    page,
    pageSize,
    total,
  });
}

async function createManual(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const data = buildCreateData(body);

  await ensureProjectExists(data.projectId);

  const duplicateManualNo = await prisma.processingManual.findUnique({ where: { manualNo: data.manualNo } });
  if (duplicateManualNo) return fail(res, 409, "DUPLICATE_MANUAL_NO", "手册编号已存在");

  const duplicateUnifiedNo = await prisma.processingManual.findUnique({ where: { unifiedNo: data.unifiedNo } });
  if (duplicateUnifiedNo) return fail(res, 409, "DUPLICATE_UNIFIED_NO", "手册统一编号已存在");

  const manual = await prisma.processingManual.create({
    data,
    include: getManualInclude(),
  });

  ok(res, serializeManual(manual), "手册已创建");
}

async function getManual(req, res, id) {
  await requireLogin(req);
  const manual = await prisma.processingManual.findFirst({
    where: { id, deletedAt: null },
    include: getManualInclude(),
  });

  if (!manual) return fail(res, 404, "NOT_FOUND", "手册不存在");
  ok(res, serializeManual(manual));
}

async function updateManual(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.processingManual.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "手册不存在");

  const data = buildUpdateData(body, existing);
  await ensureProjectExists(data.projectId);

  if (data.manualNo && data.manualNo !== existing.manualNo) {
    const duplicate = await prisma.processingManual.findUnique({ where: { manualNo: data.manualNo } });
    if (duplicate) return fail(res, 409, "DUPLICATE_MANUAL_NO", "手册编号已存在");
  }
  if (data.unifiedNo && data.unifiedNo !== existing.unifiedNo) {
    const duplicate = await prisma.processingManual.findUnique({ where: { unifiedNo: data.unifiedNo } });
    if (duplicate) return fail(res, 409, "DUPLICATE_UNIFIED_NO", "手册统一编号已存在");
  }

  const manual = await prisma.processingManual.update({
    where: { id },
    data,
    include: getManualInclude(),
  });

  ok(res, serializeManual(manual), "手册已更新");
}

async function deleteManual(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.processingManual.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "手册不存在");

  const manual = await prisma.processingManual.update({
    where: { id },
    data: {
      status: "异常",
      deletedAt: new Date(),
    },
    include: getManualInclude(),
  });

  ok(res, serializeManual(manual), "手册已停用");
}

async function handleManualApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/manuals`) {
    if (req.method === "GET") return listManuals(req, res, url);
    if (req.method === "POST") return createManual(req, res, readJson);
  }

  const manualMatch = path.match(new RegExp(`^${apiPrefix}/manuals/([^/]+)$`));
  if (manualMatch) {
    if (req.method === "GET") return getManual(req, res, manualMatch[1]);
    if (req.method === "PATCH") return updateManual(req, res, manualMatch[1], readJson);
    if (req.method === "DELETE") return deleteManual(req, res, manualMatch[1]);
  }

  return false;
}

module.exports = {
  handleManualApi,
};

