const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { getAuthenticatedUser, ensureRole, USER_ROLES } = require("./auth");
const { requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const STATUS_ENABLED = "启用";
const STATUS_DISABLED = "停用";
const PROJECT_MATERIAL_BOUNDARY_NOTE =
  "项目物料清单用于管理项目维度物料范围。国产锰料可作为国产非保税主料纳入项目物料、采购准备、生产投入参考、质检和标签/PDA字段依据，但不参与保税扣减，不影响手册余额，不影响进口料件倒挂预警，不生成库存流水，也不是采购订单或海关正式申报。";

const FILTER_FIELDS = {
  projectId: "projectId",
  manualId: "manualId",
  salesOrderId: "salesOrderId",
  productItemId: "productItemId",
  materialId: "materialId",
  materialRole: "materialRole",
  materialControlType: "materialControlType",
  bondedAttribute: "bondedAttribute",
  includedInManual: "includedInManual",
  affectsManualBalance: "affectsManualBalance",
  affectsBondedDeduction: "affectsBondedDeduction",
  participatesInProcurementCalculation: "participatesInProcurementCalculation",
  participatesInProductionInput: "participatesInProductionInput",
  participatesInQualityInspection: "participatesInQualityInspection",
  participatesInLabelTrace: "participatesInLabelTrace",
  status: "status",
};

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function parseBooleanValue(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return false;
  if (typeof value === "boolean") return value;
  if (["true", "1", "是", "yes", "Y"].includes(String(value))) return true;
  if (["false", "0", "否", "no", "N"].includes(String(value))) return false;
  businessError(`${label}必须是是/否或 true/false`);
}

function parseOptionalNonNegative(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) businessError(`${label}必须是大于或等于 0 的数字`);
  return number;
}

function requireSelection(body, field, label, mode) {
  if (mode === "update" && body[field] === undefined) return undefined;
  const value = cleanText(body[field]);
  if (!value) businessError(`请选择${label}`);
  return value;
}

function optionalSelection(body, field) {
  if (body[field] === undefined) return undefined;
  return nullableText(body[field]);
}

function optionalText(body, field) {
  if (body[field] === undefined) return undefined;
  return nullableText(body[field]);
}

function normalizeDomesticManganeseDefaults(overrides = {}) {
  return {
    projectId: "",
    manualId: null,
    salesOrderId: null,
    productItemId: null,
    materialId: "",
    materialRole: "国产主料",
    materialControlType: "国产非保税主料",
    bondedAttribute: "domestic_non_bonded",
    sourceType: "国内采购",
    includedInManual: false,
    affectsManualBalance: false,
    affectsBondedDeduction: false,
    participatesInProcurementCalculation: true,
    participatesInProductionInput: true,
    participatesInQualityInspection: true,
    participatesInLabelTrace: true,
    estimatedUnitConsumption: null,
    estimatedLossRate: null,
    safetyBufferQuantity: null,
    plannedQuantity: null,
    unit: "千克",
    complianceNote:
      "国产锰料不参与进料加工保税料件扣减，不影响手册余额，仅用于项目物料、生产投入和质量追溯。",
    usageNote: "作为三元材料项目国产主料纳入项目物料。",
    remark: null,
    status: STATUS_ENABLED,
    ...overrides,
  };
}

function validateProjectMaterialPayload(body = {}, options = {}) {
  const mode = options.mode || "create";
  const data = {};

  data.projectId = requireSelection(body, "projectId", "项目", mode);
  data.materialId = requireSelection(body, "materialId", "料件", mode);

  for (const field of ["manualId", "salesOrderId", "productItemId"]) {
    const value = optionalSelection(body, field);
    if (value !== undefined) data[field] = value;
  }

  for (const [field, label, defaultValue] of [
    ["materialRole", "物料角色", "国产主料"],
    ["materialControlType", "物料管控属性", "国产非保税主料"],
    ["bondedAttribute", "保税属性", "domestic_non_bonded"],
    ["sourceType", "来源类型", "国内采购"],
    ["unit", "单位", "千克"],
  ]) {
    if (mode === "update" && body[field] === undefined) continue;
    const value = cleanText(body[field]) || defaultValue;
    if (!value) businessError(`请填写${label}`);
    data[field] = value;
  }

  for (const [field, label] of [
    ["includedInManual", "是否纳入手册"],
    ["affectsManualBalance", "是否影响手册余额"],
    ["affectsBondedDeduction", "是否影响保税扣减"],
    ["participatesInProcurementCalculation", "是否参与采购测算"],
    ["participatesInProductionInput", "是否参与生产投入"],
    ["participatesInQualityInspection", "是否参与质检"],
    ["participatesInLabelTrace", "是否参与标签/PDA追溯"],
  ]) {
    const parsed = parseBooleanValue(body[field], label);
    if (parsed !== undefined) data[field] = parsed;
  }

  for (const [field, label] of [
    ["estimatedUnitConsumption", "预计单位用量"],
    ["estimatedLossRate", "预计损耗率"],
    ["safetyBufferQuantity", "安全余量"],
    ["plannedQuantity", "计划项目用量"],
  ]) {
    const parsed = parseOptionalNonNegative(body[field], label);
    if (parsed !== undefined) data[field] = parsed;
  }

  for (const field of ["complianceNote", "usageNote", "remark", "status"]) {
    const value = optionalText(body, field);
    if (value !== undefined) data[field] = value;
  }

  Object.keys(data).forEach((field) => {
    if (data[field] === undefined) delete data[field];
  });
  if (mode === "create") data.status = data.status || STATUS_ENABLED;
  return data;
}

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

function parseFilterValue(field, value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (
    [
      "includedInManual",
      "affectsManualBalance",
      "affectsBondedDeduction",
      "participatesInProcurementCalculation",
      "participatesInProductionInput",
      "participatesInQualityInspection",
      "participatesInLabelTrace",
    ].includes(field)
  ) {
    return parseBooleanValue(value, field);
  }
  return cleanText(value);
}

function buildProjectMaterialListWhere(url) {
  const where = { deletedAt: null };
  const keyword = cleanText(url.searchParams.get("keyword"));
  if (keyword) {
    where.OR = [
      { materialRole: { contains: keyword } },
      { materialControlType: { contains: keyword } },
      { bondedAttribute: { contains: keyword } },
      { sourceType: { contains: keyword } },
      { complianceNote: { contains: keyword } },
      { usageNote: { contains: keyword } },
      { remark: { contains: keyword } },
      { material: { is: { name: { contains: keyword } } } },
      { material: { is: { code: { contains: keyword } } } },
      { material: { is: { materialType: { contains: keyword } } } },
      { material: { is: { materialSource: { contains: keyword } } } },
      { productItem: { is: { name: { contains: keyword } } } },
      { productItem: { is: { code: { contains: keyword } } } },
      { manual: { is: { manualNo: { contains: keyword } } } },
      { salesOrder: { is: { orderNo: { contains: keyword } } } },
      { project: { is: { name: { contains: keyword } } } },
      { project: { is: { code: { contains: keyword } } } },
    ];
  }

  for (const [param, field] of Object.entries(FILTER_FIELDS)) {
    const parsed = parseFilterValue(field, url.searchParams.get(param));
    if (parsed !== undefined) where[field] = parsed;
  }
  return where;
}

function getProjectMaterialPermission(action = "view") {
  if (action === "view") return "page.project-materials";
  return `action.projectMaterials.${action}`;
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function ensureOptionalReference(model, id, label) {
  if (!id) return null;
  const item = await prisma[model].findFirst({ where: { id, deletedAt: null } });
  if (!item) businessError(`${label}不存在或已停用`, 400, "INVALID_REFERENCE");
  return item;
}

async function validateReferences(data) {
  await ensureOptionalReference("project", data.projectId, "项目");
  await ensureOptionalReference("processingManual", data.manualId, "关联手册");
  await ensureOptionalReference("salesOrder", data.salesOrderId, "关联销售订单");
  await ensureOptionalReference("productItem", data.productItemId, "关联成品/中间品");
  await ensureOptionalReference("material", data.materialId, "料件");
}

async function ensureDuplicateScope(data, currentId) {
  const existing = await findDuplicateProjectMaterial({
    projectId: data.projectId,
    manualId: data.manualId || null,
    salesOrderId: data.salesOrderId || null,
    productItemId: data.productItemId || null,
    materialId: data.materialId,
  }, currentId);
  if (existing) businessError("同一项目/手册/订单/成品下已存在该料件", 409, "DUPLICATE_PROJECT_MATERIAL");
}

function decimalToNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function serializeRelated(item, type) {
  if (!item) return null;
  if (type === "project") return { id: item.id, code: item.code, name: item.name, customerName: item.customer?.name || null, status: item.status };
  if (type === "manual") return { id: item.id, manualNo: item.manualNo, status: item.status };
  if (type === "salesOrder") return { id: item.id, orderNo: item.orderNo, orderStatus: item.orderStatus, status: item.status };
  if (type === "productItem") return { id: item.id, code: item.code, name: item.name, unit: item.unit, includedInManual: item.includedInManual };
  if (type === "material") {
    return {
      id: item.id,
      code: item.code,
      name: item.name,
      materialType: item.materialType,
      materialSource: item.materialSource,
      unit: item.unit,
      includedInManual: item.includedInManual,
      status: item.status,
    };
  }
  return { id: item.id };
}

function serializeProjectMaterialItem(item) {
  if (!item) return null;
  return {
    ...item,
    estimatedUnitConsumption: decimalToNumber(item.estimatedUnitConsumption),
    estimatedLossRate: decimalToNumber(item.estimatedLossRate),
    safetyBufferQuantity: decimalToNumber(item.safetyBufferQuantity),
    plannedQuantity: decimalToNumber(item.plannedQuantity),
    project: serializeRelated(item.project, "project"),
    manual: serializeRelated(item.manual, "manual"),
    salesOrder: serializeRelated(item.salesOrder, "salesOrder"),
    productItem: serializeRelated(item.productItem, "productItem"),
    material: serializeRelated(item.material, "material"),
    boundaryNote: PROJECT_MATERIAL_BOUNDARY_NOTE,
  };
}

const PROJECT_MATERIAL_INCLUDE = {
  project: { include: { customer: true } },
  manual: true,
  salesOrder: true,
  productItem: true,
  material: true,
};

const PROJECT_MATERIAL_MUTABLE_FIELDS = [
  "projectId",
  "manualId",
  "salesOrderId",
  "productItemId",
  "materialId",
  "materialRole",
  "materialControlType",
  "bondedAttribute",
  "sourceType",
  "includedInManual",
  "affectsManualBalance",
  "affectsBondedDeduction",
  "participatesInProcurementCalculation",
  "participatesInProductionInput",
  "participatesInQualityInspection",
  "participatesInLabelTrace",
  "estimatedUnitConsumption",
  "estimatedLossRate",
  "safetyBufferQuantity",
  "plannedQuantity",
  "unit",
  "complianceNote",
  "usageNote",
  "remark",
  "status",
  "updatedById",
  "updatedBy",
  "deletedAt",
];

function buildProjectMaterialDuplicateWhere(scope, currentId) {
  const where = {
    deletedAt: null,
    projectId: scope.projectId,
    manualId: scope.manualId || null,
    salesOrderId: scope.salesOrderId || null,
    productItemId: scope.productItemId || null,
    materialId: scope.materialId,
  };
  if (currentId) where.id = { not: currentId };
  return where;
}

async function findProjectMaterialById(id) {
  return prisma.projectMaterialItem.findFirst({
    where: { id, deletedAt: null },
    include: PROJECT_MATERIAL_INCLUDE,
  });
}

async function findDuplicateProjectMaterial(scope, currentId) {
  return prisma.projectMaterialItem.findFirst({
    where: buildProjectMaterialDuplicateWhere(scope, currentId),
    select: { id: true },
  });
}

function buildProjectMaterialCreateData(data) {
  return {
    projectId: data.projectId,
    manualId: data.manualId || null,
    salesOrderId: data.salesOrderId || null,
    productItemId: data.productItemId || null,
    materialId: data.materialId,
    materialRole: data.materialRole,
    materialControlType: data.materialControlType,
    bondedAttribute: data.bondedAttribute,
    sourceType: data.sourceType,
    includedInManual: data.includedInManual,
    affectsManualBalance: data.affectsManualBalance,
    affectsBondedDeduction: data.affectsBondedDeduction,
    participatesInProcurementCalculation: data.participatesInProcurementCalculation,
    participatesInProductionInput: data.participatesInProductionInput,
    participatesInQualityInspection: data.participatesInQualityInspection,
    participatesInLabelTrace: data.participatesInLabelTrace,
    estimatedUnitConsumption: data.estimatedUnitConsumption,
    estimatedLossRate: data.estimatedLossRate,
    safetyBufferQuantity: data.safetyBufferQuantity,
    plannedQuantity: data.plannedQuantity,
    unit: data.unit,
    complianceNote: data.complianceNote,
    usageNote: data.usageNote,
    remark: data.remark,
    status: data.status || STATUS_ENABLED,
    createdById: data.createdById || null,
    updatedById: data.updatedById || null,
    createdBy: data.createdBy || null,
    updatedBy: data.updatedBy || null,
  };
}

function buildProjectMaterialUpdateData(data) {
  const updateData = {};
  for (const field of PROJECT_MATERIAL_MUTABLE_FIELDS) {
    if (data[field] !== undefined) updateData[field] = data[field];
  }
  return updateData;
}

async function createProjectMaterial(data) {
  return prisma.projectMaterialItem.create({
    data: buildProjectMaterialCreateData(data),
    include: PROJECT_MATERIAL_INCLUDE,
  });
}

async function updateProjectMaterial(id, data) {
  return prisma.projectMaterialItem.update({
    where: { id },
    data: buildProjectMaterialUpdateData(data),
    include: PROJECT_MATERIAL_INCLUDE,
  });
}

async function listItems(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getProjectMaterialPermission("view"));
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildProjectMaterialListWhere(url);
  const [items, total] = await Promise.all([
    prisma.projectMaterialItem.findMany({
      where,
      include: PROJECT_MATERIAL_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.projectMaterialItem.count({ where }),
  ]);
  ok(res, {
    items: items.map(serializeProjectMaterialItem),
    page,
    pageSize,
    total,
    boundaryNote: PROJECT_MATERIAL_BOUNDARY_NOTE,
  });
}

async function getItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getProjectMaterialPermission("view"));
  const item = await findProjectMaterialById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "项目物料不存在");
  ok(res, serializeProjectMaterialItem(item));
}

async function createItem(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getProjectMaterialPermission("create"));
  const data = validateProjectMaterialPayload(await readJson(req), { mode: "create" });
  await validateReferences(data);
  await ensureDuplicateScope(data);
  data.createdBy = user.email;
  data.updatedBy = user.email;
  data.createdById = user.id;
  data.updatedById = user.id;

  const item = await createProjectMaterial(data);
  await safeRecordOperationLog({
    req,
    user,
    module: "project-materials",
    operationType: "新增",
    actionCode: getProjectMaterialPermission("create"),
    actionName: "新增项目物料",
    targetType: "projectMaterialItem",
    targetId: item.id,
    targetCode: item.material?.code || item.materialId,
    result: "成功",
  });
  ok(res, serializeProjectMaterialItem(item), "项目物料已创建");
}

async function updateItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getProjectMaterialPermission("edit"));
  const existing = await findProjectMaterialById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "项目物料不存在");
  const data = validateProjectMaterialPayload(await readJson(req), { mode: "update" });
  const duplicateData = { ...existing, ...data };
  await validateReferences(data);
  await ensureDuplicateScope(duplicateData, id);
  data.updatedBy = user.email;
  data.updatedById = user.id;

  const item = await updateProjectMaterial(id, data);
  await safeRecordOperationLog({
    req,
    user,
    module: "project-materials",
    operationType: "编辑",
    actionCode: getProjectMaterialPermission("edit"),
    actionName: "编辑项目物料",
    targetType: "projectMaterialItem",
    targetId: item.id,
    targetCode: item.material?.code || item.materialId,
    result: "成功",
  });
  ok(res, serializeProjectMaterialItem(item), "项目物料已更新");
}

async function disableItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getProjectMaterialPermission("disable"));
  const existing = await findProjectMaterialById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "项目物料不存在");
  const item = await updateProjectMaterial(id, {
    status: STATUS_DISABLED,
    deletedAt: new Date(),
    updatedBy: user.email,
    updatedById: user.id,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "project-materials",
    operationType: "停用",
    actionCode: getProjectMaterialPermission("disable"),
    actionName: "停用项目物料",
    targetType: "projectMaterialItem",
    targetId: item.id,
    targetCode: item.material?.code || item.materialId,
    result: "成功",
  });
  ok(res, serializeProjectMaterialItem(item), "项目物料已停用");
}

async function summary(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getProjectMaterialPermission("view"));
  const items = await prisma.projectMaterialItem.findMany({
    where: buildProjectMaterialListWhere(url),
    include: PROJECT_MATERIAL_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  ok(res, {
    items: items.map(serializeProjectMaterialItem),
    total: items.length,
    domesticNonBondedCount: items.filter((item) => item.bondedAttribute === "domestic_non_bonded").length,
    boundaryNote: PROJECT_MATERIAL_BOUNDARY_NOTE,
  });
}

async function handleProjectMaterialApi(req, res, path, url, readJson, apiPrefix = "/api/v1") {
  const base = `${apiPrefix}/project-materials`;
  if (path === base) {
    if (req.method === "GET") return listItems(req, res, url);
    if (req.method === "POST") return createItem(req, res, readJson);
  }
  if (path === `${base}/summary` && req.method === "GET") return summary(req, res, url);

  const match = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (match) {
    if (req.method === "GET") return getItem(req, res, match[1]);
    if (req.method === "PATCH") return updateItem(req, res, match[1], readJson);
    if (req.method === "DELETE") return disableItem(req, res, match[1]);
  }
  return false;
}

module.exports = {
  PROJECT_MATERIAL_BOUNDARY_NOTE,
  buildProjectMaterialDuplicateWhere,
  buildProjectMaterialListWhere,
  getProjectMaterialPermission,
  handleProjectMaterialApi,
  normalizeDomesticManganeseDefaults,
  serializeProjectMaterialItem,
  validateProjectMaterialPayload,
};
