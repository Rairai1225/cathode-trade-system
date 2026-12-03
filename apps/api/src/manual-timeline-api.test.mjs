import assert from "node:assert/strict";
import test from "node:test";

import {
  MANUAL_TIMELINE_BOUNDARY_NOTE,
  buildManualTimelineFromData,
  normalizeManualTimelineQuery,
  validateManualTimelineManual,
} from "./manual-timeline-api.js";

function makeUrl(query = "") {
  return new URL(`http://localhost/api/v1/p1/manual-timeline${query}`);
}

const baseManual = {
  id: "manual-1",
  manualNo: "E123456789",
  unifiedNo: "U-001",
  projectId: "project-1",
  supervisingCustoms: "演示监管点",
  operatingEnterprise: "运营工厂",
  processingEnterprise: "运营工厂",
  validFrom: new Date("2026-01-01T00:00:00.000Z"),
  validTo: new Date("2026-12-31T00:00:00.000Z"),
  verificationDeadline: new Date("2027-03-31T00:00:00.000Z"),
  dataStatus: "待补正",
  outsourcedFilingStatus: "待备案",
  consumptionDeclarationStatus: "未申报",
  status: "执行中",
  createdAt: new Date("2026-01-02T00:00:00.000Z"),
  updatedAt: new Date("2026-01-05T00:00:00.000Z"),
  project: { id: "project-1", projectCode: "P-001", projectName: "测试项目", status: "进行中" },
};

test("manual timeline query requires manualId and parses filters", () => {
  assert.throws(() => normalizeManualTimelineQuery(makeUrl()), /请选择一本进料加工手册后查看全链路时间线/);

  const query = normalizeManualTimelineQuery(
    makeUrl("?manualId=manual-1&projectId=project-1&sourceModule=inventory&eventType=inbound&level=warning&dateFrom=2026-01-01&dateTo=2026-02-01&sort=asc&limit=20&includeInactive=true"),
  );

  assert.equal(query.manualId, "manual-1");
  assert.equal(query.projectId, "project-1");
  assert.equal(query.sourceModule, "inventory");
  assert.equal(query.eventType, "inbound");
  assert.equal(query.level, "warning");
  assert.equal(query.dateFrom, "2026-01-01");
  assert.equal(query.dateTo, "2026-02-01");
  assert.equal(query.sort, "asc");
  assert.equal(query.limit, 20);
  assert.equal(query.includeInactive, true);
  assert.throws(() => normalizeManualTimelineQuery(makeUrl("?manualId=manual-1&dateFrom=bad-date")), /日期格式不正确/);
});

test("manual timeline validates missing, inactive and project mismatch manuals", () => {
  assert.throws(() => validateManualTimelineManual(null, { manualId: "missing" }), /进料加工手册不存在/);
  assert.throws(
    () => validateManualTimelineManual({ ...baseManual, deletedAt: new Date("2026-02-01T00:00:00.000Z") }, { manualId: "manual-1", includeInactive: false }),
    /进料加工手册不存在/,
  );
  assert.throws(() => validateManualTimelineManual(baseManual, { manualId: "manual-1", projectId: "other-project" }), /所选手册不属于当前项目/);
  assert.equal(validateManualTimelineManual(baseManual, { manualId: "manual-1", projectId: "project-1" }).id, "manual-1");
});

test("manual timeline payload combines core event sources and current rule results", () => {
  const payload = buildManualTimelineFromData({
    manual: baseManual,
    manualDocuments: [
      {
        id: "doc-1",
        manualId: "manual-1",
        documentName: "手册备案申请资料",
        documentCategory: "手册备案资料",
        preparationStatus: "待提交",
        deadline: new Date("2026-01-10T00:00:00.000Z"),
        responsibleDepartment: "关务",
        createdAt: new Date("2026-01-03T00:00:00.000Z"),
        updatedAt: new Date("2026-01-04T00:00:00.000Z"),
      },
    ],
    attachments: [
      {
        id: "att-1",
        fileName: "单耗测算表 V1.0",
        fileCategory: "单耗依据资料",
        relatedEntityType: "Consumption",
        relatedEntityId: "cons-1",
        fileVersion: "V1.0",
        isOfficial: true,
        submittedToCustoms: true,
        submittedAt: new Date("2026-01-20T00:00:00.000Z"),
        uploadedAt: new Date("2026-01-19T00:00:00.000Z"),
      },
    ],
    consumptions: [
      {
        id: "cons-1",
        manualId: "manual-1",
        declarationVersion: "V1.0",
        processConfirmationStatus: "已确认",
        customsConfirmationStatus: "已确认",
        submittedToCustoms: true,
        customsSubmittedAt: new Date("2026-01-22T00:00:00.000Z"),
        lossReason: "",
        createdAt: new Date("2026-01-18T00:00:00.000Z"),
        updatedAt: new Date("2026-01-22T00:00:00.000Z"),
        material: { name: "演示混配料乙" },
        productItem: { name: "正极材料" },
      },
    ],
    importBatches: [
      {
        id: "imp-1",
        importBatchNo: "IMP-001",
        manualId: "manual-1",
        declaredAt: new Date("2026-02-01T00:00:00.000Z"),
        inboundAt: new Date("2026-02-03T00:00:00.000Z"),
        expectedArrivalAt: new Date("2026-02-02T00:00:00.000Z"),
        plannedQuantity: 100,
        inboundQuantity: 80,
        unit: "千克",
        status: "已入库",
        inboundStatus: "部分入库",
        material: { name: "演示混配料乙" },
        createdAt: new Date("2026-01-30T00:00:00.000Z"),
      },
    ],
    inventoryMovements: [
      {
        id: "mov-1",
        movementNo: "MOV-001",
        manualId: "manual-1",
        movementType: "进口入库",
        direction: "增加",
        quantity: 80,
        unit: "千克",
        stockLocation: "运营工厂保税仓",
        sourceModule: "import_batch",
        sourceNo: "IMP-001",
        movementAt: new Date("2026-02-03T00:00:00.000Z"),
        status: "有效",
      },
    ],
    outsourcingOrders: [
      {
        id: "out-1",
        outsourcingNo: "OUT-001",
        manualId: "manual-1",
        status: "已外发",
        issueDate: new Date("2026-02-08T00:00:00.000Z"),
        expectedReturnDate: new Date("2026-02-15T00:00:00.000Z"),
        customsConfirmedAt: new Date("2026-02-08T00:00:00.000Z"),
        createdAt: new Date("2026-02-07T00:00:00.000Z"),
        issueItems: [],
        returnItems: [],
      },
    ],
    productionRecords: [
      {
        id: "prod-1",
        productionNo: "PROD-001",
        manualId: "manual-1",
        productionDate: new Date("2026-02-20T00:00:00.000Z"),
        processConfirmedAt: new Date("2026-02-21T00:00:00.000Z"),
        customsConfirmedAt: new Date("2026-02-22T00:00:00.000Z"),
        processConfirmStatus: "已确认",
        customsConfirmStatus: "已确认",
        createdAt: new Date("2026-02-20T00:00:00.000Z"),
        inputItems: [],
        outputItems: [],
      },
    ],
    exportBatches: [
      {
        id: "exp-1",
        exportBatchNo: "EXP-001",
        manualId: "manual-1",
        outboundDate: new Date("2026-03-01T00:00:00.000Z"),
        customsConfirmedAt: new Date("2026-03-02T00:00:00.000Z"),
        actualExportDate: new Date("2026-03-03T00:00:00.000Z"),
        plannedExportDate: new Date("2026-03-01T00:00:00.000Z"),
        documentStatus: "已提交",
        customsDeclarationStatus: "已报关",
        exportStatus: "已出口",
        createdAt: new Date("2026-02-28T00:00:00.000Z"),
        items: [],
      },
    ],
    alerts: [
      {
        id: "alert-1",
        alertType: "手册余额为负",
        alertLevel: "高",
        title: "余额为负",
        description: "余额为负，请复核。",
        manualId: "manual-1",
        sourceModule: "manual_balance_items",
        sourceId: "bal-1",
        sourceNo: "异常",
        detectedAt: "2026-03-04T00:00:00.000Z",
      },
    ],
    bottleneckPayload: {
      summary: { total: 1 },
      items: [
        {
          id: "bottleneck-1",
          title: "逾期卡点",
          sourceModule: "document",
          sourceId: "doc-1",
          sourceCode: "DOC-001",
          department: "关务",
          ownerName: "张三",
          deadline: "2026-01-10",
          status: "逾期",
          level: "danger",
          reason: "资料逾期",
          targetPath: "#/manual-documents",
        },
      ],
    },
    tasks: [
      {
        id: "task-1",
        title: "补充资料",
        relatedEntityType: "Manual",
        relatedEntityId: "manual-1",
        taskType: "资料",
        priority: "高",
        status: "已完成",
        dueDate: new Date("2026-03-05T00:00:00.000Z"),
        updatedAt: new Date("2026-03-06T00:00:00.000Z"),
        createdAt: new Date("2026-03-04T00:00:00.000Z"),
      },
    ],
    risks: [
      {
        id: "risk-1",
        title: "数量风险",
        relatedEntityType: "Manual",
        relatedEntityId: "manual-1",
        riskType: "数量",
        riskLevel: "高",
        status: "已关闭",
        discoveredAt: new Date("2026-03-07T00:00:00.000Z"),
        requiredResolutionDate: new Date("2026-03-10T00:00:00.000Z"),
        updatedAt: new Date("2026-03-08T00:00:00.000Z"),
      },
    ],
    query: { sort: "desc", limit: 200 },
    now: new Date("2026-03-15T00:00:00.000Z"),
  });

  assert.equal(payload.manual.manualNo, "E123456789");
  assert.equal(payload.events.some((event) => event.sourceModule === "manual" && event.eventType === "created"), true);
  assert.equal(payload.events.some((event) => event.sourceModule === "attachment" && event.eventType === "document-submitted"), true);
  assert.equal(payload.events.some((event) => event.sourceModule === "inventory" && event.eventType === "inbound"), true);
  assert.equal(payload.events.some((event) => event.sourceModule === "alert" && event.tags.includes("当前规则型计算结果")), true);
  assert.equal(payload.events.some((event) => event.sourceModule === "bottleneck" && event.tags.includes("当前规则型计算结果")), true);
  assert.equal(payload.summary.totalCount, payload.events.length);
  assert.equal(payload.summary.inventoryEventCount, 1);
  assert.equal(payload.summary.highRiskEventCount >= 2, true);
  assert.match(payload.boundaryNote, /不自动重算手册余额/);
  assert.match(payload.boundaryNote, /业务异常提醒和卡点为当前规则型计算结果/);
});

test("manual timeline filters by source, type, level, dates and sort order", () => {
  const payload = buildManualTimelineFromData({
    manual: baseManual,
    inventoryMovements: [
      {
        id: "mov-1",
        movementNo: "MOV-001",
        movementType: "进口入库",
        direction: "增加",
        quantity: 10,
        unit: "千克",
        stockLocation: "运营工厂保税仓",
        movementAt: new Date("2026-02-01T00:00:00.000Z"),
        status: "有效",
      },
      {
        id: "mov-2",
        movementNo: "MOV-002",
        movementType: "出口出库",
        direction: "减少",
        quantity: 5,
        unit: "千克",
        stockLocation: "运营工厂成品仓",
        movementAt: new Date("2026-03-01T00:00:00.000Z"),
        status: "有效",
      },
    ],
    query: { sourceModule: "inventory", eventType: "outbound", level: "normal", dateFrom: "2026-02-15", dateTo: "2026-03-15", sort: "asc", limit: 1 },
    now: new Date("2026-03-15T00:00:00.000Z"),
  });

  assert.equal(payload.events.length, 1);
  assert.equal(payload.events[0].sourceCode, "MOV-002");
  assert.equal(payload.events[0].eventType, "outbound");
  assert.equal(payload.filters.sort, "asc");
});

test("manual timeline exports read-only helpers only", async () => {
  const exportedNames = Object.keys(await import("./manual-timeline-api.js"));
  assert.equal(exportedNames.some((name) => /create|update|delete|upsert|remove/i.test(name)), false);
  assert.equal(exportedNames.includes("buildManualTimelineFromData"), true);
});

test("manual timeline admits only attachments with a matching scoped owner and type", () => {
  const docs = [
    ["one", "ProcessingManual", "manual-a"], ["two", "manual", "manual-b"],
    ["issue", "OutsourcingIssueItem", "issue-a"], ["foreign-row", "OutsourcingIssueItem", "issue-b"],
    ["production", "production_records", "shared-id"], ["other-kind", "ProductItem", "shared-id"],
    ["export-number", "export_batches", "shipment-a"], ["unbound", "Other", ""],
    ["shared-project", "Project", "shared-project"],
  ].map(([id, relatedEntityType, relatedEntityId]) => ({
    id, relatedEntityType, relatedEntityId, fileName: "same-filename", uploadedAt: new Date("2026-01-02"),
  }));
  function attachmentIds(manualId, outsourcingOrders = [], productionRecords = [], exportBatches = []) {
    const result = buildManualTimelineFromData({
      manual: { id: manualId, projectId: "shared-project" }, attachments: docs,
      outsourcingOrders, productionRecords, exportBatches,
    });
    return [...new Set(result.events.filter(e => e.sourceModule === "attachment").map(e => e.sourceId))].sort();
  }
  assert.deepEqual(attachmentIds("manual-a",
    [{ id: "order-a", manualId: "manual-a", issueItems: [{ id: "issue-a" }] }],
    [{ id: "shared-id", manualId: "manual-a" }], [{ id: "batch-a", exportBatchNo: "shipment-a", manualId: "manual-a" }]),
    ["export-number","issue","one","production"]);
  assert.deepEqual(attachmentIds("manual-b",
    [{ id: "order-b", manualId: "manual-b", issueItems: [{ id: "issue-b" }] }]), ["foreign-row","two"]);
});

test("only the company's direct exports appear as export completion events", () => {
  const routes = ["direct_export", "transfer_delivery", "domestic_transfer_then_export", "other", undefined];
  const batches = routes.map((routeType, i) => ({
    id: "synthetic-" + i, exportBatchNo: "S-" + i, salesOrderExportRoute: routeType && {routeType},
    createdAt: "2026-01-01", outboundDate: "2026-01-02", actualExportDate: "2026-01-03", exportStatus: "已出口",
  }));
  const { events } = buildManualTimelineFromData({ exportBatches: batches });
  assert.deepEqual(events.filter(e => e.eventType === "exported").map(e => e.sourceId), ["synthetic-0"]);
  assert.equal(events.filter(e => e.eventType === "outbound").length, 5);
});
