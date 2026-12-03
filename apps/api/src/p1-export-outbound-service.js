const {
  decimalToNumber,
  buildWarehouseLocationData,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  recalculateManualBalances,
} = require("./p1-quantity-utils");

const SOURCE_MODULE = "export_batches";
const CLOSED_STATUSES = ["异常", "作废"];

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function buildExportMovementNo(exportBatchNo, itemId) {
  return `MOV-EXP-OUT-${exportBatchNo}-${String(itemId)}`;
}

function exportBatchForOutboundInclude() {
  return {
    manual: true,
    project: true,
    customer: true,
    customsConfirmedBy: true,
    items: {
      where: { deletedAt: null },
      include: {
        productItem: true,
        inventoryMovement: { include: inventoryMovementInclude() },
      },
      orderBy: { createdAt: "asc" },
    },
  };
}

async function findExportBatchForOutbound(db, exportBatchId) {
  return db.exportBatch.findFirst({
    where: { id: exportBatchId, deletedAt: null },
    include: exportBatchForOutboundInclude(),
  });
}

function assertBatchCanConfirmOutbound(batch) {
  if (CLOSED_STATUSES.includes(batch.exportStatus)) {
    businessError("出口批次已异常或作废，不能继续操作", 409, "EXPORT_BATCH_CLOSED");
  }
}

function getTargetSet(ids) {
  if (!Array.isArray(ids) || !ids.length) return null;
  return new Set(ids.map(String));
}

function exportItemMatchesTarget(item, targetSet) {
  return !targetSet || targetSet.has(String(item.id));
}

function getExportItemsToConfirm(batch, targetExportBatchItemIds) {
  const targetSet = getTargetSet(targetExportBatchItemIds);
  return (batch.items || []).filter((item) => {
    if (item.inventoryMovementId) return false;
    if (!exportItemMatchesTarget(item, targetSet)) return false;
    return true;
  });
}

function hasAlreadyConfirmedExportItems(batch, targetExportBatchItemIds) {
  const targetSet = getTargetSet(targetExportBatchItemIds);
  return (batch.items || []).some((item) => {
    if (!exportItemMatchesTarget(item, targetSet)) return false;
    return item.inventoryMovementId && decimalToNumber(item.exportQuantity) > 0;
  });
}

function getOutboundDate(body, batch) {
  return optionalDate(body, "outboundDate", "出口出库日期") || batch.outboundDate || new Date();
}

function validateExportItemForConfirmation(item, fallbackStockLocation) {
  if (!item.productItemId) businessError("请选择出口产品");
  if (decimalToNumber(item.exportQuantity) <= 0) businessError("出口数量必须大于 0");
  const stockLocation = item.stockLocation || fallbackStockLocation;
  if (!stockLocation) businessError("缺少出库库存地点，无法生成出口出库流水");
  return stockLocation;
}

function shouldUpdateExportBatchStatus(batch, itemsToConfirm, updateExportBatchStatus) {
  if (updateExportBatchStatus === true) return true;
  if (updateExportBatchStatus !== "whenAllConfirmed") return false;
  const confirmingItemIds = new Set(itemsToConfirm.map((item) => String(item.id)));
  return (batch.items || []).every((item) => {
    if (decimalToNumber(item.exportQuantity) <= 0) return true;
    return item.inventoryMovementId || confirmingItemIds.has(String(item.id));
  });
}

async function confirmExportOutboundWithInventory({
  db,
  exportBatchId,
  body = {},
  currentUserId,
  targetExportBatchItemIds,
  updateExportBatchStatus = true,
  recalculateManualBalancesFn = recalculateManualBalances,
}) {
  const batch = await findExportBatchForOutbound(db, exportBatchId);
  if (!batch) businessError("出口批次不存在", 404, "NOT_FOUND");
  assertBatchCanConfirmOutbound(batch);
  if (!batch.items.length) {
    businessError("确认出口出库前请至少维护一条出口明细", 400, "NO_EXPORT_ITEMS");
  }

  const fallbackStockLocation = optionalString(body, "stockLocation") || batch.stockLocation;
  const warehouseLocationData = await buildWarehouseLocationData(body, db);
  const outboundDate = getOutboundDate(body, batch);
  const itemsToConfirm = getExportItemsToConfirm(batch, targetExportBatchItemIds);

  if (!itemsToConfirm.length) {
    if (hasAlreadyConfirmedExportItems(batch, targetExportBatchItemIds)) {
      return {
        exportBatch: batch,
        generatedMovements: [],
        balanceRecalculation: null,
      };
    }
    businessError("没有可确认出口出库的明细", 400, "NO_EXPORT_ITEMS_TO_CONFIRM");
  }

  const itemStockLocations = new Map();
  for (const item of itemsToConfirm) {
    itemStockLocations.set(item.id, validateExportItemForConfirmation(item, fallbackStockLocation));
  }

  const generatedMovements = [];
  for (const item of itemsToConfirm) {
    const stockLocation = itemStockLocations.get(item.id);
    const movement = await db.inventoryMovement.create({
      data: {
        movementNo: buildExportMovementNo(batch.exportBatchNo, item.id),
        manualId: batch.manualId,
        itemKind: "product_item",
        materialId: null,
        productItemId: item.productItemId,
        movementType: "出口出库",
        direction: "减少",
        quantity: item.exportQuantity,
        unit: item.unit,
        stockLocation,
        ...warehouseLocationData,
        sourceModule: SOURCE_MODULE,
        sourceId: batch.id,
        sourceNo: batch.exportBatchNo,
        movementAt: outboundDate,
        confirmedById: currentUserId,
        confirmedAt: new Date(),
        affectsManualBalance: true,
        status: "已确认",
        remark: optionalString(body, "remark") || "出口批次确认出库生成。",
      },
      include: inventoryMovementInclude(),
    });
    await db.exportBatchItem.update({
      where: { id: item.id },
      data: { inventoryMovementId: movement.id, stockLocation },
    });
    generatedMovements.push(movement);
  }

  if (shouldUpdateExportBatchStatus(batch, itemsToConfirm, updateExportBatchStatus)) {
    await db.exportBatch.update({
      where: { id: batch.id },
      data: {
        exportStatus: "已出库",
        outboundDate,
        ...(body.remark !== undefined ? { remark: optionalString(body, "remark") } : {}),
      },
    });
  }

  const balanceRecalculation = await recalculateManualBalancesFn(batch.manualId, db);
  const updatedBatch = await findExportBatchForOutbound(db, batch.id);

  return {
    exportBatch: updatedBatch || batch,
    generatedMovements,
    balanceRecalculation,
  };
}

module.exports = {
  buildExportMovementNo,
  confirmExportOutboundWithInventory,
  exportBatchForOutboundInclude,
  findExportBatchForOutbound,
};
