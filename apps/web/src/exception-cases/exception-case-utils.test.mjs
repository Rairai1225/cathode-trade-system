import assert from "node:assert/strict";
import test from "node:test";

import {
  EXCEPTION_CASE_BOUNDARY_TEXT,
  buildExceptionActionPayload,
  buildExceptionCasePayload,
  createEmptyExceptionActionForm,
  createEmptyExceptionCaseForm,
  formatExceptionCaseSummary,
  getExceptionSeverityClass,
  getExceptionStatusClass,
  mapExceptionCaseToForm,
  validateExceptionActionForm,
  validateExceptionCaseForm,
} from "./exception-case-utils.mjs";

test("empty exception case form uses internal handling defaults", () => {
  const form = createEmptyExceptionCaseForm();
  assert.equal(form.exceptionType, "质量异常");
  assert.equal(form.exceptionSource, "人工登记");
  assert.equal(form.caseStatus, "草稿");
  assert.equal(form.nonconformingDisposition, "人工复核");
  assert.equal(form.qualityImpactLevel, "中");
});

test("validateExceptionCaseForm requires key fields only", () => {
  const errors = validateExceptionCaseForm({
    ...createEmptyExceptionCaseForm(),
    caseNo: "",
    caseTitle: "",
    responsibleDepartment: "",
  });
  assert.ok(errors.includes("请填写异常处置单号"));
  assert.ok(errors.includes("请填写异常标题"));
  assert.ok(errors.includes("请填写责任部门"));
});

test("buildExceptionCasePayload trims text and keeps related ids nullable", () => {
  const payload = buildExceptionCasePayload({
    ...createEmptyExceptionCaseForm(),
    caseNo: " EX-001 ",
    caseTitle: " 质检未放行 ",
    manualId: "",
    qualityInspectionId: "qi-1",
    description: " 需要复核 ",
  });
  assert.equal(payload.caseNo, "EX-001");
  assert.equal(payload.caseTitle, "质检未放行");
  assert.equal(payload.manualId, null);
  assert.equal(payload.qualityInspectionId, "qi-1");
  assert.equal(payload.description, "需要复核");
});

test("mapExceptionCaseToForm preserves dates and impact fields for editing", () => {
  const form = mapExceptionCaseToForm({
    caseNo: "EX-002",
    caseTitle: "出口前质检未放行",
    discoveredAt: "2026-07-01T08:00:00.000Z",
    requiredResolutionDate: "2026-07-03T08:00:00.000Z",
    qualityImpactLevel: "高",
    inventoryImpactLevel: "低",
  });
  assert.equal(form.discoveredAt, "2026-07-01");
  assert.equal(form.requiredResolutionDate, "2026-07-03");
  assert.equal(form.qualityImpactLevel, "高");
  assert.equal(form.inventoryImpactLevel, "低");
});

test("exception action form and payload are explicit", () => {
  const empty = createEmptyExceptionActionForm();
  assert.equal(empty.actionType, "登记");
  assert.equal(empty.resultStatus, "已完成");

  const errors = validateExceptionActionForm({ ...empty, actionContent: "" });
  assert.ok(errors.includes("请填写处理内容"));

  const payload = buildExceptionActionPayload({
    ...empty,
    operatorId: "",
    actionContent: " 已安排复检 ",
    attachmentNote: " 纸质记录 ",
  });
  assert.equal(payload.operatorId, null);
  assert.equal(payload.actionContent, "已安排复检");
  assert.equal(payload.attachmentNote, "纸质记录");
});

test("exception status and severity styles distinguish danger without inventory semantics", () => {
  assert.match(getExceptionSeverityClass("高"), /danger/);
  assert.match(getExceptionSeverityClass("中"), /warning/);
  assert.match(getExceptionStatusClass("已关闭"), /success/);
  assert.match(getExceptionStatusClass("异常关闭"), /danger/);
});

test("formatExceptionCaseSummary handles empty and risky summaries", () => {
  assert.equal(formatExceptionCaseSummary(null).label, "未关联异常处置单");
  const summary = formatExceptionCaseSummary({
    total: 3,
    openCount: 2,
    highSeverityCount: 1,
    overdueCount: 1,
    status: "danger",
  });
  assert.equal(summary.label, "3 单 / 2 未关闭 / 1 高风险 / 1 逾期");
  assert.equal(summary.status, "danger");
});

test("exception boundary text excludes automatic blocking and formal QMS side effects", () => {
  assert.match(EXCEPTION_CASE_BOUNDARY_TEXT, /不自动冻结库存/);
  assert.match(EXCEPTION_CASE_BOUNDARY_TEXT, /不自动阻断出入库/);
  assert.match(EXCEPTION_CASE_BOUNDARY_TEXT, /不做正式 8D/);
  assert.match(EXCEPTION_CASE_BOUNDARY_TEXT, /不自动生成 COA/);
});
