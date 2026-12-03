const { prisma } = require("./db");
const { ok, fail } = require("./response");
const {
  decimalToNumber,
  ensureConsumptionExists,
  ensureManualExists,
  ensureMaterialExists,
  ensureProductItemExists,
  ensureRouteTemplateExists,
  ensureUserExists,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  parsePagination,
  requireLogin,
  requiredString,
  serializeConsumption,
  serializeInventoryMovement,
  serializeManual,
  serializeMaterial,
  serializeProductItem,
  serializeRouteTemplate,
  serializeUser,
} = require("./p1-quantity-utils");
const {
  buildProductionMovementNo,
  confirmProductionCustomsWithInventory,
} = require("./p1-production-customs-confirm-service");
const { requirePermission } = require("./access-control-service");
const { safeRecordBusinessLog } = require("./audit-log-service");

const CLOSED_STATUSES = ["异常", "作废"];
const FINAL_STATUSES = ["已确认", "异常", "作废"];
const INPUT_ITEM_KINDS = ["material", "product_item"];

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function getKeywordWhere(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: [
      { productionNo: { contains: value } },
      { productionBatchNo: { contains: value } },
      { productionStage: { contains: value } },
      { status: { contains: value } },
      { lossReason: { contains: value } },
      { remark: { contains: value } },
    ],
  };
}

function getNamedDateRangeFilter(url, field, fromName, toName, label) {
  const dateFrom = url.searchParams.get(fromName);
  const dateTo = url.searchParams.get(toName);
  if (!dateFrom && !dateTo) return {};

  const range = {};
  if (dateFrom) {
    const from = new Date(dateFrom);
    if (Number.isNaN(from.getTime())) businessError(`${label}开始日期不是有效日期`);
    range.gte = from;
  }
  if (dateTo) {
    const to = new Date(dateTo);
    if (Number.isNaN(to.getTime())) businessError(`${label}结束日期不是有效日期`);
    range.lte = to;
  }
  return { [field]: range };
}

function parseBooleanValue(value, label) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value === "boolean") return value;
  if (["true", "1", "是"].includes(String(value))) return true;
  if (["false", "0", "否"].includes(String(value))) return false;
  businessError(`${label}必须是 true 或 false`);
}

function parseStrictPositiveNumber(value, label) {
  if (value === undefined || value === null || value === "") businessError(`请填写${label}`);
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) businessError(`${label}必须大于 0`);
  return number;
}

function getOptionalAliasId(body, ...fields) {
  for (const field of fields) {
    if (body[field] !== undefined) return optionalString(body, field);
  }
  return undefined;
}

function activeItems(items = []) {
  return items.filter((item) => !item.deletedAt);
}

function sumBy(items, field) {
  return items.reduce((sum, item) => sum + decimalToNumber(item[field]), 0);
}

function calculateProductionSummary(record) {
  const inputItems = activeItems(record.inputItems || []);
  const outputItems = activeItems(record.outputItems || []);
  return {
    inputItemCount: inputItems.length,
    outputItemCount: outputItems.length,
    inputQuantitySummary: sumBy(inputItems, "inputQuantity"),
    outputQuantitySummary: sumBy(outputItems, "outputQuantity"),
  };
}

function validateProductionRecordPayload(body, requireAll = true) {
  const data = {};
  if (requireAll || body.productionNo !== undefined) data.productionNo = requiredString(body, "productionNo", "生产记录号");
  if (requireAll || body.manualId !== undefined) data.manualId = requiredString(body, "manualId", "所属手册");
  if (body.routeTemplateId !== undefined) data.routeTemplateId = optionalString(body, "routeTemplateId");
  if (requireAll || body.productionStage !== undefined) data.productionStage = requiredString(body, "productionStage", "生产阶段");
  if (body.productionDate !== undefined) data.productionDate = optionalDate(body, "productionDate", "生产日期");
  if (body.productionBatchNo !== undefined) data.productionBatchNo = optionalString(body, "productionBatchNo");
  if (requireAll || body.status !== undefined) data.status = requiredString(body, "status", "生产状态");
  if (body.consumptionId !== undefined) data.consumptionId = optionalString(body, "consumptionId");
  if (body.processConfirmStatus !== undefined || requireAll) {
    data.processConfirmStatus = optionalString(body, "processConfirmStatus") || "待确认";
  }
  if (body.customsConfirmStatus !== undefined || requireAll) {
    data.customsConfirmStatus = optionalString(body, "customsConfirmStatus") || "待确认";
  }
  if (body.lossReason !== undefined) data.lossReason = optionalString(body, "lossReason");
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  return data;
}

function validateProductionInputItemPayload(body, requireAll = true, existing = null) {
  const data = {};
  const nextItemKind =
    requireAll || body.itemKind !== undefined ? requiredString(body, "itemKind", "投入物料类型") : existing?.itemKind;

  if (nextItemKind && !INPUT_ITEM_KINDS.includes(nextItemKind)) {
    businessError("投入物料类型必须是 material 或 product_item");
  }
  if (nextItemKind) data.itemKind = nextItemKind;

  if (nextItemKind === "material") {
    const materialId = body.materialId !== undefined ? optionalString(body, "materialId") : existing?.materialId;
    if (!materialId) businessError("投入物料类型为 material 时必须选择料件");
    if (requireAll || body.itemKind !== undefined || body.materialId !== undefined) {
      data.materialId = materialId;
      data.productItemId = null;
    }
  }
  if (nextItemKind === "product_item") {
    const productItemId = body.productItemId !== undefined ? optionalString(body, "productItemId") : existing?.productItemId;
    if (!productItemId) businessError("投入物料类型为 product_item 时必须选择成品/中间品");
    if (requireAll || body.itemKind !== undefined || body.productItemId !== undefined) {
      data.materialId = null;
      data.productItemId = productItemId;
    }
  }

  if (requireAll || body.inputQuantity !== undefined) data.inputQuantity = parseStrictPositiveNumber(body.inputQuantity, "投入数量");
  if (requireAll || body.unit !== undefined) data.unit = requiredString(body, "unit", "单位");
  if (requireAll || body.sourceStockLocation !== undefined) {
    data.sourceStockLocation = requiredString(body, "sourceStockLocation", "来源库存地点");
  }
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  return data;
}

function validateProductionOutputItemPayload(body, requireAll = true) {
  const data = {};
  if (requireAll || body.productItemId !== undefined) {
    const productItemId = optionalString(body, "productItemId");
    if (!productItemId) businessError("请选择产出物料");
    data.productItemId = productItemId;
  }
  if (requireAll || body.outputQuantity !== undefined) data.outputQuantity = parseStrictPositiveNumber(body.outputQuantity, "产出数量");
  if (requireAll || body.unit !== undefined) data.unit = requiredString(body, "unit", "单位");
  if (requireAll || body.inboundLocation !== undefined) data.inboundLocation = requiredString(body, "inboundLocation", "产出入库地点");
  if (requireAll || body.isFinalExportProduct !== undefined) {
    const parsed = parseBooleanValue(body.isFinalExportProduct, "是否最终出口成品");
    data.isFinalExportProduct = parsed ?? false;
  }
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  return data;
}

function assertInputItemCanChange(existing, body) {
  if (!existing.inventoryMovementId) return;
  const unsafeFields = ["itemKind", "materialId", "productItemId", "inputQuantity", "unit", "sourceStockLocation"];
  if (unsafeFields.some((field) => body[field] !== undefined)) {
    businessError("已生成库存流水的投入明细不能修改关键字段", 409, "INPUT_ITEM_HAS_MOVEMENT");
  }
}

function assertOutputItemCanChange(existing, body) {
  if (!existing.inventoryMovementId) return;
  const unsafeFields = ["productItemId", "outputQuantity", "unit", "inboundLocation", "isFinalExportProduct"];
  if (unsafeFields.some((field) => body[field] !== undefined)) {
    businessError("已生成库存流水的产出明细不能修改关键字段", 409, "OUTPUT_ITEM_HAS_MOVEMENT");
  }
}

function productionRecordInclude() {
  return {
    manual: true,
    routeTemplate: true,
    consumption: {
      include: {
        material: true,
        productItem: true,
      },
    },
    processConfirmedBy: true,
    customsConfirmedBy: true,
    inputItems: {
      where: { deletedAt: null },
      include: {
        material: true,
        productItem: true,
        inventoryMovement: { include: inventoryMovementInclude() },
      },
      orderBy: { createdAt: "asc" },
    },
    outputItems: {
      where: { deletedAt: null },
      include: {
        productItem: true,
        inventoryMovement: { include: inventoryMovementInclude() },
      },
      orderBy: { createdAt: "asc" },
    },
  };
}

function inputItemInclude() {
  return {
    productionRecord: true,
    material: true,
    productItem: true,
    inventoryMovement: { include: inventoryMovementInclude() },
  };
}

function outputItemInclude() {
  return {
    productionRecord: true,
    productItem: true,
    inventoryMovement: { include: inventoryMovementInclude() },
  };
}

function serializeInputItem(item) {
  return {
    id: item.id,
    productionRecordId: item.productionRecordId,
    itemKind: item.itemKind,
    materialId: item.materialId,
    material: serializeMaterial(item.material),
    productItemId: item.productItemId,
    productItem: serializeProductItem(item.productItem),
    inputQuantity: decimalToNumber(item.inputQuantity),
    unit: item.unit,
    sourceStockLocation: item.sourceStockLocation,
    inventoryMovementId: item.inventoryMovementId,
    inventoryMovement: item.inventoryMovement ? serializeInventoryMovement(item.inventoryMovement) : null,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeOutputItem(item) {
  return {
    id: item.id,
    productionRecordId: item.productionRecordId,
    productItemId: item.productItemId,
    productItem: serializeProductItem(item.productItem),
    outputQuantity: decimalToNumber(item.outputQuantity),
    unit: item.unit,
    inboundLocation: item.inboundLocation,
    isFinalExportProduct: item.isFinalExportProduct,
    inventoryMovementId: item.inventoryMovementId,
    inventoryMovement: item.inventoryMovement ? serializeInventoryMovement(item.inventoryMovement) : null,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeProductionRecord(record, detail = false) {
  const summary = calculateProductionSummary(record);
  return {
    id: record.id,
    productionNo: record.productionNo,
    manualId: record.manualId,
    manual: serializeManual(record.manual),
    routeTemplateId: record.routeTemplateId,
    routeTemplate: serializeRouteTemplate(record.routeTemplate),
    productionStage: record.productionStage,
    productionDate: record.productionDate,
    productionBatchNo: record.productionBatchNo,
    status: record.status,
    consumptionId: record.consumptionId,
    consumption: serializeConsumption(record.consumption),
    processConfirmStatus: record.processConfirmStatus,
    customsConfirmStatus: record.customsConfirmStatus,
    processConfirmedById: record.processConfirmedById,
    processConfirmedBy: serializeUser(record.processConfirmedBy),
    customsConfirmedById: record.customsConfirmedById,
    customsConfirmedBy: serializeUser(record.customsConfirmedBy),
    processConfirmedAt: record.processConfirmedAt,
    customsConfirmedAt: record.customsConfirmedAt,
    lossReason: record.lossReason,
    ...summary,
    remark: record.remark,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...(detail
      ? {
          inputItems: (record.inputItems || []).map(serializeInputItem),
          outputItems: (record.outputItems || []).map(serializeOutputItem),
        }
      : {}),
  };
}

async function findProductionRecord(id) {
  return prisma.productionRecord.findFirst({
    where: { id, deletedAt: null },
    include: productionRecordInclude(),
  });
}

async function ensureUniqueProductionNo(productionNo, currentId) {
  const existing = await prisma.productionRecord.findUnique({ where: { productionNo } });
  if (existing && existing.id !== currentId) {
    businessError("生产记录号已存在", 409, "DUPLICATE_PRODUCTION_NO");
  }
}

function hasLinkedInventoryMovement(record) {
  return [
    ...(record.inputItems || []),
    ...(record.outputItems || []),
  ].some((item) => item.inventoryMovementId);
}

function assertRecordCanAcceptItems(record) {
  if (CLOSED_STATUSES.includes(record.status)) {
    businessError("生产记录已异常或作废，不能维护明细", 409, "PRODUCTION_RECORD_CLOSED");
  }
}

function assertRecordCanRunAction(record) {
  if (CLOSED_STATUSES.includes(record.status)) {
    businessError("生产记录已异常或作废，不能继续确认", 409, "PRODUCTION_RECORD_CLOSED");
  }
}

async function buildCreateRecordData(body) {
  const data = validateProductionRecordPayload(body, true);
  await ensureUniqueProductionNo(data.productionNo);
  await ensureManualExists(data.manualId);
  await ensureRouteTemplateExists(data.routeTemplateId);
  await ensureConsumptionExists(data.consumptionId);

  const processConfirmedById = getOptionalAliasId(body, "processConfirmedById", "processConfirmedBy");
  const customsConfirmedById = getOptionalAliasId(body, "customsConfirmedById", "customsConfirmedBy");
  await ensureUserExists(processConfirmedById, "工艺确认人");
  await ensureUserExists(customsConfirmedById, "关务确认人");
  if (processConfirmedById !== undefined) data.processConfirmedById = processConfirmedById;
  if (customsConfirmedById !== undefined) data.customsConfirmedById = customsConfirmedById;
  if (body.processConfirmedAt !== undefined) data.processConfirmedAt = optionalDate(body, "processConfirmedAt", "工艺确认时间");
  if (body.customsConfirmedAt !== undefined) data.customsConfirmedAt = optionalDate(body, "customsConfirmedAt", "关务确认时间");
  return data;
}

async function buildUpdateRecordData(body, existing) {
  const locked = hasLinkedInventoryMovement(existing);
  const lockedFields = ["productionNo", "manualId", "routeTemplateId", "productionStage", "productionDate", "productionBatchNo", "status", "consumptionId"];
  if (locked && lockedFields.some((field) => body[field] !== undefined)) {
    businessError("生产记录已生成库存流水，不允许修改手册、阶段、日期、单耗或手动变更状态", 409, "PRODUCTION_RECORD_LOCKED");
  }

  const data = validateProductionRecordPayload(body, false);
  if (data.productionNo) await ensureUniqueProductionNo(data.productionNo, existing.id);
  if (data.manualId) await ensureManualExists(data.manualId);
  if (data.routeTemplateId !== undefined) await ensureRouteTemplateExists(data.routeTemplateId);
  if (data.consumptionId !== undefined) await ensureConsumptionExists(data.consumptionId);

  const processConfirmedById = getOptionalAliasId(body, "processConfirmedById", "processConfirmedBy");
  const customsConfirmedById = getOptionalAliasId(body, "customsConfirmedById", "customsConfirmedBy");
  if (processConfirmedById !== undefined) {
    await ensureUserExists(processConfirmedById, "工艺确认人");
    data.processConfirmedById = processConfirmedById;
  }
  if (customsConfirmedById !== undefined) {
    await ensureUserExists(customsConfirmedById, "关务确认人");
    data.customsConfirmedById = customsConfirmedById;
  }
  if (body.processConfirmedAt !== undefined) data.processConfirmedAt = optionalDate(body, "processConfirmedAt", "工艺确认时间");
  if (body.customsConfirmedAt !== undefined) data.customsConfirmedAt = optionalDate(body, "customsConfirmedAt", "关务确认时间");
  if (data.processConfirmStatus === "已确认" && body.processConfirmedAt === undefined) data.processConfirmedAt = new Date();
  if (data.customsConfirmStatus === "已确认" && body.customsConfirmedAt === undefined) data.customsConfirmedAt = new Date();
  return data;
}

async function listProductionRecords(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = {
    deletedAt: null,
    ...(getKeywordWhere(url.searchParams.get("keyword")) || {}),
    ...getNamedDateRangeFilter(url, "productionDate", "productionDateFrom", "productionDateTo", "生产日期"),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("consumptionId") ? { consumptionId: url.searchParams.get("consumptionId") } : {}),
    ...(url.searchParams.get("routeTemplateId") ? { routeTemplateId: url.searchParams.get("routeTemplateId") } : {}),
    ...(url.searchParams.get("productionStage") ? { productionStage: url.searchParams.get("productionStage") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(url.searchParams.get("processConfirmStatus") ? { processConfirmStatus: url.searchParams.get("processConfirmStatus") } : {}),
    ...(url.searchParams.get("customsConfirmStatus") ? { customsConfirmStatus: url.searchParams.get("customsConfirmStatus") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.productionRecord.findMany({
      where,
      include: productionRecordInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.productionRecord.count({ where }),
  ]);

  ok(res, {
    items: items.map((item) => serializeProductionRecord(item)),
    page,
    pageSize,
    total,
  });
}

async function createProductionRecord(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const item = await prisma.productionRecord.create({
    data: await buildCreateRecordData(body),
    include: productionRecordInclude(),
  });
  ok(res, serializeProductionRecord(item, true), "生产记录已创建");
}

async function getProductionRecord(req, res, id) {
  await requireLogin(req);
  const item = await findProductionRecord(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  ok(res, serializeProductionRecord(item, true));
}

async function updateProductionRecord(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await findProductionRecord(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "生产记录不存在");

  const item = await prisma.productionRecord.update({
    where: { id },
    data: await buildUpdateRecordData(body, existing),
    include: productionRecordInclude(),
  });
  ok(res, serializeProductionRecord(item, true), "生产记录已更新");
}

async function deleteProductionRecord(req, res, id) {
  await requireLogin(req);
  const existing = await findProductionRecord(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  if (hasLinkedInventoryMovement(existing)) {
    return fail(res, 409, "PRODUCTION_RECORD_HAS_MOVEMENTS", "该生产记录已生成库存流水，不能直接删除，请通过异常关闭或后续冲正处理。");
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.productionInputItem.updateMany({ where: { productionRecordId: id, deletedAt: null }, data: { deletedAt: now } }),
    prisma.productionOutputItem.updateMany({ where: { productionRecordId: id, deletedAt: null }, data: { deletedAt: now } }),
    prisma.productionRecord.update({ where: { id }, data: { deletedAt: now } }),
  ]);
  ok(res, { id, deletedAt: now }, "生产记录已停用");
}

async function listInputItems(req, res, recordId) {
  await requireLogin(req);
  const record = await prisma.productionRecord.findFirst({ where: { id: recordId, deletedAt: null } });
  if (!record) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  const items = await prisma.productionInputItem.findMany({
    where: { productionRecordId: recordId, deletedAt: null },
    include: inputItemInclude(),
    orderBy: { createdAt: "asc" },
  });
  ok(res, items.map(serializeInputItem));
}

async function createInputItem(req, res, recordId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const record = await prisma.productionRecord.findFirst({ where: { id: recordId, deletedAt: null } });
  if (!record) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  assertRecordCanAcceptItems(record);
  const data = validateProductionInputItemPayload(body);
  await ensureMaterialExists(data.materialId);
  await ensureProductItemExists(data.productItemId);

  const item = await prisma.productionInputItem.create({
    data: { productionRecordId: recordId, ...data },
    include: inputItemInclude(),
  });
  ok(res, serializeInputItem(item), "生产投入明细已创建");
}

async function updateInputItem(req, res, itemId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.productionInputItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: inputItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "生产投入明细不存在");
  assertInputItemCanChange(existing, body);
  if (existing.inventoryMovementId) {
    const item = await prisma.productionInputItem.update({
      where: { id: itemId },
      data: { remark: body.remark !== undefined ? optionalString(body, "remark") : existing.remark },
      include: inputItemInclude(),
    });
    return ok(res, serializeInputItem(item), "生产投入明细备注已更新");
  }
  assertRecordCanAcceptItems(existing.productionRecord);
  const data = validateProductionInputItemPayload(body, false, existing);
  await ensureMaterialExists(data.materialId);
  await ensureProductItemExists(data.productItemId);

  const item = await prisma.productionInputItem.update({
    where: { id: itemId },
    data,
    include: inputItemInclude(),
  });
  ok(res, serializeInputItem(item), "生产投入明细已更新");
}

async function deleteInputItem(req, res, itemId) {
  await requireLogin(req);
  const existing = await prisma.productionInputItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: inputItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "生产投入明细不存在");
  if (existing.inventoryMovementId) {
    return fail(res, 409, "INPUT_ITEM_HAS_MOVEMENT", "已生成库存流水的投入明细不能删除");
  }
  const item = await prisma.productionInputItem.update({
    where: { id: itemId },
    data: { deletedAt: new Date() },
    include: inputItemInclude(),
  });
  ok(res, serializeInputItem(item), "生产投入明细已停用");
}

async function listOutputItems(req, res, recordId) {
  await requireLogin(req);
  const record = await prisma.productionRecord.findFirst({ where: { id: recordId, deletedAt: null } });
  if (!record) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  const items = await prisma.productionOutputItem.findMany({
    where: { productionRecordId: recordId, deletedAt: null },
    include: outputItemInclude(),
    orderBy: { createdAt: "asc" },
  });
  ok(res, items.map(serializeOutputItem));
}

async function createOutputItem(req, res, recordId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const record = await prisma.productionRecord.findFirst({ where: { id: recordId, deletedAt: null } });
  if (!record) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  assertRecordCanAcceptItems(record);
  const data = validateProductionOutputItemPayload(body);
  await ensureProductItemExists(data.productItemId);

  const item = await prisma.productionOutputItem.create({
    data: { productionRecordId: recordId, ...data },
    include: outputItemInclude(),
  });
  ok(res, serializeOutputItem(item), "生产产出明细已创建");
}

async function updateOutputItem(req, res, itemId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.productionOutputItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: outputItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "生产产出明细不存在");
  assertOutputItemCanChange(existing, body);
  if (existing.inventoryMovementId) {
    const item = await prisma.productionOutputItem.update({
      where: { id: itemId },
      data: { remark: body.remark !== undefined ? optionalString(body, "remark") : existing.remark },
      include: outputItemInclude(),
    });
    return ok(res, serializeOutputItem(item), "生产产出明细备注已更新");
  }
  assertRecordCanAcceptItems(existing.productionRecord);
  const data = validateProductionOutputItemPayload(body, false);
  await ensureProductItemExists(data.productItemId);

  const item = await prisma.productionOutputItem.update({
    where: { id: itemId },
    data,
    include: outputItemInclude(),
  });
  ok(res, serializeOutputItem(item), "生产产出明细已更新");
}

async function deleteOutputItem(req, res, itemId) {
  await requireLogin(req);
  const existing = await prisma.productionOutputItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: outputItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "生产产出明细不存在");
  if (existing.inventoryMovementId) {
    return fail(res, 409, "OUTPUT_ITEM_HAS_MOVEMENT", "已生成库存流水的产出明细不能删除");
  }
  const item = await prisma.productionOutputItem.update({
    where: { id: itemId },
    data: { deletedAt: new Date() },
    include: outputItemInclude(),
  });
  ok(res, serializeOutputItem(item), "生产产出明细已停用");
}

function nextStatusAfterProcess(currentStatus) {
  return FINAL_STATUSES.includes(currentStatus) ? currentStatus : "待关务确认";
}

async function confirmProcess(req, res, recordId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.production.processConfirm");
  const body = await readJson(req);
  const record = await findProductionRecord(recordId);
  if (!record) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  assertRecordCanRunAction(record);

  const processConfirmStatus = optionalString(body, "processConfirmStatus") || "已确认";
  const processConfirmedAt = optionalDate(body, "processConfirmedAt", "工艺确认时间") || new Date();
  const item = await prisma.productionRecord.update({
    where: { id: record.id },
    data: {
      processConfirmStatus,
      processConfirmedById: user.id,
      processConfirmedAt,
      status: nextStatusAfterProcess(record.status),
      ...(body.lossReason !== undefined ? { lossReason: optionalString(body, "lossReason") } : {}),
      ...(body.remark !== undefined ? { remark: optionalString(body, "remark") } : {}),
    },
    include: productionRecordInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "production",
    businessEventType: "状态确认",
    actionCode: "action.production.processConfirm",
    actionName: "生产工艺确认",
    targetType: "productionRecord",
    targetId: item.id,
    targetCode: item.productionNo,
    result: "成功",
    afterSnapshot: serializeProductionRecord(item, true),
  });
  ok(res, serializeProductionRecord(item, true), "工艺确认已保存");
}

async function confirmCustoms(req, res, recordId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.production.customsConfirm");
  const body = await readJson(req);
  let result;
  try {
    result = await prisma.$transaction((tx) =>
      confirmProductionCustomsWithInventory({
        db: tx,
        productionRecordId: recordId,
        body,
        currentUserId: user.id,
      }),
    );
  } catch (error) {
    if (error?.code === "P2002") {
      businessError("编号重复，请检查生产记录号或库存流水编号生成规则。", 409, "PRODUCTION_NO_DUPLICATED");
    }
    throw error;
  }

  const message = result.generatedMovements.length
    ? "关务确认已完成"
    : "已完成关务确认，无需重复生成库存流水";
  await safeRecordBusinessLog({
    req,
    user,
    module: "production",
    businessEventType: "库存动作",
    actionCode: "action.production.customsConfirm",
    actionName: "生产关务确认并生成库存流水",
    targetType: "productionRecord",
    targetId: result.productionRecord.id,
    targetCode: result.productionRecord.productionNo,
    result: "成功",
    afterSnapshot: {
      productionRecord: serializeProductionRecord(result.productionRecord, true),
      generatedMovements: result.generatedMovements.map(serializeInventoryMovement),
    },
  });
  ok(res, {
    productionRecord: serializeProductionRecord(result.productionRecord, true),
    generatedMovements: result.generatedMovements.map(serializeInventoryMovement),
  }, message);
}

async function confirmLoss(req, res, recordId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.production.confirmLoss");
  const body = await readJson(req);
  const record = await findProductionRecord(recordId);
  if (!record) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  const lossReason = requiredString(body, "lossReason", "损耗原因");
  const data = { lossReason };
  if (body.processConfirmStatus !== undefined) data.processConfirmStatus = requiredString(body, "processConfirmStatus", "工艺确认状态");
  if (body.customsConfirmStatus !== undefined) data.customsConfirmStatus = requiredString(body, "customsConfirmStatus", "关务确认状态");
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  const item = await prisma.productionRecord.update({
    where: { id: record.id },
    data,
    include: productionRecordInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "production",
    businessEventType: "状态确认",
    actionCode: "action.production.confirmLoss",
    actionName: "确认生产损耗 / 差异",
    targetType: "productionRecord",
    targetId: item.id,
    targetCode: item.productionNo,
    result: "成功",
    afterSnapshot: serializeProductionRecord(item, true),
  });
  ok(res, serializeProductionRecord(item, true), "生产损耗已确认");
}

async function abnormalClose(req, res, recordId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.production.abnormalClose");
  const body = await readJson(req);
  const record = await findProductionRecord(recordId);
  if (!record) return fail(res, 404, "NOT_FOUND", "生产记录不存在");
  const reason = requiredString(body, "reason", "异常关闭原因");
  const remark = optionalString(body, "remark");
  const item = await prisma.productionRecord.update({
    where: { id: record.id },
    data: {
      status: "异常",
      lossReason: reason,
      ...(body.remark !== undefined ? { remark } : {}),
    },
    include: productionRecordInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "production",
    businessEventType: "危险动作",
    actionCode: "action.production.abnormalClose",
    actionName: "生产异常关闭",
    targetType: "productionRecord",
    targetId: item.id,
    targetCode: item.productionNo,
    result: "成功",
    afterSnapshot: serializeProductionRecord(item, true),
  });
  ok(res, serializeProductionRecord(item, true), "生产记录已异常关闭");
}

async function handleP1ProductionApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/p1/production-records`;
  const inputItemBase = `${apiPrefix}/p1/production-input-items`;
  const outputItemBase = `${apiPrefix}/p1/production-output-items`;

  if (path === base) {
    if (req.method === "GET") return listProductionRecords(req, res, url);
    if (req.method === "POST") return createProductionRecord(req, res, readJson);
  }

  const inputItemsMatch = path.match(new RegExp(`^${base}/([^/]+)/input-items$`));
  if (inputItemsMatch) {
    if (req.method === "GET") return listInputItems(req, res, inputItemsMatch[1]);
    if (req.method === "POST") return createInputItem(req, res, inputItemsMatch[1], readJson);
  }

  const outputItemsMatch = path.match(new RegExp(`^${base}/([^/]+)/output-items$`));
  if (outputItemsMatch) {
    if (req.method === "GET") return listOutputItems(req, res, outputItemsMatch[1]);
    if (req.method === "POST") return createOutputItem(req, res, outputItemsMatch[1], readJson);
  }

  for (const [action, handler] of [
    ["confirm-process", confirmProcess],
    ["confirm-customs", confirmCustoms],
    ["confirm-loss", confirmLoss],
    ["abnormal-close", abnormalClose],
  ]) {
    const match = path.match(new RegExp(`^${base}/([^/]+)/${action}$`));
    if (match && req.method === "POST") return handler(req, res, match[1], readJson);
  }

  const inputItemMatch = path.match(new RegExp(`^${inputItemBase}/([^/]+)$`));
  if (inputItemMatch) {
    if (req.method === "PATCH") return updateInputItem(req, res, inputItemMatch[1], readJson);
    if (req.method === "DELETE") return deleteInputItem(req, res, inputItemMatch[1]);
  }

  const outputItemMatch = path.match(new RegExp(`^${outputItemBase}/([^/]+)$`));
  if (outputItemMatch) {
    if (req.method === "PATCH") return updateOutputItem(req, res, outputItemMatch[1], readJson);
    if (req.method === "DELETE") return deleteOutputItem(req, res, outputItemMatch[1]);
  }

  const recordMatch = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (recordMatch) {
    if (req.method === "GET") return getProductionRecord(req, res, recordMatch[1]);
    if (req.method === "PATCH") return updateProductionRecord(req, res, recordMatch[1], readJson);
    if (req.method === "DELETE") return deleteProductionRecord(req, res, recordMatch[1]);
  }

  return false;
}

module.exports = {
  assertInputItemCanChange,
  assertOutputItemCanChange,
  buildProductionMovementNo,
  calculateProductionSummary,
  handleP1ProductionApi,
  validateProductionInputItemPayload,
  validateProductionOutputItemPayload,
  validateProductionRecordPayload,
};
