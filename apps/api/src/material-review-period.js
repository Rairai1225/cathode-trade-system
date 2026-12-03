function invalid(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode, code: statusCode === 409 ? "REVISION_CONFLICT" : "INVALID_REVIEW_PERIOD" });
}

function day(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value ? value : null;
}

function nextDay(value) {
  const date = new Date(value + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0,10);
}

async function carryContext(db, context, element) {
  const scope = { materialId: context.materialId, element };
  const [rows, links] = await Promise.all([
    db.productionMaterialReview.findMany({ where: { ...scope, productionRecordId: { not: context.recordId },
      productionRecord: { manualId: context.manualId, routeTemplateId: context.routeTemplateId, productionStage: context.productionStage, deletedAt: null,
      customsConfirmStatus: "已确认", status: { notIn: ["异常","作废","停用"] }, consumption: { productItemId: context.standard.productItemId } } },
      include: { productionRecord: { select: { inputItems: { where: { materialId: context.materialId, deletedAt: null, itemKind: "material" },
        select: { inventoryMovement: { select: { warehouseId: true, status: true, deletedAt: true, originalReversalRecords: { where: { reversalInventoryMovementId: { not: null } }, take: 1, select: { id:true } } } } } } } } },
      orderBy: [{ productionRecordId: "asc" }, { revision: "desc" }] }),
    db.materialCarryLink.findMany({ where: scope, orderBy: { id: "asc" } }),
  ]);
  const incoming = links.find((link) => link.successorId === context.recordId);
  const outgoing = links.find((link) => link.predecessorId === context.recordId);
  const seen = new Set();
  const sources = [];
  for (const row of rows) {
    const current = !seen.has(row.productionRecordId);
    seen.add(row.productionRecordId);
    if (!current && row.id !== incoming?.reviewId) continue;
    const inputs = row.productionRecord.inputItems;
    if (!context.warehouseScope || !inputs.length || inputs.some(({ inventoryMovement: m }) =>
      !m || m.warehouseId !== context.warehouseScope || m.status !== "已确认" || m.deletedAt || m.originalReversalRecords.length)) continue;
    if (!context.routeTemplateId || !row.periodEnd || row.periodEnd >= context.productionDay || row.status !== "reviewed") continue;
    const link = links.find((item) => item.predecessorId === row.productionRecordId);
    if (link && !(link.successorId === context.recordId && link.reviewId === row.id)) continue;
    const snap = JSON.parse(row.snapshot);
    if (!Number.isFinite(snap.values?.closingKg) || !snap.evidence?.stock) continue;
    sources.push({ id: row.id, recordId: row.productionRecordId, productionNo: snap.productionNo, revision: row.revision,
      periodEnd: row.periodEnd, closingKg: snap.values.closingKg, element });
  }
  return { sources, incoming, outgoing };
}

function periodForReview(context, carry, body, latest) {
  const old = latest ? JSON.parse(latest.snapshot) : null;
  // An undated historical review stays undated. Its closing quantity cannot be carried.
  const start = body.startDate || null, end = body.endDate || null;
  if (body.element && body.status === "reviewed" && (!start || !end)) invalid("正式元素复核须明确期初与期末日期。");
  if (start || end || body.carryForwardReviewId || old?.period?.startDate) {
    if (!day(start) || !day(end) || start > end || !context.productionDay ||
        context.productionDay < start || context.productionDay > end) invalid("核算期须使用有效日期并覆盖该生产日期。");
  }
  if (carry.incoming && carry.incoming.reviewId !== body.carryForwardReviewId) invalid("本批已有承接来源，须沿用原快照。", 409);
  let source = null;
  if (body.carryForwardReviewId) {
    source = carry.sources.find((row) => row.id === body.carryForwardReviewId);
    if (!source || nextDay(source.periodEnd) !== start) invalid("请选择同手册、料件、元素与工序的相邻上一期已复核期末。", 409);
    if (body.values?.openingKg === null || body.values?.openingKg === "" || Number(body.values?.openingKg) !== source.closingKg) invalid("当期期初须与上期冻结的期末量相等。");
  }
  if (carry.outgoing && (body.status !== "reviewed" || Number(body.values?.closingKg) !== old?.values?.closingKg || end !== old?.period?.endDate || start !== old?.period?.startDate)) {
    invalid("期末已被后期承接，原结转数量和期间已锁定。", 409);
  }
  return { period: start ? { startDate: start, endDate: end } : null, carryFrom: source };
}

module.exports = { carryContext, periodForReview };
