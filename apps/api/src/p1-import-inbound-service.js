const { Prisma } = require("@prisma/client");
const {
  importBatchInclude,
  inventoryMovementInclude,
  buildWarehouseLocationData,
  optionalDate,
  optionalString,
  parseNonNegativeNumber,
  recalculateManualBalances,
  requiredString,
} = require("./p1-quantity-utils");

function getInboundStatus(inboundQuantity, targetQuantity) {
  if (inboundQuantity <= 0) return "待入库";
  if (targetQuantity > 0 && inboundQuantity < targetQuantity) return "部分入库";
  return "已入库";
}

function getBatchStatusAfterInbound(existingStatus, inboundStatus) {
  if (inboundStatus === "已入库") return "已入库";
  if (inboundStatus === "部分入库") return "部分入库";
  return existingStatus === "已报关" ? "已报关" : "待入库";
}

function movementNoFromImportBatchNo(importBatchNo) {
  if (importBatchNo.startsWith("IMP-")) return importBatchNo.replace(/^IMP-/, "MOV-");
  return `MOV-${importBatchNo}`;
}

async function findImportBatchForInbound(db, importBatchId) {
  const batch = await db.importBatch.findFirst({
    where: { id: importBatchId, deletedAt: null },
    include: importBatchInclude(),
  });
  if (!batch) {
    const error = new Error("进口批次不存在");
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  return batch;
}

async function saveImportMovement({ db, batch, body, currentUserId, receipt }) {
  const stockLocation = requiredString(body, "stockLocation", "库存地点");
  const warehouseLocationData = await buildWarehouseLocationData(body, db);
  const inboundAt = optionalDate(body, "inboundAt", "入库日期") || batch.inboundAt || new Date();
  const confirmedById = batch.warehouseOwnerId || currentUserId;
  const source = {
    sourceModule: "import_batches",
    sourceId: batch.id,
    sourceNo: batch.importBatchNo,
  };
  const data = {
    manualId: batch.manualId,
    itemKind: "material",
    materialId: batch.materialId,
    productItemId: null,
    movementType: "进口入库",
    direction: "增加",
    quantity: receipt ? receipt.quantity : batch.inboundQuantity,
    unit: batch.unit,
    stockLocation,
    ...warehouseLocationData,
    ...source,
    movementAt: inboundAt,
    confirmedById,
    confirmedAt: inboundAt,
    affectsManualBalance: true,
    status: "已确认",
    remark: optionalString(body, "remark") || `由进口批次 ${batch.importBatchNo} 入库确认生成。`,
  };

  if (receipt) {
    return db.inventoryMovement.create({
      data: { ...data, movementNo: receipt.movementNo },
      include: inventoryMovementInclude(),
    });
  }
  const existingMovement = await db.inventoryMovement.findFirst({
    where: {
      deletedAt: null,
      sourceModule: source.sourceModule,
      sourceId: source.sourceId,
      sourceNo: source.sourceNo,
      movementType: "进口入库",
    },
  });
  if (existingMovement) {
    return db.inventoryMovement.update({
      where: { id: existingMovement.id },
      data,
      include: inventoryMovementInclude(),
    });
  }

  return db.inventoryMovement.create({
    data: {
      movementNo: movementNoFromImportBatchNo(batch.importBatchNo),
      ...data,
    },
    include: inventoryMovementInclude(),
  });
}

function inboundError(code, message, statusCode = 409) {
  throw Object.assign(new Error(message), { statusCode, code });
}

function receiptPrefix(batchId) {
  return `RCPT:${batchId}:`;
}

function isRecordedReceipt(row) {
  return row?.movementNo?.startsWith(receiptPrefix(row.sourceId));
}

async function latestReceipt(db, batchId) {
  return db.inventoryMovement.findFirst({
    where: { sourceModule: "import_batches", sourceId: batchId, movementType: "进口入库",
      deletedAt: null, movementNo: { startsWith: receiptPrefix(batchId) } },
    include: inventoryMovementInclude(),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

async function explicitReceipt(db, batch, body) {
  const no = requiredString(body, "receiptNo", "本次收货编号");
  if (!/^[\p{L}\p{N}_.-]{1,80}$/u.test(no)) {
    inboundError("INVALID_RECEIPT_NO", "收货编号限 1 至 80 个字母、汉字、数字、点、短划线或下划线", 400);
  }
  const movementNo = receiptPrefix(batch.id) + "R:" + no;
  const quantity = parseNonNegativeNumber(body.receiptQuantity, "本次收货数量", true);
  const expected = parseNonNegativeNumber(body.expectedInboundQuantity, "此前累计入库数量", true);
  if (!(quantity > 0) || body.inboundQuantity !== undefined) {
    inboundError("INVALID_RECEIPT_QUANTITY", "请单独提交大于零的本次收货数量", 400);
  }
  const location = requiredString(body, "stockLocation", "库存地点");
  const date = optionalDate(body, "inboundAt", "入库日期");
  const prior = await db.inventoryMovement.findUnique({ where: { movementNo }, include: inventoryMovementInclude() });
  if (prior) {
    if (prior.deletedAt || !new Prisma.Decimal(prior.quantity).equals(quantity) || prior.stockLocation !== location ||
        (date && prior.movementAt.getTime() !== date.getTime()) ||
        (body.warehouseOwnerId && prior.confirmedById !== body.warehouseOwnerId) ||
        (body.warehouseId && prior.warehouseId !== body.warehouseId) ||
        (prior.storageLocationId || null) !== (body.storageLocationId || null)) {
      inboundError("RECEIPT_NUMBER_CONFLICT", "同一收货编号已有其他数量、日期或库位，请核对原流水");
    }
    return { prior };
  }
  const current = new Prisma.Decimal(batch.inboundQuantity);
  if (!current.equals(expected)) {
    inboundError("STALE_INBOUND_QUANTITY", "该批次已由其他操作入库，请刷新批次后核对剩余数量");
  }
  const cumulative = current.plus(quantity);
  const target = Number(batch.declaredQuantity) > 0 ? batch.declaredQuantity : batch.plannedQuantity;
  if (Number(target) > 0 && cumulative.greaterThan(target)) {
    inboundError("INBOUND_ABOVE_TARGET", "本次收货超过批次剩余待入库数量，请核对报关或计划数量");
  }
  return { movementNo, quantity, cumulative: cumulative.toNumber() };
}

async function planReceipt(db, batch, body) {
  if (body.receiptNo !== undefined || body.receiptQuantity !== undefined || body.expectedInboundQuantity !== undefined) {
    return explicitReceipt(db, batch, body);
  }
  const cumulative = parseNonNegativeNumber(body.inboundQuantity, "累计入库数量", true);
  const last = await latestReceipt(db, batch.id);
  if (!last) return { cumulative };
  // Legacy callers, including scanning, submit a cumulative total. Preserve earlier receipts.
  const delta = new Prisma.Decimal(cumulative).minus(batch.inboundQuantity);
  if (delta.isNegative()) {
    inboundError("STALE_INBOUND_QUANTITY", "累计数量低于已确认收货，请核对原流水并按需冲正");
  }
  if (delta.isZero()) return { prior: last };
  return { cumulative, quantity: delta.toNumber(), movementNo: receiptPrefix(batch.id) + "C:" + cumulative };
}

async function confirmImportInboundWithInventory({
  db,
  importBatchId,
  body,
  currentUserId,
  recalculateManualBalancesFn = recalculateManualBalances,
}) {
  const existing = await findImportBatchForInbound(db, importBatchId);
  const receipt = await planReceipt(db, existing, body);
  if (receipt.prior) return { importBatch: existing, inventoryMovement: receipt.prior, replayed: true };
  const inboundQuantity = receipt.cumulative;
  const targetQuantity =
    Number(existing.declaredQuantity) > 0 ? Number(existing.declaredQuantity) : Number(existing.plannedQuantity);
  const inboundStatus = getInboundStatus(inboundQuantity, targetQuantity);
  const warehouseOwnerId =
    body.warehouseOwnerId !== undefined ? optionalString(body, "warehouseOwnerId") : existing.warehouseOwnerId;

  const batch = await db.importBatch.update({
    where: { id: importBatchId },
    data: {
      inboundQuantity,
      inboundAt: optionalDate(body, "inboundAt", "入库日期") || (receipt.movementNo ? new Date() : existing.inboundAt || new Date()),
      warehouseOwnerId,
      inboundStatus,
      status: getBatchStatusAfterInbound(existing.status, inboundStatus),
      remark: body.remark !== undefined ? optionalString(body, "remark") : existing.remark,
    },
    include: importBatchInclude(),
  });

  const movement = await saveImportMovement({ db, batch, body, currentUserId, receipt: receipt.movementNo ? receipt : null });
  await recalculateManualBalancesFn(batch.manualId, db);

  return {
    importBatch: batch,
    inventoryMovement: movement,
  };
}

module.exports = {
  confirmImportInboundWithInventory,
  findImportBatchForInbound,
  isRecordedReceipt,
  latestReceipt,
  getBatchStatusAfterInbound,
  getInboundStatus,
  movementNoFromImportBatchNo,
  upsertImportInboundMovement: saveImportMovement,
};
