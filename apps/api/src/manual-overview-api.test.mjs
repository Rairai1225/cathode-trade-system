import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  MANUAL_OVERVIEW_BOUNDARY_NOTE,
  MANUAL_OVERVIEW_SECTION_KEYS,
  buildManualOverviewFromData,
  normalizeManualOverviewQuery,
  validateManualOverviewManual,
} = require("./manual-overview-api.js");

test("manual overview query requires manualId and parses optional limits", () => {
  assert.throws(
    () => normalizeManualOverviewQuery(new URL("http://local/api/v1/p1/manual-overview")),
    /请选择一本进料加工手册/,
  );

  const query = normalizeManualOverviewQuery(
    new URL(
      "http://local/api/v1/p1/manual-overview?manualId=m1&projectId=p1&includeInactive=true&movementLimit=5&alertLimit=6&bottleneckLimit=7",
    ),
  );

  assert.deepEqual(query, {
    manualId: "m1",
    projectId: "p1",
    includeInactive: true,
    movementLimit: 5,
    alertLimit: 6,
    bottleneckLimit: 7,
  });
});

test("manual overview validates missing manual and project mismatch", () => {
  assert.throws(() => validateManualOverviewManual(null, { projectId: "" }), {
    code: "NOT_FOUND",
    statusCode: 404,
  });

  assert.throws(
    () => validateManualOverviewManual({ id: "m1", projectId: "p1" }, { projectId: "p2" }),
    /所选手册不属于当前项目/,
  );
});

test("manual overview exposes the fixed supervision sections", () => {
  assert.deepEqual(MANUAL_OVERVIEW_SECTION_KEYS, [
    "manualBase",
    "documentAttachment",
    "customsPackage",
    "consumption",
    "balanceInventory",
    "import",
    "outsourcing",
    "production",
    "export",
    "alertsBottlenecks",
    "tasksRisks",
  ]);
});

test("manual overview payload summarizes manual, sections, links and boundary note", () => {
  const payload = buildManualOverviewFromData({
    manual: {
      id: "m1",
      manualNo: "MANUAL-001",
      unifiedNo: "U-001",
      projectId: "p1",
      project: { id: "p1", projectName: "示例项目", projectCode: "P-001" },
      status: "执行中",
      dataStatus: "正常",
      validTo: "2026-06-30T00:00:00.000Z",
      verificationDeadline: "2026-07-15T00:00:00.000Z",
      outsourcedFilingStatus: "已备案",
      consumptionDeclarationStatus: "已申报",
      involvesDomesticMaterials: false,
      involvesOutsourcedProcessing: true,
      changeCount: 1,
    },
    manualDocuments: [
      { id: "d1", documentName: "备案资料", isRequired: true, preparationStatus: "已完成", responsibleUserId: "u1", deadline: "2026-06-20T00:00:00.000Z" },
      { id: "d2", documentName: "补正资料", isRequired: true, preparationStatus: "待补正", responsibleUserId: "", deadline: "2026-06-10T00:00:00.000Z" },
    ],
    customsPackage: {
      summary: {
        totalAttachmentCount: 3,
        officialAttachmentCount: 2,
        submittedToCustomsCount: 1,
        missingItemCount: 1,
        highRiskTipCount: 1,
        completenessPercent: 75,
      },
      sections: [
        { key: "manualBase", title: "手册基础资料", status: "ready" },
        { key: "consumption", title: "单耗依据资料", status: "missing" },
      ],
    },
    consumptions: [
      { id: "c1", declarationVersion: "V1.0", processConfirmationStatus: "已确认", customsConfirmationStatus: "待确认", submittedToCustoms: true, customsSubmittedAt: null, lossReason: "" },
    ],
    balanceItems: [
      { id: "b1", balanceStatus: "异常", currentStockQuantity: -1, remainingQuantity: -1, material: { name: "镍钴锰" } },
      { id: "b2", balanceStatus: "正常", currentStockQuantity: 10, remainingQuantity: 8, productItem: { name: "成品" } },
    ],
    inventoryMovements: [
      { id: "mv1", movementNo: "MV-001", movementType: "进口入库", direction: "增加", quantity: 10, unit: "kg", movementAt: "2026-06-14T00:00:00.000Z" },
      { id: "mv2", movementNo: "MV-002", movementType: "出口出库", direction: "减少", quantity: 5, unit: "kg", movementAt: "2026-06-15T00:00:00.000Z" },
    ],
    importBatches: [{ id: "i1", importBatchNo: "IMP-001", declaredAt: null, inboundStatus: "待入库", status: "待报关" }],
    outsourcingOrders: [{ id: "o1", outsourcingNo: "OUT-001", status: "已外发", expectedReturnDate: "2026-06-01T00:00:00.000Z", returnItems: [] }],
    productionRecords: [{ id: "p1", productionNo: "PROD-001", processConfirmStatus: "待确认", customsConfirmStatus: "待确认", inputItems: [], outputItems: [] }],
    exportBatches: [{ id: "e1", exportBatchNo: "EXP-001", exportStatus: "已出库", customsDeclarationStatus: "待报关", documentStatus: "待补" }],
    alerts: [
      { id: "a1", title: "数量倒挂", alertLevel: "高", alertType: "数量倒挂" },
      { id: "a2", title: "单证待补", alertLevel: "中", alertType: "出口单证/报关待补" },
    ],
    bottleneckPayload: {
      summary: { total: 2, overdue: 1, dueSoon: 1, highRisk: 1, unclearOwner: 1 },
      items: [{ id: "bn1", title: "逾期卡点", status: "逾期", level: "danger" }],
    },
    tasks: [{ id: "t1", title: "补资料", status: "进行中", priority: "高" }],
    risks: [{ id: "r1", title: "高风险事项", status: "打开", riskLevel: "高" }],
    movementLimit: 1,
    alertLimit: 1,
    bottleneckLimit: 1,
    now: new Date("2026-06-15T00:00:00.000Z"),
  });

  assert.equal(payload.manual.manualNo, "MANUAL-001");
  assert.equal(payload.project.projectName, "示例项目");
  assert.equal(payload.summary.documentCompletionRate, 50);
  assert.equal(payload.summary.customsPackageCompletenessPercent, 75);
  assert.equal(payload.summary.negativeBalanceCount, 1);
  assert.equal(payload.summary.alertTotalCount, 2);
  assert.equal(payload.summary.highAlertCount, 1);
  assert.equal(payload.summary.bottleneckTotalCount, 2);
  assert.equal(payload.summary.overdueBottleneckCount, 1);
  assert.equal(payload.sections.length, 11);
  assert.equal(payload.sections.find((section) => section.key === "balanceInventory").records.length, 1);
  assert.equal(payload.sections.find((section) => section.key === "alertsBottlenecks").records.length, 2);
  assert.ok(payload.relatedLinks.some((link) => link.route === "customs-package"));
  assert.match(payload.boundaryNote, /不自动修改业务数据/);
  assert.match(payload.boundaryNote, /不代表海关正式认定/);
});

test("manual overview exports read-only helpers only", () => {
  const exportedNames = Object.keys(require("./manual-overview-api.js"));

  assert.equal(exportedNames.some((name) => /create|update|delete|upsert|remove/i.test(name)), false);
  assert.match(MANUAL_OVERVIEW_BOUNDARY_NOTE, /不自动冲正库存流水/);
});

test("manual oversight preserves unknown source totals and a measured zero", () => {
  const missing = buildManualOverviewFromData({}).summary;
  for (const field of ["documentCompletionRate", "customsPackageCompletenessPercent", "negativeBalanceCount",
    "alertTotalCount", "highAlertCount", "bottleneckTotalCount", "overdueBottleneckCount", "openTaskCount", "openRiskCount"]) {
    assert.equal(missing[field], null, field);
  }
  const known = buildManualOverviewFromData({
    manualDocuments: [{ preparationStatus: "待补" }], alerts: [], balanceItems: [], tasks: [], risks: [],
    customsPackage: { summary: { completenessPercent: 0 } },
    bottleneckPayload: { summary: { total: 0, overdue: 0 } },
  }).summary;
  for (const field of ["documentCompletionRate", "customsPackageCompletenessPercent", "negativeBalanceCount",
    "alertTotalCount", "highAlertCount", "bottleneckTotalCount", "overdueBottleneckCount", "openTaskCount", "openRiskCount"]) {
    assert.equal(known[field], 0, field);
  }
  assert.equal(buildManualOverviewFromData({ manualDocuments: [] }).summary.documentCompletionRate, null);
});

test("regulatory overview keeps the filed business date used by the manual timeline", () => {
  const { buildManualTimelineFromData } = require("./manual-timeline-api.js");
  const deadline = "2027-02-28T08:00:00.000Z";
  const validTo = "2027-01-29T08:00:00.000Z";
  const data = {
    manual: { id: "case-test", validTo: new Date(validTo), verificationDeadline: new Date(deadline) },
    now: new Date("2027-01-05T08:00:00.000Z"),
  };
  const overview = buildManualOverviewFromData(data);
  const event = buildManualTimelineFromData(data).events.find(row => row.title === "手册核销截止日期");
  assert.equal(new Date(overview.manual.validTo).toISOString(), validTo);
  assert.equal(new Date(overview.manual.verificationDeadline).toISOString(), deadline);
  assert.equal(new Date(event.eventTime).toISOString(), deadline);
  assert.equal(data.manual.verificationDeadline.toISOString(), deadline);
});

test("three manual read models expose the linked Project code/name and preserve a missing link", () => {
  const { buildManualTimelineFromData } = require("./manual-timeline-api.js");
  const { buildCustomsPackageFromData } = require("./customs-package-api.js");
  const project = { id: "p", code: "CASE-PROJECT", name: "虚构两段加工", customerId: "c", status: "执行中" };
  for (const build of [buildManualOverviewFromData, buildManualTimelineFromData, buildCustomsPackageFromData]) {
    const linked = build({ manual: { id: "m", projectId: "p", project } });
    assert.deepEqual(linked.project, {
      id: "p", projectCode: "CASE-PROJECT", projectName: "虚构两段加工", customerId: "c", status: "执行中",
    });
    assert.equal(build({ manual: { id: "m", projectId: null } }).project, null);
  }
});

test("overview keeps distinct consumption sources with identical display fields", () => {
  const version = { declarationVersion: "V1", processConfirmationStatus: "已确认", customsConfirmationStatus: "已确认", submittedToCustoms: true };
  const payload = buildManualOverviewFromData({ consumptions: [{ id: "sample-a", ...version }, { id: "sample-b", ...version }] });
  const rows = payload.sections.find(section => section.key === "consumption").records;
  assert.equal(rows[0].title, rows[1].title);
  assert.deepEqual(rows.map(row => row.sourceId), ["sample-a", "sample-b"]);
});

test("domestic and unclassified shipments are excluded from company direct exports", () => {
  const routes = ["direct_export", "transfer_delivery", "domestic_transfer_then_export", "other", undefined];
  const batches = routes.map((routeType, i) => ({
    id: "s-" + i, exportBatchNo: "S-" + i, salesOrderExportRoute: routeType && {routeType},
    exportStatus: "已出口", customsDeclarationStatus: "不适用", documentStatus: "不适用",
  }));
  const section = buildManualOverviewFromData({ exportBatches: batches }).sections.find(s => s.key === "export");
  assert.equal(section.metrics.find(m => m.label === "出货批次").value, 5);
  assert.equal(section.metrics.find(m => m.label === "本企业已直接出口").value, 1);
  assert.equal(section.tips.length, 0);
});
