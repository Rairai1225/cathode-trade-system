import assert from "node:assert/strict";
import test from "node:test";

import {
  FLOW_NAVIGATION_STATUS_UNAVAILABLE_TEXT,
  FLOW_STEP_TAG_LABELS,
  buildFlowStatusCards,
  getFlowStepTagClass,
  getFlowStepTagLabel,
  getFlowSteps,
} from "./flow-utils.mjs";

test("flow steps cover the P1 bonded business chain in order", () => {
  assert.deepEqual(getFlowSteps().map((step) => step.title), [
    "基础档案",
    "手册备案管理",
    "保税进口",
    "外发加工",
    "生产投入产出",
    "出口批次",
    "业务异常提醒",
    "跟进待办和风险",
  ]);
});

test("each flow step has business content and navigation targets", () => {
  for (const step of getFlowSteps()) {
    assert.ok(step.description, `${step.title} should have description`);
    assert.ok(step.owner, `${step.title} should have owner`);
    assert.ok(step.actions.length > 0, `${step.title} should have key actions`);
    assert.ok(step.notice, `${step.title} should have notice`);
    assert.ok(step.primaryLink?.hash, `${step.title} should have primary link`);
    assert.ok(step.secondaryLinks.length > 0, `${step.title} should have secondary links`);
  }
});

test("production, export and alerts steps explain critical boundaries", () => {
  const steps = getFlowSteps();
  const production = steps.find((step) => step.key === "production");
  const exportStep = steps.find((step) => step.key === "export");
  const alerts = steps.find((step) => step.key === "alerts");

  assert.match([production.notice, ...production.actions].join(" "), /工艺人员确认投料和产量时，库存不变。关务确认后，系统扣减领用的物料/);
  assert.match([exportStep.notice, ...exportStep.actions].join(" "), /出库后，系统扣减成品库存.*只更新对应状态/);
  assert.match(alerts.notice, /原始单据核对/);
  assert.ok(alerts.tags.includes("customsBoundary"));
  for (const step of [production, exportStep]) {
    assert.ok(!(step.tags.includes("createsInventory") && step.tags.includes("noInventory")));
  }
});

test("flow step tag labels and classes are stable", () => {
  assert.equal(getFlowStepTagLabel("createsInventory"), "生成库存流水");
  assert.equal(getFlowStepTagLabel("noInventory"), "不生成库存流水");
  assert.equal(getFlowStepTagLabel("recalculatesBalance"), "重算手册余额");
  assert.equal(getFlowStepTagLabel("unknown-tag"), "unknown-tag");
  assert.equal(getFlowStepTagClass("criticalReview"), "status-badge warning");
  assert.equal(getFlowStepTagClass("customsBoundary"), "status-badge danger");
  assert.ok(Object.keys(FLOW_STEP_TAG_LABELS).length >= 6);
});

test("status cards combine dashboard and alert summaries in display order", () => {
  const cards = buildFlowStatusCards({
    p1Summary: {
      manualBalanceAbnormalCount: 2,
      importPendingInboundCount: 3,
      recentInventoryMovementCount: 4,
    },
    alertsSummary: {
      totalAlertCount: 5,
      highAlertCount: 1,
    },
  });

  assert.deepEqual(cards.map((card) => card.label), [
    "余额异常",
    "进口待入库",
    "近 7 天流水",
    "业务异常提醒",
    "高风险预警",
  ]);
  assert.deepEqual(cards.map((card) => card.value), [2, 3, 4, 5, 1]);

  assert.match(FLOW_NAVIGATION_STATUS_UNAVAILABLE_TEXT, /继续进入业务页面/);
});

test("unavailable summaries do not produce false zeros or hide the other source", () => {
  const values = (summaries) => buildFlowStatusCards(summaries).map((card) => card.value);
  assert.deepEqual(values(), [null, null, null, null, null]);
  assert.deepEqual(values({
    p1Summary: null,
    alertsSummary: { totalAlertCount: 1, highAlertCount: 0 },
  }), [null, null, null, 1, 0]);
  assert.deepEqual(values({
    p1Summary: { manualBalanceAbnormalCount: 0, recentInventoryMovementCount: 9 },
    alertsSummary: null,
  }), [0, null, 9, null, null]);
});

test("partial and malformed fields are unknown, while a valid zero is retained", () => {
  const cards = buildFlowStatusCards({
    p1Summary: { manualBalanceAbnormalCount: null, importPendingInboundCount: false, recentInventoryMovementCount: -1 },
    alertsSummary: { totalAlertCount: 0, highAlertCount: "" },
  });
  assert.deepEqual(cards.map((card) => card.value), [null, null, null, 0, null]);
  assert.deepEqual(cards.map((card) => card.source), [
    "p1Summary", "p1Summary", "p1Summary", "alertsSummary", "alertsSummary",
  ]);
});
