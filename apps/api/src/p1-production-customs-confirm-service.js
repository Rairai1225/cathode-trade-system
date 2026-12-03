const {
  decimalToNumber,
  buildWarehouseLocationData,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  recalculateManualBalances,
} = require("./p1-quantity-utils");

const SOURCE_MODULE = "production_records";
const CLOSED_STATUSES = ["异常", "作废"];
const INPUT_ITEM_KINDS = ["material", "product_item"];

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function buildProductionMovementNo(kind, productionNo, itemId) {
  const prefix = kind === "output" ? "MOV-PROD-OUT" : "MOV-PROD-IN";
  return `${prefix}-${productionNo}-${String(itemId)}`;
}

function productionRecordForCustomsInclude() {
  return {
    manual: true,
    routeTemplate: true,
    consumption: true,
    processConfirmedBy: true,
    customsConfirmedBy: true,
    inputItems: {
      where: { deletedAt: null },
      include: {
        material: true,
        productItem: true,
        inventoryMovement: {
          include: inventoryMovementInclude(),
        },
      },
      orderBy: { createdAt: "asc" },
    },
    outputItems: {
      where: { deletedAt: null },
      include: {
        productItem: true,
        inventoryMovement: {
          include: inventoryMovementInclude(),
        },
      },
      orderBy: { createdAt: "asc" },
    },
  };
}

async function findProductionRecordForCustoms(db, productionRecordId) {
  return db.productionRecord.findFirst({
    where: { id: productionRecordId, deletedAt: null },
    include: productionRecordForCustomsInclude(),
  });
}

function assertRecordCanConfirmCustoms(record) {
  if (CLOSED_STATUSES.includes(record.status)) {
    businessError("生产记录已异常或作废，不能继续确认", 409, "PRODUCTION_RECORD_CLOSED");
  }
}

function getMovementDate(body, field, label, productionDate) {
  return optionalDate(body, field, label) || productionDate || new Date();
}

function getTargetSet(ids) {
  if (!Array.isArray(ids) || !ids.length) return null;
  return new Set(ids.map(String));
}

function itemMatchesTarget(item, targetSet) {
  return !targetSet || targetSet.has(String(item.id));
}

function getInputItemsToConfirm(record, targetInputItemIds, hasTargetScope) {
  const targetSet = getTargetSet(targetInputItemIds);
  return (record.inputItems || []).filter((item) => {
    if (item.inventoryMovementId) return false;
    if (hasTargetScope && !targetSet) return false;
    return itemMatchesTarget(item, targetSet);
  });
}

function getOutputItemsToConfirm(record, targetOutputItemIds, hasTargetScope) {
  const targetSet = getTargetSet(targetOutputItemIds);
  return (record.outputItems || []).filter((item) => {
    if (item.inventoryMovementId) return false;
    if (decimalToNumber(item.outputQuantity) <= 0) return false;
    if (hasTargetScope && !targetSet) return false;
    return itemMatchesTarget(item, targetSet);
  });
}

function targetItemsAlreadyConfirmed(record, targetInputItemIds, targetOutputItemIds) {
  const inputTargetSet = getTargetSet(targetInputItemIds);
  const outputTargetSet = getTargetSet(targetOutputItemIds);
  const inputTargets = inputTargetSet
    ? (record.inputItems || []).filter((item) => inputTargetSet.has(String(item.id)))
    : [];
  const outputTargets = outputTargetSet
    ? (record.outputItems || []).filter((item) => outputTargetSet.has(String(item.id)))
    : [];
  const targets = [...inputTargets, ...outputTargets];
  return targets.length > 0 && targets.every((item) => item.inventoryMovementId);
}

function validateInputItemForConfirmation(item, fallbackSourceStockLocation) {
  if (!INPUT_ITEM_KINDS.includes(item.itemKind)) businessError("投入物料类型必须是 material 或 product_item");
  if (item.itemKind === "material" && !item.materialId) businessError("投入物料类型为 material 时必须选择料件");
  if (item.itemKind === "product_item" && !item.productItemId) businessError("投入物料类型为 product_item 时必须选择成品/中间品");
  if (decimalToNumber(item.inputQuantity) <= 0) businessError("投入数量必须大于 0");

  const stockLocation = item.sourceStockLocation || fallbackSourceStockLocation;
  if (!stockLocation) businessError("缺少来源库存地点，无法生成生产领用出库流水");
  return stockLocation;
}

function validateOutputItemForConfirmation(item, fallbackInboundLocation) {
  if (decimalToNumber(item.outputQuantity) <= 0) businessError("产出数量必须大于 0");

  const stockLocation = item.inboundLocation || fallbackInboundLocation;
  if (!stockLocation) businessError("缺少产出入库地点，无法生成生产产出入库流水");
  return stockLocation;
}

async function confirmProductionCustomsWithInventory({
  db,
  productionRecordId,
  body = {},
  currentUserId,
  targetInputItemIds,
  targetOutputItemIds,
  updateProductionRecord = true,
  recalculateManualBalancesFn = recalculateManualBalances,
}) {
  const record = await findProductionRecordForCustoms(db, productionRecordId);
  if (!record) businessError("生产记录不存在", 404, "NOT_FOUND");
  assertRecordCanConfirmCustoms(record);
  if (!record.inputItems.length || !record.outputItems.length) {
    businessError("关务确认前请至少维护一条投入明细和一条产出明细", 400, "NO_PRODUCTION_ITEMS");
  }

  const fallbackSourceStockLocation = optionalString(body, "sourceStockLocation");
  const fallbackInboundLocation = optionalString(body, "inboundLocation");
  const warehouseLocationData = await buildWarehouseLocationData(body, db);
  const inputMovementAt = getMovementDate(body, "inputMovementAt", "投入流水日期", record.productionDate);
  const outputMovementAt = getMovementDate(body, "outputMovementAt", "产出流水日期", record.productionDate);
  const customsConfirmStatus = optionalString(body, "customsConfirmStatus") || "已确认";
  const customsConfirmedAt = optionalDate(body, "customsConfirmedAt", "关务确认时间") || new Date();
  const remark = optionalString(body, "remark");
  const hasTargetScope =
    (Array.isArray(targetInputItemIds) && targetInputItemIds.length > 0) ||
    (Array.isArray(targetOutputItemIds) && targetOutputItemIds.length > 0);

  const inputCandidates = getInputItemsToConfirm(record, targetInputItemIds, hasTargetScope);
  const outputCandidates = getOutputItemsToConfirm(record, targetOutputItemIds, hasTargetScope);

  if (!inputCandidates.length && !outputCandidates.length) {
    if (!hasTargetScope || targetItemsAlreadyConfirmed(record, targetInputItemIds, targetOutputItemIds)) {
      return {
        productionRecord: record,
        generatedMovements: [],
        balanceRecalculation: null,
      };
    }
    businessError("没有可确认生产关务库存流水的明细", 400, "NO_PRODUCTION_ITEMS_TO_CONFIRM");
  }

  const inputStockLocations = new Map();
  for (const item of inputCandidates) {
    inputStockLocations.set(item.id, validateInputItemForConfirmation(item, fallbackSourceStockLocation));
  }

  const outputStockLocations = new Map();
  for (const item of outputCandidates) {
    outputStockLocations.set(item.id, validateOutputItemForConfirmation(item, fallbackInboundLocation));
  }

  const generatedMovements = [];
  for (const item of inputCandidates) {
    const stockLocation = inputStockLocations.get(item.id);
    const movement = await db.inventoryMovement.create({
      data: {
        movementNo: buildProductionMovementNo("input", record.productionNo, item.id),
        manualId: record.manualId,
        itemKind: item.itemKind,
        materialId: item.itemKind === "material" ? item.materialId : null,
        productItemId: item.itemKind === "product_item" ? item.productItemId : null,
        movementType: "生产领用出库",
        direction: "减少",
        quantity: item.inputQuantity,
        unit: item.unit,
        stockLocation,
        ...warehouseLocationData,
        sourceModule: SOURCE_MODULE,
        sourceId: record.id,
        sourceNo: record.productionNo,
        movementAt: inputMovementAt,
        confirmedById: currentUserId,
        confirmedAt: new Date(),
        affectsManualBalance: true,
        status: "已确认",
        remark: remark || "生产关务确认生成领用出库。",
      },
      include: inventoryMovementInclude(),
    });
    await db.productionInputItem.update({
      where: { id: item.id },
      data: { inventoryMovementId: movement.id, sourceStockLocation: stockLocation },
    });
    generatedMovements.push(movement);
  }

  for (const item of outputCandidates) {
    const stockLocation = outputStockLocations.get(item.id);
    const movement = await db.inventoryMovement.create({
      data: {
        movementNo: buildProductionMovementNo("output", record.productionNo, item.id),
        manualId: record.manualId,
        itemKind: "product_item",
        materialId: null,
        productItemId: item.productItemId,
        movementType: "生产产出入库",
        direction: "增加",
        quantity: item.outputQuantity,
        unit: item.unit,
        stockLocation,
        ...warehouseLocationData,
        sourceModule: SOURCE_MODULE,
        sourceId: record.id,
        sourceNo: record.productionNo,
        movementAt: outputMovementAt,
        confirmedById: currentUserId,
        confirmedAt: new Date(),
        affectsManualBalance: true,
        status: "已确认",
        remark: remark || "生产关务确认生成产出入库。",
      },
      include: inventoryMovementInclude(),
    });
    await db.productionOutputItem.update({
      where: { id: item.id },
      data: { inventoryMovementId: movement.id, inboundLocation: stockLocation },
    });
    generatedMovements.push(movement);
  }

  if (updateProductionRecord) {
    await db.productionRecord.update({
      where: { id: record.id },
      data: {
        customsConfirmStatus,
        customsConfirmedById: currentUserId,
        customsConfirmedAt,
        status: "已确认",
        ...(body.remark !== undefined ? { remark } : {}),
      },
    });
  }

  const balanceRecalculation = await recalculateManualBalancesFn(record.manualId, db);
  const updatedRecord = await findProductionRecordForCustoms(db, record.id);

  return {
    productionRecord: updatedRecord || record,
    generatedMovements,
    balanceRecalculation,
  };
}

module.exports = {
  buildProductionMovementNo,
  confirmProductionCustomsWithInventory,
  findProductionRecordForCustoms,
  productionRecordForCustomsInclude,
};
