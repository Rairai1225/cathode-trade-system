import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION,
  QUALITY_INSPECTION_BOUNDARY_NOTE,
  buildQualityInspectionListWhere,
  buildQualityInspectionSummary,
  getQualityInspectionPermission,
  validateQualityInspectionItemPayload,
  validateQualityInspectionReportPayload,
} = require("./quality-inspection-api.js");
const { DEFAULT_ROLE_PERMISSIONS } = require("./access-control-data.js");

test("quality inspection permissions follow role boundaries", () => {
  assert.equal(DEFAULT_QUALITY_INSPECTION_PAGE_PERMISSION, "page.quality-inspections");
  assert.equal(getQualityInspectionPermission("create"), "action.qualityInspections.create");
  assert.equal(getQualityInspectionPermission("itemDisable"), "action.qualityInspections.itemDisable");

  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.quality-inspections"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.qualityInspections.itemDisable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.quality.includes("page.quality-inspections"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.quality.includes("action.qualityInspections.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.customs.includes("page.quality-inspections"));
  assert.equal(DEFAULT_ROLE_PERMISSIONS.customs.includes("action.qualityInspections.create"), false);
  assert.ok(DEFAULT_ROLE_PERMISSIONS.readonly.includes("page.quality-inspections"));
  assert.equal(DEFAULT_ROLE_PERMISSIONS.readonly.includes("action.qualityInspections.edit"), false);
});

test("validateQualityInspectionReportPayload requires report number and normalizes optional links", () => {
  assert.throws(
    () => validateQualityInspectionReportPayload({ inspectionType: "原料 IQC" }),
    /请填写质检报告编号/,
  );
  assert.throws(
    () => validateQualityInspectionReportPayload({ reportNo: "QI-001" }),
    /请选择检验类型/,
  );

  assert.deepEqual(
    validateQualityInspectionReportPayload({
      reportNo: " QI-001 ",
      inspectionType: "原料 IQC",
      inspectionObjectType: "进口料件",
      manualId: "",
      batchCodeId: "batch-1",
      sampleDate: "2026-07-01",
      inspectionDate: "",
      inspectionStatus: "",
      qualityConclusion: "",
      releaseStatus: "",
      reportFileNote: " 纸质报告留存 ",
      remark: "",
    }),
    {
      reportNo: "QI-001",
      inspectionType: "原料 IQC",
      inspectionObjectType: "进口料件",
      manualId: null,
      batchCodeId: "batch-1",
      sampleDate: new Date("2026-07-01"),
      inspectionDate: null,
      inspectionStatus: "待检",
      qualityConclusion: "待判定",
      releaseStatus: "未放行",
      reportFileNote: "纸质报告留存",
      remark: null,
    },
  );
});

test("validateQualityInspectionItemPayload requires item name and supports manual result rows", () => {
  assert.throws(
    () => validateQualityInspectionItemPayload({ measuredValue: "1.2" }),
    /请填写检验项目/,
  );

  assert.deepEqual(
    validateQualityInspectionItemPayload({
      itemName: " 水分 ",
      standardRequirement: "≤ 0.5%",
      measuredValue: "0.32%",
      unit: "%",
      result: "",
      method: "GB/T",
      sortOrder: "2",
      status: "",
      remark: "",
    }),
    {
      itemName: "水分",
      standardRequirement: "≤ 0.5%",
      measuredValue: "0.32%",
      unit: "%",
      result: "待判定",
      method: "GB/T",
      sortOrder: 2,
      status: "启用",
      remark: null,
    },
  );
});

test("buildQualityInspectionListWhere supports keyword and target filters", () => {
  const url = new URL(
    "http://localhost/api/v1/quality-inspections?keyword=NI&batchCodeId=batch-1&importBatchId=imp-1&qualityConclusion=合格&releaseStatus=已放行",
  );
  const where = buildQualityInspectionListWhere(url);

  assert.equal(where.deletedAt, null);
  assert.equal(where.batchCodeId, "batch-1");
  assert.equal(where.importBatchId, "imp-1");
  assert.equal(where.qualityConclusion, "合格");
  assert.equal(where.releaseStatus, "已放行");
  assert.ok(Array.isArray(where.OR));
});

test("buildQualityInspectionSummary selects latest effective report and flags unreleased quality", () => {
  const reports = [
    {
      id: "old",
      reportNo: "QI-OLD",
      inspectionDate: "2026-06-01T00:00:00.000Z",
      createdAt: "2026-06-01T00:00:00.000Z",
      inspectionStatus: "已完成",
      qualityConclusion: "合格",
      releaseStatus: "已放行",
      items: [],
    },
    {
      id: "new",
      reportNo: "QI-NEW",
      inspectionDate: "2026-07-01T00:00:00.000Z",
      createdAt: "2026-07-01T00:00:00.000Z",
      inspectionStatus: "检验中",
      qualityConclusion: "待判定",
      releaseStatus: "未放行",
      items: [{ id: "item-1", status: "启用" }],
    },
  ];

  const summary = buildQualityInspectionSummary(reports);
  assert.equal(summary.reportNo, "QI-NEW");
  assert.equal(summary.status, "warning");
  assert.equal(summary.isReleased, false);
  assert.ok(summary.tips.some((tip) => tip.message.includes("未放行")));
  assert.match(summary.boundaryNote, /不自动冻结库存/);
  assert.match(QUALITY_INSPECTION_BOUNDARY_NOTE, /不自动阻断出入库/);
});
