const { prisma } = require("./db");
const { ok } = require("./response");
const { sumQuantities, quantityDifference } = require("./trade-quantity-summary");
const { decimalToNumber, requireLogin } = require("./p1-quantity-utils");

const WORKSHOP_ACTION_TYPES = [
  "importInbound",
  "outsourcingIssue",
  "outsourcingReturn",
  "productionConfirm",
  "exportOutbound",
  "exceptionFeedback",
];

const WORKSHOP_BOUNDARY_NOTE =
  "车间简化操作待处理接口只读查询现有业务数据，不生成库存流水，不修改业务数据。页面仅用于现场快速确认和查看待处理事项，复杂的手册、单耗、报关、海关资料包、业务异常提醒和合规判断仍需在完整页面处理。当前不接扫码枪 / PDA，不做二维码识别，不做微信小程序，不自动判断海关合规。";

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function toNumber(value) {
  const number = decimalToNumber(value);
  return Number.isFinite(number) ? number : 0;
}

function firstNonEmpty(...values) {
  for (const value of values) {
    const text = cleanText(value);
    if (text) return text;
  }
  return "";
}

function parseLimit(value) {
  const number = Number(value || 50);
  if (!Number.isFinite(number)) return 50;
  return Math.min(Math.max(Math.trunc(number), 1), 100);
}

function normalizeWorkshopQuery(url) {
  const type = cleanText(url.searchParams.get("type"));
  return {
    keyword: cleanText(url.searchParams.get("keyword")),
    type: WORKSHOP_ACTION_TYPES.includes(type) ? type : "",
    manualId: cleanText(url.searchParams.get("manualId")),
    limit: parseLimit(url.searchParams.get("pageSize") || url.searchParams.get("limit")),
    page: Math.max(1, Math.trunc(Number(url.searchParams.get("page"))) || 1),
  };
}

function getManualNo(record) {
  return record.manual?.manualNo || "";
}

function getMaterialName(material) {
  return firstNonEmpty(material?.name, material?.code, material?.id);
}

function getProductName(productItem) {
  return firstNonEmpty(productItem?.name, productItem?.code, productItem?.id);
}

// Summarize only one identified product/material. Keep each original unit and location
// alongside the total so the warehouse can assign the individual picking lines.
function summarizeLines(rows, quantityKey, locationKey, defaultLocation = "") {
  const identities = new Set();
  const names = new Set();
  const locations = new Set();
  const lines = rows.map((row) => {
    const material = row.materialId || row.material?.id || row.material?.code;
    const product = row.productItemId || row.productItem?.id || row.productItem?.code;
    identities.add(material ? `material:${material}` : product ? `product:${product}` : "");
    const itemName = getMaterialName(row.material) || getProductName(row.productItem);
    if (itemName) names.add(itemName);
    const stockLocation = firstNonEmpty(row[locationKey], defaultLocation);
    locations.add(stockLocation || "库位待核");
    return { id: row.id, itemName, quantity: row[quantityKey] ?? null, unit: row.unit || "", stockLocation };
  });
  const unit = rows[0]?.unit || "";
  const differentItems = rows.length > 1 && (identities.size !== 1 || identities.has(""));
  const quantity = differentItems || !rows.length ? null : sumQuantities(rows, row => row[quantityKey], unit);
  const quantityReviewReason = differentItems ? "涉及不同或未标明的物料，请按明细核对。" :
    quantity == null ? "数量或计量单位缺少可比依据，请按明细核对。" : "";
  return {
    quantity, unit: quantity == null ? "" : unit, quantityReviewReason, lines,
    itemName: [...names].join("、"), stockLocation: [...locations].join("、"),
  };
}

function createPendingItem(overrides) {
  return {
    id: `${overrides.type}:${overrides.sourceId}`,
    type: overrides.type,
    sourceModule: overrides.sourceModule,
    sourceId: overrides.sourceId,
    sourceNo: overrides.sourceNo,
    manualId: overrides.manualId || "",
    manualNo: overrides.manualNo || "",
    title: overrides.title || overrides.sourceNo,
    itemName: overrides.itemName || "",
    quantity: overrides.quantity ?? null,
    quantityReviewReason: overrides.quantityReviewReason || "",
    unit: overrides.unit || "",
    stockLocation: overrides.stockLocation || "",
    status: overrides.status || "",
    dateHint: overrides.dateHint || null,
    detail: overrides.detail || {},
    fullPageRoute: overrides.fullPageRoute,
    canSimplifiedConfirm: Boolean(overrides.canSimplifiedConfirm),
    inventoryImpact: overrides.inventoryImpact || "",
  };
}

function createImportInboundItems(importBatches = []) {
  return importBatches
    .map((batch) => {
      const targetQuantity = toNumber(batch.declaredQuantity) > 0 ? toNumber(batch.declaredQuantity) : toNumber(batch.plannedQuantity);
      const pendingQuantity = Math.max(quantityDifference(targetQuantity, toNumber(batch.inboundQuantity)), 0);
      if (batch.inboundStatus === "已入库" || pendingQuantity <= 0) return null;

      return createPendingItem({
        type: "importInbound",
        sourceModule: "import_batches",
        sourceId: batch.id,
        sourceNo: batch.importBatchNo,
        manualId: batch.manualId,
        manualNo: getManualNo(batch),
        title: `进口入库：${batch.importBatchNo}`,
        itemName: getMaterialName(batch.material),
        quantity: batch.unit ? pendingQuantity : null,
        quantityReviewReason: batch.unit ? "" : "缺少计量单位，请核对进口批次。",
        unit: batch.unit,
        status: batch.inboundStatus || batch.status || "待入库",
        dateHint: batch.expectedArrivalAt,
        fullPageRoute: "p1-import-batches",
        canSimplifiedConfirm: true,
        inventoryImpact: "确认入库会生成或更新“进口入库 / 增加”库存流水，并重算手册余额。",
        detail: {
          plannedQuantity: toNumber(batch.plannedQuantity),
          declaredQuantity: toNumber(batch.declaredQuantity),
          inboundQuantity: toNumber(batch.inboundQuantity),
          supplierName: batch.supplierName,
        },
      });
    })
    .filter(Boolean);
}

function createOutsourcingIssueItems(orders = []) {
  return orders.flatMap((order) => {
    const candidates = (order.issueItems || []).filter((item) => !item.deletedAt && !item.inventoryMovementId && toNumber(item.issueQuantity) > 0);
    if (!candidates.length) return [];
    const amounts = summarizeLines(candidates, "issueQuantity", "stockLocation");

    return [
      createPendingItem({
        type: "outsourcingIssue",
        sourceModule: "outsourcing_orders",
        sourceId: order.id,
        sourceNo: order.outsourcingNo,
        manualId: order.manualId,
        manualNo: getManualNo(order),
        title: `外发出库：${order.outsourcingNo}`,
        ...amounts,
        itemName: amounts.itemName || "外发料件",
        status: order.status || "待外发",
        dateHint: order.expectedReturnDate,
        fullPageRoute: "p1-outsourcing-orders",
        canSimplifiedConfirm: true,
        inventoryImpact: "确认外发出库会生成“外发出库 / 减少”库存流水，并重算手册余额。",
        detail: {
          outsourcingCompanyName: order.outsourcingCompanyName,
          expectedReturnDate: order.expectedReturnDate,
          itemCount: candidates.length,
          quantityLines: amounts.lines,
        },
      }),
    ];
  });
}

function createOutsourcingReturnItems(orders = []) {
  return orders.flatMap((order) => {
    const candidates = (order.returnItems || []).filter((item) => !item.deletedAt && !item.inventoryMovementId && toNumber(item.returnQuantity) > 0);
    if (!candidates.length) return [];
    const amounts = summarizeLines(candidates, "returnQuantity", "inboundLocation");

    return [
      createPendingItem({
        type: "outsourcingReturn",
        sourceModule: "outsourcing_orders",
        sourceId: order.id,
        sourceNo: order.outsourcingNo,
        manualId: order.manualId,
        manualNo: getManualNo(order),
        title: `返还入库：${order.outsourcingNo}`,
        ...amounts,
        itemName: amounts.itemName || "返还物料",
        status: order.status || "待返还",
        dateHint: candidates[0]?.returnDate || order.expectedReturnDate,
        fullPageRoute: "p1-outsourcing-orders",
        canSimplifiedConfirm: true,
        inventoryImpact: "确认返还入库会生成“外发返还入库 / 增加”库存流水，并重算手册余额。",
        detail: {
          outsourcingCompanyName: order.outsourcingCompanyName,
          returnItemIds: candidates.map((item) => item.id),
          itemCount: candidates.length,
          quantityLines: amounts.lines,
        },
      }),
    ];
  });
}

function createProductionConfirmItems(records = []) {
  return records
    .filter((record) => record.customsConfirmStatus !== "已确认")
    .map((record) => {
      const inputs = (record.inputItems || []).filter(row => !row.deletedAt);
      const outputs = (record.outputItems || []).filter(row => !row.deletedAt);
      const input = summarizeLines(inputs, "inputQuantity", "sourceStockLocation");
      const output = summarizeLines(outputs, "outputQuantity", "inboundLocation");
      const amounts = outputs.length ? output : input;

      return createPendingItem({
        type: "productionConfirm",
        sourceModule: "production_records",
        sourceId: record.id,
        sourceNo: record.productionNo,
        manualId: record.manualId,
        manualNo: getManualNo(record),
        title: `生产待确认：${record.productionNo}`,
        ...amounts,
        itemName: amounts.itemName || record.productionStage,
        status: record.customsConfirmStatus || record.status || "待确认",
        dateHint: record.productionDate,
        fullPageRoute: "p1-production-records",
        canSimplifiedConfirm: false,
        inventoryImpact: "生产关务确认会生成生产领用出库和生产产出入库库存流水，第一版请跳转完整页面复核后确认。",
        detail: {
          productionStage: record.productionStage,
          processConfirmStatus: record.processConfirmStatus,
          customsConfirmStatus: record.customsConfirmStatus,
          inputQuantity: input.quantity,
          inputUnit: input.unit,
          outputQuantity: output.quantity,
          outputUnit: output.unit,
          quantityBasis: outputs.length ? "产出数量" : inputs.length ? "投入数量" : "数量",
          quantityLines: amounts.lines,
        },
      });
    });
}

function createExportOutboundItems(exportBatches = []) {
  return exportBatches.flatMap((batch) => {
    const candidates = (batch.items || []).filter((item) => !item.deletedAt && !item.inventoryMovementId && toNumber(item.exportQuantity) > 0);
    if (!candidates.length) return [];
    const amounts = summarizeLines(candidates, "exportQuantity", "stockLocation", batch.stockLocation);

    return [
      createPendingItem({
        type: "exportOutbound",
        sourceModule: "export_batches",
        sourceId: batch.id,
        sourceNo: batch.exportBatchNo,
        manualId: batch.manualId,
        manualNo: getManualNo(batch),
        title: `出口出库：${batch.exportBatchNo}`,
        ...amounts,
        itemName: amounts.itemName || "出口产品",
        status: batch.exportStatus || "待出库",
        dateHint: batch.plannedExportDate,
        fullPageRoute: "p1-export-batches",
        canSimplifiedConfirm: true,
        inventoryImpact: "确认出口出库会生成“出口出库 / 减少”库存流水，并重算手册余额。",
        detail: {
          buyerName: batch.buyerName,
          destinationCountryOrRegion: batch.destinationCountryOrRegion,
          itemCount: candidates.length,
          quantityLines: amounts.lines,
        },
      }),
    ];
  });
}

function createExceptionFeedbackItem() {
  return createPendingItem({
    type: "exceptionFeedback",
    sourceModule: "tasks_risks",
    sourceId: "exception-feedback",
    sourceNo: "异常反馈入口",
    title: "异常反馈",
    itemName: "数量不一致、库存地点不一致、实物异常等",
    quantity: null,
    status: "人工登记",
    fullPageRoute: "risks",
    canSimplifiedConfirm: false,
    inventoryImpact: "第一版不自动创建风险事项，请跳转任务管理 / 风险事项人工登记。",
  });
}

function matchesKeyword(item, keyword) {
  const value = cleanText(keyword);
  if (!value) return true;
  const haystack = [
    item.type,
    item.sourceNo,
    item.manualNo,
    item.title,
    item.itemName,
    item.stockLocation,
    item.status,
    item.detail?.outsourcingCompanyName,
    item.detail?.buyerName,
    item.detail?.productionStage,
  ]
    .filter(Boolean)
    .join(" ");
  return haystack.includes(value);
}

function filterWorkshopPendingItems(items, query = {}) {
  return (items || [])
    .filter((item) => !query.type || item.type === query.type)
    .filter((item) => !query.manualId || item.manualId === query.manualId)
    .filter((item) => matchesKeyword(item, query.keyword));
}

function buildWorkshopSummary(items) {
  const summary = {
    totalPendingCount: items.filter((item) => item.type !== "exceptionFeedback").length,
    importInboundCount: 0,
    outsourcingIssueCount: 0,
    outsourcingReturnCount: 0,
    productionConfirmCount: 0,
    exportOutboundCount: 0,
    exceptionFeedbackCount: 0,
  };
  for (const item of items) {
    const key = `${item.type}Count`;
    if (Object.prototype.hasOwnProperty.call(summary, key)) summary[key] += 1;
  }
  return summary;
}

function buildWorkshopPendingPayload(data = {}, query = {}) {
  const allItems = [
    ...createImportInboundItems(data.importBatches || []),
    ...createOutsourcingIssueItems(data.outsourcingOrders || []),
    ...createOutsourcingReturnItems(data.outsourcingOrders || []),
    ...createProductionConfirmItems(data.productionRecords || []),
    ...createExportOutboundItems(data.exportBatches || []),
  ];
  const feedbackEntry = createExceptionFeedbackItem();
  const scopeItems = filterWorkshopPendingItems(allItems, { ...query, type: "" });
  const matching = query.type ? scopeItems.filter(item => item.type === query.type) : scopeItems;
  const pageSize = query.limit || 50;
  const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
  const page = Math.min(query.page || 1, totalPages);
  const pageItems = matching.slice((page - 1) * pageSize, page * pageSize);
  const feedbackMatch = filterWorkshopPendingItems([feedbackEntry], query);
  const summary = buildWorkshopSummary(scopeItems);
  summary.exceptionFeedbackCount = feedbackMatch.length;
  return {
    summary, page, pageSize, totalPages, totalPending: matching.length, feedbackEntry,
    // Older clients read items with a limit. The shortcut is carried separately
    // when a full page is needed for actual work records.
    items: pageItems.length < pageSize ? [...pageItems, ...feedbackMatch] : pageItems,
    boundaryNote: WORKSHOP_BOUNDARY_NOTE,
    generatedAt: (data.now || new Date()).toISOString(),
  };
}

async function loadWorkshopPendingData(query) {
  const scope = { deletedAt: null, ...(query.manualId ? { manualId: query.manualId } : {}) };
  const pending = quantity => ({ deletedAt: null, inventoryMovementId: null, [quantity]: { gt: 0 } });
  const issue = pending("issueQuantity");
  const returned = pending("returnQuantity");
  const outbound = pending("exportQuantity");
  const orderBy = [{ updatedAt: "desc" }, { id: "asc" }];
  const [importBatches, outsourcingOrders, productionRecords, exportBatches] = await prisma.$transaction([
    prisma.importBatch.findMany({
      where: {
        ...scope, inboundStatus: { not: "已入库" }, status: { notIn: ["作废", "异常关闭"] },
        OR: [
          { declaredQuantity: { gt: prisma.importBatch.fields.inboundQuantity } },
          { declaredQuantity: { lte: 0 }, plannedQuantity: { gt: prisma.importBatch.fields.inboundQuantity } },
        ],
      },
      include: { manual: true, material: true },
      orderBy,
    }),
    prisma.outsourcingOrder.findMany({
      where: { ...scope, status: { notIn: ["异常关闭", "作废"] }, OR: [{ issueItems: { some: issue } }, { returnItems: { some: returned } }] },
      include: {
        manual: true,
        issueItems: { where: issue, orderBy: { id: "asc" }, include: { material: true } },
        returnItems: { where: returned, orderBy: { id: "asc" }, include: { productItem: true } },
      },
      orderBy,
    }),
    prisma.productionRecord.findMany({
      where: { ...scope, customsConfirmStatus: { not: "已确认" }, status: { notIn: ["异常", "作废"] } },
      include: {
        manual: true,
        inputItems: { where: { deletedAt: null }, include: { material: true, productItem: true } },
        outputItems: { where: { deletedAt: null }, include: { productItem: true } },
      },
      orderBy,
    }),
    prisma.exportBatch.findMany({
      where: { ...scope, exportStatus: { notIn: ["异常", "作废"] }, items: { some: outbound } },
      include: {
        manual: true,
        items: { where: outbound, orderBy: { id: "asc" }, include: { productItem: true } },
      },
      orderBy,
    }),
  ]);

  return { importBatches, outsourcingOrders, productionRecords, exportBatches };
}

async function listWorkshopPendingActions(req, res, url) {
  await requireLogin(req);
  const query = normalizeWorkshopQuery(url);
  const data = await loadWorkshopPendingData(query);
  ok(res, buildWorkshopPendingPayload(data, query));
}

async function handleWorkshopApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/p1/workshop`;
  if (req.method === "GET" && path === `${base}/pending-actions`) {
    return listWorkshopPendingActions(req, res, url);
  }
  return false;
}

module.exports = {
  WORKSHOP_ACTION_TYPES,
  WORKSHOP_BOUNDARY_NOTE,
  buildWorkshopPendingPayload,
  filterWorkshopPendingItems,
  handleWorkshopApi,
  normalizeWorkshopQuery,
};
