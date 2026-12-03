import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const pageSource = readFileSync(new URL("./QualityInspectionReleaseManagementPage.jsx", import.meta.url), "utf8");
const apiSource = readFileSync(new URL("./quality-inspection-release-api.mjs", import.meta.url), "utf8");
const optionsSource = readFileSync(new URL("./quality-inspection-release-options.mjs", import.meta.url), "utf8");
const appSource = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");

test("quality release page contains the independent ledger structure and all detail groups", () => {
  for (const text of [
    "质量放行摘要", "展开高级筛选", "质量放行列表", "质量放行详情", "新增质量放行", "提交复核", "作出决定", "撤销质量放行决定",
    "基础信息", "质检报告摘要", "IQC / OQC 目标对象", "流程和决定", "提交复核信息", "决定责任", "撤销信息", "放行依据和条件",
    "资料引用", "风险提示", "同报告放行历史", "同目标最近记录", "审计和业务边界",
  ]) assert.match(pageSource, new RegExp(text));
});

test("quality release page protects identifiers, snapshots, and actor timestamps", () => {
  assert.match(pageSource, /readOnly=\{mode === "edit"\}/);
  for (const label of ["报告编号快照", "进口批次编号快照", "出口批次编号快照", "路径编号快照", "决定人 ID", "撤销人 ID"]) {
    assert.doesNotMatch(pageSource, new RegExp(`label="${label}"`));
  }
  assert.doesNotMatch(pageSource, /label="流程状态" value=\{form\.releaseStatus\}/);
  assert.doesNotMatch(pageSource, /label="决定结果" value=\{form\.releaseDecision\}/);
});

test("quality release client reuses the existing request and every 74A endpoint", () => {
  assert.match(apiSource, /apiRequest/);
  assert.match(apiSource, /\/summary/);
  assert.match(apiSource, /\/submit-review/);
  assert.match(apiSource, /\/decide/);
  assert.match(apiSource, /\/revoke/);
  assert.match(apiSource, /method: "POST"/);
  assert.match(apiSource, /method: "PATCH"/);
  assert.match(apiSource, /method: "DELETE"/);
  assert.match(apiSource, /insurance-record-api\.mjs/);
});

test("read-only visits do not preload form-only users or report options", () => {
  const initialEffect = pageSource.match(/useEffect\(\(\) => \{([\s\S]*?)\}, \[\]\);/)?.[1] || "";
  assert.match(initialEffect, /loadList/);
  assert.match(initialEffect, /loadSummary/);
  assert.doesNotMatch(initialEffect, /loadFormOptions/);
  assert.match(pageSource, /canLoadUsers \? listUsers/);
  assert.match(pageSource, /if \(!canCreate && !permissionMap/);
  assert.match(pageSource, /reports\.map\(\(report\) => report\.importBatch\)/);
  assert.match(pageSource, /reports\.map\(\(report\) => report\.exportBatch\)/);
  assert.match(pageSource, /reports\.map\(\(report\) => report\.batchCode\)/);
});

test("quality release page has no executable inventory, export, customs, COA, or exception actions", () => {
  for (const prohibited of ["一键解冻", "一键入库", "一键出库", "确认出口出库", "确认报关", "确认出口完成", "自动生成 COA", "自动创建异常", "自动生成任务", "自动生成风险"]) {
    assert.doesNotMatch(pageSource, new RegExp(`<button[^>]*>[^<]*${prohibited}`));
  }
});

test("quality release page keeps report facts separate from internal decisions", () => {
  assert.match(pageSource, /QUALITY_INSPECTION_RELEASE_FACT_TEXT/);
  assert.match(optionsSource, /质检报告记录检验事实/);
  assert.match(pageSource, /报告旧放行摘要仅为任务 66 的历史字段/);
  assert.match(pageSource, /不会自动冻结或解冻库存/);
  assert.match(pageSource, /如需重新放行，请新建新的质量放行记录/);
});

test("quality release route renders the real page without the placeholder fallback", () => {
  assert.match(appSource, /currentItem\.key === "quality-inspection-releases"/);
  const handledRoutes = appSource.match(/!\[([\s\S]*?)\]\.includes\(currentItem\.key\)/)?.[1] || "";
  assert.match(handledRoutes, /"quality-inspection-releases"/);
});
