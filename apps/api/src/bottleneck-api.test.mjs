import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  BOTTLENECK_BOUNDARY_NOTE,
  buildBottleneckPayload,
  filterBottleneckItems,
  normalizeBottleneckQuery,
} = require("./bottleneck-api.js");

test("bottleneck query parses filters with safe defaults", () => {
  const query = normalizeBottleneckQuery(
    new URL(
      "http://local/api/v1/p1/bottlenecks?manualId=m1&projectId=p1&department=关务&ownerId=u1&status=overdue&sourceModule=task&days=14&limit=20&keyword=单耗",
    ),
  );

  assert.deepEqual(query, {
    manualId: "m1",
    projectId: "p1",
    department: "关务",
    ownerId: "u1",
    status: "overdue",
    sourceModule: "task",
    days: 14,
    limit: 20,
    keyword: "单耗",
  });

  assert.deepEqual(normalizeBottleneckQuery(new URL("http://local/api/v1/p1/bottlenecks")), {
    manualId: "",
    projectId: "",
    department: "",
    ownerId: "",
    status: "open",
    sourceModule: "",
    days: 7,
    limit: 100,
    keyword: "",
  });
});

test("bottleneck payload summarizes overdue, due soon, high risk and unclear owner items", () => {
  const payload = buildBottleneckPayload(
    {
      manualDocuments: [
        {
          id: "doc-1",
          manualId: "m1",
          manual: { manualNo: "B-001", projectId: "p1" },
          documentName: "单耗依据资料",
          documentCategory: "单耗依据",
          responsibleDepartment: "关务",
          responsibleUserId: "",
          responsibleUser: null,
          deadline: "2026-06-10T00:00:00.000Z",
          preparationStatus: "准备中",
          isRequired: true,
        },
      ],
      consumptions: [
        {
          id: "con-1",
          manualId: "m1",
          manual: { manualNo: "B-001", projectId: "p1" },
          processConfirmationStatus: "待确认",
          customsConfirmationStatus: "待确认",
          lossReason: "",
          calculationAttachmentNote: "",
          productItem: { name: "成品" },
          material: { name: "料件" },
        },
      ],
      importBatches: [
        {
          id: "imp-1",
          manualId: "m1",
          manual: { manualNo: "B-001", projectId: "p1" },
          importBatchNo: "IMP-1",
          inboundStatus: "待入库",
          declaredAt: "2026-06-11T00:00:00.000Z",
          expectedArrivalAt: "2026-06-12T00:00:00.000Z",
          material: { name: "演示前驱原料甲" },
        },
      ],
      outsourcingOrders: [
        {
          id: "out-1",
          manualId: "m1",
          manual: { manualNo: "B-001", projectId: "p1" },
          outsourcingNo: "OUT-1",
          status: "已外发",
          outsourcingFilingStatus: "待确认",
          expectedReturnDate: "2026-06-12T00:00:00.000Z",
          lossReason: "",
          returnItems: [],
        },
      ],
      productionRecords: [
        {
          id: "prod-1",
          manualId: "m1",
          manual: { manualNo: "B-001", projectId: "p1" },
          productionNo: "PROD-1",
          productionDate: "2026-06-01T00:00:00.000Z",
          processConfirmStatus: "待确认",
          customsConfirmStatus: "待确认",
          lossReason: "",
          inputItems: [],
          outputItems: [{ productItem: { name: "出口成品", hsCode: "", isExportFinishedProduct: true } }],
        },
      ],
      exportBatches: [
        {
          id: "exp-1",
          manualId: "m1",
          manual: { manualNo: "B-001", projectId: "p1" },
          exportBatchNo: "EXP-1",
          exportStatus: "已出库",
          customsDeclarationStatus: "待报关",
          documentStatus: "待准备",
          plannedExportDate: "2026-06-13T00:00:00.000Z",
          declarationNo: "",
          items: [{ productItem: { name: "非成品", hsCode: "", isExportFinishedProduct: false } }],
        },
      ],
      alerts: [
        {
          id: "alert-1",
          alertLevel: "高",
          alertType: "数量倒挂",
          title: "数量倒挂",
          description: "减少大于增加",
          suggestion: "请复核库存流水",
          manualId: "m1",
          manualNo: "B-001",
          sourceModule: "inventory_movements",
          sourceId: "mov-1",
          sourceNo: "MOV-1",
        },
      ],
      tasks: [
        {
          id: "task-1",
          title: "补充资料",
          relatedEntityType: "ManualDocumentChecklist",
          relatedEntityId: "doc-1",
          taskType: "资料补充",
          assigneeId: "",
          assignee: null,
          dueDate: "2026-06-10T00:00:00.000Z",
          priority: "高",
          status: "进行中",
        },
      ],
      risks: [
        {
          id: "risk-1",
          title: "高风险未关闭",
          relatedEntityType: "ProcessingManual",
          relatedEntityId: "m1",
          riskType: "数量风险",
          riskLevel: "高",
          ownerId: "",
          owner: null,
          requiredResolutionDate: "2026-06-20T00:00:00.000Z",
          mitigationAction: "",
          status: "处理中",
        },
      ],
    },
    {},
    new Date("2026-06-15T00:00:00.000Z"),
  );

  assert.ok(payload.summary.total >= 9);
  assert.ok(payload.summary.overdue >= 1);
  assert.ok(payload.summary.dueSoon >= 1);
  assert.ok(payload.summary.highRisk >= 1);
  assert.ok(payload.summary.unclearOwner >= 1);
  assert.ok(payload.summary.byDepartment.some((item) => item.department === "关务"));
  assert.ok(payload.summary.bySourceModule.some((item) => item.sourceModule === "task"));
  assert.match(payload.boundaryNote, /不自动派发任务/);
  assert.match(payload.boundaryNote, /不代表海关正式认定/);
});

test("bottleneck filters by status, department, source module, manual, project and owner", () => {
  const items = [
    { title: "任务逾期", status: "逾期", level: "danger", department: "关务", ownerId: "u1", manualId: "m1", projectId: "p1", sourceModule: "task" },
    { title: "出口待补", status: "即将到期", level: "warning", department: "业务", ownerId: "u2", manualId: "m2", projectId: "p2", sourceModule: "export" },
    { title: "高风险预警", status: "高风险", level: "danger", department: "管理人员", ownerId: "", manualId: "m1", projectId: "p1", sourceModule: "alert" },
  ];

  assert.deepEqual(filterBottleneckItems(items, { status: "overdue" }).map((item) => item.title), ["任务逾期"]);
  assert.deepEqual(filterBottleneckItems(items, { status: "dueSoon" }).map((item) => item.title), ["出口待补"]);
  assert.deepEqual(filterBottleneckItems(items, { status: "highRisk" }).map((item) => item.title), ["任务逾期", "高风险预警"]);
  assert.deepEqual(filterBottleneckItems(items, { department: "关务" }).map((item) => item.title), ["任务逾期"]);
  assert.deepEqual(filterBottleneckItems(items, { sourceModule: "export" }).map((item) => item.title), ["出口待补"]);
  assert.deepEqual(filterBottleneckItems(items, { manualId: "m1" }).map((item) => item.title), ["任务逾期", "高风险预警"]);
  assert.deepEqual(filterBottleneckItems(items, { projectId: "p2" }).map((item) => item.title), ["出口待补"]);
  assert.deepEqual(filterBottleneckItems(items, { ownerId: "u1" }).map((item) => item.title), ["任务逾期"]);
});

test("bottleneck API exports read-only helpers only", () => {
  const exportedNames = Object.keys(require("./bottleneck-api.js"));

  assert.equal(exportedNames.some((name) => /create|update|delete|upsert|remove/i.test(name)), false);
  assert.match(BOTTLENECK_BOUNDARY_NOTE, /不自动生成风险/);
});
