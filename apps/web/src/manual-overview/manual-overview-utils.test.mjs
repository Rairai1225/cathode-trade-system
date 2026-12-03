import assert from "node:assert/strict";
import test from "node:test";

import {
  MANUAL_OVERVIEW_BOUNDARY_NOTE,
  MANUAL_OVERVIEW_EMPTY_TEXT,
  calculateDocumentCompletionRate,
  getManualOverviewLinkConfig,
  getManualOverviewSections,
  getManualStatusText,
  getOverviewSectionStatusClass,
  getVerificationDeadlineStatusText,
  buildManualOverviewSummaryCards,
} from "./manual-overview-utils.mjs";

test("manual overview sections cover the one-page supervision scope", () => {
  const titles = getManualOverviewSections().map((section) => section.title);

  assert.ok(titles.length >= 10);
  assert.ok(titles.includes("手册基础信息"));
  assert.ok(titles.includes("资料和附件状态"));
  assert.ok(titles.includes("海关资料包摘要"));
  assert.ok(titles.includes("单耗状态"));
  assert.ok(titles.includes("数量与手册余额"));
  assert.ok(titles.includes("进口情况"));
  assert.ok(titles.includes("外发加工情况"));
  assert.ok(titles.includes("生产投入产出情况"));
  assert.ok(titles.includes("出货批次情况"));
  assert.ok(titles.includes("业务异常提醒和卡点"));
  assert.ok(titles.includes("任务和风险闭环"));
});

test("manual overview date helpers explain manual expiry and verification deadline", () => {
  const now = new Date("2026-06-15T00:00:00.000Z");

  assert.equal(getManualStatusText({ validTo: "2026-06-10T00:00:00.000Z" }, now), "手册已过期");
  assert.equal(getManualStatusText({ validTo: "2026-06-30T00:00:00.000Z" }, now), "30 天内临期");
  assert.equal(getManualStatusText({ validTo: "2026-09-30T00:00:00.000Z" }, now), "有效期正常");
  assert.equal(getVerificationDeadlineStatusText({ verificationDeadline: "2026-06-20T00:00:00.000Z" }, now), "核销截止临近");
});

test("manual overview formats document completion and summary cards", () => {
  assert.equal(calculateDocumentCompletionRate(0, 0), null);
  assert.equal(calculateDocumentCompletionRate(3, 4), 75);

  const cards = buildManualOverviewSummaryCards({
    manualStatus: "执行中",
    validityStatus: "30 天内临期",
    documentCompletionRate: 75,
    customsPackageCompletenessPercent: 50,
    negativeBalanceCount: 1,
    alertTotalCount: 2,
    highAlertCount: 1,
    bottleneckTotalCount: 3,
    overdueBottleneckCount: 1,
    openTaskCount: 2,
    openRiskCount: 1,
  });

  assert.ok(cards.some((card) => card.label === "资料完成率" && card.value === "75%"));
  assert.ok(cards.some((card) => card.label === "海关资料包完整度" && card.value === "50%"));
  assert.ok(cards.some((card) => card.label === "逾期卡点" && card.value === 1));
});

test("manual overview links and status classes are stable", () => {
  assert.deepEqual(getManualOverviewLinkConfig("customs-package"), {
    label: "海关资料包",
    route: "customs-package",
  });
  assert.deepEqual(getManualOverviewLinkConfig("bottlenecks"), {
    label: "卡点管理",
    route: "bottlenecks",
  });

  assert.equal(getOverviewSectionStatusClass("ready"), "status-badge success");
  assert.equal(getOverviewSectionStatusClass("warning"), "status-badge warning");
  assert.equal(getOverviewSectionStatusClass("danger"), "status-badge danger");
  assert.equal(getOverviewSectionStatusClass("empty"), "status-badge");
});

test("manual overview boundary and empty text keep read-only limits explicit", () => {
  assert.match(MANUAL_OVERVIEW_EMPTY_TEXT, /请选择一本进料加工手册/);
  assert.match(MANUAL_OVERVIEW_BOUNDARY_NOTE, /不代表海关正式认定/);
  assert.match(MANUAL_OVERVIEW_BOUNDARY_NOTE, /不自动生成正式资料/);
  assert.match(MANUAL_OVERVIEW_BOUNDARY_NOTE, /不自动提交海关/);
  assert.match(MANUAL_OVERVIEW_BOUNDARY_NOTE, /不自动修改业务数据/);
  assert.match(MANUAL_OVERVIEW_BOUNDARY_NOTE, /不自动冲正库存流水/);
  assert.match(MANUAL_OVERVIEW_BOUNDARY_NOTE, /不代表财务、税务或绩效考核结论/);
});

test("missing indicators stay pending while measured zero remains visible without a warning", () => {
  for (const partial of [undefined, null, {}]) {
    assert.ok(buildManualOverviewSummaryCards(partial).every((card) => card.value === "待补"));
  }
  for (const missing of [null, undefined, "", "  ", NaN, Infinity, false, -1]) {
    const cards = buildManualOverviewSummaryCards({ documentCompletionRate: missing, openRiskCount: missing });
    assert.equal(cards.find((c) => c.key === "documentCompletionRate").value, "待补");
    assert.equal(cards.find((c) => c.key === "openRiskCount").value, "待补");
  }
  for (const zero of [0, "0"]) {
    const cards = buildManualOverviewSummaryCards({ customsPackageCompletenessPercent: zero, openRiskCount: zero });
    assert.equal(cards.find((c) => c.key === "customsPackageCompletenessPercent").value, "0%");
    assert.equal(cards.find((c) => c.key === "openRiskCount").value, 0);
    assert.equal(cards.find((c) => c.key === "openRiskCount").tone, "");
  }
  assert.equal(calculateDocumentCompletionRate(null, 5), null);
  assert.equal(calculateDocumentCompletionRate(0, 5), 0);
});
