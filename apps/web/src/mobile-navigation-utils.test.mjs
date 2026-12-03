import assert from "node:assert/strict";
import test from "node:test";

import { menuSections } from "./navigation-data.mjs";
import {
  MOBILE_NAVIGATION_MEDIA_QUERY,
  getMobileExpandedSectionLabel,
  toggleMobileExpandedSectionLabel,
} from "./mobile-navigation-utils.mjs";

test("mobile navigation uses the existing 860px breakpoint and opens the current route section", () => {
  assert.equal(MOBILE_NAVIGATION_MEDIA_QUERY, "(max-width: 860px)");
  assert.equal(getMobileExpandedSectionLabel("quality-inspections", menuSections), "业务主线");
  assert.equal(getMobileExpandedSectionLabel("storage-locations", menuSections), "基础资料");
  assert.equal(getMobileExpandedSectionLabel("dashboard", menuSections), "");
});

test("mobile navigation keeps one collapsible group open and protects the current group", () => {
  assert.equal(toggleMobileExpandedSectionLabel("业务主线", "基础资料", "quality-inspections", menuSections), "基础资料");
  assert.equal(toggleMobileExpandedSectionLabel("基础资料", "基础资料", "quality-inspections", menuSections), "");
  assert.equal(toggleMobileExpandedSectionLabel("业务主线", "业务主线", "quality-inspections", menuSections), "业务主线");
  assert.equal(toggleMobileExpandedSectionLabel("业务主线", "我的工作台", "quality-inspections", menuSections), "业务主线");
});
