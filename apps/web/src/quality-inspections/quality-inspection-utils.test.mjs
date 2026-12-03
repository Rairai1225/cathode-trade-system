import assert from "node:assert/strict";
import test from "node:test";

import {
  QUALITY_INSPECTION_BOUNDARY_TEXT,
  buildQualityInspectionPayload,
  createEmptyQualityInspectionForm,
  formatQualitySummary,
  getQualityConclusionClass,
  getQualityReleaseWarning,
  mapQualityInspectionToForm,
  validateQualityInspectionForm,
} from "./quality-inspection-utils.mjs";

test("empty quality inspection form uses safe defaults", () => {
  const form = createEmptyQualityInspectionForm();
  assert.equal(form.inspectionType, "原料 IQC");
  assert.equal(form.inspectionStatus, "待检");
  assert.equal(form.qualityConclusion, "待判定");
  assert.equal(form.releaseStatus, "未放行");
});

test("validateQualityInspectionForm requires report number and object type", () => {
  const errors = validateQualityInspectionForm({
    ...createEmptyQualityInspectionForm(),
    reportNo: "",
    inspectionType: "",
    inspectionObjectType: "",
  });
  assert.ok(errors.includes("请填写质检报告编号"));
  assert.ok(errors.includes("请选择检验类型"));
  assert.ok(errors.includes("请选择检验对象类型"));
});

test("buildQualityInspectionPayload trims text and keeps optional links nullable", () => {
  const payload = buildQualityInspectionPayload({
    ...createEmptyQualityInspectionForm(),
    reportNo: " QI-001 ",
    manualId: "",
    batchCodeId: "batch-1",
    sampleDate: "2026-07-01",
    reportFileNote: " 纸质报告 ",
  });
  assert.equal(payload.reportNo, "QI-001");
  assert.equal(payload.manualId, null);
  assert.equal(payload.batchCodeId, "batch-1");
  assert.equal(payload.reportFileNote, "纸质报告");
});

test("mapQualityInspectionToForm preserves summary fields for editing", () => {
  const form = mapQualityInspectionToForm({
    reportNo: "QI-002",
    inspectionType: "出口前检验",
    inspectionObjectType: "出口成品",
    inspectionDate: "2026-07-02T08:00:00.000Z",
    qualityConclusion: "合格",
    releaseStatus: "已放行",
  });
  assert.equal(form.reportNo, "QI-002");
  assert.equal(form.inspectionDate, "2026-07-02");
  assert.equal(form.releaseStatus, "已放行");
});

test("quality conclusion classes and release warnings are explicit", () => {
  assert.match(getQualityConclusionClass("合格"), /success/);
  assert.match(getQualityConclusionClass("冻结"), /danger/);
  assert.match(getQualityReleaseWarning({ releaseStatus: "未放行", reportNo: "QI-003" }), /质检未放行/);
  assert.equal(getQualityReleaseWarning({ releaseStatus: "已放行" }), "");
});

test("formatQualitySummary handles empty and unreleased summaries", () => {
  assert.equal(formatQualitySummary(null).label, "未关联质检报告");
  const summary = formatQualitySummary({
    reportNo: "QI-004",
    qualityConclusion: "待判定",
    releaseStatus: "未放行",
  });
  assert.equal(summary.label, "QI-004 / 待判定 / 未放行");
  assert.equal(summary.status, "warning");
});

test("quality inspection boundary text excludes automatic QMS side effects", () => {
  assert.match(QUALITY_INSPECTION_BOUNDARY_TEXT, /不自动冻结库存/);
  assert.match(QUALITY_INSPECTION_BOUNDARY_TEXT, /不自动阻断出入库/);
  assert.match(QUALITY_INSPECTION_BOUNDARY_TEXT, /不自动生成 COA/);
});
