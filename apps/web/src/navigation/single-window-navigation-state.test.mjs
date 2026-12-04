import assert from "node:assert/strict";
import test from "node:test";

import { menuSections } from "../navigation-data.mjs";
import {
  expandGroup,
  getCurrentCollapsibleGroupLabel,
  toggleGroup,
} from "./single-window-navigation-state.mjs";

test("derives the current group only from visible, collapsible routes", () => {
  assert.equal(getCurrentCollapsibleGroupLabel("about", menuSections), "系统管理");
  assert.equal(getCurrentCollapsibleGroupLabel("dashboard", menuSections), "");
  assert.equal(getCurrentCollapsibleGroupLabel("not-visible", menuSections), "");
  const visible = menuSections.filter((section) => section.label !== "系统管理");
  assert.equal(getCurrentCollapsibleGroupLabel("about", visible), "");
});

test("opening a new route preserves other open groups", () => {
  const open = Object.freeze(["业务主线", "基础资料"]);
  const currentGroup = getCurrentCollapsibleGroupLabel("about", menuSections);
  const next = expandGroup(open, currentGroup);
  assert.deepEqual(next, ["业务主线", "基础资料", "系统管理"]);
  assert.deepEqual(expandGroup(next, currentGroup), next);
  assert.deepEqual(expandGroup(next, ""), next);
});

test("toggling one group leaves all other groups in their previous state", () => {
  const open = Object.freeze(["业务主线", "基础资料"]);
  const next = toggleGroup(open, "风险与协同");
  assert.deepEqual(next, ["业务主线", "基础资料", "风险与协同"]);
  assert.deepEqual(toggleGroup(next, "风险与协同"), open);
  assert.deepEqual(toggleGroup(next, "基础资料"), ["业务主线", "风险与协同"]);
});

test("the group containing the current page can be closed and reopened", () => {
  const currentGroup = getCurrentCollapsibleGroupLabel("about", menuSections);
  const open = expandGroup(["业务主线"], currentGroup);
  const closed = toggleGroup(open, currentGroup);
  assert.deepEqual(closed, ["业务主线"]);
  assert.deepEqual(toggleGroup(closed, currentGroup), open);
});
