import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const panelSource = readFileSync(new URL("./InsuranceSummaryPanel.jsx", import.meta.url), "utf8");
const insurancePageSource = readFileSync(new URL("./InsuranceRecordManagementPage.jsx", import.meta.url), "utf8");
const routePageSource = readFileSync(new URL("../sales-order-export-routes/SalesOrderExportRouteManagementPage.jsx", import.meta.url), "utf8");
const batchPageSource = readFileSync(new URL("../export/ExportBatchManagementPage.jsx", import.meta.url), "utf8");
const shippingPageSource = readFileSync(new URL("../shipping-nodes/ShippingNodeManagementPage.jsx", import.meta.url), "utf8");

test("shared insurance summary owns loading, empty, forbidden, failure, retry, and navigation states", () => {
  for (const text of ["正在加载保险摘要", "系统不会自动创建保险记录", "当前角色无保险台账查看权限", "保险摘要暂时无法加载", "重新加载", "查看保险台账"]) {
    assert.match(panelSource, new RegExp(text));
  }
  assert.match(panelSource, /canViewPage\("insurance-records"\)/);
  assert.match(panelSource, /requestSequence/);
  assert.match(panelSource, /loadAllInsuranceRecords/);
  assert.match(panelSource, /索赔摘要/);
});

test("shared insurance summary remains read-only", () => {
  assert.doesNotMatch(panelSource, /createInsuranceRecord|updateInsuranceRecord|disableInsuranceRecord/);
  for (const label of ["新增保险", "编辑保险", "停用保险", "一键投保", "立即付款", "理赔审批", "确认出口出库", "确认报关", "确认出口完成"]) {
    assert.doesNotMatch(panelSource, new RegExp(`>${label}<`));
  }
});

test("three existing detail pages use the shared insurance summary with the correct context", () => {
  assert.match(routePageSource, /InsuranceSummaryPanel contextId=\{selected\.id\} contextType="route"/);
  assert.match(batchPageSource, /InsuranceSummaryPanel contextId=\{selectedBatch\.id\} contextType="exportBatch"/);
  assert.match(shippingPageSource, /InsuranceSummaryPanel contextId=\{selected\.id\} contextType="shippingNode" shipmentRefNo=\{selected\.shipmentRefNo\}/);
  assert.match(panelSource, /当前节点直接关联保险记录/);
  assert.match(panelSource, /同一船务归组保险记录/);
});

test("insurance ledger reads and clears source filters without opening create mode", () => {
  assert.match(insurancePageSource, /parseInsuranceSourceFilters\(getRouteFromHash\(\)\)/);
  assert.match(insurancePageSource, /clearInsuranceSourceFilters\(current\)/);
  assert.match(insurancePageSource, /清除来源筛选/);
  assert.doesNotMatch(insurancePageSource, /sourceFilters[\s\S]{0,120}openCreate/);
});
