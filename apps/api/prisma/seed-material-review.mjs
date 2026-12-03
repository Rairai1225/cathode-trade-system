import reviewService from "../src/production-material-review-api.js";

export async function seedMaterialReview(db) {
  const record = await db.productionRecord.findUnique({ where: { productionNo: "DEMO-PROD-01" }, include: { consumption: true } });
  if (!record?.consumption) return;
  const where = { productionRecordId: record.id, materialId: record.consumption.materialId };
  if (await db.productionMaterialReview.findFirst({ where })) return;
  const report = await db.qualityInspectionReport.findUnique({ where: { reportNo: "DEMO-QC-02" }, include: { items: true } });
  const assay = report?.items.find((item) => item.itemName === "镍元素含量（原样基）");
  if (!assay || report.productionRecordId !== record.id) return;

  // Explicitly fictional records, exclusively for the example batch. No history is reconstructed.
  const fixtures = [
    ["stock", "DEMO-STOCK-COUNT-01", "本厂期初与期末盘点表", "在同一生产期间及料乙来源边界内，期初在制 0.12 kg Ni，期末在制 0.18 kg Ni。"],
    ["allocation", "DEMO-ALLOCATION-01", "成品来源分摊记录", "演示标签独立追踪复核：合格产出所含镍中 3.10 kg Ni 归属于本批料乙，其余成分及返厂前驱体单列。"],
    ["recovery", "DEMO-RECOVERY-01", "本批回收物测定记录", "本批料乙来源的回收物折镍量 0.15 kg Ni，独立留存，不列入工艺损耗。"],
    ["loss", "DEMO-LOSS-01", "内部工艺损耗判定记录", "演示工艺岗另行复核并签认 0.02 kg Ni，限内部台账；尚待核对的数量另列。"],
  ];
  const evidence = {};
  for (const [key, id, name, note] of fixtures) {
    const row = await db.attachment.upsert({ where: { id }, update: {}, create: { id, fileName: name,
      relatedEntityType: "ProductionRecord", relatedEntityId: record.id, fileCategory: "单耗依据", fileVersion: "V1",
      isOfficial: true, submittedToCustoms: false, remark: note } });
    evidence[key] = row.id;
  }
  const author = await db.user.findUniqueOrThrow({ where: { id: "demo-user-quality" } });
  await reviewService.appendReview(db, record.id, {
    expectedRevision: 0, status: "reviewed", assayId: assay.id, scopeConfirmed: true,
    values: { openingKg: 0.12, closingKg: 0.18, productKg: 3.10, recoveredKg: 0.15, confirmedLossKg: 0.02 },
    evidence, note: "独立虚构教学样本。仅核本厂该物料来源的镍；另有 0.03 kg Ni 去向待查。"
  }, author);
}
