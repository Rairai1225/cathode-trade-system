import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  WORKSHOP_ACTION_TYPES,
  WORKSHOP_BOUNDARY_NOTE,
  buildWorkshopPendingPayload,
  filterWorkshopPendingItems,
  normalizeWorkshopQuery,
} = require("./workshop-api.js");

test("workshop query parses filters with safe defaults", () => {
  const query = normalizeWorkshopQuery(new URL("http://local/api/v1/p1/workshop/pending-actions?keyword=EXP&type=exportOutbound&manualId=m1&limit=5"));

  assert.deepEqual(query, {
    keyword: "EXP",
    type: "exportOutbound",
    manualId: "m1",
    limit: 5,
    page: 1,
  });

  assert.deepEqual(normalizeWorkshopQuery(new URL("http://local/api/v1/p1/workshop/pending-actions")), {
    keyword: "",
    type: "",
    manualId: "",
    limit: 50,
    page: 1,
  });
});

test("workshop action types keep production and exception read-only", () => {
  assert.deepEqual(WORKSHOP_ACTION_TYPES, [
    "importInbound",
    "outsourcingIssue",
    "outsourcingReturn",
    "productionConfirm",
    "exportOutbound",
    "exceptionFeedback",
  ]);
});

test("workshop payload summarizes pending actions and flags simplified confirmation", () => {
  const payload = buildWorkshopPendingPayload({
    importBatches: [
      {
        id: "imp-1",
        importBatchNo: "IMP-1",
        manualId: "manual-1",
        manual: { manualNo: "B-001" },
        material: { code: "MAT-1", name: "演示前驱原料甲" },
        plannedQuantity: 100,
        declaredQuantity: 80,
        inboundQuantity: 20,
        unit: "kg",
        inboundStatus: "部分入库",
        expectedArrivalAt: "2026-06-14T00:00:00.000Z",
      },
    ],
    outsourcingOrders: [
      {
        id: "out-1",
        outsourcingNo: "OUT-1",
        manualId: "manual-1",
        manual: { manualNo: "B-001" },
        outsourcingCompanyName: "委外工厂",
        status: "待外发",
        expectedReturnDate: "2026-06-20T00:00:00.000Z",
        issueItems: [{ id: "issue-1", material: { name: "演示原料丙" }, issueQuantity: 30, unit: "kg", stockLocation: "A-01", inventoryMovementId: null }],
        returnItems: [{ id: "return-1", productItem: { name: "前驱体" }, returnQuantity: 10, unit: "kg", inboundLocation: "B-01", inventoryMovementId: null }],
      },
    ],
    productionRecords: [
      {
        id: "prod-1",
        productionNo: "PROD-1",
        manualId: "manual-1",
        manual: { manualNo: "B-001" },
        productionStage: "烧结",
        customsConfirmStatus: "待确认",
        status: "待关务确认",
        inputItems: [{ material: { name: "前驱体" }, inputQuantity: 5, unit: "kg", sourceStockLocation: "A-01", inventoryMovementId: null }],
        outputItems: [{ productItem: { name: "大颗粒" }, outputQuantity: 4, unit: "kg", inboundLocation: "C-01", inventoryMovementId: null }],
      },
    ],
    exportBatches: [
      {
        id: "exp-1",
        exportBatchNo: "EXP-1",
        manualId: "manual-1",
        manual: { manualNo: "B-001" },
        buyerName: "演示采购方",
        exportStatus: "待出库",
        plannedExportDate: "2026-06-30T00:00:00.000Z",
        stockLocation: "C-01",
        items: [{ id: "exp-item-1", productItem: { name: "最终成品" }, exportQuantity: 6, unit: "kg", stockLocation: "C-01", inventoryMovementId: null }],
      },
    ],
  });

  assert.equal(payload.summary.totalPendingCount, 5);
  assert.equal(payload.summary.importInboundCount, 1);
  assert.equal(payload.summary.outsourcingIssueCount, 1);
  assert.equal(payload.summary.outsourcingReturnCount, 1);
  assert.equal(payload.summary.productionConfirmCount, 1);
  assert.equal(payload.summary.exportOutboundCount, 1);
  assert.equal(payload.items.find((item) => item.type === "productionConfirm").canSimplifiedConfirm, false);
  assert.equal(payload.items.find((item) => item.type === "exportOutbound").canSimplifiedConfirm, true);
  assert.match(payload.boundaryNote, /不接扫码枪 \/ PDA/);
});

test("workshop filters by keyword, manual and type", () => {
  const items = [
    { type: "importInbound", sourceNo: "IMP-1", manualId: "manual-1", manualNo: "B-001", itemName: "演示前驱原料甲" },
    { type: "exportOutbound", sourceNo: "EXP-1", manualId: "manual-2", manualNo: "B-002", itemName: "最终成品" },
  ];

  assert.deepEqual(filterWorkshopPendingItems(items, { keyword: "EXP" }).map((item) => item.sourceNo), ["EXP-1"]);
  assert.deepEqual(filterWorkshopPendingItems(items, { manualId: "manual-1" }).map((item) => item.sourceNo), ["IMP-1"]);
  assert.deepEqual(filterWorkshopPendingItems(items, { type: "importInbound" }).map((item) => item.sourceNo), ["IMP-1"]);
});

test("workshop exports read-only helpers only", () => {
  const exportedNames = Object.keys(require("./workshop-api.js"));

  assert.equal(exportedNames.some((name) => /create|update|delete|upsert|remove/i.test(name)), false);
  assert.match(WORKSHOP_BOUNDARY_NOTE, /不生成库存流水/);
});

function pendingExport(lines) {
  return buildWorkshopPendingPayload({ exportBatches: [{ id: "synthetic-ticket", exportBatchNo: "SIM-WORKSHOP", items: lines }] }).items[0];
}

const lotA = { id: "A", productItemId: "cathode", exportQuantity: "1", unit: "t", stockLocation: "A" };
const lotB = { id: "B", productItemId: "cathode", exportQuantity: "20", unit: "kg", stockLocation: "B" };

test("warehouse splits use exact weight conversions and retain every original amount and bin", () => {
  const row = pendingExport([lotA, lotB, { ...lotB, inventoryMovementId: "posted" }, { ...lotA, deletedAt: new Date() }]);
  assert.equal(row.quantity, 1.02);
  assert.equal(row.unit, "t");
  assert.equal(row.stockLocation, "A、B");
  assert.equal(row.detail.itemCount, 2);
  assert.deepEqual(row.detail.quantityLines.map(x => [x.quantity, x.unit, x.stockLocation]), [["1", "t", "A"], ["20", "kg", "B"]]);
  const oneBin = pendingExport([lotA, { ...lotB, stockLocation: "A" }]);
  assert.equal(oneBin.stockLocation, "A");
});

test("mixed or untraceable product identities and missing or incompatible units stay unresolved", () => {
  for (const changes of [{ productItemId: "other-product" }, { productItemId: undefined }, { unit: "" }, { unit: "箱" }]) {
    const row = pendingExport([lotA, { ...lotB, ...changes, stockLocation: "" }]);
    assert.equal(row.quantity, null);
    assert.ok(row.quantityReviewReason);
    assert.match(row.stockLocation, /A、库位待核/);
    assert.equal(row.detail.quantityLines.length, 2);
  }
});

test("production preserves zero output; only falls back to input when there are no output rows", () => {
  const prod = { id: "prod", inputItems: [{ materialId: "raw", unit: "kg", inputQuantity: 9 }],
    outputItems: [{ productItemId: "finished", unit: "kg", outputQuantity: 0 }] };
  const payload = record => buildWorkshopPendingPayload({ productionRecords: [record] }).items[0];
  assert.equal(payload(prod).quantity, 0);
  assert.equal(payload(prod).detail.quantityBasis, "产出数量");
  assert.equal(payload({ ...prod, outputItems: [] }).quantity, 9);
  assert.equal(payload({ ...prod, outputItems: [] }).detail.quantityBasis, "投入数量");
  assert.equal(payload({ ...prod, outputItems: [], inputItems: [] }).quantity, null);
});

test("full pending count, page and feedback entry are independent of the first hundred records", () => {
  const batches = Array.from({ length: 121 }, (_, i) => ({ id: "ticket-" + i, exportBatchNo: "SIM-" + i, manualId: "m", items: [{ ...lotB, inventoryMovementId: i < 100 ? "posted" : null }] }));
  const page = buildWorkshopPendingPayload({ exportBatches: batches }, { type: "exportOutbound", manualId: "m", limit: 20, page: 2 });
  assert.equal(page.summary.exportOutboundCount, 21);
  assert.equal(page.totalPending, 21);
  assert.equal(page.totalPages, 2);
  assert.deepEqual(page.items.map(row => row.sourceNo), ["SIM-120"]);
  assert.equal(page.feedbackEntry.type, "exceptionFeedback");
  assert.equal(page.feedbackEntry.quantity, null);
  const nobody = buildWorkshopPendingPayload({ exportBatches: batches }, { manualId: "other", page: 20 });
  assert.equal(nobody.totalPending, 0);
  assert.equal(nobody.page, 1);
  assert.equal(nobody.feedbackEntry.type, "exceptionFeedback");
});
