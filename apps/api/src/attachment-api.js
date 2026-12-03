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
      { fileName: { contains: value } },
      { fileCategory: { contains: value } },
      { relatedEntityType: { contains: value } },
      { relatedEntityId: { contains: value } },
      { fileVersion: { contains: value } },
      { storagePath: { contains: value } },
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

function getStringParam(url, name) {
  const value = url.searchParams.get(name);
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function getStringListParam(url, name) {
  return getStringParam(url, name)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getDateParam(url, name, label, endOfDay = false) {
  const value = getStringParam(url, name);
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    const error = new Error(`${label}不是有效日期`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  if (endOfDay) parsed.setUTCHours(23, 59, 59, 999);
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

function assertSubmittedAt(submittedToCustoms, submittedAt) {
  if (submittedToCustoms && !submittedAt) {
    const error = new Error("已提交海关时，请填写提交日期");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

function getUploaderId(body, required = false) {
  const value = body.uploaderId ?? body.uploadedBy;
  if (!required && (value === undefined || value === null || value === "")) return undefined;
  const id = String(value || "").trim();
  if (!id) {
    const error = new Error("请填写上传人");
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

function serializeAttachment(item) {
  return {
    id: item.id,
    fileName: item.fileName,
    fileCategory: item.fileCategory,
    relatedEntityType: item.relatedEntityType,
    relatedEntityId: item.relatedEntityId,
    fileVersion: item.fileVersion,
    isOfficial: item.isOfficial,
    submittedToCustoms: item.submittedToCustoms,
    submittedAt: item.submittedAt,
    uploaderId: item.uploaderId,
    uploader: serializeUser(item.uploader),
    uploadedAt: item.uploadedAt,
    storagePath: item.storagePath,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function getAttachmentInclude() {
  return {
    uploader: true,
  };
}

function buildAttachmentListWhere(url) {
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));
  const isOfficial = getBooleanParam(url, "isOfficial");
  const submittedToCustoms = getBooleanParam(url, "submittedToCustoms");
  const categories = getStringListParam(url, "category");
  const uploadedAtFrom = getDateParam(url, "uploadedAtFrom", "上传日期起始");
  const uploadedAtTo = getDateParam(url, "uploadedAtTo", "上传日期截止", true);
  const uploadedAt =
    uploadedAtFrom || uploadedAtTo
      ? {
          ...(uploadedAtFrom ? { gte: uploadedAtFrom } : {}),
          ...(uploadedAtTo ? { lte: uploadedAtTo } : {}),
        }
      : undefined;

  return {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(categories.length > 1
      ? { fileCategory: { in: categories } }
      : categories.length === 1
        ? { fileCategory: categories[0] }
        : {}),
    ...(getStringParam(url, "entityType") ? { relatedEntityType: getStringParam(url, "entityType") } : {}),
    ...(getStringParam(url, "entityId") ? { relatedEntityId: getStringParam(url, "entityId") } : {}),
    ...(getStringParam(url, "fileVersion") ? { fileVersion: getStringParam(url, "fileVersion") } : {}),
    ...(isOfficial === undefined ? {} : { isOfficial }),
    ...(submittedToCustoms === undefined ? {} : { submittedToCustoms }),
    ...(getStringParam(url, "uploadedBy") ? { uploaderId: getStringParam(url, "uploadedBy") } : {}),
    ...(getStringParam(url, "uploaderId") ? { uploaderId: getStringParam(url, "uploaderId") } : {}),
    ...(uploadedAt ? { uploadedAt } : {}),
  };
}

async function listAttachments(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildAttachmentListWhere(url);

  const [items, total] = await Promise.all([
    prisma.attachment.findMany({
      where,
      include: getAttachmentInclude(),
      orderBy: { uploadedAt: "desc" },
      skip,
      take,
    }),
    prisma.attachment.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeAttachment),
    page,
    pageSize,
    total,
  });
}

async function createAttachment(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const uploaderId = getUploaderId(body, true);
  const submittedToCustoms = requiredBoolean(body, "submittedToCustoms", "是否已提交海关");
  const submittedAt = optionalDate(body, "submittedAt", "提交日期");

  assertSubmittedAt(submittedToCustoms, submittedAt);
  await ensureUserExists(uploaderId, "上传人");

  const item = await prisma.attachment.create({
    data: {
      fileName: requiredString(body, "fileName", "文件名称"),
      fileCategory: requiredString(body, "fileCategory", "文件类别"),
      relatedEntityType: requiredString(body, "relatedEntityType", "关联对象类型"),
      relatedEntityId: requiredString(body, "relatedEntityId", "关联对象 ID"),
      fileVersion: requiredString(body, "fileVersion", "文件版本"),
      isOfficial: requiredBoolean(body, "isOfficial", "是否正式版"),
      submittedToCustoms,
      submittedAt,
      storagePath: optionalString(body, "storagePath"),
      uploaderId,
      uploadedAt: optionalDate(body, "uploadedAt", "上传日期") || undefined,
      remark: optionalString(body, "remark"),
    },
    include: getAttachmentInclude(),
  });

  ok(res, serializeAttachment(item), "附件记录已创建");
}

async function getAttachment(req, res, id) {
  await requireLogin(req);
  const item = await prisma.attachment.findFirst({
    where: { id, deletedAt: null },
    include: getAttachmentInclude(),
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "附件记录不存在");
  ok(res, serializeAttachment(item));
}

async function updateAttachment(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.attachment.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "附件记录不存在");

  const data = {};
  for (const field of ["fileName", "fileCategory", "relatedEntityType", "relatedEntityId", "fileVersion"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["storagePath", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.isOfficial !== undefined) {
    data.isOfficial = optionalBoolean(body, "isOfficial", "是否正式版");
  }
  if (body.submittedToCustoms !== undefined) {
    data.submittedToCustoms = optionalBoolean(body, "submittedToCustoms", "是否已提交海关");
  }
  if (body.submittedAt !== undefined) {
    data.submittedAt = optionalDate(body, "submittedAt", "提交日期");
  }
  if (body.uploadedAt !== undefined) {
    data.uploadedAt = optionalDate(body, "uploadedAt", "上传日期");
  }
  if (body.uploaderId !== undefined || body.uploadedBy !== undefined) {
    data.uploaderId = getUploaderId(body, true);
    await ensureUserExists(data.uploaderId, "上传人");
  }

  const nextSubmittedToCustoms =
    data.submittedToCustoms !== undefined ? data.submittedToCustoms : existing.submittedToCustoms;
  const nextSubmittedAt = data.submittedAt !== undefined ? data.submittedAt : existing.submittedAt;
  assertSubmittedAt(nextSubmittedToCustoms, nextSubmittedAt);

  const item = await prisma.attachment.update({
    where: { id },
    data,
    include: getAttachmentInclude(),
  });

  ok(res, serializeAttachment(item), "附件记录已更新");
}

async function deleteAttachment(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.attachment.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "附件记录不存在");

  const item = await prisma.attachment.update({
    where: { id },
    data: {
      deletedAt: new Date(),
    },
    include: getAttachmentInclude(),
  });

  ok(res, serializeAttachment(item), "附件记录已停用");
}

async function handleAttachmentApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/attachments`) {
    if (req.method === "GET") return listAttachments(req, res, url);
    if (req.method === "POST") return createAttachment(req, res, readJson);
  }

  const attachmentMatch = path.match(new RegExp(`^${apiPrefix}/attachments/([^/]+)$`));
  if (attachmentMatch) {
    if (req.method === "GET") return getAttachment(req, res, attachmentMatch[1]);
    if (req.method === "PATCH") return updateAttachment(req, res, attachmentMatch[1], readJson);
    if (req.method === "DELETE") return deleteAttachment(req, res, attachmentMatch[1]);
  }

  return false;
}

module.exports = {
  buildAttachmentListWhere,
  handleAttachmentApi,
};
