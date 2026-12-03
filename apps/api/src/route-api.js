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

function requiredInteger(body, field, label) {
  const value = Number(body[field]);
  if (!Number.isInteger(value)) {
    const error = new Error(`${label}必须是整数`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function optionalInteger(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return undefined;
  return requiredInteger(body, field, label);
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function ensureProductExists(id) {
  const product = await prisma.productItem.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });

  if (!product) {
    const error = new Error("适用产品不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_PRODUCT";
    throw error;
  }
}

async function ensureRouteTemplateExists(id) {
  const template = await prisma.routeTemplate.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });

  if (!template) {
    const error = new Error("路径模板不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_ROUTE_TEMPLATE";
    throw error;
  }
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

function assertParticleRatio(isPhysicalMixing, particleRatio) {
  if (isPhysicalMixing && !String(particleRatio || "").trim()) {
    const error = new Error("物理混合节点请填写大小颗粒配比");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

function serializeProductSummary(product) {
  if (!product) return null;
  return {
    id: product.id,
    code: product.code,
    name: product.name,
    itemType: product.itemType,
    particleType: product.particleType,
    isExportFinishedProduct: product.isExportFinishedProduct,
    status: product.status,
  };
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

function serializeRouteTemplateSummary(template) {
  if (!template) return null;
  return {
    id: template.id,
    name: template.name,
    applicableProductId: template.applicableProductId,
    status: template.status,
  };
}

function serializeRouteStep(step) {
  return {
    id: step.id,
    routeTemplateId: step.routeTemplateId,
    routeTemplate: serializeRouteTemplateSummary(step.routeTemplate),
    processStage: step.processStage,
    sequence: step.sequence,
    processingLocation: step.processingLocation,
    processingEnterprise: step.processingEnterprise,
    isOutsourcedNode: step.isOutsourcedNode,
    inputMaterialNote: step.inputMaterialNote,
    outputMaterialNote: step.outputMaterialNote,
    intermediateItemType: step.intermediateItemType,
    particleType: step.particleType,
    isPhysicalMixing: step.isPhysicalMixing,
    particleRatio: step.particleRatio,
    involvesBondedSupervision: step.involvesBondedSupervision,
    filingDescription: step.filingDescription,
    status: step.status,
    createdAt: step.createdAt,
    updatedAt: step.updatedAt,
  };
}

function serializeRouteTemplate(template, includeSteps = false) {
  return {
    id: template.id,
    name: template.name,
    applicableProductId: template.applicableProductId,
    applicableProduct: serializeProductSummary(template.applicableProduct),
    status: template.status,
    remark: template.remark,
    ...(includeSteps ? { steps: (template.steps || []).map(serializeRouteStep) } : {}),
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}

function serializeFlowRecord(record) {
  return {
    id: record.id,
    manualId: record.manualId,
    manual: serializeManualSummary(record.manual),
    routeTemplateId: record.routeTemplateId,
    routeTemplate: serializeRouteTemplateSummary(record.routeTemplate),
    flowStage: record.flowStage,
    processingEnterprise: record.processingEnterprise,
    inputMaterialNote: record.inputMaterialNote,
    outputMaterialNote: record.outputMaterialNote,
    isOutsourcedProcessing: record.isOutsourcedProcessing,
    involvesBondedSupervision: record.involvesBondedSupervision,
    consumptionVersion: record.consumptionVersion,
    simplifiedQuantityNote: record.simplifiedQuantityNote,
    remark: record.remark,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function getTemplateInclude(includeSteps = false) {
  return {
    applicableProduct: true,
    ...(includeSteps
      ? {
          steps: {
            where: { deletedAt: null },
            orderBy: { sequence: "asc" },
          },
        }
      : {}),
  };
}

async function listRouteTemplates(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), ["name", "status", "remark"]);

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("productId") ? { applicableProductId: url.searchParams.get("productId") } : {}),
    ...(url.searchParams.get("applicableProductId")
      ? { applicableProductId: url.searchParams.get("applicableProductId") }
      : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.routeTemplate.findMany({
      where,
      include: getTemplateInclude(false),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.routeTemplate.count({ where }),
  ]);

  ok(res, {
    items: items.map((item) => serializeRouteTemplate(item)),
    page,
    pageSize,
    total,
  });
}

async function createRouteTemplate(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const applicableProductId = requiredString(body, "applicableProductId", "适用产品");
  await ensureProductExists(applicableProductId);

  const item = await prisma.routeTemplate.create({
    data: {
      name: requiredString(body, "name", "模板名称"),
      applicableProductId,
      status: requiredString(body, "status", "状态"),
      remark: optionalString(body, "remark"),
    },
    include: getTemplateInclude(false),
  });

  ok(res, serializeRouteTemplate(item), "路径模板已创建");
}

async function getRouteTemplate(req, res, id) {
  await requireLogin(req);
  const item = await prisma.routeTemplate.findFirst({
    where: { id, deletedAt: null },
    include: getTemplateInclude(true),
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "路径模板不存在");
  ok(res, serializeRouteTemplate(item, true));
}

async function updateRouteTemplate(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.routeTemplate.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "路径模板不存在");

  const data = {};
  for (const field of ["name", "status"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  if (body.applicableProductId !== undefined) {
    data.applicableProductId = requiredString(body, "applicableProductId", "适用产品");
    await ensureProductExists(data.applicableProductId);
  }

  const item = await prisma.routeTemplate.update({
    where: { id },
    data,
    include: getTemplateInclude(false),
  });

  ok(res, serializeRouteTemplate(item), "路径模板已更新");
}

async function deleteRouteTemplate(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.routeTemplate.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "路径模板不存在");

  const item = await prisma.routeTemplate.update({
    where: { id },
    data: {
      status: "停用",
      deletedAt: new Date(),
    },
    include: getTemplateInclude(false),
  });

  ok(res, serializeRouteTemplate(item), "路径模板已停用");
}

async function listRouteSteps(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), [
    "processStage",
    "processingLocation",
    "processingEnterprise",
    "inputMaterialNote",
    "outputMaterialNote",
    "intermediateItemType",
    "particleType",
    "particleRatio",
    "filingDescription",
    "status",
  ]);
  const isOutsourced = getBooleanParam(url, "isOutsourced");
  const isBonded = getBooleanParam(url, "isBonded");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("templateId") ? { routeTemplateId: url.searchParams.get("templateId") } : {}),
    ...(url.searchParams.get("routeTemplateId") ? { routeTemplateId: url.searchParams.get("routeTemplateId") } : {}),
    ...(url.searchParams.get("stage") ? { processStage: url.searchParams.get("stage") } : {}),
    ...(url.searchParams.get("processor") ? { processingEnterprise: url.searchParams.get("processor") } : {}),
    ...(isOutsourced === undefined ? {} : { isOutsourcedNode: isOutsourced }),
    ...(isBonded === undefined ? {} : { involvesBondedSupervision: isBonded }),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.routeTemplateStep.findMany({
      where,
      include: { routeTemplate: true },
      orderBy: [{ routeTemplateId: "asc" }, { sequence: "asc" }],
      skip,
      take,
    }),
    prisma.routeTemplateStep.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeRouteStep),
    page,
    pageSize,
    total,
  });
}

async function createRouteStep(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const routeTemplateId = requiredString(body, "routeTemplateId", "所属路径模板");
  const isPhysicalMixing =
    body.isPhysicalMixing === undefined ? false : requiredBoolean(body, "isPhysicalMixing", "是否物理混合");
  const particleRatio = optionalString(body, "particleRatio");

  await ensureRouteTemplateExists(routeTemplateId);
  assertParticleRatio(isPhysicalMixing, particleRatio);

  const item = await prisma.routeTemplateStep.create({
    data: {
      routeTemplateId,
      processStage: requiredString(body, "processStage", "工艺阶段"),
      sequence: requiredInteger(body, "sequence", "加工顺序"),
      processingLocation: requiredString(body, "processingLocation", "加工地点"),
      processingEnterprise: requiredString(body, "processingEnterprise", "加工企业"),
      isOutsourcedNode: requiredBoolean(body, "isOutsourcedNode", "是否外发加工节点"),
      inputMaterialNote: requiredString(body, "inputMaterialNote", "投入物料"),
      outputMaterialNote: requiredString(body, "outputMaterialNote", "产出物料"),
      intermediateItemType: optionalString(body, "intermediateItemType"),
      particleType: requiredString(body, "particleType", "大小颗粒类型"),
      isPhysicalMixing,
      particleRatio,
      involvesBondedSupervision: requiredBoolean(body, "involvesBondedSupervision", "是否涉及保税监管"),
      filingDescription: requiredString(body, "filingDescription", "备案说明"),
      status: requiredString(body, "status", "状态"),
    },
    include: { routeTemplate: true },
  });

  ok(res, serializeRouteStep(item), "路径步骤已创建");
}

async function getRouteStep(req, res, id) {
  await requireLogin(req);
  const item = await prisma.routeTemplateStep.findFirst({
    where: { id, deletedAt: null },
    include: { routeTemplate: true },
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "路径步骤不存在");
  ok(res, serializeRouteStep(item));
}

async function updateRouteStep(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.routeTemplateStep.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "路径步骤不存在");

  const data = {};
  for (const field of [
    "processStage",
    "processingLocation",
    "processingEnterprise",
    "inputMaterialNote",
    "outputMaterialNote",
    "particleType",
    "filingDescription",
    "status",
  ]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["intermediateItemType", "particleRatio"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.routeTemplateId !== undefined) {
    data.routeTemplateId = requiredString(body, "routeTemplateId", "所属路径模板");
    await ensureRouteTemplateExists(data.routeTemplateId);
  }
  if (body.sequence !== undefined) data.sequence = optionalInteger(body, "sequence", "加工顺序");
  if (body.isOutsourcedNode !== undefined) {
    data.isOutsourcedNode = optionalBoolean(body, "isOutsourcedNode", "是否外发加工节点");
  }
  if (body.isPhysicalMixing !== undefined) {
    data.isPhysicalMixing = optionalBoolean(body, "isPhysicalMixing", "是否物理混合");
  }
  if (body.involvesBondedSupervision !== undefined) {
    data.involvesBondedSupervision = optionalBoolean(body, "involvesBondedSupervision", "是否涉及保税监管");
  }

  const nextIsPhysicalMixing =
    data.isPhysicalMixing !== undefined ? data.isPhysicalMixing : existing.isPhysicalMixing;
  const nextParticleRatio = data.particleRatio !== undefined ? data.particleRatio : existing.particleRatio;
  assertParticleRatio(nextIsPhysicalMixing, nextParticleRatio);

  const item = await prisma.routeTemplateStep.update({
    where: { id },
    data,
    include: { routeTemplate: true },
  });

  ok(res, serializeRouteStep(item), "路径步骤已更新");
}

async function deleteRouteStep(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.routeTemplateStep.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "路径步骤不存在");

  const item = await prisma.routeTemplateStep.update({
    where: { id },
    data: {
      status: "停用",
      deletedAt: new Date(),
    },
    include: { routeTemplate: true },
  });

  ok(res, serializeRouteStep(item), "路径步骤已停用");
}

async function listFlowRecords(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"), [
    "flowStage",
    "processingEnterprise",
    "inputMaterialNote",
    "outputMaterialNote",
    "consumptionVersion",
    "simplifiedQuantityNote",
    "remark",
  ]);
  const isOutsourced = getBooleanParam(url, "isOutsourced");
  const isBonded = getBooleanParam(url, "isBonded");

  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("templateId") ? { routeTemplateId: url.searchParams.get("templateId") } : {}),
    ...(url.searchParams.get("routeTemplateId") ? { routeTemplateId: url.searchParams.get("routeTemplateId") } : {}),
    ...(url.searchParams.get("stage") ? { flowStage: url.searchParams.get("stage") } : {}),
    ...(url.searchParams.get("processor") ? { processingEnterprise: url.searchParams.get("processor") } : {}),
    ...(isOutsourced === undefined ? {} : { isOutsourcedProcessing: isOutsourced }),
    ...(isBonded === undefined ? {} : { involvesBondedSupervision: isBonded }),
  };

  const [items, total] = await Promise.all([
    prisma.manualFlowRecord.findMany({
      where,
      include: {
        manual: true,
        routeTemplate: true,
      },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.manualFlowRecord.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeFlowRecord),
    page,
    pageSize,
    total,
  });
}

async function createFlowRecord(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const manualId = requiredString(body, "manualId", "所属手册");
  const routeTemplateId = requiredString(body, "routeTemplateId", "关联路径模板");

  await ensureManualExists(manualId);
  await ensureRouteTemplateExists(routeTemplateId);

  const item = await prisma.manualFlowRecord.create({
    data: {
      manualId,
      routeTemplateId,
      flowStage: requiredString(body, "flowStage", "流向阶段"),
      processingEnterprise: requiredString(body, "processingEnterprise", "加工企业"),
      inputMaterialNote: requiredString(body, "inputMaterialNote", "投入物料说明"),
      outputMaterialNote: requiredString(body, "outputMaterialNote", "产出物料说明"),
      isOutsourcedProcessing: requiredBoolean(body, "isOutsourcedProcessing", "是否外发加工"),
      involvesBondedSupervision: requiredBoolean(body, "involvesBondedSupervision", "是否涉及保税监管"),
      consumptionVersion: optionalString(body, "consumptionVersion"),
      simplifiedQuantityNote: optionalString(body, "simplifiedQuantityNote"),
      remark: optionalString(body, "remark"),
    },
    include: {
      manual: true,
      routeTemplate: true,
    },
  });

  ok(res, serializeFlowRecord(item), "手册物料流向记录已创建");
}

async function getFlowRecord(req, res, id) {
  await requireLogin(req);
  const item = await prisma.manualFlowRecord.findFirst({
    where: { id, deletedAt: null },
    include: {
      manual: true,
      routeTemplate: true,
    },
  });

  if (!item) return fail(res, 404, "NOT_FOUND", "手册物料流向记录不存在");
  ok(res, serializeFlowRecord(item));
}

async function updateFlowRecord(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.manualFlowRecord.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "手册物料流向记录不存在");

  const data = {};
  for (const field of ["flowStage", "processingEnterprise", "inputMaterialNote", "outputMaterialNote"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["consumptionVersion", "simplifiedQuantityNote", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.manualId !== undefined) {
    data.manualId = requiredString(body, "manualId", "所属手册");
    await ensureManualExists(data.manualId);
  }
  if (body.routeTemplateId !== undefined) {
    data.routeTemplateId = requiredString(body, "routeTemplateId", "关联路径模板");
    await ensureRouteTemplateExists(data.routeTemplateId);
  }
  if (body.isOutsourcedProcessing !== undefined) {
    data.isOutsourcedProcessing = optionalBoolean(body, "isOutsourcedProcessing", "是否外发加工");
  }
  if (body.involvesBondedSupervision !== undefined) {
    data.involvesBondedSupervision = optionalBoolean(body, "involvesBondedSupervision", "是否涉及保税监管");
  }

  const item = await prisma.manualFlowRecord.update({
    where: { id },
    data,
    include: {
      manual: true,
      routeTemplate: true,
    },
  });

  ok(res, serializeFlowRecord(item), "手册物料流向记录已更新");
}

async function deleteFlowRecord(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.manualFlowRecord.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "手册物料流向记录不存在");

  const item = await prisma.manualFlowRecord.update({
    where: { id },
    data: {
      deletedAt: new Date(),
    },
    include: {
      manual: true,
      routeTemplate: true,
    },
  });

  ok(res, serializeFlowRecord(item), "手册物料流向记录已停用");
}

async function handleRouteApi(req, res, path, url, readJson, apiPrefix) {
  if (path === `${apiPrefix}/route-templates`) {
    if (req.method === "GET") return listRouteTemplates(req, res, url);
    if (req.method === "POST") return createRouteTemplate(req, res, readJson);
  }

  const routeTemplateMatch = path.match(new RegExp(`^${apiPrefix}/route-templates/([^/]+)$`));
  if (routeTemplateMatch) {
    if (req.method === "GET") return getRouteTemplate(req, res, routeTemplateMatch[1]);
    if (req.method === "PATCH") return updateRouteTemplate(req, res, routeTemplateMatch[1], readJson);
    if (req.method === "DELETE") return deleteRouteTemplate(req, res, routeTemplateMatch[1]);
  }

  if (path === `${apiPrefix}/route-template-steps`) {
    if (req.method === "GET") return listRouteSteps(req, res, url);
    if (req.method === "POST") return createRouteStep(req, res, readJson);
  }

  const routeStepMatch = path.match(new RegExp(`^${apiPrefix}/route-template-steps/([^/]+)$`));
  if (routeStepMatch) {
    if (req.method === "GET") return getRouteStep(req, res, routeStepMatch[1]);
    if (req.method === "PATCH") return updateRouteStep(req, res, routeStepMatch[1], readJson);
    if (req.method === "DELETE") return deleteRouteStep(req, res, routeStepMatch[1]);
  }

  if (path === `${apiPrefix}/manual-flow-records`) {
    if (req.method === "GET") return listFlowRecords(req, res, url);
    if (req.method === "POST") return createFlowRecord(req, res, readJson);
  }

  const flowRecordMatch = path.match(new RegExp(`^${apiPrefix}/manual-flow-records/([^/]+)$`));
  if (flowRecordMatch) {
    if (req.method === "GET") return getFlowRecord(req, res, flowRecordMatch[1]);
    if (req.method === "PATCH") return updateFlowRecord(req, res, flowRecordMatch[1], readJson);
    if (req.method === "DELETE") return deleteFlowRecord(req, res, flowRecordMatch[1]);
  }

  return false;
}

module.exports = {
  handleRouteApi,
};
