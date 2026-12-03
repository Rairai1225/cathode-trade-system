const { prisma } = require("./db");
const { ok, fail } = require("./response");
const {
  assertItemReference,
  balanceInclude,
  ensureManualExists,
  ensureMaterialExists,
  ensureProductItemExists,
  optionalString,
  parseNonNegativeNumber,
  parsePagination,
  recalculateManualBalances,
  requireLogin,
  requiredString,
  serializeBalanceItem,
} = require("./p1-quantity-utils");
const { requirePermission } = require("./access-control-service");
const { safeRecordBusinessLog } = require("./audit-log-service");

const NUMBER_FIELDS = [
  "registeredQuantity",
  "importedQuantity",
  "inboundQuantity",
  "outsourcedQuantity",
  "outsourcingPendingQuantity",
  "productionInputQuantity",
  "productionOutputQuantity",
  "outboundQuantity",
  "declaredExportQuantity",
  "currentStockQuantity",
  "remainingQuantity",
];

function getKeywordWhere(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: [
      { itemKind: { contains: value } },
      { balanceDirection: { contains: value } },
      { balanceStatus: { contains: value } },
      { reconciliationNote: { contains: value } },
    ],
  };
}

async function buildCreateData(body) {
  const manualId = requiredString(body, "manualId", "所属手册");
  const itemKind = requiredString(body, "itemKind", "对象类型");
  const balanceDirection = requiredString(body, "balanceDirection", "余额方向");
  const materialId = itemKind === "material" ? requiredString(body, "materialId", "料件") : null;
  const productItemId = itemKind === "product_item" ? requiredString(body, "productItemId", "成品/中间品") : null;

  assertItemReference(itemKind, materialId, productItemId);
  await ensureManualExists(manualId);
  const material = await ensureMaterialExists(materialId);
  const product = await ensureProductItemExists(productItemId);
  const registeredUnit = requiredString(
    { registeredUnit: body.registeredUnit ?? (material || product)?.unit }, "registeredUnit", "登记单位",
  );

  const data = {
    manualId,
    itemKind,
    materialId,
    productItemId,
    balanceDirection,
    registeredUnit,
    registeredQuantity: parseNonNegativeNumber(body.registeredQuantity, "备案数量", true),
    balanceStatus: optionalString(body, "balanceStatus") || "草稿",
    reconciliationNote: optionalString(body, "reconciliationNote"),
    lastCalculatedAt: new Date(),
  };

  for (const field of NUMBER_FIELDS) {
    if (field === "registeredQuantity") continue;
    const parsed = parseNonNegativeNumber(body[field], field);
    if (parsed !== undefined) data[field] = parsed;
  }

  return data;
}

async function buildUpdateData(body, existing) {
  const data = {};
  if (body.registeredUnit !== undefined) {
    const unit = requiredString(body, "registeredUnit", "登记单位");
    if (existing.registeredUnit && unit !== existing.registeredUnit) {
      throw Object.assign(new Error("此余额已有登记单位。请核对登记依据，避免用新单位解释历史数值。"), {
        code: "REGISTERED_UNIT_LOCKED", statusCode: 409,
      });
    }
    data.registeredUnit = unit;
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
  if (body.balanceDirection !== undefined) {
    data.balanceDirection = requiredString(body, "balanceDirection", "余额方向");
  }
  if (body.balanceStatus !== undefined) {
    data.balanceStatus = requiredString(body, "balanceStatus", "余额状态");
  }
  if (body.reconciliationNote !== undefined) {
    data.reconciliationNote = optionalString(body, "reconciliationNote");
  }
  for (const field of NUMBER_FIELDS) {
    if (body[field] !== undefined) data[field] = parseNonNegativeNumber(body[field], field, true);
  }
  if (Object.keys(data).length) data.lastCalculatedAt = new Date();
  return data;
}

async function listManualBalances(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const keywordWhere = getKeywordWhere(url.searchParams.get("keyword"));
  const where = {
    deletedAt: null,
    ...(keywordWhere || {}),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("itemKind") ? { itemKind: url.searchParams.get("itemKind") } : {}),
    ...(url.searchParams.get("materialId") ? { materialId: url.searchParams.get("materialId") } : {}),
    ...(url.searchParams.get("productItemId") ? { productItemId: url.searchParams.get("productItemId") } : {}),
    ...(url.searchParams.get("balanceDirection") ? { balanceDirection: url.searchParams.get("balanceDirection") } : {}),
    ...(url.searchParams.get("balanceStatus") ? { balanceStatus: url.searchParams.get("balanceStatus") } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.manualBalanceItem.findMany({
      where,
      include: balanceInclude(),
      orderBy: [{ manualId: "asc" }, { createdAt: "desc" }],
      skip,
      take,
    }),
    prisma.manualBalanceItem.count({ where }),
  ]);

  ok(res, {
    items: items.map(serializeBalanceItem),
    page,
    pageSize,
    total,
  });
}

async function createManualBalance(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const item = await prisma.manualBalanceItem.create({
    data: await buildCreateData(body),
    include: balanceInclude(),
  });
  ok(res, serializeBalanceItem(item), "手册余额项已创建");
}

async function getManualBalance(req, res, id) {
  await requireLogin(req);
  const item = await prisma.manualBalanceItem.findFirst({
    where: { id, deletedAt: null },
    include: balanceInclude(),
  });
  if (!item) return fail(res, 404, "NOT_FOUND", "手册余额项不存在");
  ok(res, serializeBalanceItem(item));
}

async function updateManualBalance(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.manualBalanceItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "手册余额项不存在");

  const item = await prisma.manualBalanceItem.update({
    where: { id },
    data: await buildUpdateData(body, existing),
    include: balanceInclude(),
  });
  ok(res, serializeBalanceItem(item), "手册余额项已更新");
}

async function deleteManualBalance(req, res, id) {
  await requireLogin(req);
  const existing = await prisma.manualBalanceItem.findFirst({ where: { id, deletedAt: null } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "手册余额项不存在");

  const item = await prisma.manualBalanceItem.update({
    where: { id },
    data: { deletedAt: new Date() },
    include: balanceInclude(),
  });
  ok(res, serializeBalanceItem(item), "手册余额项已停用");
}

async function recalculateManualBalance(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.inventory.recalculateManualBalance");
  const body = await readJson(req);
  const manualId = requiredString(body, "manualId", "所属手册");
  const result = await recalculateManualBalances(manualId);
  await safeRecordBusinessLog({
    req,
    user,
    module: "inventory",
    businessEventType: "重算动作",
    actionCode: "action.inventory.recalculateManualBalance",
    actionName: "重算手册余额",
    targetType: "processingManual",
    targetId: manualId,
    targetCode: manualId,
    result: "成功",
    afterSnapshot: result,
  });
  ok(res, result, "手册余额已重算");
}

async function handleP1BalanceApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/p1/manual-balances`;
  if (path === base) {
    if (req.method === "GET") return listManualBalances(req, res, url);
    if (req.method === "POST") return createManualBalance(req, res, readJson);
  }

  if (path === `${base}/recalculate` && req.method === "POST") {
    return recalculateManualBalance(req, res, readJson);
  }

  const match = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (match) {
    if (req.method === "GET") return getManualBalance(req, res, match[1]);
    if (req.method === "PATCH") return updateManualBalance(req, res, match[1], readJson);
    if (req.method === "DELETE") return deleteManualBalance(req, res, match[1]);
  }

  return false;
}

module.exports = {
  handleP1BalanceApi,
};
