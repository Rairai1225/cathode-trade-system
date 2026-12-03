const { prisma } = require("./db");
const { requireLogin } = require("./p1-quantity-utils");
const { requirePermission } = require("./access-control-service");
const { ok } = require("./response");
const { createHash } = require("node:crypto");

const { carryContext, periodForReview } = require("./material-review-period");
const elementPatterns = { Ni: /镍元素|镍含量|\bNi\b/i, Co: /钴元素|钴含量|\bCo\b/i, Li: /锂元素|锂含量|\bLi\b/i };
function validElement(value) {
  if (value === undefined || value === null) return "Ni";
  if (!Object.hasOwn(elementPatterns, value)) invalid("仅支持 Ni、Co 和 Li 元素。");
  return value;
}

const quantityKeys = ["openingKg", "closingKg", "productKg", "recoveredKg", "confirmedLossKg"];
const proofKeys = ["stock", "allocation", "recovery", "loss"];
const weight = new Map([["kg", 1], ["千克", 1], ["公斤", 1], ["g", 0.001], ["克", 0.001], ["t", 1000], ["吨", 1000]]);
const round = (n) => Number(n.toFixed(9));

function invalid(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode, code: statusCode === 409 ? "REVISION_CONFLICT" : "MATERIAL_REVIEW_INVALID" });
}

function numeric(value) {
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())) value = Number(value);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function assaysFromReports(reports) {
  const assays = [];
  for (const report of reports) {
    if (!["已完成", "已复核"].includes(report.inspectionStatus) || report.status === "停用") continue;
    const percentages = report.items.filter((item) => !item.deletedAt && item.status !== "停用" && ["%", "％"].includes(item.unit?.trim()));
    const waters = percentages.filter((item) => /游离水分|自由水分/i.test(item.itemName) && numeric(item.measuredValue) !== null && numeric(item.measuredValue) < 100);
    for (const item of percentages) {
      const matches = Object.entries(elementPatterns).filter(([, regex]) => regex.test(item.itemName));
      if (matches.length !== 1) continue;
      const element = matches[0][0];
      const isWet = /原样基|湿基/.test(item.itemName);
      const isDry = /干基/.test(item.itemName);
      const ratePct = numeric(item.measuredValue);
      if (isWet === isDry || ratePct === null || ratePct > 100 || (isDry && waters.length !== 1)) continue;
      assays.push({ element, id: item.id, reportId: report.id, reportNo: report.reportNo, itemName: item.itemName, ratePct,
        basis: isDry ? "dry" : "wet", moisturePct: isDry ? numeric(waters[0].measuredValue) : null,
        moistureItemId: isDry ? waters[0].id : null, batchCodeId: report.batchCodeId, reportDate: report.inspectionDate });
    }
  }
  return assays;
}

async function reviewContext(db, recordId) {
  const movement = { include: { originalReversalRecords: { where: { reversalInventoryMovementId: { not: null } }, take: 1 } } };
  const record = await db.productionRecord.findFirst({
    where: { id: recordId, deletedAt: null },
    include: { consumption: { include: { material: true } },
      inputItems: { where: { deletedAt: null }, orderBy: { id: "asc" }, include: { inventoryMovement: movement } },
      outputItems: { where: { deletedAt: null }, orderBy: { id: "asc" }, include: { inventoryMovement: movement } } },
  });
  if (!record || !record.consumption || record.consumption.deletedAt || record.manualId !== record.consumption.manualId) invalid("没有匹配的生产单和登记版本。", 404);
  const standard = record.consumption;
  const [reports, attachments] = await Promise.all([
    db.qualityInspectionReport.findMany({ where: { productionRecordId: record.id, manualId: record.manualId,
      materialId: standard.materialId, deletedAt: null }, orderBy: { id: "asc" }, include: { items: { orderBy: { id: "asc" } } } }),
    db.attachment.findMany({ where: { relatedEntityType: "ProductionRecord", relatedEntityId: record.id, isOfficial: true, deletedAt: null },
      orderBy: { id: "asc" }, select: { id: true, fileName: true, fileVersion: true, remark: true } }),
  ]);
  const issues = [];
  if (record.customsConfirmStatus !== "已确认" || ["异常", "作废", "停用"].includes(record.status)) issues.push("生产单未正常过账。");
  const directInputs = record.inputItems.filter((row) => row.itemKind === "material" && row.materialId === standard.materialId);
  const outputItems = record.outputItems.filter((row) => row.productItemId === standard.productItemId);
  function posted(row, direction, quantityField, entityKey, entityId) {
    const m = row.inventoryMovement;
    return m && !m.deletedAt && m.status === "已确认" && !m.originalReversalRecords.length &&
      m.manualId === record.manualId && m.sourceId === record.id && m.direction === direction && m[entityKey] === entityId &&
      m.unit === row.unit && Number(m.quantity) > 0 && Number(m.quantity) === Number(row[quantityField]);
  }
  if (!directInputs.length || directInputs.some((row) => !posted(row, "减少", "inputQuantity", "materialId", standard.materialId))) issues.push("目标料件未过账、已冲正或流水与明细不一致。");
  if (!outputItems.length || outputItems.some((row) => !posted(row, "增加", "outputQuantity", "productItemId", standard.productItemId))) issues.push("目标成品未过账、已冲正或流水与明细不一致。");
  if (directInputs.some((row) => !weight.has(row.unit.trim().toLowerCase()))) issues.push("投料单位无法折算至公斤。");
  let inputKg = issues.length ? null : round(directInputs.reduce((sum, row) => sum + Number(row.inputQuantity) * weight.get(row.unit.trim().toLowerCase()), 0));
  if (inputKg !== null && !Number.isFinite(inputKg)) {
    issues.push("投料数量超出可核算的数值范围。");
    inputKg = null;
  }
  const warehouseIds = directInputs.map((row) => row.inventoryMovement?.warehouseId);
  const warehouseScope = warehouseIds.length && warehouseIds.every((id) => id && id === warehouseIds[0]) ? warehouseIds[0] : null;
  const movements = directInputs.filter((row) => row.inventoryMovement).map((row) => ({ movementNo: row.inventoryMovement.movementNo,
    id: row.inventoryMovementId, quantity: Number(row.inputQuantity), unit: row.unit }));
  const outputs = outputItems.map((row) => ({ movementNo: row.inventoryMovement?.movementNo || null, quantity: Number(row.outputQuantity), unit: row.unit }));
  return { productionNo: record.productionNo, warehouseScope, productionDay: record.productionDate?.toISOString().slice(0,10) || null, routeTemplateId: record.routeTemplateId, productionStage: record.productionStage, recordId, manualId: record.manualId, consumptionId: standard.id,
    materialId: standard.materialId, materialName: standard.material.name, version: standard.declarationVersion,
    standard: { version: standard.declarationVersion, declaredUnitConsumption: standard.declaredUnitConsumption,
      netConsumption: standard.netConsumption, materialUnit: standard.material.unit, productItemId: standard.productItemId },
    inputKg, movements, outputs, issues, assays: assaysFromReports(reports),
    attachments: attachments.map((a) => ({ id: a.id, name: a.fileName, version: a.fileVersion, note: a.remark || "" })) };
}

function buildReview(context, body) {
  if (!body || !["draft", "reviewed"].includes(body.status)) invalid("请选择草稿或内部复核。");
  const issues = [...context.issues];
  const element = validElement(body.element);
  const assay = context.assays.find((row) => row.id === body.assayId && (row.element || "Ni") === element);
  if (body.assayId && !assay) invalid("化验项目与本批料件、报告状态或干湿基不匹配。");
  if (!assay) issues.push("尚缺可核的本批料件对应元素化验依据。");
  if (body.scopeConfirmed !== true) issues.push("尚未确认批次取样覆盖、期间边界与成品来源分摊。");
  const values = {};
  for (const key of quantityKeys) {
    const raw = body.values?.[key];
    values[key] = numeric(raw);
    if (raw !== null && raw !== undefined && raw !== "" && values[key] === null) invalid("分类数量须为非负有限数字。");
  }
  if (Object.values(values).some((n) => n === null)) issues.push("分类数量未填齐；实测为零请填写 0。");
  const evidence = {};
  for (const key of proofKeys) {
    const id = body.evidence?.[key];
    evidence[key] = context.attachments.find((row) => row.id === id) || null;
    if (id && !evidence[key]) invalid("依据须为本生产单已登记的正式附件版本。");
  }
  if (!evidence.stock || !evidence.allocation || !evidence.recovery) issues.push("尚缺期初期末盘点、成品来源分摊或回收依据。");
  if (values.confirmedLossKg > 0 && (body.status !== "reviewed" || !evidence.loss ||
      ["stock", "allocation", "recovery"].some((key) => evidence[key]?.id === evidence.loss.id))) {
    invalid("计入已确认损耗须选择内部复核并提供独立的损耗认定凭据。");
  }
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > 1500) invalid("复核说明请控制在 1500 字以内。");
  if (!note) issues.push("缺少复核说明。");
  const elementKg = numeric(context.inputKg) === null || !assay ? null :
    round(context.inputKg * (assay.basis === "dry" ? 1 - assay.moisturePct / 100 : 1) * (assay.ratePct / 100));
  if (elementKg === null && !context.issues.length && assay) issues.push("投入折元素量缺少有效依据。");
  const outputs = context.outputs || [];
  if (outputs.length && outputs.every((row) => weight.has(row.unit?.trim()?.toLowerCase()))) {
    const productWeight = outputs.reduce((total, row) => total + row.quantity * weight.get(row.unit.trim().toLowerCase()), 0);
    if (values.productKg !== null && values.productKg > productWeight) issues.push("归属该料件的元素量超过本批成品总重量。");
  }
  let pendingKg = issues.length || elementKg === null ? null : round(values.openingKg + elementKg -
    values.productKg - values.closingKg - values.recoveredKg - values.confirmedLossKg);
  if (pendingKg !== null && !Number.isFinite(pendingKg)) {
    issues.push("分类数量合计超出计算范围。");
    pendingKg = null;
  }
  if (pendingKg < 0) issues.push("分类总量超出可用元素量，需要检查重复归集或依据。");
  if (body.status === "reviewed" && issues.length) invalid(issues.join(" "));
  return { element, basis: `kg ${element}`, productionNo: context.productionNo, materialName: context.materialName, materialId: context.materialId,
    manualId: context.manualId, consumptionId: context.consumptionId, version: context.version, standard: context.standard, warehouseScope: context.warehouseScope,
    source: { ...assay, assayId: assay?.id || null, inputKg: context.inputKg, elementKg, ...(element === "Ni" ? { nickelKg: elementKg } : {}), movements: context.movements, outputs: context.outputs },
    values, evidence, pendingKg, scopeConfirmed: body.scopeConfirmed === true, issues, note };
}

function sourceVersion(context) {
  return createHash("sha256").update(JSON.stringify(context)).digest("hex");
}

async function appendReview(db, recordId, body, author, verifySource = false) {
  if (!Number.isSafeInteger(body?.expectedRevision) || body.expectedRevision < 0) invalid("缺少有效的上一修订号。");
  const context = await reviewContext(db, recordId);
  const element = validElement(body.element);
  const carry = await carryContext(db, context, element);
  if (verifySource && body.sourceVersion !== sourceVersion([context, element, carry])) invalid("来源凭据或生产数据已变更，请刷新后复核。", 409);
  const where = { productionRecordId: recordId, materialId: context.materialId, element };
  const latest = await db.productionMaterialReview.findFirst({ where, orderBy: { revision: "desc" } });
  if ((latest?.revision || 0) !== body.expectedRevision) invalid("已有新修订，请刷新后核对。", 409);
  const period = periodForReview(context, carry, body, latest);
  const snapshot = { ...buildReview(context, body), ...period, authorName: author.name };
  if (body.status === "reviewed" && period.carryFrom && !carry.incoming) {
    await db.materialCarryLink.create({ data: { predecessorId: period.carryFrom.recordId, successorId: recordId, materialId: context.materialId, element, reviewId: period.carryFrom.id } });
  }
  return db.productionMaterialReview.create({ data: { ...where, consumptionId: context.consumptionId, revision: body.expectedRevision + 1,
    status: body.status, periodStart: period.period?.startDate, periodEnd: period.period?.endDate, authorId: author.id, snapshot: JSON.stringify(snapshot) } });
}

function serialize(row) {
  const snapshot = JSON.parse(row.snapshot);
  return { id: row.id, createdAt: row.createdAt, revision: row.revision, status: row.status, authorName: snapshot.authorName, snapshot };
}

async function handleMaterialReviewApi(req, res, path, url, readJson, apiPrefix) {
  const match = path.match(new RegExp(`^${apiPrefix}/p1/production-records/([^/]+)/material-reviews$`));
  if (!match || !["GET", "POST"].includes(req.method)) return false;
  const recordId = match[1];
  const user = await requireLogin(req);
  for (const permission of ["page.consumptions", "page.p1-production-records", "page.quality-inspections", "page.attachments"]) await requirePermission(user, permission);
  if (req.method === "GET") {
    const context = await reviewContext(prisma, recordId);
    const past = await prisma.productionMaterialReview.findMany({ where: { productionRecordId: recordId, materialId: context.materialId },
      distinct: ["element"], select: { element: true } });
    const availableElements = [...new Set([...context.assays, ...past].map((a) => a.element))];
    const element = validElement(url.searchParams.get("element") || null);
    const carry = await carryContext(prisma, context, element);
    const rows = await prisma.productionMaterialReview.findMany({ where: { productionRecordId: recordId, materialId: context.materialId, element }, orderBy: { revision: "desc" } });
    return ok(res, { element, availableElements, productionDay: context.productionDay, items: rows.map(serialize), options: { carrySources: carry.sources, attachments: context.attachments, assays: context.assays.filter((row) => row.element === element) },
      sourceVersion: sourceVersion([context, element, carry]), currentIssues: context.issues });
  }
  await requirePermission(user, "action.production.confirmLoss");
  const body = await readJson(req);
  try {
    const row = await prisma.$transaction((tx) => appendReview(tx, recordId, body, user, true));
    return ok(res, serialize(row), "已追加复核修订");
  } catch (error) {
    if (["P2002", "P2034", "P1008", "P2028"].includes(error.code)) invalid("记录正在更新，请刷新后核对。", 409);
    throw error;
  }
}

module.exports = { handleMaterialReviewApi, appendReview, assaysFromReports, buildReview };
