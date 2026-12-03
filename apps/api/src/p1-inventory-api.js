const { prisma } = require("./db");
const { ok, fail } = require("./response");
const {
  P1_DIRECTIONS,
  assertItemReference,
  buildWarehouseLocationData,
  ensureManualExists,
  ensureMaterialExists,
  ensureProductItemExists,
  ensureUserExists,
  getDateRangeFilter,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  parsePagination,
  parsePositiveNumber,
  saveBalanceSource,
  requireLogin,
  requiredDate,
  requiredString,
  serializeInventoryMovement,
  serializeMaterial,
  serializeProductItem,
} = require("./p1-quantity-utils");
const { requirePermission } = require("./access-control-service");
const { safeRecordBusinessLog } = require("./audit-log-service");

function getKeywordWhere(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: [
      { movementNo: { contains: value } },
      { movementType: { contains: value } },
      { direction: { contains: value } },
      { stockLocation: { contains: value } },
      { sourceModule: { contains: value } },
      { sourceNo: { contains: value } },
      { status: { contains: value } },
      { adjustmentReason: { contains: value } },
      { remark: { contains: value } },
    ],
  };
}

async function ensureUniqueMovementNo(movementNo, currentId) {
  const existing = await prisma.inventoryMovement.findUnique({ where: { movementNo } });
  if (existing && existing.id !== currentId) {
    const error = new Error("库存流水号已存在");
    error.statusCode = 409;
    error.code = "DUPLICATE_MOVEMENT_NO";
    throw error;
  }
}

function assertDirection(direction) {
  if (!P1_DIRECTIONS.includes(direction)) {
    const error = new Error("库存方向必须是 增加 或 减少");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

function parseOptionalBoolean(value, label) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "boolean") return value;
  if (["true", "1", "是"].includes(String(value))) return true;
  if (["false", "0", "否"].includes(String(value))) return false;
  const error = new Error(`${label}必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

function assertAdjustment(movementType, adjustmentReason) {
  if (movementType !== "调整") {
    const error = new Error("P1 第一批只允许手工新增调整类库存流水，进口入库请通过进口批次确认入库生成");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  if (!adjustmentReason) {
    const error = new Error("调整库存时请填写调整原因");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
}

async function buildCreateData(body, userId) {
  const movementNo = requiredString(body, "movementNo", "库存流水号");
  const manualId = requiredString(body, "manualId", "所属手册");
  const itemKind = requiredString(body, "itemKind", "对象类型");
  const movementType = requiredString(body, "movementType", "库存动作类型");
  const direction = requiredString(body, "direction", "库存方向");
  const materialId = itemKind === "material" ? requiredString(body, "materialId", "料件") : null;
  const productItemId = itemKind === "product_item" ? requiredString(body, "productItemId", "成品/中间品") : null;
  const adjustmentReason = optionalString(body, "adjustmentReason");

  assertItemReference(itemKind, materialId, productItemId);
  assertDirection(direction);
  assertAdjustment(movementType, adjustmentReason);
  await ensureUniqueMovementNo(movementNo);
  await ensureManualExists(manualId);
  await ensureMaterialExists(materialId);
  await ensureProductItemExists(productItemId);

  const confirmedById = optionalString(body, "confirmedById") || userId;
  await ensureUserExists(confirmedById, "确认人");
  const warehouseLocationData = await buildWarehouseLocationData(body);

  return {
    movementNo,
    manualId,
    itemKind,
    materialId,
    productItemId,
    movementType,
    direction,
    quantity: parsePositiveNumber(body.quantity, "数量"),
    unit: requiredString(body, "unit", "单位"),
    stockLocation: requiredString(body, "stockLocation", "库存地点"),
    ...warehouseLocationData,
    sourceModule: optionalString(body, "sourceModule") || "manual_adjustment",
    sourceId: optionalString(body, "sourceId"),
    sourceNo: optionalString(body, "sourceNo") || movementNo,
    movementAt: requiredDate(body, "movementAt", "动作时间"),
    confirmedById,
    confirmedAt: optionalDate(body, "confirmedAt", "确认时间") || new Date(),
    affectsManualBalance: parseOptionalBoolean(body.affectsManualBalance, "是否影响手册余额") ?? true,
    status: optionalString(body, "status") || "已确认",
    adjustmentReason,
    remark: optionalString(body, "remark"),
  };
}

async function buildUpdateData(body, existing) {
  const data = {};
  const affectsConfirmedBalance = existing.status === "已确认" && existing.affectsManualBalance;
  const immutableFields = ["manualId", "itemKind", "materialId", "productItemId", "direction", "quantity", "unit"];
  if (affectsConfirmedBalance && immutableFields.some((field) => body[field] !== undefined)) {
    const error = new Error("已确认且影响手册余额的库存流水不允许直接修改数量、单位或物料，请改为作废后重新处理");
    error.statusCode = 409;
    error.code = "CONFIRMED_MOVEMENT_LOCKED";
    throw error;
  }

  if (body.movementNo !== undefined) {
    data.movementNo = requiredString(body, "movementNo", "库存流水号");
    await ensureUniqueMovementNo(data.movementNo, existing.id);
  }
  const nextItemKind = body.itemKind !== undefined ? requiredString(body, "itemKind", "对象类型") : existing.itemKind;
  const nextMaterialId =
    body.materialId !== undefined
      ? optionalString(body, "materialId")
      : nextItemKind === "material"
        ? existing.materialId
        : null;
  const nextProductItemId =
    body.productItemId !== undefined
      ? optionalString(body, "productItemId")
      : nextItemKind === "product_item"
        ? existing.productItemId
        : null;

  if (body.manualId !== undefined) {
    data.manualId = requiredString(body, "manualId", "所属手册");
    await ensureManualExists(data.manualId);
  }
  if (body.itemKind !== undefined || body.materialId !== undefined || body.productItemId !== undefined) {
    assertItemReference(nextItemKind, nextMaterialId, nextProductItemId);
    await ensureMaterialExists(nextMaterialId);
    await ensureProductItemExists(nextProductItemId);
    data.itemKind = nextItemKind;
    data.materialId = nextItemKind === "material" ? nextMaterialId : null;
    data.productItemId = nextItemKind === "product_item" ? nextProductItemId : null;
  }
  if (body.movementType !== undefined) data.movementType = requiredString(body, "movementType", "库存动作类型");
  if (body.direction !== undefined) {
    data.direction = requiredString(body, "direction", "库存方向");
    assertDirection(data.direction);
  }
  if (body.quantity !== undefined) data.quantity = parsePositiveNumber(body.quantity, "数量");
  for (const field of ["unit", "stockLocation", "sourceModule", "sourceNo", "status"]) {
    if (body[field] !== undefined) data[field] = requiredString(body, field, field);
  }
  if (body.warehouseId !== undefined || body.storageLocationId !== undefined) {
    Object.assign(data, await buildWarehouseLocationData(body));
  }
  for (const field of ["sourceId", "adjustmentReason", "remark"]) {
    if (body[field] !== undefined) data[field] = optionalString(body, field);
  }
  if (body.movementAt !== undefined) data.movementAt = requiredDate(body, "movementAt", "动作时间");
  if (body.confirmedAt !== undefined) data.confirmedAt = optionalDate(body, "confirmedAt", "确认时间");
  if (body.confirmedById !== undefined) {
    data.confirmedById = optionalString(body, "confirmedById");
    await ensureUserExists(data.confirmedById, "确认人");
  }
  if (body.affectsManualBalance !== undefined) {
    data.affectsManualBalance = parseOptionalBoolean(body.affectsManualBalance, "是否影响手册余额");
  }

  const nextMovementType = data.movementType || existing.movementType;
  const nextAdjustmentReason =
    data.adjustmentReason !== undefined ? data.adjustmentReason : existing.adjustmentReason;
  if (nextMovementType === "调整" && !nextAdjustmentReason) {
    const error = new Error("调整库存时请填写调整原因");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  return data;
}

async function listInventoryMovements(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));
  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...getDateRangeFilter(url, "movementAt"),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("itemKind") ? { itemKind: url.searchParams.get("itemKind") } : {}),
    ...(url.searchParams.get("materialId") ? { materialId: url.searchParams.get("materialId") } : {}),
    ...(url.searchParams.get("productItemId") ? { productItemId: url.searchParams.get("productItemId") } : {}),
    ...(url.searchParams.get("movementType") ? { movementType: url.searchParams.get("movementType") } : {}),
    ...(url.searchParams.get("direction") ? { direction: url.searchParams.get("direction") } : {}),
    ...(url.searchParams.get("sourceModule") ? { sourceModule: url.searchParams.get("sourceModule") } : {}),
    ...(url.searchParams.get("sourceNo") ? { sourceNo: { contains: url.searchParams.get("sourceNo") } } : {}),
    ...(url.searchParams.get("stockLocation")
      ? { stockLocation: { contains: url.searchParams.get("stockLocation") } }
      : {}),
    ...(url.searchParams.get("warehouseId") ? { warehouseId: url.searchParams.get("warehouseId") } : {}),
    ...(url.searchParams.get("storageLocationId") ? { storageLocationId: url.searchParams.get("storageLocationId") } : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.inventoryMovement.findMany({
      where,
      include: inventoryMovementInclude(),
      orderBy: { movementAt: "desc" },
      skip,
      take,
    }),
    prisma.inventoryMovement.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeInventoryMovement),
    page,
    pageSize,
    total,
  });
}

async function createInventoryMovement(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.inventory.adjustment");
  const body = await readJson(req);
  const item = await saveBalanceSource("inventoryMovement", {
    data: await buildCreateData(body, user.id),
    include: inventoryMovementInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "inventory",
    businessEventType: "库存动作",
    actionCode: "action.inventory.adjustment",
    actionName: "新增库存调整流水",
    targetType: "inventoryMovement",
    targetId: item.id,
    targetCode: item.movementNo,
    result: "成功",
    afterSnapshot: serializeInventoryMovement(item),
  });
  ok(res, serializeInventoryMovement(item), "库存调整流水已创建");
}

async function getInventoryMovement(req, res, id) {
  await requireLogin(req);
  const item = await prisma.inventoryMovement.findFirst({
    where: { id, deletedAt: null },
    include: inventoryMovementInclude(),
  });
  if (!item) return fail(res, 404, "NOT_FOUND", "库存流水不存在");
  ok(res, serializeInventoryMovement(item));
}

async function updateInventoryMovement(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.inventoryMovement.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "库存流水不存在");

  const data = await buildUpdateData(body, existing);
  const affectsTotals = [
    "status", "quantity", "unit", "direction", "affectsManualBalance", "manualId",
    "itemKind", "materialId", "productItemId",
  ].some((field) => data[field] !== undefined);
  const item = await saveBalanceSource("inventoryMovement", {
    where: { id }, data, include: inventoryMovementInclude(),
  }, affectsTotals);
  ok(res, serializeInventoryMovement(item), "库存流水已更新");
}

async function deleteInventoryMovement(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.inventory.voidMovement");
  const existing = await prisma.inventoryMovement.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "库存流水不存在");
  if (existing.status === "已确认" && existing.affectsManualBalance) {
    return fail(res, 409, "CONFIRMED_MOVEMENT_LOCKED", "已确认且影响手册余额的库存流水不能删除，请将状态改为作废");
  }

  const item = await saveBalanceSource("inventoryMovement", {
    where: { id },
    data: { deletedAt: new Date() },
    include: inventoryMovementInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "inventory",
    businessEventType: "危险动作",
    actionCode: "action.inventory.voidMovement",
    actionName: "作废库存流水",
    targetType: "inventoryMovement",
    targetId: item.id,
    targetCode: item.movementNo,
    result: "成功",
    beforeSnapshot: serializeInventoryMovement(existing),
    afterSnapshot: serializeInventoryMovement(item),
  });
  ok(res, serializeInventoryMovement(item), "库存流水已停用");
}

async function summarizeByItem(req, res, url) {
  await requireLogin(req);
  const manualId = url.searchParams.get("manualId");
  if (!manualId) return fail(res, 400, "VALIDATION_ERROR", "请提供 manualId");
  await ensureManualExists(manualId);

  const movements = await prisma.inventoryMovement.findMany({
    where: {
      manualId,
      deletedAt: null,
      status: { not: "作废" },
    },
    include: inventoryMovementInclude(),
    orderBy: { movementAt: "asc" },
  });

  const summary = new Map();
  for (const movement of movements) {
    const key = JSON.stringify([movement.itemKind, movement.materialId || movement.productItemId, movement.unit]);
    if (!summary.has(key)) {
      summary.set(key, {
        manualId,
        itemKind: movement.itemKind,
        materialId: movement.materialId,
        material: serializeMaterial(movement.material),
        productItemId: movement.productItemId,
        productItem: serializeProductItem(movement.productItem),
        unit: movement.unit,
        increaseQuantity: 0,
        decreaseQuantity: 0,
        balanceQuantity: 0,
      });
    }
    const row = summary.get(key);
    const quantity = Number(movement.quantity);
    if (movement.direction === "减少") row.decreaseQuantity += quantity;
    else row.increaseQuantity += quantity;
    row.balanceQuantity = row.increaseQuantity - row.decreaseQuantity;
  }

  ok(res, {
    manualId,
    items: Array.from(summary.values()),
    total: summary.size,
  });
}

async function handleP1InventoryApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/p1/inventory-movements`;
  if (path === base) {
    if (req.method === "GET") return listInventoryMovements(req, res, url);
    if (req.method === "POST") return createInventoryMovement(req, res, readJson);
  }

  if (path === `${base}/summary/by-item` && req.method === "GET") {
    return summarizeByItem(req, res, url);
  }

  const match = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (match) {
    if (req.method === "GET") return getInventoryMovement(req, res, match[1]);
    if (req.method === "PATCH") return updateInventoryMovement(req, res, match[1], readJson);
    if (req.method === "DELETE") return deleteInventoryMovement(req, res, match[1]);
  }

  return false;
}

module.exports = {
  handleP1InventoryApi,
};
