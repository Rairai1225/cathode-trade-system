import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildMobileApiResponse,
  buildMobileDocumentsSummaryFromSourceData,
  buildMobileManualBalanceFromSourceData,
  buildMobileOverviewFromSourceData,
  buildMobileProgressFromSourceData,
  buildMobileRisksFromSourceData,
  buildMobileSourceDataSummary,
  buildMobileTodosFromSourceData,
  buildMobileWeeklySummaryFromSourceData,
  handleMobileApi,
} = require("./mobile-api.js");

const generatedAt = new Date("2026-07-02T10:00:00.000Z");

function makeSourceData(overrides = {}) {
  return {
    generatedAt,
    tasks: [
      {
        id: "task-1",
        title: "补充外发返还计划",
        taskType: "外发返还",
        priority: "高",
        status: "处理中",
        dueDate: "2026-07-01T00:00:00.000Z",
        assignee: { name: "生产主管", email: "private@example.com", phone: "10000000000" },
        updatedAt: "2026-07-01T09:00:00.000Z",
      },
    ],
    risks: [
      {
        id: "risk-1",
        title: "外发返还超期",
        riskType: "外发风险",
        riskLevel: "高",
        description: "返还计划晚于生产衔接窗口",
        mitigationAction: "确认预计返还时间",
        status: "打开",
        requiredResolutionDate: "2026-07-01T00:00:00.000Z",
        owner: { name: "项目负责人", email: "owner@example.com", phone: "10000000000" },
        relatedEntityType: "outsourcing",
        relatedEntityId: "out-1",
        updatedAt: "2026-07-01T10:00:00.000Z",
        token: "secret-token",
      },
    ],
    alerts: [
      {
        id: "alert-1",
        title: "手册余额为负",
        alertType: "手册余额为负",
        alertLevel: "高",
        description: "当前手册下该物料余额为负",
        suggestion: "复核进口入库和出口出库流水",
        manualNo: "B-001",
        sourceModule: "manual_balance_items",
        sourceNo: "BAL-1",
        detectedAt: "2026-07-01T11:00:00.000Z",
        status: "open",
        secret: "do-not-return",
      },
    ],
    manuals: [{ id: "manual-1", manualNo: "B-001", status: "执行中", updatedAt: "2026-07-01T08:00:00.000Z" }],
    balanceItems: [
      {
        id: "balance-1",
        manual: { manualNo: "B-001" },
        itemKind: "material",
        balanceStatus: "正常",
        remainingQuantity: 80,
        currentStockQuantity: 50,
        updatedAt: "2026-07-01T08:30:00.000Z",
      },
    ],
    manualDocuments: [
      {
        id: "doc-1",
        documentName: "报关资料",
        documentCategory: "出口资料",
        preparationStatus: "未开始",
        isRequired: true,
        responsibleDepartment: "关务",
        deadline: "2026-07-03T00:00:00.000Z",
        relatedAttachmentNote: "内部备注不应作为附件原文返回",
        responsibleUser: { name: "关务专员", email: "customs@example.com", phone: "10000000000" },
        manual: { manualNo: "B-001" },
        updatedAt: "2026-07-01T08:10:00.000Z",
      },
    ],
    attachments: [{ id: "att-1", storagePath: "/private/file.pdf", fileName: "合同.pdf", updatedAt: "2026-07-01T08:20:00.000Z" }],
    importBatches: [
      {
        id: "imp-1",
        importBatchNo: "IMP-1",
        plannedQuantity: 100,
        declaredQuantity: 100,
        inboundQuantity: 100,
        unit: "kg",
        status: "已报关",
        inboundStatus: "已入库",
        updatedAt: "2026-07-01T09:10:00.000Z",
      },
    ],
    inventoryMovements: [
      {
        id: "mov-1",
        movementType: "进口入库",
        direction: "增加",
        quantity: 100,
        unit: "kg",
        sourceModule: "import_batch",
        status: "已确认",
        updatedAt: "2026-07-01T09:20:00.000Z",
      },
    ],
    outsourcingOrders: [
      {
        id: "out-1",
        outsourcingNo: "OUT-1",
        status: "已外发",
        issueDate: "2026-06-25T00:00:00.000Z",
        expectedReturnDate: "2026-07-01T00:00:00.000Z",
        updatedAt: "2026-07-01T09:30:00.000Z",
        issueItems: [{ issueQuantity: 70, unit: "kg", inventoryMovementId: "mov-2" }],
        returnItems: [{ returnQuantity: 20, unit: "kg", inventoryMovementId: "mov-3" }],
      },
    ],
    productionRecords: [
      {
        id: "prod-1",
        productionNo: "PROD-1",
        status: "生产中",
        processConfirmStatus: "待确认",
        customsConfirmStatus: "待确认",
        updatedAt: "2026-07-01T09:40:00.000Z",
        inputItems: [{ inputQuantity: 20, unit: "kg", inventoryMovementId: "mov-4" }],
        outputItems: [{ outputQuantity: 10, unit: "kg", inventoryMovementId: null, isFinalExportProduct: true }],
      },
    ],
    exportBatches: [
      {
        id: "exp-1",
        exportBatchNo: "EXP-1",
        exportStatus: "待出库",
        documentStatus: "待准备",
        customsDeclarationStatus: "待报关",
        updatedAt: "2026-07-01T09:50:00.000Z",
        items: [{ exportQuantity: 10, unit: "kg", inventoryMovementId: null }],
      },
    ],
    ...overrides,
  };
}

function makeResponseRecorder() {
  return {
    statusCode: null,
    payload: null,
    writeHead(statusCode) {
      this.statusCode = statusCode;
    },
    end(raw) {
      this.payload = JSON.parse(raw);
    },
  };
}

test("buildMobileApiResponse returns mobile response shell", () => {
  const response = buildMobileApiResponse({ ok: true }, generatedAt);

  assert.equal(response.success, true);
  assert.deepEqual(response.data, { ok: true });
  assert.equal(response.meta.dataMode, "api");
  assert.equal(response.meta.source, "main-system");
  assert.equal(response.meta.generatedAt, "2026-07-02T10:00:00.000Z");
  assert.equal(response.meta.timezone, "Asia/Tokyo");
  assert.equal(response.meta.version, "mobile-api-v1");
});

test("overview exposes dashboard fields without sensitive data", () => {
  const overview = buildMobileOverviewFromSourceData(makeSourceData());

  assert.ok(overview.projectStatus);
  assert.ok(overview.projectStatusLabel);
  assert.ok(overview.projectSummary);
  assert.equal(overview.keyMetrics.length, 6);
  assert.ok(Array.isArray(overview.todayAlerts));
  assert.ok(overview.riskSummary.total >= 2);
  assert.equal(overview.todoSummary.overdue, 1);
  assert.equal(overview.manualBalanceSummary.manualCount, 1);
  assert.equal(overview.progressSummary.totalNodes, 7);
  assert.ok(Array.isArray(overview.coordinationItems));
  assert.ok(overview.updatedAt);

  const serialized = JSON.stringify(overview);
  assert.equal(serialized.includes("private@example.com"), false);
  assert.equal(serialized.includes("10000000000"), false);
  assert.equal(serialized.includes("secret-token"), false);
  assert.equal(serialized.includes("do-not-return"), false);
  assert.equal(serialized.includes("storagePath"), false);
  assert.equal(serialized.includes("price"), false);
});

test("progress always returns seven fixed nodes and safe empty states", () => {
  const progress = buildMobileProgressFromSourceData(makeSourceData({ importBatches: [], inventoryMovements: [], outsourcingOrders: [], productionRecords: [], exportBatches: [] }));

  assert.equal(progress.title, "进料加工主链路");
  assert.equal(progress.nodes.length, 7);
  assert.deepEqual(progress.nodes.map((node) => node.nodeCode), [
    "import_arrival",
    "inbound",
    "outsource_to_partner",
    "precursor_return",
    "operator_production",
    "finished_goods_inbound",
    "export_shipment",
  ]);
  assert.equal(progress.nodes.every((node) => node.updatedAt), true);
  assert.equal(progress.completedCount, 0);
  assert.equal(progress.nodes.some((node) => node.status === "draft" || node.status === "pending"), true);
});

test("risks maps levels, sorts urgent items first, and excludes sensitive fields", () => {
  const risks = buildMobileRisksFromSourceData(makeSourceData());

  assert.ok(risks.riskSummary.total >= 2);
  assert.equal(risks.levelSummary[0].level, "P0");
  assert.equal(risks.risks[0].level, "P0");
  assert.equal(risks.risks[0].needExecutiveAttention, true);
  assert.ok(Array.isArray(risks.topRisks));
  assert.ok(risks.updatedAt);

  const serialized = JSON.stringify(risks);
  assert.equal(serialized.includes("owner@example.com"), false);
  assert.equal(serialized.includes("10000000000"), false);
  assert.equal(serialized.includes("secret-token"), false);
  assert.equal(serialized.includes("openid"), false);
});

test("todos aggregates tasks, risks, alerts and missing documents with source labels", () => {
  const source = makeSourceData({
    tasks: [
      ...makeSourceData().tasks,
      {
        id: "task-duplicate-risk",
        title: "补充外发返还计划",
        relatedEntityType: "risk",
        relatedEntityId: "risk-1",
        taskType: "外发返还",
        priority: "高",
        status: "处理中",
        dueDate: "2026-07-01T00:00:00.000Z",
        assignee: { name: "生产主管", email: "private@example.com", phone: "10000000000" },
        updatedAt: "2026-07-01T09:30:00.000Z",
      },
    ],
  });
  const todos = buildMobileTodosFromSourceData(source);

  assert.ok(todos.todoSummary.total >= 4);
  assert.ok(todos.todoSummary.overdue >= 1);
  assert.ok(Array.isArray(todos.departmentSummary));
  assert.ok(Array.isArray(todos.overdueTodos));
  assert.ok(Array.isArray(todos.weekDueTodos));
  assert.ok(Array.isArray(todos.topTodos));
  assert.ok(Array.isArray(todos.todos));
  assert.equal(todos.todos.every((item) => item.sourceType && item.sourceLabel), true);
  assert.equal(new Set(todos.todos.map((item) => item.sourceKey)).size, todos.todos.length);
  assert.ok(todos.todos.some((item) => item.sourceType === "manual_document"));
  assert.ok(todos.todos.every((item) => item.updatedAt));

  const serialized = JSON.stringify(todos);
  assert.equal(serialized.includes("private@example.com"), false);
  assert.equal(serialized.includes("10000000000"), false);
  assert.equal(serialized.includes("storagePath"), false);
  assert.equal(serialized.includes("secret-token"), false);
});

test("weekly summary returns concise internal management sections", () => {
  const weekly = buildMobileWeeklySummaryFromSourceData(makeSourceData());

  assert.ok(Array.isArray(weekly.completedItems));
  assert.ok(Array.isArray(weekly.newRisks));
  assert.ok(Array.isArray(weekly.nextWeekFocus));
  assert.ok(Array.isArray(weekly.coordinationNeeds));
  assert.ok(weekly.updatedAt);
  assert.ok(weekly.newRisks.length > 0);
  assert.ok(weekly.nextWeekFocus.length > 0);

  const serialized = JSON.stringify(weekly);
  assert.equal(serialized.includes("审批结论"), false);
  assert.equal(serialized.includes("正式周报"), false);
  assert.equal(serialized.includes("secret-token"), false);
});

test("manual balance returns internal summary without formal customs conclusions", () => {
  const manualBalance = buildMobileManualBalanceFromSourceData({
    ...makeSourceData(),
    balanceItems: [
      ...makeSourceData().balanceItems,
      {
        id: "balance-2",
        manual: { manualNo: "B-001" },
        itemKind: "product_item",
        balanceStatus: "余额为负",
        remainingQuantity: -5,
        currentStockQuantity: -5,
        updatedAt: "2026-07-01T08:45:00.000Z",
      },
    ],
  });

  assert.equal(manualBalance.manualNo, "B-001");
  assert.ok(manualBalance.status);
  assert.ok(manualBalance.statusLabel);
  assert.equal(manualBalance.bondedMaterialBalance.title, "保税料件余额摘要");
  assert.equal(manualBalance.finishedGoodsBalance.title, "成品余额摘要");
  assert.ok(Array.isArray(manualBalance.warningItems));
  assert.ok(manualBalance.warningItems.length >= 1);
  assert.ok(manualBalance.updatedAt);

  const serialized = JSON.stringify(manualBalance);
  assert.equal(serialized.includes("正式海关认定"), false);
  assert.equal(serialized.includes("报关报核结论"), false);
  assert.equal(serialized.includes("财务税务结论"), false);
  assert.equal(serialized.includes("申报依据"), false);
});

test("documents summary returns missing document status without attachment content", () => {
  const documentsSummary = buildMobileDocumentsSummaryFromSourceData(makeSourceData());

  assert.equal(documentsSummary.totalRequired, 1);
  assert.equal(documentsSummary.completed, 0);
  assert.equal(documentsSummary.missing, 1);
  assert.equal(documentsSummary.status, "warning");
  assert.ok(Array.isArray(documentsSummary.missingItems));
  assert.equal(documentsSummary.missingItems[0].departmentLabel, "关务");
  assert.ok(documentsSummary.missingItems[0].suggestedAction);
  assert.ok(documentsSummary.updatedAt);

  const serialized = JSON.stringify(documentsSummary);
  assert.equal(serialized.includes("storagePath"), false);
  assert.equal(serialized.includes("/private/file.pdf"), false);
  assert.equal(serialized.includes("内部备注不应作为附件原文返回"), false);
  assert.equal(serialized.includes("customs@example.com"), false);
});

test("source summary handles empty data without crashing", () => {
  const summary = buildMobileSourceDataSummary({
    generatedAt,
    tasks: [],
    risks: [],
    alerts: [],
    manuals: [],
    balanceItems: [],
    manualDocuments: [],
    attachments: [],
    importBatches: [],
    inventoryMovements: [],
    outsourcingOrders: [],
    productionRecords: [],
    exportBatches: [],
  });

  assert.equal(summary.overview.riskSummary.total, 0);
  assert.equal(summary.progress.nodes.length, 7);
  assert.equal(summary.risks.risks.length, 0);
  assert.equal(summary.todos.todos.length, 0);
  assert.equal(summary.weeklySummary.newRisks.length, 0);
  assert.equal(summary.manualBalance.status, "draft");
  assert.equal(summary.documentsSummary.totalRequired, 0);
});

test("handler authenticates and serves all seven mobile GET endpoints", async () => {
  const calls = [];
  const deps = {
    requireLogin: async () => {
      calls.push("login");
      return { id: "user-1", role: "admin" };
    },
    loadMobileSourceData: async () => makeSourceData(),
  };
  const paths = [
    "/api/v1/mobile/overview",
    "/api/v1/mobile/progress",
    "/api/v1/mobile/risks",
    "/api/v1/mobile/todos",
    "/api/v1/mobile/weekly-summary",
    "/api/v1/mobile/manual-balance",
    "/api/v1/mobile/documents-summary",
  ];

  for (const path of paths) {
    const res = makeResponseRecorder();
    const handled = await handleMobileApi(
      { method: "GET", headers: { authorization: "Bearer token" } },
      res,
      path,
      new URL(`http://local${path}`),
      null,
      "/api/v1",
      deps,
    );

    assert.equal(handled, true);
    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.equal(res.payload.meta.dataMode, "api");
    assert.ok(res.payload.data.updatedAt);
  }

  assert.equal(calls.length, paths.length);
});

test("handler rejects non-GET mobile requests without loading source data", async () => {
  const calls = [];
  const deps = {
    requireLogin: async () => {
      calls.push("login");
      return { id: "user-1", role: "admin" };
    },
    loadMobileSourceData: async () => {
      calls.push("load");
      return makeSourceData();
    },
  };
  const res = makeResponseRecorder();
  const handled = await handleMobileApi(
    { method: "POST", headers: { authorization: "Bearer token" } },
    res,
    "/api/v1/mobile/todos",
    new URL("http://local/api/v1/mobile/todos"),
    null,
    "/api/v1",
    deps,
  );

  assert.equal(handled, true);
  assert.equal(res.statusCode, 405);
  assert.deepEqual(calls, []);
});
