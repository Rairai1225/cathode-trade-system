// Invoked only in verify-material-continuity's disposable database.
import assert from "node:assert/strict";
import origin from "../src/outsourcing-import-origin.js";
import { seedIssueOrigin } from "../prisma/seed-issue-origin.mjs";

export async function verifyIssueOrigin(db, get) {
  const order = await db.outsourcingOrder.findUniqueOrThrow({ where: { outsourcingNo: "DEMO-OUT-01" }, include: { issueItems: true } });
  const [one] = order.issueItems;
  const proof = await db.attachment.findUniqueOrThrow({ where: { id: "demo-origin-slip-01-v1" } });
  const movesBefore = await db.inventoryMovement.count();
  const receipt = await db.inventoryMovement.findUniqueOrThrow({ where: { movementNo: "DEMO-MOVE-01" } });
  const issue = await db.inventoryMovement.findUniqueOrThrow({ where: { id: one.inventoryMovementId } });
  const read = async () => (await get("/p1/outsourcing-orders/" + order.id)).issueItems.find((row) => row.id === one.id).importOrigin;
  const expected = { status: "verified", importBatchNo: "DEMO-IMPORT-01", procurementNo: "DEMO-PURCHASE-01", lotCode: "DEMO-RAW-BATCH-01",
    receiptMovementNo: receipt.movementNo, issueMovementNo: issue.movementNo, receiptQuantity: 100, issueQuantity: 65, unit: "kg",
    evidence: { id: proof.id, name: "模拟原料领料单 DEMO-PICK-01", version: "V1" } };
  assert.deepEqual(await read(), expected);
  await seedIssueOrigin(db);
  assert.deepEqual(await read(), expected);
  const restricted = await origin.getIssueOrigins(db, order, origin.READ_PAGES.filter((page) => page !== "page.attachments"));
  assert.equal(restricted.get(one.id).status, "restricted");
  assert.deepEqual(Object.keys(restricted.get(one.id)).sort(), ["reason", "status"]);
  async function updateProof(data) { await db.attachment.update({ where: { id: proof.id }, data }); }
  for (const data of [{ isOfficial: false }, { fileVersion: "  " }, { relatedEntityId: order.id },
    { remark: proof.remark.replace("DEMO-RAW-BATCH-01", "DEMO-RAW-BATCH-02") },
    { remark: proof.remark.replace("发料数量=65", "发料数量=64") },
    { remark: proof.remark.replace("单位=kg", "单位=t") }, { remark: proof.remark + "\n单位=kg" }]) {
    await updateProof(data);
    const value = await read();
    assert.deepEqual(Object.keys(value).sort(), ["reason", "status"]);
    assert.equal(value.status, "pending");
    await updateProof({ isOfficial: true, fileVersion: proof.fileVersion, relatedEntityId: one.id, remark: proof.remark });
  }
  const { id, ...extra } = proof;
  const duplicate = await db.attachment.create({data: extra});
  assert.equal((await read()).status, "pending");
  await db.attachment.delete({ where: { id: duplicate.id } });
  for (const move of [receipt, issue]) {
    const reversal = await db.inventoryReversalRecord.create({ data: {
      reversalCode: "test-origin-" + move.id, originalInventoryMovementId: move.id, originalInventoryMovementNo: move.movementNo,
      reversalInventoryMovementId: move.id === receipt.id ? issue.id : receipt.id, reversalReason: "隔离回归测试",
    } });
    assert.equal((await read()).status, "pending");
    await db.inventoryReversalRecord.delete({ where: { id: reversal.id } });
  }
  assert.deepEqual(await read(), expected);
  assert.equal(await db.inventoryMovement.count(), movesBefore);
  // The proof can name an earlier receipt on a batch with several deliveries.
  // A subsequent movement or the entire allocated quantity cannot replace it.
  const purchase = await db.importProcurement.findUniqueOrThrow({ where: { planNo: expected.procurementNo } });
  const line = await db.importProcurementItem.findFirstOrThrow({ where: { procurementId: purchase.id, materialId: one.materialId } });
  const allocation = await db.importProcurementAllocation.create({ data: { procurementItemId: line.id,
    importBatchId: receipt.sourceId, manualId: order.manualId, materialId: one.materialId, unit: "kg", quantity: 100 } });
  await db.importProcurement.update({ where: { id: purchase.id }, data: { linkedImportBatchId: null } });
  assert.deepEqual(await read(), expected);
  const { id: firstReceiptId, createdAt, updatedAt, ...movement } = receipt;
  await db.inventoryMovement.update({ where: { id: firstReceiptId }, data: { quantity: 70 } });
  const later = await db.inventoryMovement.create({ data: { ...movement, movementNo: "SIM-ORIGIN-LATER", quantity: 30,
    createdAt: new Date(createdAt.valueOf() + 1000) } });
  await updateProof({ remark: proof.remark.replace("入库数量=100", "入库数量=70") });
  assert.deepEqual(await read(), { ...expected, receiptQuantity: 70 });
  await updateProof({ remark: proof.remark.replace(receipt.movementNo, later.movementNo).replace("入库数量=100", "入库数量=30") });
  assert.equal((await read()).status, "pending");
  await updateProof({ remark: proof.remark.replace("入库数量=100", "入库数量=70"), isOfficial: false });
  assert.equal((await read()).status, "pending");
  await db.inventoryMovement.delete({ where: { id: later.id } });
  await db.inventoryMovement.update({ where: { id: firstReceiptId }, data: { quantity: receipt.quantity } });
  await db.importProcurementAllocation.delete({ where: { id: allocation.id } });
  await db.importProcurement.update({ where: { id: purchase.id }, data: { linkedImportBatchId: purchase.linkedImportBatchId } });
  await updateProof({ remark: proof.remark, isOfficial: true });
  assert.deepEqual(await read(), expected);

}
