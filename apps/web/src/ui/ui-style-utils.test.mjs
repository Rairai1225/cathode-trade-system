import assert from "node:assert/strict";
import test from "node:test";

import {
  ACTION_VISUAL_KINDS,
  MOTION_ACCESSIBILITY_NOTE,
  getActionVisualClassName,
  getActionVisualKind,
  isDangerAction,
  isInventoryAction,
} from "./ui-style-utils.mjs";

test("action visual kinds expose stable class suffixes", () => {
  assert.deepEqual(ACTION_VISUAL_KINDS, {
    normal: "normal",
    primary: "primary",
    inventory: "inventory",
    state: "state",
    danger: "danger",
  });
});

test("normal and primary actions map to restrained visual levels", () => {
  assert.equal(getActionVisualKind("详情"), "normal");
  assert.equal(getActionVisualKind("编辑"), "normal");
  assert.equal(getActionVisualKind("筛选"), "normal");
  assert.equal(getActionVisualKind("新增"), "primary");
  assert.equal(getActionVisualKind("保存"), "primary");
  assert.equal(getActionVisualKind("查看本周总结"), "primary");
  assert.equal(getActionVisualClassName("查看领导驾驶舱"), "action-visual-primary");
});

test("inventory actions are visually distinct from status-only actions", () => {
  for (const action of ["确认入库", "确认外发出库", "确认返还入库", "关务确认并生成库存流水", "确认出口出库并生成库存流水"]) {
    assert.equal(getActionVisualKind(action), "inventory");
    assert.equal(isInventoryAction(action), true);
  }

  for (const action of ["确认报关", "确认出口完成", "更新单证状态"]) {
    assert.equal(getActionVisualKind(action), "state");
    assert.equal(isInventoryAction(action), false);
  }
});

test("state confirmation and danger actions map to separate visual levels", () => {
  assert.equal(getActionVisualClassName("工艺确认"), "action-visual-state");
  assert.equal(getActionVisualClassName("确认损耗/差异"), "action-visual-state");
  assert.equal(getActionVisualKind("停用"), "danger");
  assert.equal(getActionVisualKind("异常关闭"), "danger");
  assert.equal(getActionVisualKind("作废"), "danger");
  assert.equal(getActionVisualKind("关闭风险"), "danger");
  assert.equal(isDangerAction("异常关闭"), true);
});

test("unknown actions fall back to normal styling", () => {
  assert.equal(getActionVisualKind("导出草稿"), "normal");
  assert.equal(getActionVisualClassName("导出草稿"), "action-visual-normal");
  assert.equal(isDangerAction("导出草稿"), false);
});

test("motion accessibility note explains reduced motion support", () => {
  assert.match(MOTION_ACCESSIBILITY_NOTE, /prefers-reduced-motion/);
  assert.match(MOTION_ACCESSIBILITY_NOTE, /关闭或弱化/);
});
