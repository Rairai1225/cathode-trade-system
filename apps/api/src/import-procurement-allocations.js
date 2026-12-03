const { Prisma } = require("@prisma/client");
const { balanceAmount } = require("./p1-quantity-utils");

const zero = new Prisma.Decimal(0);
const convert = (value, from, to) => balanceAmount(value, from, to, "采购分摊");
const batchAllocations = { orderBy: { id: "asc" } };
function conflict(reason, code = "ALLOCATION_CONFLICT", statusCode = 409) {
  throw Object.assign(new Error(reason), { code, statusCode });
}
function allocated(rows, unit) {
  return rows.reduce((sum, row) => sum.plus(convert(row.quantity, row.unit, unit)), zero);
}
async function purchaseLine(db, parentId, id) {
  const line = await db.importProcurementItem.findFirst({
    where: { id, procurementId: parentId, deletedAt: null, status: "启用", procurement: { deletedAt: null, status: "启用" } },
    include: { procurement: true, allocations: true },
  });
  if (!line) conflict("采购明细不存在、已停用或不属于当前采购单。", "ALLOCATION_ITEM_NOT_FOUND", 404);
  return line;
}

async function allocateLine(db, parentId, body) {
  const { procurementItemId, importBatchId, quantity, unit } = body;
  if (!procurementItemId || !importBatchId || quantity == null || !unit) {
    conflict("请选择采购明细和进口批次，并填写分摊数量与单位。", "ALLOCATION_FIELDS_REQUIRED", 400);
  }
  if (!/^\d+(\.\d+)?$/.test(String(quantity)) || !(Number(quantity) > 0) || !Number.isFinite(Number(quantity))) {
    conflict("分摊数量必须为正数。", "ALLOCATION_QUANTITY_INVALID", 400);
  }
  return db.$transaction(async (tx) => {
    const line = await purchaseLine(tx, parentId, procurementItemId);
    const batch = await tx.importBatch.findFirst({ where: { id: importBatchId, deletedAt: null },
      include: { purchaseAllocations: batchAllocations } });
    if (!batch || ["停用", "作废", "异常关闭", "取消", "已取消"].includes(batch.status)) conflict("所选进口批次不可用。", "ALLOCATION_BATCH_UNAVAILABLE");
    const manualId = line.procurement.manualId;
    if (batch.manualId !== manualId) conflict("采购明细与进口批次手册不一致。", "MANUAL_MISMATCH", 400);
    if (batch.materialId !== line.materialId) conflict("采购明细与进口批次料件不一致。", "MATERIAL_MISMATCH", 400);
    const requested = convert(quantity, unit, line.unit);
    const prior = line.allocations.find((row) => row.importBatchId === importBatchId);
    if (prior) {
      if (prior.manualId !== manualId || prior.materialId !== line.materialId ||
          !requested.eq(convert(prior.quantity, prior.unit, line.unit))) conflict("该采购行与批次已有不同分摊，请核对原记录。");
      return { id: prior.id, replayed: true };
    }
    if (line.allocations.some((row) => row.manualId !== manualId || row.materialId !== line.materialId) ||
        batch.purchaseAllocations.some((row) => row.manualId !== manualId || row.materialId !== line.materialId)) {
      conflict("已有分摊的手册或料件已变化，请核对原记录。");
    }
    if (allocated(line.allocations, line.unit).plus(requested).gt(line.plannedQuantity)) conflict("累计分摊超过采购行计划量。");
    const batchTotal = allocated(batch.purchaseAllocations, batch.unit).plus(convert(quantity, unit, batch.unit));
    if (batchTotal.gt(batch.declaredQuantity)) conflict("累计分摊超过本批可分配申报数量。");
    const saved = await tx.importProcurementAllocation.create({ data: { procurementItemId, importBatchId,
      manualId, materialId: line.materialId, quantity: requested, unit: line.unit } });
    return { id: saved.id, replayed: false };
  });
}

// For shared batches, each allocation owns an interval of the declared batch
// quantity, in registration order. Each posted receipt occupies an interval too.
// Intersections apportion a receipt once and preserve its warehouse evidence.
function distributeReceipts(batch, moves) {
  const parts = new Map();
  let allocatedSoFar = zero;
  for (const row of batch.purchaseAllocations) {
    if (row.manualId !== batch.manualId || row.materialId !== batch.materialId) conflict("原分摊的手册、料件与当前批次不一致。");
    const end = allocatedSoFar.plus(convert(row.quantity, row.unit, batch.unit));
    parts.set(row.id, { start: allocatedSoFar, end, receipts: [] });
    allocatedSoFar = end;
  }
  if (batch.deletedAt || allocatedSoFar.gt(batch.declaredQuantity)) conflict("批次已撤销或原分摊量超过当前申报量。");
  let received = zero;
  for (const move of moves) {
    if (move.manualId !== batch.manualId || move.materialId !== batch.materialId || move.status !== "已确认" ||
        !move.confirmedAt || move.direction !== "增加" || move.itemKind !== "material" ||
        move.originalReversalRecords.some((r) => r.reversalInventoryMovementId || ["已确认","待确认"].includes(r.status))) {
      conflict("收货流水的手册、料件、确认或冲正状态待核。");
    }
    const next = received.plus(convert(move.quantity, move.unit, batch.unit));
    for (const row of batch.purchaseAllocations) {
      const part = parts.get(row.id);
      const share = Prisma.Decimal.min(next, part.end).minus(Prisma.Decimal.max(received, part.start));
      if (share.gt(0)) part.receipts.push({
        movementNo: move.movementNo, movementAt: move.movementAt, stockLocation: move.stockLocation,
        warehouseName: move.warehouseNameSnapshot || move.warehouse?.warehouseName || null,
        quantity: convert(share, batch.unit, row.unit).toNumber(), unit: row.unit,
      });
    }
    received = next;
  }
  if (!received.eq(batch.inboundQuantity) || received.gt(batch.declaredQuantity)) conflict("批次累计入库量与已确认入库流水不符，请复核。");
  return parts;
}

async function readAllocations(db, parentId) {
  const procurement = await db.importProcurement.findFirst({
    where: { id: parentId, deletedAt: null }, include: { linkedImportBatch: { select: { importBatchNo: true } }, items: {
      where: { deletedAt: null }, orderBy: { createdAt: "asc" }, include: { material: true, allocations: {
        orderBy: { id: "asc" }, include: { importBatch: { include: { purchaseAllocations: batchAllocations } } },
      } },
    } },
  });
  if (!procurement) conflict("进口采购记录不存在。", "NOT_FOUND", 404);
  const batches = new Map(procurement.items.flatMap((line) => line.allocations.map((row) => [row.importBatchId, row.importBatch])));
  const moves = batches.size ? await db.inventoryMovement.findMany({ where: { deletedAt: null,
    sourceModule: "import_batches", sourceId: { in: [...batches.keys()] }, movementType: "进口入库" },
    orderBy: [{ createdAt: "asc" }, { movementNo: "asc" }], include: { warehouse: { select: { warehouseName: true } },
      originalReversalRecords: { select: { reversalInventoryMovementId: true, status: true } } },
  }) : [];
  const parts = new Map();
  for (const [id, batch] of batches) {
    try { parts.set(id, { shares: distributeReceipts(batch, moves.filter((m) => m.sourceId === id)) }); }
    catch (error) {
      if (!["ALLOCATION_CONFLICT","BALANCE_RECONCILIATION_REQUIRED"].includes(error.code)) throw error;
      parts.set(id, { reason: error.message });
    }
  }
  return { legacyBatchNo: procurement.linkedImportBatch?.importBatchNo || null, items: procurement.items.map((line) => {
    const allocations = line.allocations.map((row) => {
      const part = parts.get(row.importBatchId);
      const reason = row.unit !== line.unit || row.manualId !== procurement.manualId || row.materialId !== line.materialId
        ? "采购行的单位、手册或料件与分摊时不一致。" : part.reason;
      const receipts = reason ? [] : part.shares.get(row.id).receipts;
      return { id: row.id, importBatchId: row.importBatchId, importBatchNo: row.importBatch.importBatchNo, quantity: Number(row.quantity),
        unit: row.unit, receipts, receivedQuantity: reason ? null : allocated(receipts, row.unit).toNumber(), reviewReason: reason || null };
    });
    const legacyOnly = allocations.length === 0 && (procurement.linkedImportBatch || Number(line.linkedImportQuantity) > 0);
    const reviewReason = allocations.find((row) => row.reviewReason)?.reviewReason ||
      (legacyOnly ? "仅有历史单头关联或手填数量，尚无采购行分票凭据，实收待核。" : null);
    const planned = new Prisma.Decimal(line.plannedQuantity);
    const unchanged = line.allocations.every((row) => row.unit === line.unit && row.materialId === line.materialId && row.manualId === procurement.manualId);
    const assigned = unchanged ? allocated(line.allocations, line.unit) : null;
    const received = reviewReason ? null : allocations.reduce((sum, row) => sum.plus(row.receivedQuantity), zero);
    return { id: line.id, materialId: line.materialId, materialName: line.material.name, unit: line.unit, plannedQuantity: Number(planned),
      allocatedQuantity: assigned?.toNumber() ?? null, receivedQuantity: received?.toNumber() ?? null,
      remainingToAllocate: assigned ? planned.minus(assigned).toNumber() : null,
      remainingToReceive: received ? planned.minus(received).toNumber() : null,
      reviewReason, legacyLinkedQuantity: Number(line.linkedImportQuantity), allocations };
  }) };
}

async function candidateBatches(db, parentId, lineId, keyword, { page, pageSize, skip, take }) {
  if (!lineId) conflict("请选择采购明细。", "ALLOCATION_ITEM_REQUIRED", 400);
  const line = await purchaseLine(db, parentId, lineId);
  const where = { manualId: line.procurement.manualId, materialId: line.materialId, deletedAt: null,
    status: { notIn: ["停用", "作废", "异常关闭", "取消", "已取消"] }, ...(keyword ? { importBatchNo: { contains: keyword } } : {}) };
  const [rows, total] = await Promise.all([db.importBatch.findMany({ where, skip, take, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    include: { purchaseAllocations: batchAllocations } }), db.importBatch.count({ where })]);
  return { page, pageSize, total, items: rows.map((batch) => {
    let availableQuantity = null;
    try { availableQuantity = new Prisma.Decimal(batch.declaredQuantity).minus(allocated(batch.purchaseAllocations, batch.unit)).toNumber(); }
    catch (error) { if (error.code !== "BALANCE_RECONCILIATION_REQUIRED") throw error; }
    return { id: batch.id, importBatchNo: batch.importBatchNo, unit: batch.unit, declaredQuantity: Number(batch.declaredQuantity),
      inboundQuantity: Number(batch.inboundQuantity), availableQuantity };
  }) };
}
module.exports = { allocateLine, candidateBatches, readAllocations };
