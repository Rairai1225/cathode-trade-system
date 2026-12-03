const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { confirmImportInboundWithInventory, isRecordedReceipt, latestReceipt } = require("./p1-import-inbound-service");
const { requirePermission } = require("./access-control-service");
const { safeRecordBusinessLog } = require("./audit-log-service");
const {
  ensureManualExists,
  ensureMaterialExists,
  ensureProjectExists,
  ensureCarrierExists,
  ensureSupplierExists,
  ensureUserExists,
  getDateRangeFilter,
  importBatchInclude,
  optionalDate,
  optionalString,
  parseNonNegativeNumber,
  parsePagination,
  saveBalanceSource,
  requireLogin,
  requiredString,
  serializeImportBatch,
  serializeInventoryMovement,
} = require("./p1-quantity-utils");

function getKeywordWhere(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: [
      { importBatchNo: { contains: value } },
      { supplierName: { contains: value } },
      { carrierNameSnapshot: { contains: value } },
      { sourceCountry: { contains: value } },
      { logisticsNo: { contains: value } },
      { declarationNo: { contains: value } },
      { attachmentStatus: { contains: value } },
      { remark: { contains: value } },
    ],
  };
}

async function ensureUniqueImportBatchNo(importBatchNo, currentId) {
  const existing = await prisma.importBatch.findUnique({ where: { importBatchNo } });
  if (existing && existing.id !== currentId) {
    const error = new Error("进口批次号已存在");
    error.statusCode = 409;
    error.code = "DUPLICATE_IMPORT_BATCH_NO";
    throw error;
  }
}

async function validateOwners(data) {
  await ensureUserExists(data.purchaseOwnerId, "采购负责人");
  await ensureUserExists(data.customsOwnerId, "关务负责人");
  await ensureUserExists(data.warehouseOwnerId, "仓库负责人");
}

async function buildCreateData(body) {
  const importBatchNo = requiredString(body, "importBatchNo", "进口批次号");
  const manualId = requiredString(body, "manualId", "所属手册");
  const materialId = requiredString(body, "materialId", "料件");
  const projectId = optionalString(body, "projectId");
  const supplierId = optionalString(body, "supplierId");
  const carrierId = optionalString(body, "carrierId");
  const supplier = await ensureSupplierExists(supplierId);
  const carrier = await ensureCarrierExists(carrierId);
  const data = {
    importBatchNo,
    manualId,
    materialId,
    projectId,
    supplierId,
    carrierId,
    supplierName: supplier ? optionalString(body, "supplierName") || supplier.supplierName : requiredString(body, "supplierName", "供应商"),
    carrierNameSnapshot: carrier ? optionalString(body, "carrierNameSnapshot") || carrier.carrierName : optionalString(body, "carrierNameSnapshot"),
    sourceCountry: optionalString(body, "sourceCountry") || supplier?.countryOrRegion || null,
    transportMode: optionalString(body, "transportMode") || carrier?.transportMode || null,
    logisticsNo: optionalString(body, "logisticsNo"),
    plannedQuantity: parseNonNegativeNumber(body.plannedQuantity, "计划进口数量", true),
    declaredQuantity: parseNonNegativeNumber(body.declaredQuantity, "报关数量") ?? 0,
    inboundQuantity: parseNonNegativeNumber(body.inboundQuantity, "入库数量") ?? 0,
    unit: requiredString(body, "unit", "单位"),
    declarationNo: optionalString(body, "declarationNo"),
    declaredAt: optionalDate(body, "declaredAt", "报关日期"),
    expectedArrivalAt: optionalDate(body, "expectedArrivalAt", "预计到货日期"),
    inboundAt: optionalDate(body, "inboundAt", "入库日期"),
    status: optionalString(body, "status") || "计划中",
    inboundStatus: optionalString(body, "inboundStatus") || "待入库",
    attachmentStatus: optionalString(body, "attachmentStatus"),
    purchaseOwnerId: optionalString(body, "purchaseOwnerId"),
    customsOwnerId: optionalString(body, "customsOwnerId"),
    warehouseOwnerId: optionalString(body, "warehouseOwnerId"),
    remark: optionalString(body, "remark"),
  };

  await ensureUniqueImportBatchNo(importBatchNo);
  await ensureManualExists(manualId);
  await ensureMaterialExists(materialId);
  await ensureProjectExists(projectId);
  await validateOwners(data);
  return data;
}

async function buildUpdateData(body, existing) {
  const data = {};
  for (const field of ["importBatchNo", "supplierName", "unit", "status", "inboundStatus"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  for (const field of ["sourceCountry", "carrierNameSnapshot", "transportMode", "logisticsNo", "declarationNo", "attachmentStatus", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.supplierId !== undefined) {
    data.supplierId = optionalString(body, "supplierId");
    const supplier = await ensureSupplierExists(data.supplierId);
    if (supplier && body.supplierName === undefined) data.supplierName = supplier.supplierName;
    if (supplier && body.sourceCountry === undefined) data.sourceCountry = supplier.countryOrRegion || existing.sourceCountry;
  }
  if (body.carrierId !== undefined) {
    data.carrierId = optionalString(body, "carrierId");
    const carrier = await ensureCarrierExists(data.carrierId);
    if (carrier && body.carrierNameSnapshot === undefined) data.carrierNameSnapshot = carrier.carrierName;
    if (carrier && body.transportMode === undefined) data.transportMode = carrier.transportMode || existing.transportMode;
  }
  for (const field of ["plannedQuantity", "declaredQuantity", "inboundQuantity"]) {
    if (body[field] !== undefined) data[field] = parseNonNegativeNumber(body[field], field, true);
  }
  for (const [field, label] of [
    ["declaredAt", "报关日期"],
    ["expectedArrivalAt", "预计到货日期"],
    ["inboundAt", "入库日期"],
  ]) {
    if (body[field] !== undefined) data[field] = optionalDate(body, field, label);
  }
  if (body.manualId !== undefined) {
    data.manualId = requiredString(body, "manualId", "所属手册");
    await ensureManualExists(data.manualId);
  }
  if (body.materialId !== undefined) {
    data.materialId = requiredString(body, "materialId", "料件");
    await ensureMaterialExists(data.materialId);
  }
  if (body.projectId !== undefined) {
    data.projectId = optionalString(body, "projectId");
    await ensureProjectExists(data.projectId);
  }
  for (const [field, label] of [
    ["purchaseOwnerId", "采购负责人"],
    ["customsOwnerId", "关务负责人"],
    ["warehouseOwnerId", "仓库负责人"],
  ]) {
    if (body[field] !== undefined) {
      data[field] = optionalString(body, field);
      await ensureUserExists(data[field], label);
    }
  }
  if (data.importBatchNo) await ensureUniqueImportBatchNo(data.importBatchNo, existing.id);
  return data;
}

async function listImportBatches(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));
  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...getDateRangeFilter(url, "declaredAt"),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("materialId") ? { materialId: url.searchParams.get("materialId") } : {}),
    ...(url.searchParams.get("projectId") ? { projectId: url.searchParams.get("projectId") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(url.searchParams.get("inboundStatus") ? { inboundStatus: url.searchParams.get("inboundStatus") } : {}),
    ...(url.searchParams.get("supplierName") ? { supplierName: { contains: url.searchParams.get("supplierName") } } : {}),
    ...(url.searchParams.get("supplierId") ? { supplierId: url.searchParams.get("supplierId") } : {}),
    ...(url.searchParams.get("carrierId") ? { carrierId: url.searchParams.get("carrierId") } : {}),
    ...(url.searchParams.get("logisticsNo") ? { logisticsNo: { contains: url.searchParams.get("logisticsNo") } } : {}),
    ...(url.searchParams.get("declarationNo") ? { declarationNo: { contains: url.searchParams.get("declarationNo") } } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.importBatch.findMany({
      where,
      include: importBatchInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.importBatch.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeImportBatch),
    page,
    pageSize,
    total,
  });
}

async function createImportBatch(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const item = await saveBalanceSource("importBatch", {
    data: await buildCreateData(body),
    include: importBatchInclude(),
  });
  ok(res, serializeImportBatch(item), "进口批次已创建");
}

async function getImportBatch(req, res, id) {
  await requireLogin(req);
  const item = await prisma.importBatch.findFirst({
    where: { id, deletedAt: null },
    include: importBatchInclude(),
  });
  if (!item) return fail(res, 404, "NOT_FOUND", "进口批次不存在");
  const movements = await prisma.inventoryMovement.findMany({
    where: { sourceModule: "import_batches", sourceId: id, movementType: "进口入库", deletedAt: null },
    orderBy: [{ movementAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true, movementNo: true, sourceId: true, movementAt: true, quantity: true, unit: true, stockLocation: true },
  });
  ok(res, { ...serializeImportBatch(item), receipts: movements.map(row => ({
    id: row.id, movementNo: row.movementNo, date: row.movementAt,
    quantity: Number(row.quantity), unit: row.unit, location: row.stockLocation,
    kind: isRecordedReceipt(row) ? "分次收货" : "既有入库记录",
    receiptNo: isRecordedReceipt(row) && row.movementNo.startsWith(`RCPT:${id}:R:`) ? row.movementNo.slice(`RCPT:${id}:R:`.length) : null,
  })) });
}

async function updateImportBatch(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.importBatch.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "进口批次不存在");

  const changes = await buildUpdateData(body, existing);
  const changesLedger = ["importBatchNo", "materialId", "manualId", "unit", "inboundStatus"].some(
    key => changes[key] !== undefined && changes[key] !== existing[key]
  ) || (changes.inboundQuantity !== undefined && Number(changes.inboundQuantity) !== Number(existing.inboundQuantity));
  if (changesLedger && await latestReceipt(prisma, id)) {
    return fail(res, 409, "RECEIPT_LEDGER_LOCKED", "已有分次收货流水，数量及账务关联不可在批次表单中改写");
  }
  try {
    const item = await saveBalanceSource("importBatch", {
      where: { id, updatedAt: existing.updatedAt, inboundQuantity: existing.inboundQuantity },
      data: changes,
      include: importBatchInclude(),
    });
    ok(res, serializeImportBatch(item), "进口批次已更新");
  } catch (error) {
    if (error?.code !== "P2025") throw error;
    return fail(res, 409, "STALE_IMPORT_BATCH", "该批次已发生变化，请刷新后重新核对");
  }
}

async function deleteImportBatch(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.importBatch.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "进口批次不存在");

  const item = await saveBalanceSource("importBatch", {
    where: { id },
    data: { deletedAt: new Date() },
    include: importBatchInclude(),
  });
  ok(res, serializeImportBatch(item), "进口批次已停用");
}

async function confirmDeclared(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.import.confirmDeclared");
  const body = await readJson(req);
  const existing = await prisma.importBatch.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "进口批次不存在");

  const data = {
    status: "已报关",
    declaredAt: optionalDate(body, "declaredAt", "报关日期") || existing.declaredAt || new Date(),
  };
  if (body.declaredQuantity !== undefined) {
    data.declaredQuantity = parseNonNegativeNumber(body.declaredQuantity, "报关数量", true);
  }
  if (body.declarationNo !== undefined) data.declarationNo = optionalString(body, "declarationNo");
  if (body.customsOwnerId !== undefined) {
    data.customsOwnerId = optionalString(body, "customsOwnerId");
    await ensureUserExists(data.customsOwnerId, "关务负责人");
  }

  const item = await saveBalanceSource("importBatch", {
    where: { id },
    data,
    include: importBatchInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "import",
    businessEventType: "确认报关",
    actionCode: "action.import.confirmDeclared",
    actionName: "进口确认报关",
    targetType: "importBatch",
    targetId: item.id,
    targetCode: item.importBatchNo,
    result: "成功",
    afterSnapshot: serializeImportBatch(item),
  });
  ok(res, serializeImportBatch(item), "进口批次已确认报关");
}

async function confirmInbound(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.import.confirmInbound");
  const body = await readJson(req);
  const existing = await prisma.importBatch.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "进口批次不存在");

  const warehouseOwnerId =
    body.warehouseOwnerId !== undefined ? optionalString(body, "warehouseOwnerId") : existing.warehouseOwnerId;
  await ensureUserExists(warehouseOwnerId, "仓库负责人");

  const { importBatch, inventoryMovement, replayed = false } = await prisma.$transaction((tx) =>
    confirmImportInboundWithInventory({
      db: tx,
      importBatchId: id,
      body,
      currentUserId: user.id,
    })
  );

  if (!replayed) await safeRecordBusinessLog({
    req,
    user,
    module: "import",
    businessEventType: "库存动作",
    actionCode: "action.import.confirmInbound",
    actionName: "进口确认入库并生成库存流水",
    targetType: "importBatch",
    targetId: importBatch.id,
    targetCode: importBatch.importBatchNo,
    result: "成功",
    afterSnapshot: {
      importBatch: serializeImportBatch(importBatch),
      inventoryMovement: serializeInventoryMovement(inventoryMovement),
    },
  });
  ok(res, {
    importBatch: serializeImportBatch(importBatch),
    inventoryMovement: serializeInventoryMovement(inventoryMovement), replayed,
  }, replayed ? "该次收货已入账" : "进口批次已确认入库");
}

async function handleP1ImportApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/p1/import-batches`;
  if (path === base) {
    if (req.method === "GET") return listImportBatches(req, res, url);
    if (req.method === "POST") return createImportBatch(req, res, readJson);
  }

  const confirmDeclaredMatch = path.match(new RegExp(`^${base}/([^/]+)/confirm-declared$`));
  if (confirmDeclaredMatch && req.method === "POST") {
    return confirmDeclared(req, res, confirmDeclaredMatch[1], readJson);
  }

  const confirmInboundMatch = path.match(new RegExp(`^${base}/([^/]+)/confirm-inbound$`));
  if (confirmInboundMatch && req.method === "POST") {
    return confirmInbound(req, res, confirmInboundMatch[1], readJson);
  }

  const match = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (match) {
    if (req.method === "GET") return getImportBatch(req, res, match[1]);
    if (req.method === "PATCH") return updateImportBatch(req, res, match[1], readJson);
    if (req.method === "DELETE") return deleteImportBatch(req, res, match[1]);
  }

  return false;
}

module.exports = {
  handleP1ImportApi,
};
