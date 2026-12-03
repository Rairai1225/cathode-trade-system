import assert from "node:assert/strict";
import test from "node:test";

import {
  buildInsuranceLedgerRoute,
  clearInsuranceSourceFilters,
  dedupeInsuranceRecords,
  formatInsuranceCurrencyMap,
  loadAllInsuranceRecords,
  normalizeInsurancePanelSummary,
  parseInsuranceSourceFilters,
  selectPrimaryInsuranceRecord,
} from "./insurance-summary-utils.mjs";

test("insurance summary tolerates missing fields and formats currency without exchange conversion", () => {
  const summary = normalizeInsurancePanelSummary({ total: 2, insuredAmountByCurrency: { USD: 1100000, CNY: 2500 } });
  assert.equal(summary.total, 2);
  assert.equal(summary.activeCount, null);
  assert.deepEqual(formatInsuranceCurrencyMap(summary.insuredAmountByCurrency), ["CNY 2,500.00", "USD 1,100,000.00"]);
});

test("primary insurance record prefers status, unexpired coverage, and newer updates", () => {
  const now = new Date("2026-07-11T00:00:00.000Z");
  const records = [
    { id: "issued", insuranceStatus: "保单已出", coverageEndAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-07-11T00:00:00.000Z" },
    { id: "expired-force", insuranceStatus: "已生效", coverageEndAt: "2026-07-01T00:00:00.000Z", updatedAt: "2026-07-11T00:00:00.000Z" },
    { id: "older-force", insuranceStatus: "已生效", coverageEndAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-07-01T00:00:00.000Z" },
    { id: "newer-force", insuranceStatus: "已生效", coverageEndAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-07-10T00:00:00.000Z" },
  ];
  const result = selectPrimaryInsuranceRecord(records, { now, complete: true });
  assert.equal(result.record.id, "newer-force");
  assert.equal(result.label, "当前主要保险记录");
  assert.equal(selectPrimaryInsuranceRecord(records, { now, complete: false }).label, "本次优先展示记录");
});

test("primary insurance record applies the complete documented status order", () => {
  const now = new Date("2026-07-11T00:00:00.000Z");
  const statuses = ["异常", "已取消", "待确认", "待投保", "已投保", "保单已出", "已生效"];
  const records = statuses.map((insuranceStatus, index) => ({
    id: `status-${index}`,
    insuranceStatus,
    coverageEndAt: "2026-08-01T00:00:00.000Z",
  }));
  assert.equal(selectPrimaryInsuranceRecord(records, { now }).record.insuranceStatus, "已生效");
  assert.equal(selectPrimaryInsuranceRecord(records.filter((item) => item.insuranceStatus !== "已生效"), { now }).record.insuranceStatus, "保单已出");
  assert.equal(selectPrimaryInsuranceRecord(records.filter((item) => !["已生效", "保单已出"].includes(item.insuranceStatus)), { now }).record.insuranceStatus, "已投保");
});

test("insurance records are deduplicated by id", () => {
  assert.deepEqual(dedupeInsuranceRecords([{ id: "a" }, { id: "a" }, { id: "b" }]).map((item) => item.id), ["a", "b"]);
});

test("insurance source query accepts only the four supported filters", () => {
  const parsed = parseInsuranceSourceFilters("insurance-records?salesOrderExportRouteId=route-1&exportBatchId=batch-1&shippingNodeId=node-1&shipmentRefNo=SHIP-1&status=%E5%81%9C%E7%94%A8&unexpected=write");
  assert.deepEqual(parsed, {
    salesOrderExportRouteId: "route-1",
    exportBatchId: "batch-1",
    shippingNodeId: "node-1",
    shipmentRefNo: "SHIP-1",
  });
  assert.equal(buildInsuranceLedgerRoute({ salesOrderExportRouteId: "route 1", unexpected: "write" }), "insurance-records?salesOrderExportRouteId=route+1");
});

test("clearing source filters preserves every manually entered non-source filter", () => {
  const result = clearInsuranceSourceFilters({
    salesOrderExportRouteId: "route-1",
    exportBatchId: "batch-1",
    shippingNodeId: "node-1",
    shipmentRefNo: "SHIP-1",
    keyword: "manual keyword",
    insuranceStatus: "已生效",
    riskLevel: "高",
  });
  assert.deepEqual(result, {
    salesOrderExportRouteId: "",
    exportBatchId: "",
    shippingNodeId: "",
    shipmentRefNo: "",
    keyword: "manual keyword",
    insuranceStatus: "已生效",
    riskLevel: "高",
  });
});

test("all active insurance records are loaded with the API page-size limit", async () => {
  const records = Array.from({ length: 230 }, (_, index) => ({ id: `record-${index + 1}` }));
  const requestedPages = [];
  const result = await loadAllInsuranceRecords(async ({ page, pageSize }) => {
    requestedPages.push([page, pageSize]);
    const start = (page - 1) * pageSize;
    return { items: records.slice(start, start + pageSize), total: records.length, page, pageSize };
  });
  assert.equal(result.complete, true);
  assert.equal(result.items.length, 230);
  assert.deepEqual(requestedPages, [[1, 100], [2, 100], [3, 100]]);
});

test("record loading marks results incomplete at the safety limit or a later-page failure", async () => {
  const records = Array.from({ length: 250 }, (_, index) => ({ id: `record-${index + 1}` }));
  const limited = await loadAllInsuranceRecords(async ({ page, pageSize }) => ({
    items: records.slice((page - 1) * pageSize, page * pageSize),
    total: records.length,
  }), {}, { safeLimit: 200 });
  assert.equal(limited.complete, false);
  assert.equal(limited.items.length, 200);

  const partial = await loadAllInsuranceRecords(async ({ page }) => {
    if (page === 2) throw new Error("page failed");
    return { items: records.slice(0, 100), total: records.length };
  });
  assert.equal(partial.complete, false);
  assert.equal(partial.error.message, "page failed");
});

test("record loading degrades safely when total exceeds 5000", async () => {
  const result = await loadAllInsuranceRecords(async ({ page, pageSize }) => ({
    items: Array.from({ length: pageSize }, (_, index) => ({ id: `record-${(page - 1) * pageSize + index + 1}` })),
    total: 5001,
  }));
  assert.equal(result.items.length, 5000);
  assert.equal(result.total, 5001);
  assert.equal(result.complete, false);
  assert.equal(selectPrimaryInsuranceRecord(result.items, { complete: result.complete }).label, "本次优先展示记录");
});
