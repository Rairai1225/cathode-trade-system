import assert from "node:assert/strict";
import test from "node:test";

import {
  buildQualityInspectionReleaseLedgerRoute,
  clearQualityInspectionReleaseSourceFilters,
  dedupeQualityInspectionReleases,
  loadAllQualityInspectionReleases,
  normalizeReleasePanelSummary,
  parseQualityInspectionReleaseSourceFilters,
  selectCurrentQualityInspectionRelease,
} from "./quality-inspection-release-summary-utils.mjs";

test("quality release panel summary tolerates missing API fields", () => {
  const summary = normalizeReleasePanelSummary({ total: 2, releasedCount: 1 });
  assert.equal(summary.total, 2);
  assert.equal(summary.releasedCount, 1);
  assert.equal(summary.pendingReviewCount, null);
  assert.equal(summary.boundaryNote, "");
});

test("current release prefers the latest enabled current decision", () => {
  const records = [
    { id: "new-pending", status: "启用", releaseStatus: "待复核", updatedAt: "2026-07-12T09:00:00.000Z" },
    { id: "old-decision", status: "启用", releaseStatus: "已决定", decidedAt: "2026-07-10T09:00:00.000Z" },
    { id: "new-decision", status: "启用", releaseStatus: "已决定", decidedAt: "2026-07-11T09:00:00.000Z" },
    { id: "revoked", status: "启用", releaseStatus: "已撤销", decidedAt: "2026-07-12T10:00:00.000Z" },
  ];
  const result = selectCurrentQualityInspectionRelease(records);
  assert.equal(result.record.id, "new-decision");
  assert.equal(result.label, "当前放行记录");
  assert.equal(selectCurrentQualityInspectionRelease(records, { complete: false }).label, "本次优先展示记录");
});

test("current release falls back from pending to draft and revoked", () => {
  const pending = { id: "pending", status: "启用", releaseStatus: "待复核", updatedAt: "2026-07-10T00:00:00.000Z" };
  const draft = { id: "draft", status: "启用", releaseStatus: "草稿", updatedAt: "2026-07-11T00:00:00.000Z" };
  const revoked = { id: "revoked", status: "启用", releaseStatus: "已撤销", updatedAt: "2026-07-12T00:00:00.000Z" };
  assert.equal(selectCurrentQualityInspectionRelease([revoked, draft, pending]).record.id, "pending");
  assert.equal(selectCurrentQualityInspectionRelease([revoked, draft]).record.id, "draft");
  assert.equal(selectCurrentQualityInspectionRelease([revoked]).record.id, "revoked");
});

test("release records are deduplicated by id", () => {
  assert.deepEqual(dedupeQualityInspectionReleases([{ id: "a" }, { id: "a" }, { id: "b" }]).map((item) => item.id), ["a", "b"]);
});

test("source query accepts only four supported relation filters", () => {
  const parsed = parseQualityInspectionReleaseSourceFilters("quality-inspection-releases?qualityInspectionReportId=report-1&importBatchId=import-1&exportBatchId=export-1&salesOrderExportRouteId=route-1&releaseDecision=%E5%B7%B2%E6%94%BE%E8%A1%8C&unexpected=write");
  assert.deepEqual(parsed, {
    qualityInspectionReportId: "report-1",
    importBatchId: "import-1",
    exportBatchId: "export-1",
    salesOrderExportRouteId: "route-1",
  });
  assert.equal(buildQualityInspectionReleaseLedgerRoute({ exportBatchId: "batch 1", unexpected: "write" }), "quality-inspection-releases?exportBatchId=batch+1");
});

test("clearing source filters preserves manual ledger filters", () => {
  const result = clearQualityInspectionReleaseSourceFilters({
    qualityInspectionReportId: "report-1",
    importBatchId: "import-1",
    exportBatchId: "export-1",
    salesOrderExportRouteId: "route-1",
    keyword: "manual keyword",
    releaseDecision: "已放行",
    riskLevel: "高",
  });
  assert.deepEqual(result, {
    qualityInspectionReportId: "",
    importBatchId: "",
    exportBatchId: "",
    salesOrderExportRouteId: "",
    keyword: "manual keyword",
    releaseDecision: "已放行",
    riskLevel: "高",
  });
});

test("all release records load in pages of 100 and stop at total", async () => {
  const records = Array.from({ length: 230 }, (_, index) => ({ id: `release-${index + 1}` }));
  const requested = [];
  const result = await loadAllQualityInspectionReleases(async ({ page, pageSize }) => {
    requested.push([page, pageSize]);
    return { items: records.slice((page - 1) * pageSize, page * pageSize), total: records.length };
  });
  assert.equal(result.complete, true);
  assert.equal(result.items.length, 230);
  assert.deepEqual(requested, [[1, 100], [2, 100], [3, 100]]);
});

test("release loading degrades at 5000 records or after a page failure", async () => {
  const limited = await loadAllQualityInspectionReleases(async ({ page, pageSize }) => ({
    items: Array.from({ length: pageSize }, (_, index) => ({ id: `release-${(page - 1) * pageSize + index + 1}` })),
    total: 5001,
  }));
  assert.equal(limited.items.length, 5000);
  assert.equal(limited.complete, false);

  const partial = await loadAllQualityInspectionReleases(async ({ page }) => {
    if (page === 2) throw new Error("later page failed");
    return { items: Array.from({ length: 100 }, (_, index) => ({ id: `first-${index}` })), total: 200 };
  });
  assert.equal(partial.complete, false);
  assert.equal(partial.error.message, "later page failed");
});
