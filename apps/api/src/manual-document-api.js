const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const ATTACHMENT_ENTITY_TYPE = "ManualDocumentChecklist";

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
      { documentName: { contains: value } },
      { documentCategory: { contains: value } },
      { responsibleDepartment: { contains: value } },
      { preparationStatus: { contains: value } },
      { relatedAttachmentNote: { contains: value } },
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

function parseBooleanValue(value, label) {
  if (typeof value === "boolean") return value;
  if (["true", "1", "是"].includes(String(value))) return true;
  if (["false", "0", "否"].includes(String(value))) return false;
  const error = new Error(`${label}必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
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

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function ensureManualExists(id) {
  const manual = await prisma.processingManual.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });

  if (!manual) {
    const error = new Error("所属手册不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_MANUAL";
    throw error;
  }
}

async function ensureUserExists(id) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.status === "停用") {
    const error = new Error("责任人不存在或已停用");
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

function serializeManual(manual) {
  if (!manual) return null;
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

function serializeAttachment(attachment) {
  return {
    id: attachment.id,
    fileName: attachment.fileName,
    fileCategory: attachment.fileCategory,
    fileVersion: attachment.fileVersion,
    isOfficial: attachment.isOfficial,
    submittedToCustoms: attachment.submittedToCustoms,
    submittedAt: attachment.submittedAt,
    uploadedAt: attachment.uploadedAt,
    uploader: serializeUser(attachment.uploader),
    remark: attachment.remark,
  };
}

function serializeManualDocument(item, attachments = []) {
  return {
    id: item.id,
    manualId: item.manualId,
    manual: serializeManual(item.manual),
    documentName: item.documentName,
    documentCategory: item.documentCategory,
    responsibleDepartment: item.responsibleDepartment,
    responsibleUserId: item.responsibleUserId,
    responsibleUser: serializeUser(item.responsibleUser),
    deadline: item.deadline,
    preparationStatus: item.preparationStatus,
    isRequired: item.isRequired,
    relatedAttachmentNote: item.relatedAttachmentNote,
    attachments: attachments.map(serializeAttachment),
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function getDocumentInclude() {
  return {
    manual: true,
    responsibleUser: true,
  };
}

async function getAttachmentsByDocumentIds(ids) {
  if (!ids.length) return new Map();
  const attachments = await prisma.attachment.findMany({
    where: {
      deletedAt: null,
      relatedEntityType: ATTACHMENT_ENTITY_TYPE,
      relatedEntityId: { in: ids },
    },
    include: {
      uploader: true,
    },
    orderBy: { uploadedAt: "desc" },
  });

  const byId = new Map();
  for (const attachment of attachments) {
    if (!byId.has(attachment.relatedEntityId)) byId.set(attachment.relatedEntityId, []);
    byId.get(attachment.relatedEntityId).push(attachment);
  }
  return byId;
}

async function listManualDocuments(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));
  const required = getBooleanParam(url, "required");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("category") ? { documentCategory: url.searchParams.get("category") } : {}),
    ...(url.searchParams.get("department") ? { responsibleDepartment: url.searchParams.get("department") } : {}),
    ...(url.searchParams.get("ownerId") ? { responsibleUserId: url.searchParams.get("ownerId") } : {}),
    ...(url.searchParams.get("status") ? { preparationStatus: url.searchParams.get("status") } : {}),
    ...(required === undefined ? {} : { isRequired: required }),
  };

  const [items, total] = await Promise.all([
    prisma.manualDocumentChecklist.findMany({
      where,
      include: getDocumentInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.manualDocumentChecklist.count({ where }),
  ]);

  const attachmentsById = await getAttachmentsByDocumentIds(items.map((item) => item.id));

  ok(res, {
    items: items.map((item) => serializeManualDocument(item, attachmentsById.get(item.id) || [])),
    page,
    pageSize,
    total,
  });
}

async function createManualDocument(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const manualId = requiredString(body, "manualId", "所属手册");
  const responsibleUserId = requiredString(body, "responsibleUserId", "责任人");

  await ensureManualExists(manualId);
  await ensureUserExists(responsibleUserId);

  const item = await prisma.manualDocumentChecklist.create({
    data: {
      manualId,
      documentName: requiredString(body, "documentName", "资料名称"),
      documentCategory: requiredString(body, "documentCategory", "资料类别"),
      responsibleDepartment: requiredString(body, "responsibleDepartment", "责任部门"),
      responsibleUserId,
      deadline: requiredDate(body, "deadline", "截止日期"),
      preparationStatus: requiredString(body, "preparationStatus", "准备状态"),
      isRequired: requiredBoolean(body, "isRequired", "是否必需"),
      relatedAttachmentNote: optionalString(body, "relatedAttachmentNote"),
      remark: optionalString(body, "remark"),
    },
    include: getDocumentInclude(),
  });

  ok(res, serializeManualDocument(item), "资料项已创建");
}

async function getManualDocument(req, res, id) {
  await requireLogin(req);
  const item = await prisma.manualDocumentChecklist.findFirst({
    where: { id, deletedAt: null },
    include: getDocumentInclude(),
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "资料项不存在");

  const attachmentsById = await getAttachmentsByDocumentIds([item.id]);
  ok(res, serializeManualDocument(item, attachmentsById.get(item.id) || []));
}

async function updateManualDocument(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.manualDocumentChecklist.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "资料项不存在");

  const data = {};
  for (const field of ["documentName", "documentCategory", "responsibleDepartment", "preparationStatus"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["relatedAttachmentNote", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.manualId !== undefined) {
    data.manualId = requiredString(body, "manualId", "所属手册");
    await ensureManualExists(data.manualId);
  }
  if (body.responsibleUserId !== undefined) {
    data.responsibleUserId = requiredString(body, "responsibleUserId", "责任人");
    await ensureUserExists(data.responsibleUserId);
  }
  if (body.deadline !== undefined) data.deadline = optionalDate(body, "deadline", "截止日期");
  if (body.isRequired !== undefined) data.isRequired = optionalBoolean(body, "isRequired", "是否必需");

  const item = await prisma.manualDocumentChecklist.update({
    where: { id },
    data,
    include: getDocumentInclude(),
  });

  const attachmentsById = await getAttachmentsByDocumentIds([item.id]);
  ok(res, serializeManualDocument(item, attachmentsById.get(item.id) || []), "资料项已更新");
}

async function deleteManualDocument(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.manualDocumentChecklist.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "资料项不存在");

  const item = await prisma.manualDocumentChecklist.update({
    where: { id },
    data: {
      deletedAt: new Date(),
    },
    include: getDocumentInclude(),
  });

  ok(res, serializeManualDocument(item), "资料项已停用");
}

async function handleManualDocumentApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/manual-documents`) {
    if (req.method === "GET") return listManualDocuments(req, res, url);
    if (req.method === "POST") return createManualDocument(req, res, readJson);
  }

  const documentMatch = path.match(new RegExp(`^${apiPrefix}/manual-documents/([^/]+)$`));
  if (documentMatch) {
    if (req.method === "GET") return getManualDocument(req, res, documentMatch[1]);
    if (req.method === "PATCH") return updateManualDocument(req, res, documentMatch[1], readJson);
    if (req.method === "DELETE") return deleteManualDocument(req, res, documentMatch[1]);
  }

  return false;
}

module.exports = {
  handleManualDocumentApi,
};
