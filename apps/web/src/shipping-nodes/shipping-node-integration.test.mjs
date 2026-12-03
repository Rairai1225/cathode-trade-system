import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const shippingPageSource = readFileSync(new URL("./ShippingNodeManagementPage.jsx", import.meta.url), "utf8");
const routePageSource = readFileSync(new URL("../sales-order-export-routes/SalesOrderExportRouteManagementPage.jsx", import.meta.url), "utf8");
const exportPageSource = readFileSync(new URL("../export/ExportBatchManagementPage.jsx", import.meta.url), "utf8");

test("shipping node page exposes ledger sections without export execution actions", () => {
  assert.match(shippingPageSource, /船务节点摘要/);
  assert.match(shippingPageSource, /同票节点时间线/);
  assert.match(shippingPageSource, /新增船务节点/);
  assert.doesNotMatch(shippingPageSource, /确认出口出库/);
  assert.doesNotMatch(shippingPageSource, /自动报关/);
});

test("sales order export route detail includes read-only shipping summary", () => {
  assert.match(routePageSource, /getShippingNodeSummary/);
  assert.match(routePageSource, /salesOrderExportRouteId/);
  assert.match(routePageSource, /船务节点摘要/);
  assert.match(routePageSource, /只读摘要/);
});

test("export batch detail includes shipping summary without changing existing action endpoints", () => {
  assert.match(exportPageSource, /getShippingNodeSummary/);
  assert.match(exportPageSource, /exportBatchId/);
  assert.match(exportPageSource, /船务节点摘要/);
  assert.match(exportPageSource, /confirm-outbound/);
  assert.match(exportPageSource, /confirm-declared/);
  assert.match(exportPageSource, /confirm-exported/);
  assert.match(exportPageSource, /update-documents/);
});

test("shipping node page defers form-only user options for read-only roles", () => {
  const loadOptionsBody = shippingPageSource.match(/async function loadOptions\(\) \{([\s\S]*?)\n  \}/)?.[1] || "";
  assert.doesNotMatch(loadOptionsBody, /users\?pageSize=200/);
  assert.match(shippingPageSource, /canLoadUsers = canDo\("system\.users\.manage"\)/);
  assert.match(shippingPageSource, /async function ensureUserOptions/);
  assert.match(shippingPageSource, /void ensureUserOptions\(item\.responsibleUser\)/);
});

test("shipping node page defers carrier directory loading and preserves context options", () => {
  const loadOptionsBody = shippingPageSource.match(/async function loadOptions\(\) \{([\s\S]*?)\n  \}/)?.[1] || "";
  assert.doesNotMatch(loadOptionsBody, /\/carriers/);
  assert.match(shippingPageSource, /readPermission: "page\.carriers"/);
  assert.match(shippingPageSource, /carrierOptions\.ensureOptions\(\{ allowed: canCreate \}\)/);
  assert.match(shippingPageSource, /preservedOptions: \[item\.carrier\]/);
});
