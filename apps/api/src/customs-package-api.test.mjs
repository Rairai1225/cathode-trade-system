import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  CUSTOMS_PACKAGE_BOUNDARY_NOTE,
  CUSTOMS_PACKAGE_SECTION_KEYS,
  buildCustomsPackageFromData,
  buildCustomsPackageSummary,
  normalizeCustomsPackageQuery,
} = require("./customs-package-api.js");

test("customs package query requires manualId and parses filter flags", () => {
  assert.throws(
    () => normalizeCustomsPackageQuery(new URL("http://local/api/v1/p1/customs-package")),
    /请选择一本进料加工手册/,
  );

  const query = normalizeCustomsPackageQuery(
    new URL(
      "http://local/api/v1/p1/customs-package?manualId=m1&projectId=p1&includeInactive=true&onlyOfficial=true&onlySubmittedToCustoms=true",
    ),
  );

  assert.deepEqual(query, {
    manualId: "m1",
    projectId: "p1",
    includeInactive: true,
    onlyOfficial: true,
    onlySubmittedToCustoms: true,
  });
});

test("customs package exposes the eight fixed sections", () => {
  assert.deepEqual(CUSTOMS_PACKAGE_SECTION_KEYS, [
    "manualBase",
    "consumption",
    "routeProcess",
    "outsourcing",
    "production",
    "export",
    "customsCommunication",
    "alertsRisks",
  ]);
});

test("customs package summary calculates internal completeness", () => {
  const summary = buildCustomsPackageSummary({
    attachments: [
      { isOfficial: true, submittedToCustoms: true },
      { isOfficial: false, submittedToCustoms: false },
    ],
    missingItems: [{}, {}],
    riskTips: [{ level: "高" }],
    openTaskCount: 1,
    openRiskCount: 2,
    manualExpiringStatus: "30 天内临期",
    sections: [
      { status: "ready" },
      { status: "warning" },
      { status: "missing" },
      { status: "ready" },
    ],
  });

  assert.equal(summary.totalAttachmentCount, 2);
  assert.equal(summary.officialAttachmentCount, 1);
  assert.equal(summary.submittedToCustomsCount, 1);
  assert.equal(summary.missingItemCount, 2);
  assert.equal(summary.highRiskTipCount, 1);
  assert.equal(summary.openTaskRiskCount, 3);
  assert.equal(summary.manualExpiringStatus, "30 天内临期");
  assert.equal(summary.completenessPercent, 75);
  assert.match(summary.completenessNote, /内部资料完整度估算，不代表海关正式认定/);
});

test("customs package payload contains sections, links and boundary note", () => {
  const payload = buildCustomsPackageFromData({
    manual: {
      id: "m1",
      manualNo: "MANUAL-001",
      projectId: "p1",
      project: { id: "p1", projectName: "示例项目" },
      validTo: "2026-06-30T00:00:00.000Z",
      verificationDeadline: "2026-07-15T00:00:00.000Z",
      status: "执行中",
    },
    manualDocuments: [],
    consumptions: [],
    routeTemplates: [],
    flowRecords: [],
    outsourcingOrders: [],
    productionRecords: [],
    exportBatches: [],
    attachments: [],
    alerts: [
      {
        id: "alert-1",
        alertLevel: "高",
        title: "高风险预警",
        manualId: "m1",
        sourceModule: "manual_balance_items",
      },
    ],
    tasks: [],
    risks: [],
    inventoryMovements: [],
    now: new Date("2026-06-13T10:00:00.000Z"),
  });

  assert.equal(payload.manual.manualNo, "MANUAL-001");
  assert.equal(payload.project.projectName, "示例项目");
  assert.equal(payload.sections.length, 8);
  assert.ok(payload.missingItems.some((item) => /暂无单耗依据正式版资料/.test(item.message)));
  assert.ok(payload.riskTips.some((item) => /高风险业务异常提醒/.test(item.message)));
  assert.ok(payload.relatedLinks.some((item) => item.route === "attachments"));
  assert.match(payload.boundaryNote, /不自动生成海关资料/);
  assert.match(payload.boundaryNote, /不代表资料已被海关认可/);
});

test("customs package exports read-only helpers only", () => {
  const exportedNames = Object.keys(require("./customs-package-api.js"));

  assert.equal(exportedNames.some((name) => /create|update|delete|upsert|remove/i.test(name)), false);
  assert.match(CUSTOMS_PACKAGE_BOUNDARY_NOTE, /不代表海关正式认定/);
});

test("production package flags missing or incompatible evidence without inferring loss", () => {
  const material = { materialId: "raw", inputQuantity: 200, unit: "kg" };
  const output = { productItemId: "product", outputQuantity: 90, unit: "kg" };
  const product = { productItemId: "product", inputQuantity: 100, unit: "kg" };
  const sample = { inputItems: [product], outputItems: [output] };
  const payload = buildCustomsPackageFromData({
    manual: { id: "m1", manualNo: "DEMO" },
    productionRecords: [
      { ...sample, productionNo: "MIXED", inputItems: [material] },
      { ...sample, productionNo: "UNITS", outputItems: [{ ...output, unit: "t" }] },
      { ...sample, productionNo: "MISSING", outputItems: [] },
      { ...sample, productionNo: "COMPARABLE", inputItems: [product, { ...material, deletedAt: new Date() }] },
    ],
  });
  const tips = payload.riskTips.map((tip) => tip.message);
  assert.ok(tips.some((text) => text.startsWith("MIXED ") && text.includes("不同料件或成品")));
  assert.ok(tips.some((text) => text.startsWith("UNITS ") && text.includes("不同计量单位")));
  assert.ok(tips.some((text) => text.startsWith("MISSING ") && text.includes("缺少有效的产出明细")));
  assert.deepEqual(tips.filter((text) => text.includes("投入大于产出")), ["COMPARABLE 同一物料、同一单位的投入大于产出，需补充数量差说明。"]);
});

const evidenceManual = { id: "manual-fixture", manualNo: "DEMO-M" };
const batches = ["A", "B"].map((code) => ({
  id: `batch-${code}`, exportBatchNo: `DEMO-${code}`, exportStatus: "已出口", documentStatus: "已提交", customsDeclarationStatus: "已报关",
}));
const versions = ["V1", "V2"].map((version) => ({
  id: `c-${version}`, declarationVersion: version, materialId: "DEMO-LI", productItemId: "DEMO-NCM",
  status: "启用", processConfirmationStatus: "已确认", customsConfirmationStatus: "已确认", lossReason: "虚构依据",
}));
function attachment(id, type, target, extra) {
  return { id, relatedEntityType: type, relatedEntityId: target, fileName: `虚构-${id}`, fileVersion: "V1", isOfficial: true, ...extra };
}
function evidenceSection(key, data) {
  return buildCustomsPackageFromData({ manual: evidenceManual, ...data }).sections.find((section) => section.key === key);
}

test("export evidence identifies the uncovered batch; explicit second index covers only that batch", () => {
  const attachments = [
    attachment("export-a", "export_batch", batches[0].id, { submittedToCustoms: true }),
    attachment("manual-copy", "ProcessingManual", evidenceManual.id, { fileCategory: "出口报关资料" }),
    attachment("wrong-kind", "ProductionRecord", batches[1].id),
    attachment("old-b", "ExportBatch", batches[1].id, { deletedAt: new Date() }),
    attachment("draft-b", "ExportBatch", batches[1].id, { isOfficial: false }),
  ];
  const data = { exportBatches: batches, attachments, includeInactive: true };
  const section = evidenceSection("export", data);
  assert.deepEqual(section.evidenceCoverage, { covered: 1, applicable: 2 });
  assert.equal(section.status, "missing");
  assert.equal(section.missingItems.length, 1);
  assert.match(section.missingItems[0].message, /DEMO-B/);
  assert.equal(section.missingItems[0].exportBatchId, batches[1].id);
  // Existing ledgers can identify a batch by its business number and index one shared file against both batches.
  const b = { ...attachments[0], id: "export-b", relatedEntityType: "ExportBatch", relatedEntityId: batches[1].exportBatchNo };
  const complete = evidenceSection("export", { ...data, attachments: [...attachments, b] });
  assert.deepEqual(complete.evidenceCoverage, { covered: 2, applicable: 2 });
  assert.equal(complete.status, "ready");
});

test("a formal basis for one consumption version does not clear another version or its submission check", () => {
  const data = {
    consumptions: versions.map((version) => ({ ...version, submittedToCustoms: true })),
    attachments: [attachment("c1", "Consumption", versions[0].id, { submittedToCustoms: true }),
      attachment("draft-c2", "Consumption", versions[1].id, { isOfficial: false, submittedToCustoms: true })],
  };
  const section = evidenceSection("consumption", data);
  assert.deepEqual(section.evidenceCoverage, { covered: 1, applicable: 2 });
  assert.equal(section.missingItems.length, 1);
  assert.match(section.missingItems[0].message, /V2.*DEMO-LI/);
  assert.equal(section.riskTips.length, 1);
  assert.match(section.riskTips[0].message, /V2.*已标记提交/);
  data.attachments.push(attachment("c2", "consumptions", versions[1].id));
  assert.equal(evidenceSection("consumption", data).status, "warning");
});

test("internal filing can use an unambiguous shared basis explicitly selected in each version", () => {
  const common = attachment("shared", "ProcessingManual", evidenceManual.id, { fileCategory: "工艺说明" });
  const data = {
    consumptions: versions.map((item) => ({ ...item, calculationAttachmentNote: "虚构-shared / V1" })),
    attachments: [common, { ...common, id: "foreign", relatedEntityId: "other-manual" }],
    onlySubmittedToCustoms: true,
  };
  const section = evidenceSection("consumption", data);
  assert.deepEqual(section.evidenceCoverage, { covered: 2, applicable: 2 });
  assert.equal(section.status, "ready");
  assert.equal(section.attachments.length, 0);
  // Scope and resolve the reference before applying display filters. Two live records with this exact label are ambiguous.
  data.attachments.push({ ...common, id: "duplicate", isOfficial: false });
  assert.deepEqual(evidenceSection("consumption", data).evidenceCoverage, { covered: 0, applicable: 2 });
});

test("not-applicable and archived records remain visible without generating filing gaps", () => {
  const section = evidenceSection("export", {
    exportBatches: [
      { ...batches[0], documentStatus: "不适用", customsDeclarationStatus: "不适用" },
      { ...batches[1], deletedAt: new Date() },
    ], includeInactive: true,
  });
  assert.equal(section.records.length, 2);
  assert.deepEqual(section.evidenceCoverage, { covered: 0, applicable: 0 });
  assert.equal(section.missingItems.length, 0);
  assert.equal(section.riskTips.length, 0);
  assert.equal(section.status, "notApplicable");
  const consumption = evidenceSection("consumption", { consumptions: [{ ...versions[0], status: "作废" }] });
  assert.equal(consumption.status, "notApplicable");
  assert.equal(buildCustomsPackageSummary({ sections: [section, {status:"missing"}] }).completenessPercent, 0);
});

test("production evidence applies to the named production record and intended purpose", () => {
  const makeRecord = (id) => ({
    id, productionNo: `DEMO-P-${id}`, productionBatchNo: `DEMO-LOT-${id}`,
    processConfirmStatus: "已确认", customsConfirmStatus: "已确认",
    inputItems: [{productItemId:"p", inputQuantity:10, unit:"kg", inventoryMovementId:"i"}],
    outputItems: [{productItemId:"p", outputQuantity:10, unit:"kg", inventoryMovementId:"o"}],
  });
  const records = ["A", "B", "C", "D"].map(makeRecord);
  const doc = (id, record, fileCategory, extra) => attachment(id, "ProductionRecord", record, { fileCategory, ...extra });
  const data = { productionRecords: records, attachments: [
    doc("internal", "A", "生产投入产出资料"),
    doc("signed-handoff", "B", "业务凭据", { submittedToCustoms: true, remark: "批号=DEMO-LOT-B\n流水号=DEMO-RECV-B\n数量kg=10" }),
    doc("unknown", "C", "其他资料", { submittedToCustoms: true }),
    doc("draft-process", "C", "工艺说明", { isOfficial: false }),
    doc("old", "D", "生产资料", { deletedAt: new Date() }),
    doc("wrong", "elsewhere", "生产资料"),
  ], includeInactive: true };
  const partial = evidenceSection("production", data);
  assert.deepEqual(partial.evidenceCoverage, { covered:1, applicable:4 });
  assert.deepEqual(partial.missingItems.map((r) => r.message.split(" ")[0]), ["DEMO-P-B","DEMO-P-C","DEMO-P-D"]);
  assert.match(partial.missingItems[0].message, /交接凭据/);
  assert.match(partial.missingItems[1].message, /用途待核/);
  assert.equal(partial.riskTips.length, 0);
  const fixed = evidenceSection("production", { ...data, onlySubmittedToCustoms:true, attachments:[
    ...data.attachments, ...records.slice(1).map((r) => doc(r.productionNo, r.productionNo, "工艺说明")),
  ]});
  assert.deepEqual(fixed.evidenceCoverage, { covered:4, applicable:4 });
  assert.equal(fixed.status, "ready");
  assert.equal(fixed.missingItems.length, 0);
  assert.equal(fixed.riskTips.length, 0);
});

test("filing links identify domestic deliveries, company exports and unclassified records", () => {
  const routes = [
    ["direct_export", "direct", "出口资料"], ["transfer_delivery", "domestic", "境内交付资料"],
    ["domestic_transfer_then_export", "domestic", "境内交付资料"], ["other", "unknown", "出货资料"],
    ["future_type", "unknown", "出货资料"], [undefined, "unknown", "出货资料"],
  ];
  for (const [routeType, kind, document] of routes) {
    const batch = { ...batches[0], salesOrderExportRoute: routeType && {routeType}, documentStatus: "待准备" };
    const section = evidenceSection("export", { exportBatches: [batch] });
    assert.equal(section.records[0].shipmentKind, kind);
    assert.equal(section.missingItems[0].shipmentKind, kind);
    assert.ok(section.missingItems[0].message.includes(document));
    assert.ok(section.riskTips.some(item => item.exportBatchId === batch.id && item.shipmentKind === kind));
  }
});
