const { createHash } = require("node:crypto");
const { prisma } = require("./db");
const { requireLogin } = require("./p1-quantity-utils");
const { requirePermission } = require("./access-control-service");
const { ok } = require("./response");

const scale = new Map([["kg",1], ["千克",1], ["公斤",1], ["t",1000], ["吨",1000], ["g",0.001], ["克",0.001]]);
const rounded = (n) => Number(n.toFixed(9));
const digest = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const includeMovement = { include: { originalReversalRecords: { where: { reversalInventoryMovementId: { not: null } }, take: 1 } } };
function invalid(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode, code: statusCode === 409 ? "HANDOFF_CONFLICT" : "INVALID_HANDOFF" }); }
function asKg(n, unit) {
  const factor = scale.get(String(unit || "").trim().toLowerCase());
  const qty = Number(n);
  return factor && Number.isFinite(qty) && qty > 0 && Number.isFinite(qty * factor) ? rounded(qty * factor) : null;
}
function posted(row, owner, direction, amount, type) {
  const m = row.inventoryMovement;
  if (!m || m.deletedAt || m.status !== "已确认" || m.originalReversalRecords.length || m.sourceId !== owner.id ||
    m.manualId !== owner.manualId || m.direction !== direction || m.movementType !== type || m.productItemId !== row.productItemId ||
    m.unit !== row.unit || Number(m.quantity) !== Number(amount)) return null;
  return asKg(amount, row.unit);
}
function proofTags(note) {
  const fields = {};
  for (const line of String(note || "").split(/\r?\n/)) {
    const match = line.trim().match(/^(批号|流水号|数量kg)\s*[=＝]\s*(\S+)$/);
    if (!match) continue;
    if (Object.hasOwn(fields, match[1])) return null;
    fields[match[1]] = match[2];
  }
  if (!fields["批号"] || !fields["流水号"] || !/^\d+(?:\.\d+)?$/.test(fields["数量kg"] || "")) return null;
  const kg = Number(fields["数量kg"]);
  return Number.isFinite(kg) && kg > 0 ? { lotCode: fields["批号"], movementNo: fields["流水号"], kg } : null;
}
function sum(rows, matches) {
  return rounded(rows.filter(matches).reduce((n, row) => n + Number(row.quantityKg), 0));
}
async function handoffContext(db, recordId) {
  const record = await db.productionRecord.findFirst({ where: { id: recordId, deletedAt: null }, include: {
    inputItems: { where: { deletedAt: null, itemKind: "product_item" }, include: { productItem: true, inventoryMovement: includeMovement }, orderBy: { id: "asc" } }
  } });
  if (!record) invalid("生产记录不存在。", 404);
  const issues = [];
  const open = record.routeTemplateId && record.customsConfirmStatus === "已确认" && !["异常","作废","停用"].includes(record.status);
  if (!open) issues.push("本生产单缺少加工路线、有效状态或关务确认。");
  const orders = open ? await db.outsourcingOrder.findMany({ where: { deletedAt: null, manualId: record.manualId,
    routeTemplateId: record.routeTemplateId, customsConfirmStatus: "已确认", status: { notIn: ["异常","作废","停用"] } },
    include: { returnItems: { where: { deletedAt: null }, include: { productItem: true, inventoryMovement: includeMovement }, orderBy: { id: "asc" } },
      issueItems: { where: { deletedAt: null }, include: { inventoryMovement: includeMovement } } }, orderBy: { id: "asc" } }) : [];
  const inputs = [], returns = [];
  for (const row of record.inputItems) {
    const kg = posted(row, record, "减少", row.inputQuantity, "生产领用出库");
    if (open && kg !== null) inputs.push({ id: row.id, productItemId: row.productItemId, productName: row.productItem.name,
      movementNo: row.inventoryMovement.movementNo, postedAt: row.inventoryMovement.movementAt, postedKg: kg });
  }
  for (const order of orders) {
    const issued = order.issueItems.filter((s) => {
      const m = s.inventoryMovement;
      return m && !m.deletedAt && !m.originalReversalRecords.length && m.status === "已确认" && m.sourceId === order.id &&
        m.manualId === order.manualId && m.direction === "减少" && m.movementType === "外发出库" && m.materialId === s.materialId &&
        m.unit === s.unit && Number(m.quantity) > 0 && Number(m.quantity) === Number(s.issueQuantity);
    }).map((s) => s.inventoryMovement.movementNo);
    if (!issued.length || issued.length !== order.issueItems.length) continue;
    for (const row of order.returnItems) {
      const kg = posted(row, order, "增加", row.returnQuantity, "外发返还入库");
      if (kg !== null && inputs.some((item) => item.productItemId === row.productItemId)) returns.push({ id: row.id, orderId: order.id,
        returnNo: order.outsourcingNo, productItemId: row.productItemId, productName: row.productItem.name, issueMovements: issued.sort(),
        movementNo: row.inventoryMovement.movementNo, postedAt: row.inventoryMovement.movementAt, postedKg: kg });
    }
  }
  const [allocations, allLots, documents] = await Promise.all([
    db.factoryHandoffAllocation.findMany({ where: { OR: [{ productionRecordId: record.id }, { returnItemId: { in: returns.map((r) => r.id) } }] }, orderBy: { id: "asc" } }),
    db.batchCode.findMany({ where: { deletedAt: null, manualId: record.manualId, status: "启用", productItemId: { in: inputs.map((r) => r.productItemId) } }, orderBy: { id: "asc" } }),
    db.attachment.findMany({ where: { deletedAt: null, isOfficial: true, OR: [{ relatedEntityType: "ProductionRecord", relatedEntityId: record.id },
      { relatedEntityType: "OutsourcingOrder", relatedEntityId: { in: orders.map((o) => o.id) } }] }, orderBy: { id: "asc" } }),
  ]);
  for (const row of returns) row.remainingKg = rounded(row.postedKg - sum(allocations, (a) => a.returnItemId === row.id));
  for (const row of inputs) row.remainingKg = rounded(row.postedKg - sum(allocations, (a) => a.inputItemId === row.id));
  const lots = allLots.map((item) => ({ id: item.id, lotCode: item.batchCode, productItemId: item.productItemId }));
  const evidence = [];
  const docs = documents.map((d) => ({ ...d, tags: proofTags(d.remark) })).filter((d) => d.tags);
  for (const ret of returns) for (const input of inputs) {
    if (ret.productItemId !== input.productItemId || ret.postedAt > input.postedAt) continue;
    for (const lot of lots.filter((l) => l.productItemId === ret.productItemId)) {
      // Ambiguous or missing signed allocations on either side require manual correction.
      const source = docs.filter((d) => d.relatedEntityType === "OutsourcingOrder" && d.relatedEntityId === ret.orderId && d.tags.lotCode === lot.lotCode && d.tags.movementNo === ret.movementNo);
      const destination = docs.filter((d) => d.relatedEntityType === "ProductionRecord" && d.tags.lotCode === lot.lotCode && d.tags.movementNo === input.movementNo);
      if (source.length !== 1 || destination.length !== 1) continue;
      const [send] = source, [receive] = destination;
      const allocatedKg = sum(allocations, (a) => a.returnItemId === ret.id && a.inputItemId === input.id && a.lotId === lot.id);
      const sent = sum(allocations,(a) => a.returnItemId === ret.id && a.lotId === lot.id);
      const received = sum(allocations,(a) => a.inputItemId === input.id && a.lotId === lot.id);
      const available = Math.max(0, rounded(Math.min(ret.remainingKg, input.remainingKg, send.tags.kg - sent, receive.tags.kg - received)));
      evidence.push({ id: JSON.stringify([send.id,receive.id]), returnItemId: ret.id, inputItemId: input.id, lotId: lot.id,
        name: send.fileName + " / " + receive.fileName, version: send.fileVersion + " / " + receive.fileVersion,
        sourceProof: { id: send.id, name: send.fileName, version: send.fileVersion, quantityKg: send.tags.kg },
        receivingProof: { id: receive.id, name: receive.fileName, version: receive.fileVersion, quantityKg: receive.tags.kg }, allocatedKg, remainingKg: available });
    }
  }
  if (!inputs.length) issues.push("没有已过账的中间品领用明细。");
  if (!returns.length) issues.push("未找到同手册、同路线且已过账的候选返厂明细。");
  if (!evidence.length) issues.push("两端正式交接凭据须逐行注明相同的批号、各自流水号与实物数量，例如“批号=…”“流水号=…”“数量kg=…”。");
  const items = allocations.filter((a) => a.productionRecordId === record.id).map((a) => ({ id: a.id, returnItemId:a.returnItemId, inputItemId:a.inputItemId, lotId:a.lotId, quantityKg: Number(a.quantityKg), createdAt: a.createdAt, snapshot: JSON.parse(a.snapshot) }));
  const options = { returns, inputs, lots, evidence };
  return { recordId, productionNo: record.productionNo, items, options, issues, sourceVersion: digest([options,items]) };
}
async function allocate(db, recordId, body, author, verify = true) {
  const current = await handoffContext(db, recordId);
  if (verify && current.sourceVersion !== body.sourceVersion) invalid("交接凭据或余额已变化，请刷新。", 409);
  const proof = current.options.evidence.find((e) => e.id === body.evidenceId && e.lotId === body.lotId && e.inputItemId === body.inputItemId && e.returnItemId === body.returnItemId);
  if (!proof || body.scopeConfirmed !== true) invalid("请核对两端单据、批号、单位及归属范围。");
  const quantityKg = typeof body.quantityKg === "number" ? body.quantityKg : /^\d+(?:\.\d+)?$/.test(body.quantityKg || "") ? Number(body.quantityKg) : NaN;
  if (!Number.isFinite(quantityKg) || quantityKg <= 0 || rounded(quantityKg) !== quantityKg) invalid("分摊量应为大于零的公斤数，最多保留九位小数。");
  if (quantityKg > proof.remainingKg) invalid("分摊重复或超过返厂、领用或批次凭据的可用量。", 409);
  const targetTotalKg = body.targetTotalKg ?? (proof.allocatedKg === 0 ? quantityKg : null);
  if (!Number.isFinite(targetTotalKg) || targetTotalKg <= proof.allocatedKg ||
      rounded(proof.allocatedKg + quantityKg) !== targetTotalKg) invalid("累计目标已变化；请按当前已分量加本次增量重新核对。", 409);
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!note || note.length > 1000) invalid("请填写 1–1000 字的交接核对说明。");
  const ret = current.options.returns.find((r) => r.id === body.returnItemId);
  const input = current.options.inputs.find((r) => r.id === body.inputItemId);
  const lot = current.options.lots.find((r) => r.id === body.lotId);
  const snapshot = { returnNo: ret.returnNo, returnMovementNo: ret.movementNo, inputMovementNo: input.movementNo, productionNo: current.productionNo,
    issueMovements: ret.issueMovements, productName: input.productName, productItemId: input.productItemId, lotCode: lot.lotCode,
    evidenceName: proof.name, sourceProof: proof.sourceProof, receivingProof: proof.receivingProof, quantityKg, authorName: author.name, authorId: author.id, note };
  const event = { ...snapshot, targetTotalKg, recordedAt: new Date().toISOString() };
  const existing = current.items.find((item) => item.lotId === lot.id &&
    item.returnItemId === ret.id && item.inputItemId === input.id);
  if (existing) {
    const history = existing.snapshot.events || [{ ...existing.snapshot, targetTotalKg: existing.quantityKg, recordedAt: existing.createdAt }];
    const updated = await db.factoryHandoffAllocation.updateMany({ where: { id: existing.id, quantityKg: proof.allocatedKg },
      data: { quantityKg: targetTotalKg, snapshot: JSON.stringify({ ...snapshot, quantityKg: targetTotalKg, events: [...history, event] }) } });
    if (updated.count !== 1) invalid("这笔交接已被其他操作更新。",409);
    return db.factoryHandoffAllocation.findUniqueOrThrow({ where: { id: existing.id } });
  }
  return db.factoryHandoffAllocation.create({ data: { productionRecordId: recordId, returnItemId: ret.id, inputItemId: input.id, lotId: lot.id, quantityKg, snapshot: JSON.stringify({ ...snapshot, events: [event] }) } });
}
async function handleFactoryHandoffApi(req,res,path,url,readJson,apiPrefix) {
  const match = path.match(new RegExp(`^${apiPrefix}/p1/production-records/([^/]+)/factory-handoffs$`));
  if (!match || !["GET","POST"].includes(req.method)) return false;
  const user = await requireLogin(req);
  for (const code of ["page.p1-production-records","page.p1-outsourcing-orders","page.batch-codes","page.attachments"]) await requirePermission(user,code);
  if (req.method === "GET") return ok(res, await handoffContext(prisma,match[1]));
  await requirePermission(user,"action.production.customsConfirm");
  const body = await readJson(req);
  try {
    const row = await prisma.$transaction((db) => allocate(db,match[1],body,user));
    return ok(res, { id: row.id, quantityKg: Number(row.quantityKg), createdAt: row.createdAt, snapshot: JSON.parse(row.snapshot) });
  } catch (error) {
    if (["P2002","P2034","P1008","P2028"].includes(error.code)) invalid("分摊已被其他操作占用，请刷新。",409);
    throw error;
  }
}
module.exports = { allocate, handoffContext, proofTags, handleFactoryHandoffApi };
