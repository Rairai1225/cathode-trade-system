const { readAllocations } = require("./import-procurement-allocations");
const { balanceAmount } = require("./p1-quantity-utils");

function quantityIn(value, from, to) {
  try { return balanceAmount(value, from, to, "发料来源"); }
  catch (error) {
    if (error.code === "BALANCE_RECONCILIATION_REQUIRED") return null;
    throw error;
  }
}

const FILE_CATEGORY = "发料批次来源凭据";
const ENTITY_TYPE = "OutsourcingIssueItem";
const READ_PAGES = ["page.p1-outsourcing-orders", "page.p1-import-batches", "page.import-procurements",
  "page.p1-inventory-movements", "page.batch-codes", "page.attachments"];
const FIELDS = ["进口批次", "采购单", "原料批号", "入库流水", "发料流水", "入库数量", "发料数量", "单位"];
const pending = (reason) => ({ status: "pending", reason });

function readOriginProof(remark) {
  const fields = {};
  for (const line of String(remark || "").split(/\r?\n/)) {
    const parts = line.match(/^([^=＝]+)[=＝](.+)$/);
    if (!parts) continue;
    const key = parts[1].trim();
    if (!FIELDS.includes(key)) continue;
    if (Object.hasOwn(fields, key)) return null;
    fields[key] = parts[2].trim();
  }
  if (FIELDS.some((key) => !fields[key])) return null;
  for (const key of ["入库数量", "发料数量"]) {
    if (!/^\d+(\.\d+)?$/.test(fields[key])) return null;
    const quantity = Number(fields[key]);
    if (!Number.isFinite(quantity) || quantity <= 0) return null;
    fields[key] = quantity;
  }
  return fields;
}

function isPosted(movement, owner, item, sourceModule, type, direction, quantity, unit) {
  return movement && !movement.deletedAt && movement.status === "已确认" && movement.confirmedAt &&
    movement.originalReversalRecords.length === 0 && movement.manualId === owner.manualId &&
    movement.sourceId === owner.id && movement.sourceModule === sourceModule && movement.itemKind === "material" &&
    movement.materialId === item.materialId && movement.movementType === type && movement.direction === direction &&
    quantityIn(movement.quantity, movement.unit, unit)?.eq(quantity);
}

function checkOrigin(order, item, files, lines, moves) {
  if (!files.length) return pending("本行尚未归档正式的发料批次来源凭据。");
  if (files.length !== 1) return pending("本行有多份正式来源凭据，需核实当前有效版本。");
  const [file] = files;
  const tags = readOriginProof(file.remark);
  if (!file.fileVersion.trim() || !tags) return pending("来源凭据缺少版本、批号、流水、数量或单位。");
  const matching = lines.filter((line) => line.procurement.planNo === tags["采购单"] &&
    (line.allocations?.length ? line.allocations.some((row) => row.importBatch.importBatchNo === tags["进口批次"])
      : line.procurement.linkedImportBatch?.importBatchNo === tags["进口批次"]) && line.batchCode?.batchCode === tags["原料批号"] &&
    line.materialId === item.materialId);
  if (matching.length !== 1) return pending("采购行、进口批次与原料批号无法唯一对应。");
  const [line] = matching;
  const { procurement, batchCode } = line;
  const assignment = line.allocations?.find((row) => row.importBatch.importBatchNo === tags["进口批次"]);
  const inbound = assignment?.importBatch || procurement.linkedImportBatch;
  const receipt = moves.get(tags["入库流水"]);
  const issue = moves.get(tags["发料流水"]);
  const unit = tags["单位"];
  const receiptQuantity = tags["入库数量"];
  const issueQuantity = tags["发料数量"];
  if (procurement.manualId !== order.manualId || inbound.manualId !== order.manualId || batchCode.manualId !== order.manualId ||
      inbound.materialId !== item.materialId || batchCode.materialId !== item.materialId || inbound.deletedAt ||
      batchCode.deletedAt || batchCode.status !== "启用" || !["已入库", "部分入库"].includes(inbound.inboundStatus)) {
    return pending("手册、料件、原料批状态或进口入库状态不一致。");
  }
  // The signed file must name the inbound movement and the actual issue. FIFO by
  // itself cannot identify the physical lot. Check the named receipt's share.
  const share = assignment && line.receiptShares?.get(assignment.id)?.find((r) => r.movementNo === tags["入库流水"]);
  const credited = assignment ? (share && quantityIn(share.quantity, share.unit, unit)) :
    quantityIn(line.linkedImportQuantity, line.unit, unit);
  if (!credited?.gte(issueQuantity) || !quantityIn(item.issueQuantity, item.unit, unit)?.eq(issueQuantity) ||
      !quantityIn(inbound.inboundQuantity, inbound.unit, unit)?.gte(receiptQuantity) || issueQuantity > receiptQuantity) {
    return pending("来源凭据与采购、入库或发料明细的数量和单位无法对齐。");
  }
  if (!isPosted(receipt, inbound, item, "import_batches", "进口入库", "增加", receiptQuantity, unit) ||
      !isPosted(issue, order, item, "outsourcing_orders", "外发出库", "减少", issueQuantity, unit) ||
      issue.id !== item.inventoryMovementId || receipt.movementAt > issue.movementAt) {
    return pending("入库或发料流水未确认、已冲正，或单据、时序与本行不符。");
  }
  return { status: "verified", importBatchNo: inbound.importBatchNo, procurementNo: procurement.planNo,
    lotCode: batchCode.batchCode, receiptMovementNo: receipt.movementNo, issueMovementNo: issue.movementNo,
    receiptQuantity, issueQuantity, unit, evidence: { id: file.id, name: file.fileName, version: file.fileVersion } };
}

async function getIssueOrigins(db, order, permissions) {
  const items = order.issueItems || [];
  if (!READ_PAGES.every((page) => permissions.includes(page))) {
    return new Map(items.map((item) => [item.id, { status: "restricted", reason: "当前角色缺少查看来源台账的权限。" }]));
  }
  const files = await db.attachment.findMany({ where: { relatedEntityType: ENTITY_TYPE,
    relatedEntityId: { in: items.map((item) => item.id) }, fileCategory: FILE_CATEGORY, deletedAt: null, isOfficial: true } });
  const tags = files.map((file) => readOriginProof(file.remark)).filter(Boolean);
  const [lines, movements] = tags.length ? await Promise.all([
    db.importProcurementItem.findMany({ where: { deletedAt: null, status: "启用", procurement: { manualId: order.manualId,
      deletedAt: null, status: "启用", planNo: { in: tags.map((p) => p["采购单"]) } } },
      include: { allocations: { include: { importBatch: true } }, procurement: { include: { linkedImportBatch: true } }, batchCode: true } }),
    db.inventoryMovement.findMany({ where: { manualId: order.manualId, movementNo: { in: tags.flatMap((p) => [p["入库流水"], p["发料流水"]]) } },
      include: { originalReversalRecords: { where: { reversalInventoryMovementId: { not: null } }, take: 1 } } }),
  ]) : [[], []];
  const explicitParents = new Set(lines.filter((line) => line.allocations.length).map((line) => line.procurementId));
  const receiptShares = new Map();
  for (const parentId of explicitParents) {
    const ledger = await readAllocations(db, parentId);
    for (const line of ledger.items) {
      for (const allocation of line.allocations) receiptShares.set(allocation.id, allocation.receipts);
    }
  }
  for (const line of lines) line.receiptShares = receiptShares;
  const moves = new Map(movements.map((row) => [row.movementNo, row]));
  return new Map(items.map((item) => [item.id, checkOrigin(order, item, files.filter((file) => file.relatedEntityId === item.id), lines, moves)]));
}

module.exports = { FILE_CATEGORY, ENTITY_TYPE, getIssueOrigins, READ_PAGES };
