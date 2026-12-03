import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const appSource = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
const dashboardSource = readFileSync(new URL("./DashboardPage.jsx", import.meta.url), "utf8");

test("dashboard routes select home weekly and executive views explicitly", () => {
  assert.match(appSource, /currentItem\.key === "dashboard"[^\n]+<DashboardPage view="home"/);
  assert.match(appSource, /currentItem\.key === "weekly-summary"[^\n]+<DashboardPage view="weekly"/);
  assert.match(appSource, /currentItem\.key === "executive-dashboard"[^\n]+<DashboardPage view="executive"/);
});

test("standalone dashboard views use the existing panels and their own titles", () => {
  assert.match(dashboardSource, /view === "weekly"/);
  assert.match(dashboardSource, /本周总结/);
  assert.match(dashboardSource, /领导驾驶舱/);
  assert.match(dashboardSource, /<WeeklySummaryPanel open standalone/);
  assert.match(dashboardSource, /<ExecutiveDashboardPanel open standalone/);
});

test("home dashboard keeps both existing expansion entries", () => {
  assert.match(dashboardSource, /查看本周总结/);
  assert.match(dashboardSource, /查看领导驾驶舱/);
});
