import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildWeeklyHeadline,
  buildWeeklySummaryFromMetrics,
  getDefaultWeeklyPeriod,
  inferWeeklyRoleView,
  normalizeWeeklySummaryQuery,
} = require("./dashboard-weekly-summary-api.js");

test("default weekly period starts on Monday and ends today", () => {
  const period = getDefaultWeeklyPeriod(new Date("2026-06-13T10:30:00.000Z"));

  assert.deepEqual(period, {
    startDate: "2026-06-08",
    endDate: "2026-06-13",
  });
});

test("weekly summary query accepts explicit dates and role view", () => {
  const url = new URL("http://local/api/v1/dashboard/weekly-summary?startDate=2026-06-01&endDate=2026-06-07&scope=mine&roleView=customs");
  const query = normalizeWeeklySummaryQuery(url, { role: "关务" }, new Date("2026-06-13T10:30:00.000Z"));

  assert.equal(query.period.startDate, "2026-06-01");
  assert.equal(query.period.endDate, "2026-06-07");
  assert.equal(query.scope, "mine");
  assert.equal(query.roleView, "customs");
});

test("weekly summary query rejects invalid dates", () => {
  const url = new URL("http://local/api/v1/dashboard/weekly-summary?startDate=bad-date");

  assert.throws(
    () => normalizeWeeklySummaryQuery(url, { role: "关务" }, new Date("2026-06-13T10:30:00.000Z")),
    /日期格式应为 YYYY-MM-DD/,
  );
});

test("role view is inferred from current user role", () => {
  assert.equal(inferWeeklyRoleView({ role: "系统管理员" }), "management");
  assert.equal(inferWeeklyRoleView({ role: "业务" }), "business");
  assert.equal(inferWeeklyRoleView({ role: "关务" }), "customs");
  assert.equal(inferWeeklyRoleView({ role: "工艺" }), "production");
  assert.equal(inferWeeklyRoleView({ role: "查看者" }), "default");
});

test("headline prioritizes high alerts, overdue tasks, export outbound and stable state", () => {
  assert.match(buildWeeklyHeadline({ alertHighCount: 2, overdueTaskCount: 0, exportOutboundConfirmedCount: 0 }), /2 条高风险预警/);
  assert.match(buildWeeklyHeadline({ alertHighCount: 0, overdueTaskCount: 3, exportOutboundConfirmedCount: 0 }), /3 项逾期任务/);
  assert.match(buildWeeklyHeadline({ alertHighCount: 0, overdueTaskCount: 0, exportOutboundConfirmedCount: 1 }), /已确认成品出库/);
  assert.match(buildWeeklyHeadline({ alertHighCount: 0, overdueTaskCount: 0, exportOutboundConfirmedCount: 0 }), /没有高风险预警/);
});

test("weekly summary payload keeps complete structure for empty metrics", () => {
  const summary = buildWeeklySummaryFromMetrics({
    period: { startDate: "2026-06-08", endDate: "2026-06-13" },
    roleView: "management",
    scope: "all",
    generatedAt: new Date("2026-06-13T10:30:00.000Z"),
    metrics: {},
  });

  assert.equal(summary.roleView, "management");
  assert.equal(summary.scope, "all");
  assert.equal(summary.generatedAt, "2026-06-13T10:30:00.000Z");
  assert.ok(summary.headline);
  assert.deepEqual(summary.progressSummary, []);
  assert.deepEqual(summary.keyActions, []);
  assert.deepEqual(summary.pendingItems, []);
  assert.deepEqual(summary.riskSummary, []);
  assert.ok(summary.nextActions.length >= 1);
  assert.equal(summary.metrics.importInboundConfirmedCount, 0);
});

test("weekly summary payload changes next actions by role view", () => {
  const customs = buildWeeklySummaryFromMetrics({
    period: { startDate: "2026-06-08", endDate: "2026-06-13" },
    roleView: "customs",
    metrics: { alertHighCount: 1, exportDocumentPendingCount: 1 },
  });
  const warehouse = buildWeeklySummaryFromMetrics({
    period: { startDate: "2026-06-08", endDate: "2026-06-13" },
    roleView: "warehouse",
    metrics: { importInboundConfirmedCount: 1 },
  });

  assert.match(customs.nextActions.map((item) => item.description).join(" "), /关务/);
  assert.match(warehouse.nextActions.map((item) => item.description).join(" "), /仓库|库存流水/);
});

test("weekly summary helpers are read-only and expose no mutating commands", () => {
  const exportedNames = Object.keys(require("./dashboard-weekly-summary-api.js"));
  assert.equal(exportedNames.some((name) => /create|update|delete|upsert|remove/i.test(name)), false);
});

test("scoped pending export queries retain both business status and the logged-in owner", () => {
  const { pendingSources } = require("./dashboard-weekly-summary-api.js");
  const mine = pendingSources("mine", "tester", new Date(0));
  const all = pendingSources("all", "tester", new Date(0));
  const predicate = all.exportDocumentPendingCount.where;
  assert.deepEqual(predicate.exportStatus, { in: ["已出库", "已出口"] });
  assert.deepEqual(predicate.OR, [
    { customsDeclarationStatus: { not: "已报关" } },
    { documentStatus: { notIn: ["已齐全", "已提交", "不适用"] } },
  ]);
  assert.deepEqual(mine.exportDocumentPendingCount.where, {
    AND: [predicate, { OR: [{ customsConfirmedById: "tester" }] }],
  });
  assert.deepEqual(mine.overdueTaskCount.where, {
    AND: [all.overdueTaskCount.where, { OR: [{ assigneeId: "tester" }] }],
  });
  for (const [key, source] of Object.entries(all)) {
    const item = buildWeeklySummaryFromMetrics({ metrics: { [key]: 1 } }).pendingItems[0];
    assert.equal(item.detailPage, source.page, key);
  }
});

test("weekly bottleneck counts can find overdue tasks beyond 300 ordinary tasks", () => {
  const { buildBottleneckPayload } = require("./bottleneck-api.js");
  const normal = { status: "进行中", assigneeId: "me", assignee: { name: "演练用户", department: "关务" },
    priority: "低", dueDate: "2026-12-30" };
  const tasks = Array.from({ length: 300 }, (_, i) => ({ ...normal, id: String(i), title: "合成日常跟进" }));
  tasks.push({ ...normal, id: "due", title: "待处理的逾期任务", dueDate: "2026-10-01" },
    { ...normal, id: "unassigned", assigneeId: null, assignee: null, title: "责任待定" });
  const now = new Date("2026-12-01T12:00:00Z");
  const mine = buildBottleneckPayload({ tasks }, { ownerId: "me", status: "all" }, now);
  assert.equal(mine.summary.overdue, 1);
  assert.equal(mine.summary.unclearOwner, 0);
  assert.equal(mine.items[0].sourceId, "due");
  const all = buildBottleneckPayload({ tasks }, { status: "all" }, now);
  assert.equal(all.summary.unclearOwner, 1);
});
