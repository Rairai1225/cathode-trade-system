import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const pageSource = readFileSync(new URL("./InsuranceRecordManagementPage.jsx", import.meta.url), "utf8");
const apiSource = readFileSync(new URL("./insurance-record-api.mjs", import.meta.url), "utf8");

test("insurance page exposes summary, filters, list, detail groups, and CRUD controls", () => {
  for (const text of [
    "保险台账摘要",
    "展开高级筛选",
    "保险记录列表",
    "保险记录详情",
    "新增保险记录",
    "编辑保险记录",
    "停用",
    "基础信息",
    "关联信息",
    "保险主体",
    "保单和期间",
    "金额和承保范围",
    "运输快照",
    "资料引用",
    "索赔摘要",
    "风险提示",
    "同一路径最近保险记录",
    "同一船务归组保险记录",
  ]) {
    assert.match(pageSource, new RegExp(text));
  }
});

test("insurance page keeps server snapshots read-only and immutable number out of updates", () => {
  assert.match(pageSource, /readOnly=\{Boolean\(editing\)\}/);
  assert.doesNotMatch(pageSource, /label="路径编号快照"/);
  assert.doesNotMatch(pageSource, /label="批次编号快照"/);
  assert.doesNotMatch(pageSource, /label="节点编号快照"/);
  assert.doesNotMatch(pageSource, /label="启停状态" value=\{form\.status\}/);
});

test("insurance page displays finance, document, claim, and operational boundaries", () => {
  assert.match(pageSource, /INSURANCE_FINANCE_BOUNDARY_TEXT/);
  assert.match(pageSource, /INSURANCE_DOCUMENT_BOUNDARY_TEXT/);
  assert.match(pageSource, /INSURANCE_CLAIM_BOUNDARY_TEXT/);
  assert.match(pageSource, /INSURANCE_RECORD_BOUNDARY_TEXT/);
  assert.match(pageSource, /系统不会自动创建出口批次或船务节点/);
});

test("insurance page has no executable insurance, payment, claim, or export confirmation action", () => {
  for (const prohibited of [
    "一键投保",
    "生成正式保单",
    "立即付款",
    "保费支付",
    "理赔审批",
    "赔款入账",
    "自动生成任务",
    "自动冻结库存",
    "确认出口出库",
  ]) {
    assert.doesNotMatch(pageSource, new RegExp(`<button[^>]*>[^<]*${prohibited}`));
  }
});

test("insurance API client reuses all 73A endpoints and existing request helper", () => {
  assert.match(apiSource, /apiRequest/);
  assert.match(apiSource, /\/summary/);
  assert.match(apiSource, /method: "POST"/);
  assert.match(apiSource, /method: "PATCH"/);
  assert.match(apiSource, /method: "DELETE"/);
  assert.match(apiSource, /\/sales-order-export-routes/);
  assert.match(apiSource, /\/p1\/export-batches/);
  assert.match(apiSource, /\/shipping-nodes/);
  assert.match(apiSource, /\/users/);
});

test("insurance page defers form-only user options and preserves the current responsible user", () => {
  const loadOptionsBody = pageSource.match(/async function loadOptions\(\) \{([\s\S]*?)\n  \}/)?.[1] || "";
  assert.doesNotMatch(loadOptionsBody, /listUsers/);
  assert.match(pageSource, /canLoadUsers = canDo\("system\.users\.manage"\)/);
  assert.match(pageSource, /async function ensureUserOptions/);
  assert.match(pageSource, /void ensureUserOptions\(\)/);
  assert.match(pageSource, /void ensureUserOptions\(item\.responsibleUser\)/);
  assert.match(pageSource, /users: \[\.\.\.current\.users, user\]/);
});
