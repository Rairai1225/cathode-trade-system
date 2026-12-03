import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  QUALITY_INSPECTION_RELEASE_BOUNDARY_NOTE,
  buildReleaseListWhere,
  buildReleaseReferenceData,
  buildReleaseSummary,
  calculateReleaseRisk,
  getQualityInspectionReleasePermission,
  validateDecisionPayload,
  validateDraftPayload,
  validateReportReadyForDecision,
} = require("./quality-inspection-release-api.js");
const { DEFAULT_ROLE_PERMISSIONS } = require("./access-control-data.js");

const baseDraft = {
  releaseNo: "QREL-TEST-001",
  releaseType: "IQC",
  qualityInspectionReportId: "report-iqc",
  qualityResponsibleDepartment: "品质管理部",
  releaseBasis: "IQC 报告和检验项目",
};

function reportFixture(overrides = {}) {
  return {
    id: "report-iqc",
    reportNo: "QI-IQC-001",
    inspectionType: "原料 IQC",
    inspectionStatus: "已复核",
    qualityConclusion: "合格",
    releaseStatus: "已放行",
    importBatchId: "import-1",
    exportBatchId: null,
    batchCodeId: "batch-code-1",
    importBatch: { id: "import-1", importBatchNo: "IMP-001" },
    exportBatch: null,
    batchCode: { id: "batch-code-1", batchCode: "BATCH-001", batchName: "批次一" },
    material: { id: "material-1", name: "演示前驱原料甲" },
    productItem: null,
    items: [
      { id: "item-1", result: "合格", status: "启用" },
      { id: "item-2", result: "合格", status: "启用" },
    ],
    ...overrides,
  };
}

function referenceDb(report) {
  return {
    qualityInspectionReport: { findFirst: async () => report },
    importBatch: { findFirst: async () => null },
    exportBatch: { findFirst: async () => null },
    batchCode: { findFirst: async () => null },
    user: { findFirst: async () => ({ id: "user-1" }) },
  };
}

function releaseFixture(overrides = {}) {
  return {
    id: "release-1",
    releaseNo: "QREL-IQC-001",
    releaseType: "IQC",
    releaseStatus: "草稿",
    releaseDecision: "未决定",
    status: "启用",
    qualityInspectionReportId: "report-iqc",
    importBatchId: "import-1",
    exportBatchId: null,
    salesOrderExportRouteId: null,
    batchCodeId: "batch-code-1",
    qualityInspectionReportNoSnapshot: "QI-IQC-001",
    importBatchNoSnapshot: "IMP-001",
    exportBatchNoSnapshot: null,
    salesOrderExportRouteNoSnapshot: null,
    batchCodeSnapshot: "BATCH-001",
    productNameSnapshot: "演示前驱原料甲",
    inspectionStatusSnapshot: "已复核",
    qualityConclusionSnapshot: "合格",
    reportReleaseStatusSnapshot: "已放行",
    qualityResponsibleDepartment: "品质管理部",
    releaseBasis: "IQC 报告",
    decisionReason: null,
    conditionalRequirements: null,
    deviationAcceptanceNote: null,
    validFrom: null,
    validUntil: null,
    releaseDocumentRef: null,
    riskLevel: "低",
    isCritical: false,
    deletedAt: null,
    createdAt: new Date("2026-07-01T00:00:00Z"),
    updatedAt: new Date("2026-07-01T00:00:00Z"),
    ...overrides,
  };
}

test("quality release permissions keep only Admin and Quality writable", () => {
  assert.equal(getQualityInspectionReleasePermission("view"), "page.quality-inspection-releases");
  assert.equal(getQualityInspectionReleasePermission("submitReview"), "action.qualityInspectionReleases.submitReview");
  const actionPrefix = "action.qualityInspectionReleases.";
  for (const role of Object.keys(DEFAULT_ROLE_PERMISSIONS)) {
    assert.ok(DEFAULT_ROLE_PERMISSIONS[role].includes("page.quality-inspection-releases"), `${role} 应可查看`);
    const actions = DEFAULT_ROLE_PERMISSIONS[role].filter((permission) => permission.startsWith(actionPrefix));
    assert.equal(actions.length, ["admin", "quality"].includes(role) ? 6 : 0, `${role} 动作权限不符合口径`);
  }
});

test("draft creation always starts enabled and undecided", () => {
  const data = validateDraftPayload(baseDraft, { mode: "create" });
  assert.equal(data.releaseStatus, "草稿");
  assert.equal(data.releaseDecision, "未决定");
  assert.equal(data.status, "启用");
  assert.equal(data.riskLevel, "低");
});

test("draft payload rejects protected workflow and snapshot fields", () => {
  assert.throws(() => validateDraftPayload({ ...baseDraft, releaseStatus: "已决定" }, { mode: "create" }), /只能由专用动作/);
  assert.throws(() => validateDraftPayload({ ...baseDraft, decidedById: "user-1" }, { mode: "create" }), /只能由专用动作/);
  assert.throws(() => validateDraftPayload({ ...baseDraft, qualityConclusionSnapshot: "合格" }, { mode: "create" }), /只能由专用动作/);
});

test("release number cannot be changed by ordinary PATCH", () => {
  assert.throws(
    () => validateDraftPayload({ releaseNo: "QREL-CHANGED" }, { mode: "update", existing: releaseFixture() }),
    /只能由专用动作/,
  );
});

test("release validity dates must be ordered", () => {
  assert.throws(
    () => validateDraftPayload({ ...baseDraft, validFrom: "2026-08-01", validUntil: "2026-07-01" }, { mode: "create" }),
    /结束时间不能早于开始时间/,
  );
});

test("formal decision requires reason and basis", () => {
  assert.throws(() => validateDecisionPayload({ releaseDecision: "已放行" }), /决定原因/);
  assert.throws(() => validateDecisionPayload({ releaseDecision: "已放行", decisionReason: "符合要求" }), /放行依据/);
});

test("conditional release requires explicit conditions", () => {
  assert.throws(
    () => validateDecisionPayload({ releaseDecision: "有条件放行", decisionReason: "偏差可接受", releaseBasis: "复核记录" }),
    /必须填写放行条件/,
  );
  assert.equal(
    validateDecisionPayload({
      releaseDecision: "有条件放行",
      decisionReason: "偏差可接受",
      releaseBasis: "复核记录",
      conditionalRequirements: "发运前补齐资料",
    }).releaseDecision,
    "有条件放行",
  );
});

test("decision endpoint fields cannot forge actor or timestamps", () => {
  assert.throws(
    () => validateDecisionPayload({ releaseDecision: "已放行", decisionReason: "符合", releaseBasis: "报告", decidedAt: new Date() }),
    /只能由专用动作/,
  );
});

test("IQC reference is derived from the report", async () => {
  const result = await buildReleaseReferenceData(baseDraft, null, referenceDb(reportFixture()));
  assert.equal(result.data.importBatchId, "import-1");
  assert.equal(result.data.exportBatchId, null);
  assert.equal(result.data.batchCodeSnapshot, "BATCH-001");
  assert.equal(result.data.productNameSnapshot, "演示前驱原料甲");
});

test("IQC cannot bind export targets", async () => {
  await assert.rejects(
    () => buildReleaseReferenceData({ ...baseDraft, exportBatchId: "export-1" }, null, referenceDb(reportFixture())),
    /不得关联出口批次/,
  );
});

test("release type must match the real report type", async () => {
  await assert.rejects(
    () => buildReleaseReferenceData({ ...baseDraft, releaseType: "OQC", exportBatchId: "export-1" }, null, referenceDb(reportFixture())),
    /与质检报告类型.*不一致/,
  );
});

test("OQC requires and derives export batch and route", async () => {
  const report = reportFixture({
    id: "report-oqc",
    reportNo: "QI-OQC-001",
    inspectionType: "出口前检验",
    importBatchId: null,
    importBatch: null,
    exportBatchId: "export-1",
    exportBatch: {
      id: "export-1",
      exportBatchNo: "EXP-001",
      salesOrderExportRouteId: "route-1",
      salesOrderExportRoute: { id: "route-1", routeNo: "ROUTE-001" },
    },
    productItem: { id: "product-1", name: "出口成品" },
    material: null,
  });
  const result = await buildReleaseReferenceData(
    { ...baseDraft, releaseType: "OQC", qualityInspectionReportId: "report-oqc", exportBatchId: "export-1" },
    null,
    referenceDb(report),
  );
  assert.equal(result.data.exportBatchNoSnapshot, "EXP-001");
  assert.equal(result.data.salesOrderExportRouteNoSnapshot, "ROUTE-001");
  assert.equal(result.data.productNameSnapshot, "出口成品");
});

test("OQC without an export batch is blocked", async () => {
  const report = reportFixture({ inspectionType: "出口前检验", importBatchId: null, importBatch: null, exportBatchId: null, exportBatch: null });
  await assert.rejects(
    () => buildReleaseReferenceData({ ...baseDraft, releaseType: "OQC" }, null, referenceDb(report)),
    /必须关联出口批次/,
  );
});

test("OQC route must match its export batch", async () => {
  const report = reportFixture({
    inspectionType: "出口前检验",
    importBatchId: null,
    importBatch: null,
    exportBatchId: "export-1",
    exportBatch: {
      id: "export-1",
      exportBatchNo: "EXP-001",
      salesOrderExportRouteId: "route-1",
      salesOrderExportRoute: { id: "route-1", routeNo: "ROUTE-001" },
    },
  });
  await assert.rejects(
    () => buildReleaseReferenceData({ ...baseDraft, releaseType: "OQC", salesOrderExportRouteId: "route-2" }, null, referenceDb(report)),
    /出口路径与出口批次来源路径不一致/,
  );
});

test("decision requires a completed report, conclusion and fully judged active items", () => {
  assert.throws(() => validateReportReadyForDecision(reportFixture({ inspectionStatus: "检验中" }), "已放行", null), /尚未完成或复核/);
  assert.throws(() => validateReportReadyForDecision(reportFixture({ qualityConclusion: "待判定" }), "已放行", null), /尚未形成质量结论/);
  assert.throws(() => validateReportReadyForDecision(reportFixture({ items: [] }), "已放行", null), /至少需要一条/);
  assert.throws(
    () => validateReportReadyForDecision(reportFixture({ items: [{ result: "待判定" }] }), "已放行", null),
    /未判定/,
  );
});

test("danger conclusion release needs deviation acceptance", () => {
  assert.throws(() => validateReportReadyForDecision(reportFixture({ qualityConclusion: "不合格" }), "已放行", null), /偏差接受说明/);
  assert.doesNotThrow(() => validateReportReadyForDecision(reportFixture({ qualityConclusion: "不合格" }), "有条件放行", "质量负责人确认偏差"));
  assert.doesNotThrow(() => validateReportReadyForDecision(reportFixture({ qualityConclusion: "不合格" }), "不放行", null));
});

test("risk calculation remains read-only and exposes pending/conditional/revoked/expired states", () => {
  assert.equal(calculateReleaseRisk(releaseFixture()).isDecisionPending, true);
  assert.equal(calculateReleaseRisk(releaseFixture({ releaseStatus: "已决定", releaseDecision: "有条件放行", conditionalRequirements: "复核包装" })).isConditionalRelease, true);
  assert.equal(calculateReleaseRisk(releaseFixture({ releaseStatus: "已撤销", releaseDecision: "已放行" })).isRevoked, true);
  assert.equal(calculateReleaseRisk(releaseFixture({ validUntil: new Date("2026-01-01T00:00:00Z") }), new Date("2026-07-01T00:00:00Z")).isExpired, true);
});

test("OQC without route returns a target warning instead of mutating data", () => {
  const risk = calculateReleaseRisk(releaseFixture({ releaseType: "OQC", importBatchId: null, exportBatchId: "export-1", salesOrderExportRouteId: null }));
  assert.ok(risk.targetMismatchFlags.includes("OQC 出口批次尚未关联出口路径"));
});

test("summary counts total records separately from active workflow counts", () => {
  const items = [
    releaseFixture(),
    releaseFixture({ id: "release-2", releaseType: "OQC", releaseStatus: "已决定", releaseDecision: "已放行", decidedAt: new Date("2026-07-02T00:00:00Z") }),
    releaseFixture({ id: "release-3", releaseStatus: "已撤销", releaseDecision: "有条件放行" }),
    releaseFixture({ id: "release-4", status: "停用", deletedAt: new Date(), releaseStatus: "草稿" }),
  ];
  const summary = buildReleaseSummary(items, new Date("2026-07-11T00:00:00Z"));
  assert.equal(summary.total, 4);
  assert.equal(summary.activeCount, 3);
  assert.equal(summary.draftCount, 1);
  assert.equal(summary.decidedCount, 1);
  assert.equal(summary.releasedCount, 1);
  assert.equal(summary.revokedCount, 1);
  assert.match(summary.boundaryNote, /不自动冻结库存/);
});

test("list query supports documented filters and defaults to active records", () => {
  const url = new URL(
    "http://localhost/api/v1/quality-inspection-releases?keyword=QREL&releaseType=IQC&releaseStatus=待复核&releaseDecision=未决定&qualityInspectionReportId=report-1&importBatchId=import-1&riskLevel=高&isCritical=true",
  );
  const where = buildReleaseListWhere(url);
  assert.ok(Array.isArray(where.AND));
  assert.ok(where.AND.some((item) => item.status === "启用" && item.deletedAt === null));
  assert.ok(where.AND.some((item) => item.releaseType === "IQC"));
  assert.ok(where.AND.some((item) => item.isCritical === true));
});

test("boundary note expressly keeps operational state outside release writes", () => {
  for (const phrase of ["不自动冻结库存", "不阻断入库或出口", "不修改质检报告", "不自动创建任务"]) {
    assert.ok(QUALITY_INSPECTION_RELEASE_BOUNDARY_NOTE.includes(phrase));
  }
});

test("historical inspection types retain their documented release scope", async () => {
  const incoming = reportFixture({ inspectionType: "来料检验" });
  const iqc = await buildReleaseReferenceData(baseDraft, null, referenceDb(incoming));
  assert.equal(iqc.report.inspectionType, "来料检验");
  const finished = reportFixture({ inspectionType: "成品检验", importBatchId: null, importBatch: null });
  const oqc = { ...baseDraft, releaseType: "OQC" };
  await assert.rejects(() => buildReleaseReferenceData(oqc, null, referenceDb(finished)), /不一致/);
  const linked = { ...finished, exportBatchId: "exp-1", exportBatch: { id: "exp-1", exportBatchNo: "QA-EXP" } };
  assert.equal((await buildReleaseReferenceData(oqc, null, referenceDb(linked))).report.exportBatchId, "exp-1");
  const legacy = releaseFixture({ releaseType: "成品放行", exportBatchId: "exp-1" });
  assert.equal(buildReleaseSummary([legacy]).oqcCount, 1);
  assert.equal(buildReleaseSummary([{ ...legacy, exportBatchId: null }]).oqcCount, 0);
});
