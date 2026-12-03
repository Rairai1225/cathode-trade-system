import assert from "node:assert/strict";
import test from "node:test";

import { menuSections } from "../navigation-data.mjs";
import {
  getCurrentCollapsibleGroupLabel,
  getExpandedGroupLabels,
  normalizeTemporaryGroupLabel,
  toggleTemporaryGroupLabel,
} from "./single-window-navigation-state.mjs";

test("derives the current collapsible group from the visible route", () => {
  assert.equal(getCurrentCollapsibleGroupLabel("about", menuSections), "系统管理");
  assert.equal(getCurrentCollapsibleGroupLabel("dashboard", menuSections), "");
  assert.equal(getCurrentCollapsibleGroupLabel("not-visible", menuSections), "");
});

test("keeps the current group and at most one temporary group", () => {
  assert.deepEqual(getExpandedGroupLabels({
    currentRouteKey: "about",
    sections: menuSections,
    temporaryExpandedGroupLabel: "基础资料",
  }), ["系统管理", "基础资料"]);

  assert.deepEqual(getExpandedGroupLabels({
    currentRouteKey: "dashboard",
    sections: menuSections,
    temporaryExpandedGroupLabel: "业务主线",
  }), ["业务主线"]);
});

test("protects the current group and replaces or closes the temporary group", () => {
  const currentProtected = toggleTemporaryGroupLabel({
    currentRouteKey: "about",
    sections: menuSections,
    sectionLabel: "系统管理",
    temporaryExpandedGroupLabel: "基础资料",
  });
  assert.equal(currentProtected, "基础资料");

  const replaced = toggleTemporaryGroupLabel({
    currentRouteKey: "about",
    sections: menuSections,
    sectionLabel: "业务主线",
    temporaryExpandedGroupLabel: "基础资料",
  });
  assert.equal(replaced, "业务主线");

  const closed = toggleTemporaryGroupLabel({
    currentRouteKey: "about",
    sections: menuSections,
    sectionLabel: "业务主线",
    temporaryExpandedGroupLabel: "业务主线",
  });
  assert.equal(closed, "");
});

test("drops missing, filtered, fixed, and current temporary labels", () => {
  const filteredSections = menuSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => item.key === "dashboard" || item.key === "about"),
    }))
    .filter((section) => section.items.length > 0);

  assert.equal(normalizeTemporaryGroupLabel("业务主线", "about", filteredSections), "");
  assert.equal(normalizeTemporaryGroupLabel("我的工作台", "about", menuSections), "");
  assert.equal(normalizeTemporaryGroupLabel("系统管理", "about", menuSections), "");
  assert.deepEqual(getExpandedGroupLabels({
    currentRouteKey: "denied-route",
    sections: filteredSections,
    temporaryExpandedGroupLabel: "系统管理",
  }), ["系统管理"]);
});
