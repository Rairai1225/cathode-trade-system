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
      { lossReason: { contains: value } },
      { calculationAttachmentNote: { contains: value } },
      { processConfirmationStatus: { contains: value } },
      { processConfirmedBy: { contains: value } },
      { customsConfirmationStatus: { contains: value } },
      { customsConfirmedBy: { contains: value } },
      { declarationVersion: { contains: value } },
      { status: { contains: value } },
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

function requiredNumber(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") {
    const error = new Error(`请填写${label}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  const value = Number(body[field]);
  if (!Number.isFinite(value)) {
    const error = new Error(`${label}必须是数字`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function optionalNumber(body, field, label) {
  if (body[field] === undefined) return undefined;
  if (body[field] === null || body[field] === "") return null;

  const value = Number(body[field]);
  if (!Number.isFinite(value)) {
    const error = new Error(`${label}必须是数字`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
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

async function ensureProductItemExists(id) {
  const productItem = await prisma.productItem.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });

  if (!productItem) {
    const error = new Error("成品/中间品不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_PRODUCT_ITEM";
    throw error;
  }
}

async function ensureMaterialExists(id) {
  const material = await prisma.material.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });

  if (!material) {
    const error = new Error("料件不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_MATERIAL";
    throw error;
  }
}

async function ensureUserExists(id, label) {
  if (!id) return;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.status === "停用") {
    const error = new Error(`${label}不存在或已停用`);
    error.statusCode = 400;
    error.code = "INVALID_USER";
    throw error;
  }
}

function assertConfirmationPerson(status, userId, label) {
  if (status === "已确认" && !String(userId || "").trim()) {
    const error = new Error(`${label}状态为已确认时，请填写确认人`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

function assertCustomsSubmittedAt(submittedToCustoms, customsSubmittedAt) {
  if (submittedToCustoms && !customsSubmittedAt) {
    const error = new Error("已向海关申报时，请填写海关申报日期");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

function serializeManualSummary(manual) {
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

function serializeProductSummary(productItem) {
  if (!productItem) return null;
  return {
    id: productItem.id,
    code: productItem.code,
    name: productItem.name,
    itemType: productItem.itemType,
    particleType: productItem.particleType,
    isExportFinishedProduct: productItem.isExportFinishedProduct,
    status: productItem.status,
  };
}

function serializeMaterialSummary(material) {
  if (!material) return null;
  return {
    id: material.id,
    code: material.code,
    name: material.name,
    materialType: material.materialType,
    materialSource: material.materialSource,
    hsCode: material.hsCode,
    unit: material.unit,
    status: material.status,
  };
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

async function getUsersByIds(ids) {
  const values = [...new Set(ids.filter(Boolean))];
  if (!values.length) return new Map();

  const users = await prisma.user.findMany({
    where: {
      id: { in: values },
    },
  });

  return new Map(users.map((user) => [user.id, user]));
}

async function getConfirmationUsers(items) {
  return getUsersByIds(items.flatMap((item) => [item.processConfirmedBy, item.customsConfirmedBy]));
}

function serializeConsumption(item, userById = new Map()) {
  return {
    id: item.id,
    manualId: item.manualId,
    manual: serializeManualSummary(item.manual),
    productItemId: item.productItemId,
    productItem: serializeProductSummary(item.productItem),
    materialId: item.materialId,
    material: serializeMaterialSummary(item.material),
    declaredUnitConsumption: item.declaredUnitConsumption,
    netConsumption: item.netConsumption,
    processLoss: item.processLoss,
    visibleLossRate: item.visibleLossRate,
    invisibleLossRate: item.invisibleLossRate,
    lossReason: item.lossReason,
    calculationAttachmentNote: item.calculationAttachmentNote,
    processConfirmationStatus: item.processConfirmationStatus,
    processConfirmedBy: item.processConfirmedBy,
    processConfirmedUser: serializeUser(userById.get(item.processConfirmedBy)),
    customsConfirmationStatus: item.customsConfirmationStatus,
    customsConfirmedBy: item.customsConfirmedBy,
    customsConfirmedUser: serializeUser(userById.get(item.customsConfirmedBy)),
    declarationVersion: item.declarationVersion,
    submittedToCustoms: item.submittedToCustoms,
    customsSubmittedAt: item.customsSubmittedAt,
    status: item.status,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function getConsumptionInclude() {
  return {
    manual: true,
    productItem: true,
    material: true,
  };
}

function buildCreateData(body) {
  const submittedToCustoms = requiredBoolean(body, "submittedToCustoms", "是否已向海关申报");
  const customsSubmittedAt = optionalDate(body, "customsSubmittedAt", "海关申报日期");
  const processConfirmationStatus = requiredString(body, "processConfirmationStatus", "工艺确认状态");
  const processConfirmedBy = optionalString(body, "processConfirmedBy");
  const customsConfirmationStatus = requiredString(body, "customsConfirmationStatus", "关务确认状态");
  const customsConfirmedBy = optionalString(body, "customsConfirmedBy");

  assertConfirmationPerson(processConfirmationStatus, processConfirmedBy, "工艺确认");
  assertConfirmationPerson(customsConfirmationStatus, customsConfirmedBy, "关务确认");
  assertCustomsSubmittedAt(submittedToCustoms, customsSubmittedAt);

  return {
    manualId: requiredString(body, "manualId", "所属手册"),
    productItemId: requiredString(body, "productItemId", "成品/中间品"),
    materialId: requiredString(body, "materialId", "料件"),
    declaredUnitConsumption: requiredNumber(body, "declaredUnitConsumption", "申报单耗"),
    netConsumption: requiredNumber(body, "netConsumption", "净耗"),
    processLoss: optionalNumber(body, "processLoss", "工艺损耗"),
    visibleLossRate: optionalNumber(body, "visibleLossRate", "有形损耗率"),
    invisibleLossRate: optionalNumber(body, "invisibleLossRate", "无形损耗率"),
    lossReason: requiredString(body, "lossReason", "损耗原因说明"),
    calculationAttachmentNote: requiredString(body, "calculationAttachmentNote", "计算依据附件"),
    processConfirmationStatus,
    processConfirmedBy,
    customsConfirmationStatus,
    customsConfirmedBy,
    declarationVersion: requiredString(body, "declarationVersion", "申报版本"),
    submittedToCustoms,
    customsSubmittedAt,
    status: requiredString(body, "status", "单耗状态"),
    remark: optionalString(body, "remark"),
  };
}

async function listConsumptions(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));
  const declaredToCustoms =
    getBooleanParam(url, "declaredToCustoms") ?? getBooleanParam(url, "submittedToCustoms");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("productItemId") ? { productItemId: url.searchParams.get("productItemId") } : {}),
    ...(url.searchParams.get("materialId") ? { materialId: url.searchParams.get("materialId") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(url.searchParams.get("processConfirmStatus")
      ? { processConfirmationStatus: url.searchParams.get("processConfirmStatus") }
      : {}),
    ...(url.searchParams.get("customsConfirmStatus")
      ? { customsConfirmationStatus: url.searchParams.get("customsConfirmStatus") }
      : {}),
    ...(declaredToCustoms === undefined ? {} : { submittedToCustoms: declaredToCustoms }),
    ...(url.searchParams.get("version") ? { declarationVersion: url.searchParams.get("version") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.consumption.findMany({
      where,
      include: getConsumptionInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.consumption.count({ where }),
  ]);
  const userById = await getConfirmationUsers(items);

  ok(res, {
    items: items.map((item) => serializeConsumption(item, userById)),
    page,
    pageSize,
    total,
  });
}

async function createConsumption(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const data = buildCreateData(body);

  await ensureManualExists(data.manualId);
  await ensureProductItemExists(data.productItemId);
  await ensureMaterialExists(data.materialId);
  await ensureUserExists(data.processConfirmedBy, "工艺确认人");
  await ensureUserExists(data.customsConfirmedBy, "关务确认人");

  const item = await prisma.consumption.create({
    data,
    include: getConsumptionInclude(),
  });
  const userById = await getConfirmationUsers([item]);

  ok(res, serializeConsumption(item, userById), "单耗已创建");
}

async function getConsumption(req, res, id) {
  await requireLogin(req);
  const item = await prisma.consumption.findFirst({
    where: { id, deletedAt: null },
    include: getConsumptionInclude(),
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "单耗不存在");
  const userById = await getConfirmationUsers([item]);
  ok(res, serializeConsumption(item, userById));
}

async function updateConsumption(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.consumption.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "单耗不存在");

  const data = {};
  for (const field of [
    "lossReason",
    "calculationAttachmentNote",
    "processConfirmationStatus",
    "customsConfirmationStatus",
    "declarationVersion",
    "status",
  ]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["processConfirmedBy", "customsConfirmedBy", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  for (const [field, label] of [
    ["declaredUnitConsumption", "申报单耗"],
    ["netConsumption", "净耗"],
  ]) {
    if (body[field] !== undefined) data[field] = requiredNumber(body, field, label);
  }
  for (const [field, label] of [
    ["processLoss", "工艺损耗"],
    ["visibleLossRate", "有形损耗率"],
    ["invisibleLossRate", "无形损耗率"],
  ]) {
    if (body[field] !== undefined) data[field] = optionalNumber(body, field, label);
  }
  if (body.manualId !== undefined) {
    data.manualId = requiredString(body, "manualId", "所属手册");
    await ensureManualExists(data.manualId);
  }
  if (body.productItemId !== undefined) {
    data.productItemId = requiredString(body, "productItemId", "成品/中间品");
    await ensureProductItemExists(data.productItemId);
  }
  if (body.materialId !== undefined) {
    data.materialId = requiredString(body, "materialId", "料件");
    await ensureMaterialExists(data.materialId);
  }
  if (body.submittedToCustoms !== undefined) {
    data.submittedToCustoms = optionalBoolean(body, "submittedToCustoms", "是否已向海关申报");
  }
  if (body.customsSubmittedAt !== undefined) {
    data.customsSubmittedAt = optionalDate(body, "customsSubmittedAt", "海关申报日期");
  }

  const nextProcessConfirmationStatus =
    data.processConfirmationStatus !== undefined ? data.processConfirmationStatus : existing.processConfirmationStatus;
  const nextProcessConfirmedBy =
    data.processConfirmedBy !== undefined ? data.processConfirmedBy : existing.processConfirmedBy;
  const nextCustomsConfirmationStatus =
    data.customsConfirmationStatus !== undefined ? data.customsConfirmationStatus : existing.customsConfirmationStatus;
  const nextCustomsConfirmedBy =
    data.customsConfirmedBy !== undefined ? data.customsConfirmedBy : existing.customsConfirmedBy;
  const nextSubmittedToCustoms =
    data.submittedToCustoms !== undefined ? data.submittedToCustoms : existing.submittedToCustoms;
  const nextCustomsSubmittedAt =
    data.customsSubmittedAt !== undefined ? data.customsSubmittedAt : existing.customsSubmittedAt;

  assertConfirmationPerson(nextProcessConfirmationStatus, nextProcessConfirmedBy, "工艺确认");
  assertConfirmationPerson(nextCustomsConfirmationStatus, nextCustomsConfirmedBy, "关务确认");
  assertCustomsSubmittedAt(nextSubmittedToCustoms, nextCustomsSubmittedAt);
  await ensureUserExists(nextProcessConfirmedBy, "工艺确认人");
  await ensureUserExists(nextCustomsConfirmedBy, "关务确认人");

  const item = await prisma.consumption.update({
    where: { id },
    data,
    include: getConsumptionInclude(),
  });
  const userById = await getConfirmationUsers([item]);

  ok(res, serializeConsumption(item, userById), "单耗已更新");
}

async function deleteConsumption(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.consumption.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "单耗不存在");

  const item = await prisma.consumption.update({
    where: { id },
    data: {
      status: "作废",
      deletedAt: new Date(),
    },
    include: getConsumptionInclude(),
  });
  const userById = await getConfirmationUsers([item]);

  ok(res, serializeConsumption(item, userById), "单耗已停用");
}

async function handleConsumptionApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/consumptions`) {
    if (req.method === "GET") return listConsumptions(req, res, url);
    if (req.method === "POST") return createConsumption(req, res, readJson);
  }

  const consumptionMatch = path.match(new RegExp(`^${apiPrefix}/consumptions/([^/]+)$`));
  if (consumptionMatch) {
    if (req.method === "GET") return getConsumption(req, res, consumptionMatch[1]);
    if (req.method === "PATCH") return updateConsumption(req, res, consumptionMatch[1], readJson);
    if (req.method === "DELETE") return deleteConsumption(req, res, consumptionMatch[1]);
  }

  return false;
}

module.exports = {
  handleConsumptionApi,
};
