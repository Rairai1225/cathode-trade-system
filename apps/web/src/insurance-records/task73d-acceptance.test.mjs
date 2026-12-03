import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const insurancePageSource = readFileSync(new URL("./InsuranceRecordManagementPage.jsx", import.meta.url), "utf8");
const shippingPageSource = readFileSync(new URL("../shipping-nodes/ShippingNodeManagementPage.jsx", import.meta.url), "utf8");
const panelSource = readFileSync(new URL("./InsuranceSummaryPanel.jsx", import.meta.url), "utf8");

test("read-only page visits do not preload form-only user options", () => {
  const insuranceLoad = insurancePageSource.match(/async function loadOptions\(\) \{([\s\S]*?)\n  \}/)?.[1] || "";
  const shippingLoad = shippingPageSource.match(/async function loadOptions\(\) \{([\s\S]*?)\n  \}/)?.[1] || "";
  assert.doesNotMatch(insuranceLoad, /listUsers/);
  assert.doesNotMatch(shippingLoad, /users\?pageSize=200/);
  assert.match(insurancePageSource, /canLoadUsers/);
  assert.match(shippingPageSource, /canLoadUsers/);
});

test("related insurance summaries remain read-only and locally isolated", () => {
  assert.match(panelSource, /保险摘要暂时无法加载，不影响当前详情的其他内容/);
  assert.match(panelSource, /重新加载/);
  for (const prohibited of ["新增保险记录", "编辑保险记录", "停用保险记录", "一键投保", "立即付款", "理赔审批"]) {
    assert.doesNotMatch(panelSource, new RegExp(`<button[^>]*>[^<]*${prohibited}`));
  }
});
