// Attachments have polymorphic owners. Match both the owner type and the scoped
// business record, including individual issue/return lines from the selected manual.
function buildManualAttachmentOwners(data) {
  const owners = new Map();
  function add(types, values) {
    for (const value of values) {
      if (value == null || !String(value).trim()) continue;
      const key = String(value).trim();
      if (!owners.has(key)) owners.set(key, new Set());
      for (const type of types) owners.get(key).add(type);
    }
  }
  const manual = data.manual;
  if (!manual?.id) return owners;
  add(["manual", "processingmanual", "手册", "进料加工手册"], [manual.id, manual.manualNo]);
  const scoped = (rows = []) => rows.filter(row => row.manualId === undefined || row.manualId === manual.id);
  function records(types, rows, code) {
    for (const row of scoped(rows)) add(types, code ? [row.id, row[code]] : [row.id]);
  }
  records(["manualdocumentchecklist", "manualdocument", "手册资料清单"], data.manualDocuments);
  records(["consumption", "单耗", "单耗记录"], data.consumptions);
  records(["manualflowrecord"], data.flowRecords);
  records(["importbatch", "进口批次"], data.importBatches, "importBatchNo");
  records(["inventorymovement"], data.inventoryMovements, "movementNo");
  records(["outsourcingorder", "外发加工"], data.outsourcingOrders, "outsourcingNo");
  records(["productionrecord", "生产记录", "生产投入产出"], data.productionRecords, "productionNo");
  records(["exportbatch", "出口批次"], data.exportBatches, "exportBatchNo");
  records(["task", "taskitem"], data.tasks);
  records(["risk", "riskitem"], data.risks);
  for (const order of scoped(data.outsourcingOrders)) {
    records(["outsourcingissueitem", "外发发料行"], order.issueItems);
    records(["outsourcingreturnitem"], order.returnItems);
  }
  for (const record of scoped(data.productionRecords)) {
    records(["productioninputitem"], record.inputItems);
    records(["productionoutputitem"], record.outputItems);
  }
  for (const batch of scoped(data.exportBatches)) records(["exportbatchitem"], batch.items);
  return owners;
}

function filterManualAttachments(attachments, owners) {
  return (attachments || []).filter(item => {
    const type = String(item.relatedEntityType || "").trim().toLowerCase().replace(/[_\s-]+/g, "").replace(/batches$/, "batch").replace(/s$/, "");
    return owners.get(String(item.relatedEntityId || "").trim())?.has(type);
  });
}

module.exports = { buildManualAttachmentOwners, filterManualAttachments };
