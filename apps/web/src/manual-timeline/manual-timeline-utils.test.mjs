import assert from "node:assert/strict";
import test from "node:test";

import {
  MANUAL_TIMELINE_BOUNDARY_NOTE,
  MANUAL_TIMELINE_EMPTY_TEXT,
  applyTimelineQuickFilter,
  formatTimelineDate,
  getTimelineEventTypeLabel,
  getTimelineLevelClassName,
  getTimelineLevelLabel,
  getTimelineQuickFilters,
  getTimelineSourceModuleLabel,
  getTimelineTargetRoute,
  isAbnormalTimelineEvent,
  isDocumentTimelineEvent,
  isInventoryTimelineEvent,
  sortTimelineEvents,
} from "./manual-timeline-utils.mjs";

test("manual timeline maps source modules for all P1 event sources", () => {
  const modules = [
    ["manual", "手册"],
    ["document", "手册资料"],
    ["attachment", "资料库 / 附件"],
    ["consumption", "单耗"],
    ["import", "进口"],
    ["inventory", "库存流水"],
    ["outsourcing", "外发"],
    ["production", "生产"],
    ["export", "出货"],
    ["alert", "业务异常提醒"],
    ["bottleneck", "卡点"],
    ["task", "任务"],
    ["risk", "风险"],
  ];

  for (const [module, label] of modules) {
    assert.equal(getTimelineSourceModuleLabel(module), label);
  }
});

test("manual timeline maps core event type labels", () => {
  assert.equal(getTimelineEventTypeLabel("inbound"), "入库");
  assert.equal(getTimelineEventTypeLabel("outbound"), "出库");
  assert.equal(getTimelineEventTypeLabel("declared"), "报关 / 申报");
  assert.equal(getTimelineEventTypeLabel("exported"), "出口完成");
  assert.equal(getTimelineEventTypeLabel("warning"), "预警");
  assert.equal(getTimelineEventTypeLabel("high-risk"), "高风险");
  assert.equal(getTimelineEventTypeLabel("completed"), "完成");
  assert.equal(getTimelineEventTypeLabel("closed"), "关闭");
});

test("manual timeline sorts events in both directions", () => {
  const events = [
    { id: "a", eventTime: "2026-02-01T00:00:00.000Z" },
    { id: "b", eventTime: "2026-03-01T00:00:00.000Z" },
  ];

  assert.deepEqual(sortTimelineEvents(events, "desc").map((event) => event.id), ["b", "a"]);
  assert.deepEqual(sortTimelineEvents(events, "asc").map((event) => event.id), ["a", "b"]);
});

test("manual timeline classifies inventory, document and abnormal quick filters", () => {
  assert.equal(isInventoryTimelineEvent({ sourceModule: "inventory" }), true);
  assert.equal(isInventoryTimelineEvent({ eventType: "inbound" }), true);
  assert.equal(isDocumentTimelineEvent({ sourceModule: "document" }), true);
  assert.equal(isDocumentTimelineEvent({ sourceModule: "attachment" }), true);
  assert.equal(isAbnormalTimelineEvent({ sourceModule: "alert" }), true);
  assert.equal(isAbnormalTimelineEvent({ sourceModule: "bottleneck" }), true);
  assert.equal(isAbnormalTimelineEvent({ level: "danger" }), true);
});

test("manual timeline quick filters keep stable business groupings", () => {
  const filters = getTimelineQuickFilters();
  assert.equal(filters.some((item) => item.key === "inventory"), true);
  assert.equal(filters.some((item) => item.key === "documents"), true);
  assert.equal(filters.some((item) => item.key === "businessFlow"), true);
  assert.equal(filters.some((item) => item.key === "abnormal"), true);
  assert.equal(filters.some((item) => item.key === "taskRisk"), true);

  const result = applyTimelineQuickFilter(
    [
      { id: "inventory", sourceModule: "inventory" },
      { id: "doc", sourceModule: "attachment" },
      { id: "alert", sourceModule: "alert" },
    ],
    "documents",
  );
  assert.deepEqual(result.map((item) => item.id), ["doc"]);
});

test("manual timeline labels, routes, empty text and boundary stay read-only", () => {
  assert.equal(getTimelineLevelLabel("danger"), "高风险");
  assert.match(getTimelineLevelClassName("warning"), /warning/);
  assert.equal(getTimelineTargetRoute("inventory"), "p1-inventory-movements");
  assert.equal(formatTimelineDate("2026-03-01T12:00:00.000Z"), "2026-03-01");
  assert.match(MANUAL_TIMELINE_EMPTY_TEXT, /请选择一本进料加工手册/);
  assert.match(MANUAL_TIMELINE_BOUNDARY_NOTE, /不自动重算手册余额/);
  assert.match(MANUAL_TIMELINE_BOUNDARY_NOTE, /业务异常提醒和卡点为当前规则型计算结果/);
});
