import test from "node:test";
import assert from "node:assert/strict";
import {
  P1_DASHBOARD_BOUNDARY_TEXT,
  SYSTEM_OPERATION_PATH_BOUNDARY_TEXT,
  buildP1SummaryCards,
  buildSummaryCards,
  buildWeeklySummaryMetricCards,
  countAlertItems,
  formatDate,
  formatDaysUntilExpiry,
  formatExecutiveMetricValue,
  formatMilestoneDate,
  formatMetricValue,
  formatP1Quantity,
  formatWeeklySummaryPeriod,
  getDepartmentLabel,
  getDisplayName,
  getExecutiveBoundaryNote,
  getExecutiveCompletionDescription,
  getExecutiveEmptyText,
  getExecutiveStatusClassName,
  getExecutiveStatusLabel,
  getP1ImportAlertGroups,
  getP1ItemName,
  getP1MovementDescription,
  getP1NavigationLinks,
  getRoleViewLabel,
  getSystemOperationPathSteps,
  getWeeklySummaryBoundaryNote,
  getWeeklySummaryEmptyText,
  groupExecutiveProgressCards,
  mapExecutiveRiskLevel,
  mapWeeklySummaryItemLevel,
} from "./dashboard-utils.mjs";

test("formatDate displays yyyy-mm-dd and fallback text", () => {
  assert.equal(formatDate("2026-06-20T00:00:00.000Z"), "2026-06-20");
  assert.equal(formatDate(null), "-");
});

test("formatDaysUntilExpiry uses business-friendly wording", () => {
  assert.equal(formatDaysUntilExpiry(12), "12 天后到期");
  assert.equal(formatDaysUntilExpiry(0), "今天到期");
  assert.equal(formatDaysUntilExpiry(-3), "已逾期 3 天");
  assert.equal(formatDaysUntilExpiry(null), "-");
});

test("buildSummaryCards maps backend summary into fixed dashboard cards", () => {
  const cards = buildSummaryCards({
    customerCount: 4,
    projectCount: 1,
    manualCount: 1,
    pendingTaskCount: 2,
    overdueTaskCount: 0,
    highRiskCount: 1,
  });

  assert.equal(cards.length, 10);
  assert.deepEqual(cards[0], { label: "客户数量", value: 4 });
  assert.deepEqual(cards[5], { label: "待办任务", value: 2 });
});

test("countAlertItems counts arrays in grouped alert responses", () => {
  assert.equal(countAlertItems([{ id: 1 }, { id: 2 }]), 2);
  assert.equal(countAlertItems({ a: [{ id: 1 }], b: [{ id: 2 }, { id: 3 }], counts: { a: 1 } }), 3);
});

test("getDisplayName falls back across common dashboard entities", () => {
  assert.equal(getDisplayName({ title: "补正处理" }), "补正处理");
  assert.equal(getDisplayName({ documentName: "单耗测算表" }), "单耗测算表");
  assert.equal(getDisplayName({ manualNo: "E123456789" }), "E123456789");
  assert.equal(getDisplayName(null), "-");
});

test("buildP1SummaryCards maps P1 dashboard summary into fixed cards", () => {
  const cards = buildP1SummaryCards({
    manualBalanceTotal: 3,
    manualBalanceAbnormalCount: 1,
    importBatchTotal: 2,
    importPendingInboundCount: 1,
    importPartialInboundCount: 1,
    inventoryMovementTotal: 4,
    inventoryAdjustmentCount: 1,
    recentInventoryMovementCount: 2,
  });

  assert.equal(cards.length, 8);
  assert.deepEqual(cards[0], { label: "手册余额项", value: 3 });
  assert.deepEqual(cards[1], { label: "余额异常", value: 1, tone: "warning" });
  assert.deepEqual(cards[3], { label: "待入库", value: 1, tone: "warning" });
});

test("P1 dashboard helpers format quantities, item names and movement descriptions", () => {
  assert.equal(formatP1Quantity(1234.5, "kg"), "1,234.5 kg");
  assert.equal(formatP1Quantity(null, "kg"), "-");
  assert.equal(getP1ItemName({ material: { name: "硫酸镍" } }), "硫酸镍");
  assert.equal(getP1ItemName({ productItem: { name: "NCM-D01" } }), "NCM-D01");
  assert.equal(
    getP1MovementDescription({
      movementType: "进口入库",
      direction: "增加",
      quantity: 5000,
      unit: "kg",
      sourceNo: "IMP-001",
    }),
    "进口入库 · 增加 · 5,000 kg · 来源 IMP-001",
  );
});

test("getP1ImportAlertGroups returns import alert groups with empty fallbacks", () => {
  const groups = getP1ImportAlertGroups({
    pendingInbound: [{ id: "1" }],
    partialInbound: [],
    overdueNotFullyInbound: [{ id: "2" }],
  });

  assert.deepEqual(groups.map((group) => group.label), ["待入库", "部分入库", "到货已过未完全入库"]);
  assert.equal(groups[0].items.length, 1);
  assert.equal(groups[1].items.length, 0);
  assert.equal(groups[2].items.length, 1);
});

test("P1 dashboard boundary text and navigation links are explicit", () => {
  assert.match(P1_DASHBOARD_BOUNDARY_TEXT, /进口批次、库存流水和手册余额/);
  assert.match(P1_DASHBOARD_BOUNDARY_TEXT, /本周总结和领导驾驶舱已提供规则型内部汇总/);
  assert.match(P1_DASHBOARD_BOUNDARY_TEXT, /不代表正式海关报核、财务或税务结论/);
  assert.deepEqual(getP1NavigationLinks().map((item) => item.label), [
    "查看手册余额",
    "查看进口批次",
    "查看库存流水",
    "查看外发加工",
    "查看出口批次",
    "查看倒挂预警",
  ]);
});

test("system operation path explains the recommended business flow and unopened pages", () => {
  const steps = getSystemOperationPathSteps();

  assert.deepEqual(steps.map((step) => step.title), [
    "先维护基础档案",
    "再维护手册备案",
    "然后处理保税进口",
    "当前可查看保税闭环结果",
    "再处理外发加工",
    "后续将扩展",
    "异常事项统一闭环",
  ]);
  assert.match(steps.map((step) => step.description).join(" "), /进口批次确认报关和入库/);
  assert.match(steps.map((step) => step.description).join(" "), /交付委外加工方/);
  assert.match(steps.map((step) => step.description).join(" "), /生产投入产出、流程导航/);
  assert.match(steps.map((step) => step.description).join(" "), /出口批次和倒挂预警已按独立模块归档/);
  assert.match(SYSTEM_OPERATION_PATH_BOUNDARY_TEXT, /外发加工页面已开放/);
  assert.match(SYSTEM_OPERATION_PATH_BOUNDARY_TEXT, /本周总结和领导驾驶舱入口已在首页提供/);
  assert.match(SYSTEM_OPERATION_PATH_BOUNDARY_TEXT, /规则型汇总/);
});

test("weekly summary helpers format period, role views and metric values", () => {
  assert.equal(formatWeeklySummaryPeriod({ startDate: "2026-06-08", endDate: "2026-06-13" }), "2026-06-08 至 2026-06-13");
  assert.equal(formatWeeklySummaryPeriod(null), "-");
  assert.equal(getRoleViewLabel("management"), "管理视角");
  assert.equal(getRoleViewLabel("business"), "业务视角");
  assert.equal(getRoleViewLabel("customs"), "关务视角");
  assert.equal(getRoleViewLabel("warehouse"), "仓库视角");
  assert.equal(getRoleViewLabel("production"), "生产/工艺视角");
  assert.equal(getRoleViewLabel("unknown"), "综合视角");
  assert.equal(formatMetricValue(1234), "1,234");
  assert.equal(formatMetricValue(null), "0");
});

test("weekly summary boundary and empty text are business safe", () => {
  const note = getWeeklySummaryBoundaryNote();
  assert.match(note, /规则型汇总/);
  assert.match(note, /不接 AI/);
  assert.match(note, /不自动发送/);
  assert.match(note, /不代表正式报告/);
  assert.match(note, /不自动修改业务数据/);
  assert.equal(getWeeklySummaryEmptyText("pendingItems"), "暂无待处理事项");
  assert.equal(getWeeklySummaryEmptyText("riskSummary"), "暂无风险摘要");
  assert.equal(getWeeklySummaryEmptyText("progressSummary"), "暂无本周进展");
});

test("weekly summary metric cards keep zero values", () => {
  const cards = buildWeeklySummaryMetricCards({});

  assert.deepEqual(cards.map((card) => card.label), [
    "进口入库",
    "外发出库",
    "外发返还",
    "生产确认",
    "出口出库",
    "倒挂预警",
    "逾期任务",
    "高风险事项",
  ]);
  assert.equal(cards[0].value, 0);
  assert.equal(cards[5].tone, "warning");
});

test("weekly summary item level maps to dashboard badge tones", () => {
  assert.equal(mapWeeklySummaryItemLevel({ level: "高" }), "danger");
  assert.equal(mapWeeklySummaryItemLevel({ level: "中" }), "warning");
  assert.equal(mapWeeklySummaryItemLevel({ level: "低" }), "neutral");
  assert.equal(mapWeeklySummaryItemLevel(null), "neutral");
});

test("executive dashboard helpers map status, classes and metrics", () => {
  assert.equal(getExecutiveStatusLabel({ status: "可控" }), "可控");
  assert.equal(getExecutiveStatusClassName({ level: "normal" }), "normal");
  assert.equal(getExecutiveStatusClassName({ level: "warning" }), "warning");
  assert.equal(getExecutiveStatusClassName({ level: "danger" }), "danger");
  assert.equal(formatExecutiveMetricValue(88, "%"), "88%");
  assert.equal(formatExecutiveMetricValue(null), "0");
  assert.equal(mapExecutiveRiskLevel({ level: "高" }), "danger");
  assert.equal(mapExecutiveRiskLevel({ level: "中" }), "warning");
});

test("executive dashboard boundary and empty text are explicit", () => {
  const note = getExecutiveBoundaryNote();
  assert.match(note, /内部管理视图/);
  assert.match(note, /不接 AI/);
  assert.match(note, /不代表海关正式认定/);
  assert.match(note, /不代表财务或税务结论/);
  assert.match(note, /不自动修改业务数据/);
  assert.match(note, /不生成正式报告/);
  assert.equal(getExecutiveEmptyText("riskHighlights"), "暂无风险重点");
  assert.equal(getExecutiveEmptyText("bottlenecks"), "暂无明显卡点");
  assert.equal(getExecutiveEmptyText("departmentTodos"), "暂无部门待办");
  assert.equal(getExecutiveEmptyText("recentMilestones"), "暂无最近里程碑");
});

test("executive dashboard labels, dates and completion descriptions are readable", () => {
  assert.equal(getDepartmentLabel("business"), "业务");
  assert.equal(getDepartmentLabel("customs"), "关务");
  assert.equal(getDepartmentLabel("warehouse"), "仓库");
  assert.equal(getDepartmentLabel("production"), "生产/工艺");
  assert.equal(getDepartmentLabel("management"), "管理人员");
  assert.equal(formatMilestoneDate("2026-06-13T10:30:00.000Z"), "2026-06-13");
  assert.match(getExecutiveCompletionDescription(86), /内部管理视角估算/);
});

test("executive progress cards group the six P1 stages", () => {
  const cards = groupExecutiveProgressCards({
    manual: { label: "手册阶段", metrics: [{ label: "手册总数", value: 1 }] },
    import: { label: "进口阶段", metrics: [{ label: "已入库", value: 1 }] },
    outsourcing: { label: "外发阶段", metrics: [{ label: "待返还", value: 0 }] },
    production: { label: "生产阶段", metrics: [{ label: "已关务确认", value: 1 }] },
    export: { label: "出口阶段", metrics: [{ label: "已出库", value: 1 }] },
    alerts: { label: "预警阶段", metrics: [{ label: "高风险", value: 0 }] },
  });

  assert.deepEqual(cards.map((card) => card.key), ["manual", "import", "outsourcing", "production", "export", "alerts"]);
  assert.equal(cards[0].label, "手册阶段");
});
