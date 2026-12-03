const { Prisma } = require("@prisma/client");
const { balanceAmount } = require("./p1-quantity-utils");

const returnKinds = ["退货", "退运", "退回", "返销"];
const returned = (text) => returnKinds.some((value) => String(text ?? "").includes(value));
const scopeOf = (line) => line?.manualId || line?.salesOrder?.manualId;

// declaredExportQuantity is a maintained balance field. A confirmed shipment
// alone cannot tell us that this balance has already used its quota.
function reconcileOccupancy(lines, balance, batchLines, returns) {
  const unit = balance.registeredUnit;
  const base = { productItemId: balance.productItemId, manualId: balance.manualId, unit };
  const pending = (reason) => ({ ...base, state: "待核", reason, outstanding: null });
  const amount = (value, from) => balanceAmount(value, from, unit, "订单占用");
  const zero = new Prisma.Decimal(0);
  try {
    const byLine = new Map(lines.map((line) => [line.id, amount(line.occupiedQuantity ?? line.orderQuantity, line.unit)]));
    const gross = [...byLine.values()].reduce((sum, value) => sum.plus(value), zero);
    const recorded = amount(balance.declaredExportQuantity, unit);
    const allowance = amount(balance.registeredQuantity, unit).minus(recorded);
    if (balance.remainingQuantity == null || !allowance.eq(String(balance.remainingQuantity)) ||
        !["出口", "export_product"].includes(balance.balanceDirection)) {
      return pending("备案、已申报与手册剩余额度尚未对齐。");
    }
    if (gross.isZero()) return { ...base, state: "已核", gross: 0, credited: 0, outstanding: 0, available: allowance.toNumber() };
    if (returns.some((m) => m.manualId === balance.manualId && m.productItemId === balance.productItemId)) {
      return pending("存在同手册成品退运或退货记录，请先确认申报额度的调整。");
    }
    let declaredTotal = zero;
    const attributed = new Map();
    const movementIds = new Set();
    for (const row of batchLines) {
      const batch = row.exportBatch;
      const source = row.salesOrderItem;
      const sameBucket = batch.manualId === balance.manualId && row.productItemId === balance.productItemId;
      if (!sameBucket && !byLine.has(row.salesOrderItemId)) continue;
      if (!batch.customsConfirmedAt && ["待报关", "未报关", "草稿"].includes(batch.customsDeclarationStatus)) continue;
      const movement = row.inventoryMovement;
      if (!sameBucket || batch.deletedAt || row.deletedAt || batch.customsDeclarationStatus !== "已报关" ||
          !batch.customsConfirmedAt || !batch.customsConfirmedById || !batch.outboundDate ||
          ["异常", "作废"].includes(batch.exportStatus) || returned(batch.exportStatus) ||
          batch.exceptionCases?.some((c) => returned(c.exceptionType) || returned(c.nonconformingDisposition))) {
        return pending("申报状态、交付状态或手册产品归属待核。");
      }
      if (!source || source.id !== row.salesOrderItemId || source.salesOrderId !== batch.salesOrderId ||
          scopeOf(source) !== batch.manualId || source.productItemId !== row.productItemId) {
        return pending("已申报批次未能唯一归属同手册、同产品的订单明细。");
      }
      if (!movement || movementIds.has(movement.id) || movement.id !== row.inventoryMovementId ||
          movement.deletedAt || movement.status !== "已确认" || !movement.confirmedAt || !movement.affectsManualBalance ||
          movement.manualId !== batch.manualId || movement.productItemId !== row.productItemId ||
          movement.itemKind !== "product_item" || movement.sourceModule !== "export_batches" || movement.sourceId !== batch.id ||
          movement.movementType !== "出口出库" || movement.direction !== "减少" ||
          movement.originalReversalRecords?.some((r) => r.reversalInventoryMovementId || ["待确认", "已确认"].includes(r.status))) {
        return pending("出口流水、归属或冲正状态待核。");
      }
      const used = amount(row.exportQuantity, row.unit);
      if (!used.eq(amount(movement.quantity, movement.unit))) return pending("出口明细与出库流水的数量不一致。");
      movementIds.add(movement.id);
      declaredTotal = declaredTotal.plus(used);
      if (byLine.has(source.id)) attributed.set(source.id, (attributed.get(source.id) || zero).plus(used));
    }
    if (!declaredTotal.eq(recorded)) return pending("逐笔核实的已申报量与手册已申报量不一致。");
    let credited = zero;
    for (const [id, used] of attributed) credited = credited.plus(Prisma.Decimal.min(used, byLine.get(id)));
    return { ...base, state: "已核", gross: gross.toNumber(), credited: credited.toNumber(),
      outstanding: gross.minus(credited).toNumber(), available: allowance.toNumber() };
  } catch (error) {
    if (error.code === "BALANCE_RECONCILIATION_REQUIRED") return pending("订单、流水和手册的计量单位或数量待核。");
    throw error;
  }
}

module.exports = { reconcileOccupancy, returnKinds };
