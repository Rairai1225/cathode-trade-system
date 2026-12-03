import assert from "node:assert/strict";
import test from "node:test";

import {
  findSectionLabelByRoute,
  getCollapsibleSectionLabels,
  getDefaultExpandedSectionLabels,
  menuItems,
  menuSections,
  normalizeExpandedSectionLabels,
  parseStoredExpandedSectionLabels,
  toggleExpandedSectionLabel,
} from "./navigation-data.mjs";
import { getBaseRouteKey, getRouteSearchParams, isKnownRoute, parseLabelPrintRecordDetailId, splitRouteAndQuery } from "./navigation.js";

test("navigation uses company-level menu groups", () => {
  assert.deepEqual(
    menuSections.map((section) => section.label),
    ["我的工作台", "总览与驾驶舱", "业务主线", "现场操作", "风险与协同", "资料与合规", "基础资料", "系统管理"],
  );

  for (const section of menuSections) {
    assert.ok(section.description, `${section.label} should include a business description`);
  }
});

test("hash query strings preserve route matching, menu selection, and permission route keys", () => {
  const insuranceRoute = "insurance-records?salesOrderExportRouteId=route-1&unexpected=ignored";
  assert.equal(getBaseRouteKey(insuranceRoute), "insurance-records");
  assert.equal(isKnownRoute(insuranceRoute), true);
  assert.equal(getRouteSearchParams(insuranceRoute).get("salesOrderExportRouteId"), "route-1");
  const qualityReleaseRoute = "quality-inspection-releases?qualityInspectionReportId=report-1&importBatchId=import-1&exportBatchId=export-1&salesOrderExportRouteId=route-1&unexpected=ignored";
  assert.equal(getBaseRouteKey(qualityReleaseRoute), "quality-inspection-releases");
  assert.equal(isKnownRoute(qualityReleaseRoute), true);
  assert.equal(getRouteSearchParams(qualityReleaseRoute).get("qualityInspectionReportId"), "report-1");
  assert.deepEqual(splitRouteAndQuery("shipping-nodes?shipmentRefNo=SHIP-1").path, "shipping-nodes");

  for (const item of menuItems) {
    assert.equal(getBaseRouteKey(`${item.key}?source=regression`), item.key, `${item.key} should ignore its query string`);
    assert.equal(isKnownRoute(`${item.key}?source=regression`), true, `${item.key} should remain discoverable with a query string`);
  }
  for (const route of ["quality-inspections", "p1-import-batches", "p1-export-batches", "shipping-nodes", "sales-order-export-routes", "quality-inspection-releases"]) {
    assert.equal(getBaseRouteKey(`${route}?source=insurance`), route);
    assert.equal(isKnownRoute(`${route}?source=insurance`), true);
  }
  assert.equal(parseLabelPrintRecordDetailId("p1-label-print-records/record-1?source=test"), "record-1");
});

test("navigation marks company groups as collapsible except personal workbench", () => {
  assert.deepEqual(getCollapsibleSectionLabels(), [
    "总览与驾驶舱",
    "业务主线",
    "现场操作",
    "风险与协同",
    "资料与合规",
    "基础资料",
    "系统管理",
  ]);
  assert.equal(menuSections.find((section) => section.label === "我的工作台").collapsible, false);
  assert.deepEqual(getDefaultExpandedSectionLabels(), getCollapsibleSectionLabels());
});

test("business mainline keeps core P1 pages visible", () => {
  const labels = menuItems.map((item) => item.label);

  for (const label of [
    "我的工作台",
    "保税流程导航",
    "手册管理",
    "销售订单出口路径",
    "项目物料清单",
    "采购量测算",
    "进口采购与在途",
    "质检报告",
    "质量放行",
    "进口批次",
    "入库 / 库存：库存流水",
    "外发委外工厂",
    "生产投入产出",
    "出口批次",
    "船务节点台账",
    "保险台账",
    "车间简化操作",
    "业务异常提醒",
    "卡点管理",
    "异常处置",
    "资料库 / 附件中心",
    "海关资料包",
    "手册监管视图",
    "手册全链路时间线",
    "供应商档案",
    "承运商档案",
    "仓库档案",
    "货位档案",
    "批次号档案",
    "用户管理",
    "登录日志",
    "操作日志",
    "业务日志",
  ]) {
    assert.equal(labels.includes(label), true, `${label} should be visible in the configured menu`);
  }
});

test("planning items are marked as admin-only planning entries", () => {
  const planningItems = menuItems.filter((item) => item.adminOnlyPlanning);
  assert.ok(planningItems.length >= 4);
  assert.ok(planningItems.every((item) => item.label.includes("后续规划")));
  assert.equal(planningItems.some((item) => item.key === "exception-disposal"), false);
  assert.equal(planningItems.some((item) => item.key === "nonconformance"), false);
});

test("current route section can be found in the redesigned menu", () => {
  assert.equal(findSectionLabelByRoute("dashboard"), "我的工作台");
  assert.equal(findSectionLabelByRoute("p1-flow-navigation"), "业务主线");
  assert.equal(findSectionLabelByRoute("manuals"), "业务主线");
  assert.equal(findSectionLabelByRoute("sales-order-export-routes"), "业务主线");
  assert.equal(findSectionLabelByRoute("shipping-nodes"), "业务主线");
  assert.equal(findSectionLabelByRoute("insurance-records"), "业务主线");
  assert.equal(findSectionLabelByRoute("project-materials"), "业务主线");
  assert.equal(findSectionLabelByRoute("procurement-calculations"), "业务主线");
  assert.equal(findSectionLabelByRoute("import-procurements"), "业务主线");
  assert.equal(findSectionLabelByRoute("quality-inspections"), "业务主线");
  assert.equal(findSectionLabelByRoute("quality-inspection-releases"), "业务主线");
  assert.equal(findSectionLabelByRoute("p1-workshop-simple"), "现场操作");
  assert.equal(findSectionLabelByRoute("p1-label-print-records"), "现场操作");
  assert.equal(findSectionLabelByRoute("p1-alerts"), "风险与协同");
  assert.equal(findSectionLabelByRoute("exception-cases"), "风险与协同");
  assert.equal(findSectionLabelByRoute("customs-package"), "资料与合规");
  assert.equal(findSectionLabelByRoute("materials"), "基础资料");
  assert.equal(findSectionLabelByRoute("suppliers"), "基础资料");
  assert.equal(findSectionLabelByRoute("storage-locations"), "基础资料");
  assert.equal(findSectionLabelByRoute("batch-codes"), "基础资料");
  assert.equal(findSectionLabelByRoute("system-users"), "系统管理");

  assert.deepEqual(normalizeExpandedSectionLabels(["基础资料"], "p1-workshop-simple"), [
    "基础资料",
    "现场操作",
  ]);
});

test("site operation includes read-only label print records next to label printing", () => {
  const siteOperation = menuSections.find((section) => section.label === "现场操作");
  const keys = siteOperation.items.map((item) => item.key);
  const labelPrintingIndex = keys.indexOf("p1-label-printing");
  const labelPrintRecordsIndex = keys.indexOf("p1-label-print-records");

  assert.ok(labelPrintingIndex >= 0);
  assert.ok(labelPrintRecordsIndex > labelPrintingIndex);
  assert.deepEqual(siteOperation.items.find((item) => item.key === "p1-label-print-records"), {
    key: "p1-label-print-records",
    label: "标签打印记录",
    api: "/label-print-records",
    permission: "page.p1-label-print-records",
  });
});

test("label print record detail route reuses the list route permission", () => {
  const detailRoute = "p1-label-print-records/LPR-20260707-000001";

  assert.equal(getBaseRouteKey(detailRoute), "p1-label-print-records");
  assert.equal(parseLabelPrintRecordDetailId(detailRoute), "LPR-20260707-000001");
  assert.equal(isKnownRoute(detailRoute), true);
  assert.equal(isKnownRoute("p1-label-print-records"), true);
  assert.equal(isKnownRoute("unknown-route/LPR-20260707-000001"), false);
});

test("stored collapse state falls back safely and filters unknown sections", () => {
  assert.deepEqual(parseStoredExpandedSectionLabels("", "dashboard"), getDefaultExpandedSectionLabels());
  assert.deepEqual(parseStoredExpandedSectionLabels("not json", "materials"), getDefaultExpandedSectionLabels());
  assert.deepEqual(parseStoredExpandedSectionLabels(JSON.stringify(["未知分组", "风险与协同"]), "manuals"), [
    "风险与协同",
    "业务主线",
  ]);
});

test("toggle collapse keeps the current route section expanded", () => {
  assert.deepEqual(toggleExpandedSectionLabel(["业务主线", "现场操作"], "业务主线", "p1-workshop-simple"), [
    "现场操作",
  ]);
  assert.deepEqual(toggleExpandedSectionLabel(["现场操作"], "现场操作", "p1-workshop-simple"), ["现场操作"]);
  assert.deepEqual(toggleExpandedSectionLabel(["现场操作"], "风险与协同", "p1-workshop-simple"), [
    "现场操作",
    "风险与协同",
  ]);
});

test("system management routes are grouped together", () => {
  const section = menuSections.find((item) => item.label === "系统管理");
  assert.deepEqual(
    section.items.map((item) => item.key),
    ["system-users", "system-roles", "system-permissions", "audit-login-logs", "audit-operation-logs", "audit-business-logs", "about"],
  );
});

test("task 62-67 pages keep the RC2 smoke order", () => {
  const businessMainline = menuSections.find((item) => item.label === "业务主线");
  const riskCollaboration = menuSections.find((item) => item.label === "风险与协同");
  const masterData = menuSections.find((item) => item.label === "基础资料");

  assert.deepEqual(
    businessMainline.items
      .map((item) => item.key)
      .filter((key) =>
        [
          "sales-orders",
          "sales-order-export-routes",
          "project-materials",
          "procurement-calculations",
          "import-procurements",
          "p1-import-batches",
          "p1-production-records",
          "quality-inspections",
          "quality-inspection-releases",
          "p1-export-batches",
          "shipping-nodes",
          "insurance-records",
        ].includes(key),
      ),
    [
      "sales-orders",
      "sales-order-export-routes",
      "project-materials",
      "procurement-calculations",
      "import-procurements",
      "p1-import-batches",
      "p1-production-records",
      "quality-inspections",
      "quality-inspection-releases",
      "p1-export-batches",
      "shipping-nodes",
      "insurance-records",
    ],
  );

  assert.deepEqual(
    riskCollaboration.items.map((item) => item.key),
    ["p1-alerts", "bottlenecks", "exception-cases", "tasks", "risks"],
  );

  assert.deepEqual(masterData.items.slice(0, 5).map((item) => item.key), [
    "suppliers",
    "carriers",
    "warehouses",
    "storage-locations",
    "batch-codes",
  ]);
});

test("insurance ledger has one menu entry after shipping nodes", () => {
  const businessMainline = menuSections.find((item) => item.label === "业务主线");
  const keys = businessMainline.items.map((item) => item.key);
  const insuranceItems = menuItems.filter((item) => item.key === "insurance-records");

  assert.equal(insuranceItems.length, 1);
  assert.deepEqual(insuranceItems[0], {
    key: "insurance-records",
    label: "保险台账",
    api: "/insurance-records",
    permission: "page.insurance-records",
  });
  assert.equal(keys.indexOf("insurance-records"), keys.indexOf("shipping-nodes") + 1);
  assert.ok(keys.indexOf("insurance-records") < keys.indexOf("closeout-preparation"));
  assert.equal(isKnownRoute("insurance-records"), true);
});

test("quality inspection release has one menu entry immediately after quality inspection", () => {
  const businessMainline = menuSections.find((item) => item.label === "业务主线");
  const keys = businessMainline.items.map((item) => item.key);
  const releaseItems = menuItems.filter((item) => item.key === "quality-inspection-releases");

  assert.equal(releaseItems.length, 1);
  assert.deepEqual(releaseItems[0], {
    key: "quality-inspection-releases",
    label: "质量放行",
    api: "/quality-inspection-releases",
    permission: "page.quality-inspection-releases",
  });
  assert.equal(keys.indexOf("quality-inspection-releases"), keys.indexOf("quality-inspections") + 1);
  assert.equal(keys.indexOf("p1-export-batches"), keys.indexOf("quality-inspection-releases") + 1);
  assert.equal(isKnownRoute("quality-inspection-releases"), true);
});
