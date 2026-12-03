import assert from "node:assert/strict";
import test from "node:test";

import {
  CUSTOMS_PACKAGE_BOUNDARY_NOTE,
  CUSTOMS_PACKAGE_EMPTY_TEXT,
  calculateCompleteness,
  getCustomsPackageSections,
  getCustomsPackageStatusClass,
  getCustomsPackageStatusLabel,
  getCustomsPackageLinkConfig,
  getRelatedObjectTypeLabel,
} from "./customs-package-utils.mjs";

test("customs package sections cover customs review materials", () => {
  const sectionTitles = getCustomsPackageSections().map((section) => section.title);

  assert.ok(sectionTitles.length >= 8);
  assert.ok(sectionTitles.includes("手册基础资料"));
  assert.ok(sectionTitles.includes("单耗依据资料"));
  assert.ok(sectionTitles.includes("外发加工资料"));
  assert.ok(sectionTitles.includes("生产投入产出资料"));
  assert.ok(sectionTitles.includes("出货资料（境内交付或直接出口）"));
});

test("customs package explains internal completeness and boundary", () => {
  const completeness = calculateCompleteness([
    { status: "ready" },
    { status: "warning" },
    { status: "missing" },
    { status: "ready" },
  ]);

  assert.equal(completeness.percent, 75);
  assert.match(completeness.note, /内部资料完整度估算/);
  assert.match(CUSTOMS_PACKAGE_BOUNDARY_NOTE, /不代表海关正式认定/);
  assert.match(CUSTOMS_PACKAGE_BOUNDARY_NOTE, /不自动生成海关资料/);
  assert.match(CUSTOMS_PACKAGE_BOUNDARY_NOTE, /不自动提交海关/);
  assert.match(CUSTOMS_PACKAGE_EMPTY_TEXT, /请选择一本进料加工手册后查看资料包汇总/);
});

test("customs package maps related object types and links", () => {
  assert.equal(getRelatedObjectTypeLabel("Manual"), "进料加工手册");
  assert.equal(getRelatedObjectTypeLabel("ProcessingManual"), "进料加工手册");
  assert.equal(getRelatedObjectTypeLabel("Consumption"), "单耗");
  assert.equal(getRelatedObjectTypeLabel("OutsourcingOrder"), "外发加工");
  assert.equal(getRelatedObjectTypeLabel("ProductionRecord"), "生产投入产出");
  assert.equal(getRelatedObjectTypeLabel("ExportBatch"), "出货批次");

  assert.deepEqual(getCustomsPackageLinkConfig("attachments"), {
    label: "资料库 / 附件中心",
    route: "attachments",
  });
  assert.deepEqual(getCustomsPackageLinkConfig("alerts"), {
    label: "业务异常提醒",
    route: "p1-alerts",
  });
});

test("customs package status labels and classes are stable", () => {
  assert.equal(getCustomsPackageStatusLabel("ready"), "资料较完整");
  assert.equal(getCustomsPackageStatusLabel("warning"), "需复核");
  assert.equal(getCustomsPackageStatusLabel("missing"), "待补资料");
  assert.equal(getCustomsPackageStatusClass("ready"), "status-badge success");
  assert.equal(getCustomsPackageStatusClass("warning"), "status-badge warning");
  assert.equal(getCustomsPackageStatusClass("missing"), "status-badge danger");
});

test("non-applicable sections are labeled and excluded from the completeness denominator", () => {
  assert.equal(getCustomsPackageStatusLabel("notApplicable"), "本区无适用记录");
  assert.equal(calculateCompleteness([{ status: "ready" }, { status: "missing" }, { status: "notApplicable" }]).percent, 50);
});
