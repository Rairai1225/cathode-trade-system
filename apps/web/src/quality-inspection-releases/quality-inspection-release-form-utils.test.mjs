import assert from "node:assert/strict";
import test from "node:test";

import {
  applyReleaseReportContext,
  createAdvancedReleaseFilters,
  createDecisionForm,
  createQualityInspectionReleaseForm,
  createQualityInspectionReleaseFormFromItem,
  createReleaseFilters,
  filterReportsByReleaseType,
  getReleaseActionVisibility,
  getReleaseRiskMessages,
  getValidityLabel,
  mapReleaseDecisionToPayload,
  mapReleaseDraftToPayload,
  mapReleaseListFilters,
  mapReleaseSummaryFilters,
  normalizeReleaseSummary,
  resetReleaseTypeContext,
  validateReleaseDecision,
  validateReleaseDraft,
} from "./quality-inspection-release-form-utils.mjs";
import { QUALITY_INSPECTION_RELEASE_ACTIONS } from "./quality-inspection-release-options.mjs";

function validDraft(overrides = {}) {
  return {
    ...createQualityInspectionReleaseForm(),
    releaseNo: "QREL-TEST-001",
    qualityInspectionReportId: "report-1",
    qualityResponsibleDepartment: "品质管理部",
    ...overrides,
  };
}

test("summary and filters follow the 74A API contract", () => {
  const summary = normalizeReleaseSummary({ total: 2, releasedCount: 1 });
  assert.equal(summary.total, 2);
  assert.equal(summary.releasedCount, 1);
  assert.equal(summary.expiredCount, 0);
  assert.deepEqual(summary.recentDecisions, []);

  const filters = { ...createReleaseFilters(), keyword: " QREL ", riskLevel: "高", decidedById: "user-1" };
  assert.deepEqual(mapReleaseListFilters(filters), { keyword: "QREL", riskLevel: "高", decidedById: "user-1" });
  assert.deepEqual(mapReleaseSummaryFilters(filters), { riskLevel: "高" });
});

test("advanced filter edits and resets stay in the draft until applied", () => {
  const conditions = {
    batchCodeId: "batch-1",
    decidedById: "user-1",
    responsibleUserId: "user-2",
    isCritical: "false",
    decidedAtFrom: "2026-12-01T00:00",
    decidedAtTo: "2026-12-03T18:00",
  };
  const filters = { ...createReleaseFilters(), ...conditions, releaseType: "IQC", importBatchId: "import-1" };
  const draft = createAdvancedReleaseFilters(filters);
  assert.deepEqual(draft, conditions);
  draft.isCritical = "true";
  assert.equal(filters.isCritical, "false");
  const reset = { ...filters, ...createAdvancedReleaseFilters() };
  assert.deepEqual(mapReleaseListFilters(reset), { releaseType: "IQC", importBatchId: "import-1" });
  assert.deepEqual(mapReleaseSummaryFilters({ ...filters, ...draft }), {
    releaseType: "IQC", importBatchId: "import-1", batchCodeId: "batch-1",
  });
});

test("draft validation keeps IQC and OQC targets mutually exclusive", () => {
  assert.deepEqual(validateReleaseDraft(validDraft()), []);
  assert.match(validateReleaseDraft(validDraft({ releaseBasis: "" }), { forSubmit: true }).join(" "), /放行依据/);
  assert.match(validateReleaseDraft(validDraft({ exportBatchId: "exp-1" })).join(" "), /IQC.*出口批次/);
  assert.match(validateReleaseDraft(validDraft({ releaseType: "OQC" })).join(" "), /OQC.*出口批次/);
  assert.match(validateReleaseDraft(validDraft({ releaseType: "OQC", exportBatchId: "exp-1", importBatchId: "imp-1" })).join(" "), /OQC.*进口批次/);
  assert.match(validateReleaseDraft(validDraft({ validFrom: "2026-07-12T10:00", validUntil: "2026-07-11T10:00" })).join(" "), /有效期结束/);
});

test("draft payload excludes every server-owned field and keeps release number immutable", () => {
  const source = {
    ...validDraft(),
    releaseStatus: "已决定",
    releaseDecision: "已放行",
    status: "停用",
    decidedById: "forged",
    decidedAt: "2026-07-12T00:00:00.000Z",
    revokedById: "forged",
    submittedById: "forged",
    qualityInspectionReportNoSnapshot: "QI-FORGED",
    validFrom: "2026-07-12T08:00",
  };
  const createPayload = mapReleaseDraftToPayload(source);
  const editPayload = mapReleaseDraftToPayload(source, { editing: true });
  assert.equal(createPayload.releaseNo, "QREL-TEST-001");
  assert.equal(Object.hasOwn(createPayload, "releaseStatus"), false);
  assert.equal(Object.hasOwn(createPayload, "decidedById"), false);
  assert.equal(Object.hasOwn(createPayload, "qualityInspectionReportNoSnapshot"), false);
  assert.equal(Object.hasOwn(editPayload, "releaseNo"), false);
  assert.match(createPayload.validFrom, /^2026-07-12T/);
});

test("decision validation covers conditional, rejected, deviation, and dates", () => {
  const form = createDecisionForm();
  assert.match(validateReleaseDecision(form).join(" "), /决定原因/);
  assert.match(validateReleaseDecision({ ...form, releaseDecision: "有条件放行", decisionReason: "复核", releaseBasis: "报告" }).join(" "), /放行条件/);
  assert.match(validateReleaseDecision({ ...form, releaseDecision: "不放行", decisionReason: "", releaseBasis: "报告" }).join(" "), /不放行原因/);
  assert.match(validateReleaseDecision({ ...form, decisionReason: "复核", releaseBasis: "报告" }, { qualityConclusion: "冻结" }).join(" "), /偏差接受说明/);
  assert.match(validateReleaseDecision({ ...form, decisionReason: "复核", releaseBasis: "报告", validFrom: "2026-07-12T10:00", validUntil: "2026-07-11T10:00" }).join(" "), /有效期结束/);

  const payload = mapReleaseDecisionToPayload({ ...form, decisionReason: " 复核 ", releaseBasis: " 报告 ", conditionalRequirements: "" });
  assert.deepEqual(Object.keys(payload).sort(), ["conditionalRequirements", "decisionReason", "deviationAcceptanceNote", "releaseBasis", "releaseDecision", "validFrom", "validUntil"].sort());
  assert.equal(payload.decisionReason, "复核");
  assert.equal(payload.conditionalRequirements, null);
});

test("report linkage filters types, refreshes relation ids, and preserves manual fields", () => {
  const reports = [
    { id: "iqc", inspectionType: "原料 IQC", status: "启用" },
    { id: "oqc", inspectionType: "出口前检验", status: "启用" },
    { id: "off", inspectionType: "原料 IQC", status: "停用" },
  ];
  assert.deepEqual(filterReportsByReleaseType(reports, "IQC").map((item) => item.id), ["iqc"]);
  assert.deepEqual(filterReportsByReleaseType(reports, "OQC").map((item) => item.id), ["oqc"]);

  const linked = applyReleaseReportContext(validDraft({ remark: "人工备注", riskNote: "人工风险" }), {
    id: "report-2",
    inspectionType: "出口前检验",
    exportBatchId: "exp-1",
    batchCodeId: "batch-1",
  });
  assert.equal(linked.releaseType, "OQC");
  assert.equal(linked.exportBatchId, "exp-1");
  assert.equal(linked.importBatchId, "");
  assert.equal(linked.remark, "人工备注");
  assert.equal(linked.riskNote, "人工风险");

  const reset = resetReleaseTypeContext(linked, "IQC");
  assert.equal(reset.qualityInspectionReportId, "");
  assert.equal(reset.exportBatchId, "");
  assert.equal(reset.remark, "人工备注");
});

test("editing maps dates and keeps the release number available only as read-only display", () => {
  const form = createQualityInspectionReleaseFormFromItem({ releaseNo: "QREL-1", validUntil: "2026-07-12T08:00:00.000Z", isCritical: true });
  assert.equal(form.releaseNo, "QREL-1");
  assert.match(form.validUntil, /^2026-07-12T/);
  assert.equal(form.isCritical, true);
});

test("state actions expose only permitted transitions", () => {
  const full = Object.fromEntries(Object.values(QUALITY_INSPECTION_RELEASE_ACTIONS).map((code) => [code, true]));
  assert.deepEqual(getReleaseActionVisibility({ releaseStatus: "草稿", status: "启用" }, full), { edit: true, submitReview: true, decide: false, revoke: false, disable: true });
  assert.deepEqual(getReleaseActionVisibility({ releaseStatus: "待复核", status: "启用" }, full), { edit: false, submitReview: false, decide: true, revoke: false, disable: true });
  assert.deepEqual(getReleaseActionVisibility({ releaseStatus: "已决定", status: "启用" }, full), { edit: false, submitReview: false, decide: false, revoke: true, disable: false });
  assert.deepEqual(getReleaseActionVisibility({ releaseStatus: "已撤销", status: "启用" }, full), { edit: false, submitReview: false, decide: false, revoke: false, disable: true });
  assert.deepEqual(getReleaseActionVisibility({ releaseStatus: "草稿", status: "启用" }, {}), { edit: false, submitReview: false, decide: false, revoke: false, disable: false });
});

test("risk and validity labels remain read-only and explicit", () => {
  assert.equal(getValidityLabel({}), "—");
  assert.equal(getValidityLabel({ validUntil: "2020-01-01T00:00:00.000Z" }, new Date("2026-01-01")), "有效期已过");
  const messages = getReleaseRiskMessages({ isRevoked: true, riskFlags: ["需人工复核"], missingBasisFlags: ["缺少资料"] });
  assert.ok(messages.some((item) => item.includes("已撤销")));
  assert.ok(messages.includes("需人工复核"));
});

test("legacy incoming and export-linked inspection reports are selectable", () => {
  const reports = [
    { id: "in", inspectionType: "来料检验", status: "启用" },
    { id: "out", inspectionType: "成品检验", exportBatchId: "exp", status: "启用" },
    { id: "internal", inspectionType: "成品检验", status: "启用" },
    { id: "inactive", inspectionType: "来料检验", status: "停用" },
  ];
  assert.deepEqual(filterReportsByReleaseType(reports, "IQC").map(r => r.id), ["in"]);
  assert.deepEqual(filterReportsByReleaseType(reports, "OQC").map(r => r.id), ["out"]);
  const selected = applyReleaseReportContext(validDraft(), reports[1]);
  assert.equal(selected.releaseType, "OQC");
  assert.equal(selected.exportBatchId, "exp");
});
