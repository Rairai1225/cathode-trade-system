import assert from "node:assert/strict";

const lots = [
  { suffix: "CO-01", element: "Co", input: 21, output: 18, assay: 17, elementKg: 3.57, pending: 0.02 },
  { suffix: "CO-02", element: "Co", input: 16, output: 14, assay: 18.5, elementKg: 2.96, pending: 0.03 },
  { suffix: "LI-01", element: "Li", input: 12.5, output: 10, assay: 8, water: 2, elementKg: 0.98, pending: 0.03 },
];

// Verify the original archived sample even if a local editor has since added a revision.
export async function verifyElementBatches(db, get) {
  const samples = [];
  for (const lot of lots) {
    const productionNo = `DEMO-PROD-${lot.suffix}`;
    const record = await db.productionRecord.findUniqueOrThrow({
      where: { productionNo },
      include: { inputItems: true, outputItems: true, consumption: true, routeTemplate: true },
    });
    const [input] = record.inputItems;
    const [output] = record.outputItems;
    assert.equal(record.inputItems.length, 1);
    assert.equal(record.outputItems.length, 1);
    assert.equal(record.routeTemplate.applicableProductId, output.productItemId);
    assert.equal(record.consumption.materialId, input.materialId);
    assert.equal(Number(input.inputQuantity), lot.input);
    assert.equal(Number(output.outputQuantity), lot.output);
    const qc = await db.qualityInspectionReport.findUniqueOrThrow({
      where: { reportNo: `DEMO-QC-${lot.suffix}` },
      include: { importBatch: true, items: true },
    });
    assert.equal(qc.productionRecordId, record.id);
    assert.equal(qc.importBatch.materialId, input.materialId);
    assert.equal(Number(qc.importBatch.inboundQuantity), lot.input);
    assert.equal(qc.importBatch.manualId, record.manualId);
    const stock = await db.inventoryMovement.findMany({
      where: { sourceId: { in: [qc.importBatchId, record.id] }, deletedAt: null },
    });
    for (const [tag, sourceId, direction, quantity, link] of [
      ["IN", qc.importBatchId, "增加", lot.input, null],
      ["ISSUE", record.id, "减少", lot.input, input.inventoryMovementId],
      ["RECEIVE", record.id, "增加", lot.output, output.inventoryMovementId],
    ]) {
      const move = stock.find((row) => row.movementNo === `DEMO-MOVE-${lot.suffix}-${tag}`);
      assert.ok(move, `${productionNo} / ${tag}`);
      assert.equal(move.sourceId, sourceId);
      assert.equal(move.direction, direction);
      assert.equal(Number(move.quantity), quantity);
      assert.equal(move.unit, "kg");
      assert.equal(move.status, "已确认");
      assert.equal(move.affectsManualBalance, true);
      if (link) assert.equal(move.id, link);
    }
    const data = await get(`/p1/production-records/${record.id}/material-reviews?element=${lot.element}`);
    const archived = data.items.find((item) => item.revision === 1 && item.snapshot.element === lot.element);
    assert.ok(archived);
    assert.equal(archived.status, "reviewed");
    const { source, pendingKg, evidence, values } = archived.snapshot;
    assert.equal(source.reportId, qc.id);
    assert.equal(source.batchCodeId, qc.batchCodeId);
    assert.equal(source.ratePct, lot.assay);
    assert.equal(source.inputKg, lot.input);
    if (lot.water !== undefined) {
      const water = qc.items.filter((item) => item.itemName === "游离水分");
      assert.equal(water.length, 1);
      assert.equal(source.moistureItemId, water[0].id);
      assert.equal(source.moisturePct, lot.water);
    }
    const expected = lot.input * (1 - (lot.water ?? 0) / 100) * lot.assay / 100;
    assert.equal(Number(expected.toFixed(6)), lot.elementKg);
    assert.equal(source.elementKg, lot.elementKg);
    const difference = values.openingKg + expected - values.productKg - values.closingKg
      - values.recoveredKg - values.confirmedLossKg;
    assert.equal(Number(difference.toFixed(6)), lot.pending);
    assert.equal(pendingKg, lot.pending);
    const documents = await db.attachment.findMany({
      where: { id: { in: Object.values(evidence).map((document) => document.id) }, relatedEntityId: record.id, isOfficial: true },
    });
    assert.equal(documents.length, 4);
    samples.push({ record, qc, archived });
  }
  const [first, second, lithium] = samples;
  assert.equal(new Set(samples.map((row) => row.qc.batchCodeId)).size, 3);
  assert.equal(first.record.routeTemplateId, second.record.routeTemplateId);
  assert.equal(first.record.consumptionId, second.record.consumptionId);
  assert.notEqual(first.record.routeTemplateId, lithium.record.routeTemplateId);
  const previous = first.archived.snapshot;
  const current = second.archived.snapshot;
  assert.equal(current.carryFrom.id, first.archived.id);
  assert.equal(current.values.openingKg, previous.values.closingKg);
  const nextStart = new Date(previous.period.endDate + "T00:00:00.000Z");
  nextStart.setUTCDate(nextStart.getUTCDate() + 1);
  assert.equal(current.period.startDate, nextStart.toISOString().slice(0, 10));
  const link = await db.materialCarryLink.findFirstOrThrow({
    where: { predecessorId: first.record.id, successorId: second.record.id, element: "Co" },
  });
  assert.equal(link.reviewId, first.archived.id);
}
