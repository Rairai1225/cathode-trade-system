import assert from "node:assert/strict";
import test from "node:test";

import {
  BOTTLENECK_BOUNDARY_NOTE,
  BOTTLENECK_SOURCE_MODULE_LABELS,
  buildBottleneckSummaryCards,
  createDefaultBottleneckFilters,
  formatBottleneckDate,
  getBottleneckEmptyText,
  getBottleneckLevelClass,
  getBottleneckStatusLabel,
  getBottleneckTargetRoute,
  getBottleneckSourceLink,
  getDepartmentLabel,
  getSourceModuleLabel,
  isDueSoon,
  isOverdue,
  normalizeBottleneckDepartment,
} from "./bottleneck-utils.mjs";

test("bottleneck date helpers detect overdue and due soon", () => {
  const today = new Date("2026-06-15T00:00:00.000Z");

  assert.equal(isOverdue("2026-06-14T00:00:00.000Z", today), true);
  assert.equal(isOverdue("2026-06-15T00:00:00.000Z", today), false);
  assert.equal(isDueSoon("2026-06-20T00:00:00.000Z", today, 7), true);
  assert.equal(isDueSoon("2026-06-30T00:00:00.000Z", today, 7), false);
  assert.equal(formatBottleneckDate("2026-06-20T00:00:00.000Z"), "2026-06-20");
});

test("bottleneck labels and classes are readable", () => {
  assert.equal(getBottleneckStatusLabel("逾期"), "逾期");
  assert.equal(getBottleneckStatusLabel("dueSoon"), "即将到期");
  assert.equal(getBottleneckLevelClass("danger"), "status-badge danger");
  assert.equal(getBottleneckLevelClass("warning"), "status-badge warning");
  assert.equal(getBottleneckLevelClass("normal"), "status-badge");
});

test("source module and department mappings cover P1 bottleneck sources", () => {
  assert.deepEqual(Object.keys(BOTTLENECK_SOURCE_MODULE_LABELS), [
    "manual",
    "document",
    "consumption",
    "import",
    "outsourcing",
    "production",
    "export",
    "alert",
    "task",
    "risk",
  ]);
  assert.equal(getSourceModuleLabel("manual"), "进料加工手册");
  assert.equal(getSourceModuleLabel("document"), "手册资料清单");
  assert.equal(getSourceModuleLabel("consumption"), "单耗管理");
  assert.equal(getSourceModuleLabel("import"), "进口批次");
  assert.equal(getSourceModuleLabel("outsourcing"), "外发加工");
  assert.equal(getSourceModuleLabel("production"), "生产投入产出");
  assert.equal(getSourceModuleLabel("export"), "出口批次");
  assert.equal(getSourceModuleLabel("alert"), "业务异常提醒");
  assert.equal(getSourceModuleLabel("task"), "任务管理");
  assert.equal(getSourceModuleLabel("risk"), "风险事项");
  assert.equal(normalizeBottleneckDepartment(""), "责任不清");
  assert.equal(getDepartmentLabel("customs"), "关务");
  assert.equal(getDepartmentLabel("关务"), "关务");
});

test("bottleneck filters and summary cards keep defaults and zero values", () => {
  assert.deepEqual(createDefaultBottleneckFilters(), {
    keyword: "",
    manualId: "",
    projectId: "",
    department: "",
    status: "open",
    sourceModule: "",
    days: "7",
  });

  const cards = buildBottleneckSummaryCards({});
  assert.deepEqual(cards.map((card) => card.label), ["当前卡点", "逾期", "即将到期", "高风险", "责任不清"]);
  assert.equal(cards[0].value, 0);
  assert.equal(cards[1].tone, "danger");
});

test("bottleneck target routes point to existing pages", () => {
  assert.equal(getBottleneckTargetRoute("task"), "tasks");
  assert.equal(getBottleneckTargetRoute("risk"), "risks");
  assert.equal(getBottleneckTargetRoute("document"), "manual-documents");
  assert.equal(getBottleneckTargetRoute("consumption"), "consumptions");
  assert.equal(getBottleneckTargetRoute("import"), "p1-import-batches");
  assert.equal(getBottleneckTargetRoute("outsourcing"), "p1-outsourcing-orders");
  assert.equal(getBottleneckTargetRoute("production"), "p1-production-records");
  assert.equal(getBottleneckTargetRoute("export"), "p1-export-batches");
  assert.equal(getBottleneckTargetRoute("alert"), "p1-alerts");
  assert.equal(getBottleneckTargetRoute("unknown"), "dashboard");
});

test("bottleneck empty and boundary text keep internal reminder boundaries", () => {
  assert.equal(getBottleneckEmptyText(), "暂无卡点。当前筛选下没有待处理、逾期、即将到期或高风险事项。");
  assert.match(BOTTLENECK_BOUNDARY_NOTE, /不自动派发任务/);
  assert.match(BOTTLENECK_BOUNDARY_NOTE, /不自动生成风险/);
  assert.match(BOTTLENECK_BOUNDARY_NOTE, /不自动发送消息/);
  assert.match(BOTTLENECK_BOUNDARY_NOTE, /不代表海关正式认定/);
});

test("only supported sources identify an exact record; absent ids use an explicit list", () => {
  for (const [sourceModule, parameter] of Object.entries({
    import: "importBatchId", outsourcing: "outsourcingOrderId", production: "productionId",
    export: "exportBatchId", task: "taskId", manual: "manualId",
  })) {
    const sourceId = "id/1?source=2";
    const link = getBottleneckSourceLink({ sourceModule, sourceId });
    assert.equal(link.exact, true);
    assert.equal(new URLSearchParams(link.route.split("?")[1]).get(parameter), sourceId);
    assert.equal(getBottleneckSourceLink({ sourceModule }).exact, false);
  }
  assert.equal(getBottleneckSourceLink({ sourceModule: "risk", sourceId: "id" }).label, "打开风险事项列表");
  assert.equal(getBottleneckSourceLink({ sourceModule: "unrecognized" }), null);
});
