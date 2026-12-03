import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildExecutiveHeadline,
  buildExecutiveOverallStatus,
  buildExecutiveOverviewFromMetrics,
  getDefaultExecutivePeriod,
  normalizeExecutiveOverviewQuery,
} = require("./dashboard-executive-api.js");

test("default executive period covers recent 30 days", () => {
  const period = getDefaultExecutivePeriod(new Date("2026-06-13T10:30:00.000Z"));

  assert.deepEqual(period, {
    dateFrom: "2026-05-14",
    dateTo: "2026-06-13",
  });
});

test("executive query accepts filters, scope and view", () => {
  const url = new URL(
    "http://local/api/v1/dashboard/executive-overview?manualId=m1&projectId=p1&dateFrom=2026-06-01&dateTo=2026-06-13&scope=mine&view=customs",
  );
  const query = normalizeExecutiveOverviewQuery(url, new Date("2026-06-13T10:30:00.000Z"));

  assert.equal(query.manualId, "m1");
  assert.equal(query.projectId, "p1");
  assert.equal(query.period.dateFrom, "2026-06-01");
  assert.equal(query.period.dateTo, "2026-06-13");
  assert.equal(query.scope, "mine");
  assert.equal(query.view, "customs");
});

test("executive query rejects invalid dates", () => {
  const url = new URL("http://local/api/v1/dashboard/executive-overview?dateFrom=2026-99-01");

  assert.throws(
    () => normalizeExecutiveOverviewQuery(url, new Date("2026-06-13T10:30:00.000Z")),
    /日期格式应为 YYYY-MM-DD/,
  );
});

test("executive status maps normal, warning and danger states", () => {
  assert.deepEqual(buildExecutiveOverallStatus({ alertHighCount: 0, highRiskCount: 0, overdueTaskCount: 0 }).status, "可控");
  assert.deepEqual(buildExecutiveOverallStatus({ alertHighCount: 0, alertMediumCount: 2, documentPendingCount: 1 }).status, "需关注");
  assert.deepEqual(buildExecutiveOverallStatus({ alertHighCount: 1, negativeBalanceCount: 1 }).status, "高风险");
});

test("executive headline prioritizes high risk, overdue tasks, export documents and stable state", () => {
  assert.match(buildExecutiveHeadline({ alertHighCount: 2 }), /2 条高风险预警/);
  assert.match(buildExecutiveHeadline({ alertHighCount: 0, overdueTaskCount: 3 }), /3 项逾期任务/);
  assert.match(buildExecutiveHeadline({ alertHighCount: 0, overdueTaskCount: 0, exportOutboundConfirmedCount: 1, exportDocumentPendingCount: 1 }), /报关和交付资料/);
  assert.match(buildExecutiveHeadline({ alertHighCount: 0, overdueTaskCount: 0, exportDocumentPendingCount: 0 }), /没有高风险预警/);
});

test("executive overview payload keeps complete structure", () => {
  const overview = buildExecutiveOverviewFromMetrics({
    period: { dateFrom: "2026-05-14", dateTo: "2026-06-13" },
    generatedAt: new Date("2026-06-13T10:30:00.000Z"),
    metrics: {
      manualTotalCount: 1,
      importInboundConfirmedCount: 1,
      outsourcingIssuedCount: 1,
      productionCustomsConfirmedCount: 1,
      exportOutboundConfirmedCount: 1,
      taskRiskEntryAvailableCount: 1,
      alertTotalCount: 0,
    },
  });

  assert.ok(overview.headline);
  assert.equal(overview.overallStatus.status, "可控");
  assert.ok(overview.progress.manual);
  assert.ok(overview.progress.import);
  assert.ok(overview.progress.outsourcing);
  assert.ok(overview.progress.production);
  assert.ok(overview.progress.export);
  assert.ok(overview.progress.alerts);
  assert.equal(overview.keyMetrics.length, 8);
  const coverage = overview.keyMetrics.find(metric => metric.key === "completionPercent");
  assert.equal(coverage.label, "业务环节检查通过率");
  assert.equal(coverage.value, 100);
  assert.match(coverage.description, /7 项检查中有 7 项/);
  assert.deepEqual(overview.riskHighlights, []);
  assert.ok(Array.isArray(overview.bottlenecks));
  assert.equal(overview.departmentTodos.length, 5);
  assert.ok(overview.nextFocus.length >= 1);
  assert.ok(Array.isArray(overview.recentMilestones));
  assert.match(overview.boundaryNote, /不接 AI/);
  assert.equal(overview.generatedAt, "2026-06-13T10:30:00.000Z");
});

test("executive overview exports read-only helpers only", () => {
  const exportedNames = Object.keys(require("./dashboard-executive-api.js"));
  assert.equal(exportedNames.some((name) => /create|update|delete|upsert|remove/i.test(name)), false);
});
