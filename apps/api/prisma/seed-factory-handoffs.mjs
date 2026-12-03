import service from "../src/factory-handoff-api.js";
export async function seedFactoryHandoffs(db) {
  const order = await db.outsourcingOrder.findUnique({ where: { outsourcingNo: "DEMO-OUT-01" }, include: { returnItems: { include: { inventoryMovement: true } } } });
  const prod = await db.productionRecord.findUnique({ where: { productionNo: "DEMO-PROD-01" }, include: { inputItems: { include: { inventoryMovement: true } } } });
  if (!order || !prod) return;
  const returned = order.returnItems.find((r) => r.inventoryMovement?.movementNo === "DEMO-MOVE-04");
  const input = prod.inputItems.find((r) => r.productItemId && r.productItemId === returned?.productItemId);
  if (!returned || !input?.inventoryMovement) return;
  // Two separately signed portions of the same existing handoff; no new stock movement.
  for (const [suffix, quantityKg] of [["A",36], ["B",24]]) {
    const lotCode = "DEMO-RETURN-LOT-" + suffix;
    const lot = await db.batchCode.upsert({ where: { batchCode: lotCode }, update: {}, create: { batchCode: lotCode,
      manualId: prod.manualId, productItemId: input.productItemId, sourceType: "委外返厂", receivedDate: returned.returnDate, qualityStatus: "合格" } });
    for (const [side, entityType, owner, movement] of [
      ["RETURN","OutsourcingOrder",order,returned.inventoryMovement], ["USE","ProductionRecord",prod,input.inventoryMovement],
    ]) {
      const id = "DEMO-HANDOFF-" + side + "-" + suffix;
      await db.attachment.upsert({ where: { id }, update: {}, create: { id, fileName: "虚构交接凭证 " + side + "-" + suffix,
        fileCategory: "业务凭据", relatedEntityType: entityType, relatedEntityId: owner.id, isOfficial: true, fileVersion: "V1",
        remark: "批号=" + lotCode + "\n流水号=" + movement.movementNo + "\n数量kg=" + quantityKg + "\n演示交接双方按同一实物批号签收。" } });
    }
    if (suffix !== "A" || await db.factoryHandoffAllocation.findFirst({ where: { productionRecordId: prod.id } })) continue;
    const source = await service.handoffContext(db,prod.id);
    const proof = source.options.evidence.find((p) => p.lotId === lot.id && p.returnItemId === returned.id && p.inputItemId === input.id);
    if (!proof) throw new Error("缺少虚构委外双端凭据，请核对种子。");
    await service.allocate(db,prod.id,{ returnItemId: returned.id,inputItemId:input.id,lotId:lot.id,evidenceId:proof.id,quantityKg,
      scopeConfirmed:true,note:"虚构首批交接已核对，剩余实物部分另有独立双端凭证。" }, { id:"demo-user-warehouse",name:"仓储岗" }, false);
  }
}
