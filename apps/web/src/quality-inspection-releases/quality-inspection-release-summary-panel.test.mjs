import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const panelSource = readFileSync(new URL("./QualityInspectionReleaseSummaryPanel.jsx", import.meta.url), "utf8");
const utilsSource = readFileSync(new URL("./quality-inspection-release-summary-utils.mjs", import.meta.url), "utf8");
const ledgerSource = readFileSync(new URL("./QualityInspectionReleaseManagementPage.jsx", import.meta.url), "utf8");
const qualityPageSource = readFileSync(new URL("../quality-inspections/QualityInspectionManagementPage.jsx", import.meta.url), "utf8");
const importPageSource = readFileSync(new URL("../p1/ImportBatchPage.jsx", import.meta.url), "utf8");
const routePageSource = readFileSync(new URL("../sales-order-export-routes/SalesOrderExportRouteManagementPage.jsx", import.meta.url), "utf8");
const exportPageSource = readFileSync(new URL("../export/ExportBatchManagementPage.jsx", import.meta.url), "utf8");

test("shared quality release summary owns independent loading and error states", () => {
  for (const text of ["正在加载质量放行摘要", "系统不会自动创建质量放行记录", "当前角色无质量放行台账查看权限", "质量放行摘要暂时无法加载", "重新加载", "查看质量放行台账", "质量放行统计加载失败", "质量放行记录列表未完整加载"]) {
    assert.match(panelSource, new RegExp(text));
  }
  assert.match(panelSource, /canViewPage\("quality-inspection-releases"\)/);
  assert.match(panelSource, /requestSequence/);
  assert.match(panelSource, /loadAllQualityInspectionReleases/);
  assert.match(panelSource, /Promise\.allSettled/);
});

test("shared quality release summary remains strictly read-only", () => {
  for (const api of ["createQualityInspectionRelease", "updateQualityInspectionRelease", "disableQualityInspectionRelease", "submitQualityInspectionReleaseReview", "decideQualityInspectionRelease", "revokeQualityInspectionRelease"]) {
    assert.doesNotMatch(panelSource, new RegExp(api));
  }
  for (const label of ["新增质量放行", "编辑", "停用", "提交复核", "作出决定", "撤销", "自动冻结", "确认出口出库", "确认报关", "自动生成 COA"]) {
    assert.doesNotMatch(panelSource, new RegExp(`>${label}<`));
  }
});

test("four existing detail pages use the shared summary with correct contexts", () => {
  assert.match(qualityPageSource, /QualityInspectionReleaseSummaryPanel contextId=\{item\.id\} contextType="qualityInspectionReport"/);
  assert.match(importPageSource, /QualityInspectionReleaseSummaryPanel contextId=\{item\.id\} contextType="importBatch"/);
  assert.match(routePageSource, /QualityInspectionReleaseSummaryPanel contextId=\{selected\.id\} contextType="salesOrderExportRoute"/);
  assert.match(exportPageSource, /QualityInspectionReleaseSummaryPanel contextId=\{selectedBatch\.id\} contextType="exportBatch"/);
  assert.match(panelSource, /同报告放行历史/);
  assert.match(panelSource, /IQC 放行摘要/);
  assert.match(panelSource, /OQC 放行摘要/);
});

test("release ledger reads source filters and clears only source fields", () => {
  assert.match(ledgerSource, /parseQualityInspectionReleaseSourceFilters\(getRouteFromHash\(\)\)/);
  assert.match(ledgerSource, /clearQualityInspectionReleaseSourceFilters\(filtersRef\.current\)/);
  assert.match(ledgerSource, /清除来源筛选/);
  assert.match(ledgerSource, /getBaseRouteKey\(route\) !== "quality-inspection-releases"/);
  assert.doesNotMatch(ledgerSource, /sourceFilters[\s\S]{0,120}openCreate/);
});

test("quality release summary boundary does not claim operational release effects", () => {
  assert.match(panelSource, /不代表库存解冻、入库、出口、报关、海关放行或客户验收状态/);
  assert.doesNotMatch(panelSource, /有效放行/);
  assert.match(utilsSource, /当前放行记录/);
  assert.match(utilsSource, /本次优先展示记录/);
});
