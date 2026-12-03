import assert from "node:assert/strict";
import test from "node:test";

import {
  ALERT_BOUNDARY_NOTICE,
  ALERT_EMPTY_TEXT,
  ALERT_LEVEL_ORDER,
  buildAlertSummaryCards,
  createDefaultAlertFilters,
  formatQuantityInfo,
  getAlertLevelClass,
  getAlertLevelLabel,
  getAlertTypeLabel,
  getSourceModuleLabel,
  isHighRiskAlert,
  sortAlertsByRisk,
} from "./alerts-utils.mjs";

test("alert level labels and classes cover high medium low", () => {
  assert.equal(getAlertLevelLabel("高"), "高风险");
  assert.equal(getAlertLevelLabel("中"), "中风险");
  assert.equal(getAlertLevelLabel("低"), "低风险");
  assert.match(getAlertLevelClass("高"), /danger/);
  assert.match(getAlertLevelClass("中"), /warning/);
  assert.equal(ALERT_LEVEL_ORDER["高"], 1);
});

test("high risk sorting puts high level alerts first", () => {
  const sorted = sortAlertsByRisk([
    { id: "low", alertLevel: "低", detectedAt: "2026-06-13T00:00:00.000Z" },
    { id: "high", alertLevel: "高", detectedAt: "2026-06-12T00:00:00.000Z" },
    { id: "medium", alertLevel: "中", detectedAt: "2026-06-14T00:00:00.000Z" },
  ]);

  assert.deepEqual(sorted.map((alert) => alert.id), ["high", "medium", "low"]);
});

test("source module and alert type labels are business readable", () => {
  assert.equal(getSourceModuleLabel("manual_balance_items"), "手册余额");
  assert.equal(getSourceModuleLabel("inventory_movements"), "库存流水");
  assert.equal(getSourceModuleLabel("export_batches"), "出口批次");
  assert.equal(getSourceModuleLabel("unknown"), "unknown");
  assert.equal(getAlertTypeLabel("手册余额为负"), "手册余额为负");
  const review = buildAlertSummaryCards({ quantityReviewCount: 3 }).find((card) => card.key === "quantityReviewCount");
  assert.equal(review.value, 3);
  assert.equal(review.label, getAlertTypeLabel("计量依据待核"));
});

test("quantity information has a safe empty display", () => {
  assert.equal(formatQuantityInfo(""), "暂无数量信息");
  assert.equal(formatQuantityInfo(null), "暂无数量信息");
  assert.equal(formatQuantityInfo("减少 120 kg"), "减少 120 kg");
});

test("boundary notice explains alerts are not customs determinations", () => {
  assert.match(ALERT_BOUNDARY_NOTICE, /不能代替海关认定/);
  assert.match(ALERT_BOUNDARY_NOTICE, /不会改动库存/);
});

test("default filters are empty and summary cards keep zero values", () => {
  assert.deepEqual(createDefaultAlertFilters(), {
    keyword: "",
    manualId: "",
    alertType: "",
    alertLevel: "",
    sourceModule: "",
    relatedItemKind: "",
    dateFrom: "",
    dateTo: "",
  });

  const cards = buildAlertSummaryCards({
    totalAlertCount: 0,
    highAlertCount: 0,
    mediumAlertCount: 0,
    lowAlertCount: 0,
    negativeBalanceCount: 0,
    overExportCount: 0,
    overConsumptionCount: 0,
    outsourcingPendingReturnCount: 0,
    productionDifferenceCount: 0,
    documentPendingCount: 0,
    timeRiskCount: 0,
  });

  assert.equal(cards[0].label, "总预警数");
  assert.equal(cards[0].value, 0);
  assert.ok(cards.some((card) => card.label === "手册临期"));
});

test("an unavailable summary or omitted counter is not reported as zero", () => {
  assert.ok(buildAlertSummaryCards(null).every(card => card.value === null));
  const cards = buildAlertSummaryCards({ totalAlertCount: 0 });
  assert.equal(cards.find(card => card.key === "totalAlertCount").value, 0);
  assert.equal(cards.find(card => card.key === "documentMissingCount").value, null);
});

test("high risk helper and empty text are explicit", () => {
  assert.equal(isHighRiskAlert({ alertLevel: "高" }), true);
  assert.equal(isHighRiskAlert({ alertLevel: "中" }), false);
  assert.match(ALERT_EMPTY_TEXT, /没有业务异常提醒/);
});
