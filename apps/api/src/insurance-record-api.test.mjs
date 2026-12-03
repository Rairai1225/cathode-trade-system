import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  INSURANCE_RECORD_BOUNDARY_NOTE,
  buildReferenceData,
  buildInsuranceRecordListWhere,
  buildInsuranceRecordSummary,
  buildMissingDocumentFlags,
  buildTradeTermInsuranceHint,
  calculateInsuranceRecordState,
  getInsuranceRecordPermission,
  serializeInsuranceRecord,
  validateInsuranceRecordPayload,
  validateMergedInsuranceRecord,
} = require("./insurance-record-api.js");
const { DEFAULT_ROLE_PERMISSIONS } = require("./access-control-data.js");

const basePayload = {
  insuranceRecordNo: "INS-MY-202607-TEST",
  salesOrderExportRouteId: "route-1",
  insuranceType: "marine_cargo",
  insuranceStatus: "待投保",
  documentStatus: "准备中",
  claimStatus: "无索赔",
  responsibleDepartment: "业务",
  insuranceResponsibleParty: "业务 / 物流协同",
};

function createSerializedItem(overrides = {}) {
  return {
    id: "insurance-1",
    ...validateInsuranceRecordPayload(basePayload, { mode: "create" }),
    salesOrderExportRouteNoSnapshot: "DEMO-ROUTE-DIRECT-001",
    exportBatchId: null,
    exportBatchNoSnapshot: null,
    shippingNodeId: null,
    shippingNodeNoSnapshot: null,
    shipmentRefNoSnapshot: "SHIP-MY-202607-001",
    responsibleUserId: null,
    createdById: null,
    updatedById: null,
    deletedAt: null,
    createdAt: new Date("2026-07-10T00:00:00Z"),
    updatedAt: new Date("2026-07-10T00:00:00Z"),
    salesOrderExportRoute: {
      id: "route-1",
      routeNo: "DEMO-ROUTE-DIRECT-001",
      routeName: "运营工厂直出演示市场甲工厂路径",
      routeType: "direct_export",
      routeStatus: "待确认",
      destinationCountry: "演示市场甲",
      tradeTerm: "CIF",
    },
    exportBatch: null,
    shippingNode: null,
    responsibleUser: null,
    creator: null,
    updater: null,
    ...overrides,
  };
}

test("insurance permissions follow task 73A role boundaries", () => {
  assert.equal(getInsuranceRecordPermission("view"), "page.insurance-records");
  assert.equal(getInsuranceRecordPermission("create"), "action.insuranceRecords.create");
  assert.equal(getInsuranceRecordPermission("edit"), "action.insuranceRecords.edit");
  assert.equal(getInsuranceRecordPermission("disable"), "action.insuranceRecords.disable");

  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.insuranceRecords.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.coordinator.includes("action.insuranceRecords.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.sales.includes("action.insuranceRecords.create"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.sales.includes("action.insuranceRecords.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.customs.includes("action.insuranceRecords.edit"));
  for (const role of ["finance", "warehouse", "executive", "quality", "production", "purchase", "readonly"]) {
    assert.ok(DEFAULT_ROLE_PERMISSIONS[role].includes("page.insurance-records"), `${role} 应有查看权限`);
    assert.ok(!DEFAULT_ROLE_PERMISSIONS[role].some((code) => code.startsWith("action.insuranceRecords.")), `${role} 应保持只读`);
  }
});

test("create payload normalizes defaults and Decimal inputs", () => {
  const result = validateInsuranceRecordPayload(
    { ...basePayload, insuredAmount: "110000", insuredCurrency: "USD", coverageRate: "110", isCritical: true },
    { mode: "create" },
  );
  assert.equal(result.status, "启用");
  assert.equal(result.riskLevel, "低");
  assert.equal(result.insuredAmount, 110000);
  assert.equal(result.coverageRate, 110);
  assert.equal(result.isCritical, true);
});

test("insurance record number is immutable", () => {
  assert.throws(
    () => validateInsuranceRecordPayload({ insuranceRecordNo: "INS-CHANGED" }, { mode: "update", existing: { insuranceRecordNo: basePayload.insuranceRecordNo } }),
    /创建后不可修改/,
  );
});

test("responsible user or responsible party is required", () => {
  assert.throws(
    () => validateMergedInsuranceRecord({ ...validateInsuranceRecordPayload(basePayload, { mode: "create" }), insuranceResponsibleParty: null }),
    /至少填写一项/,
  );
});

test("insured status requires insurer amount currency applicant and insured party", () => {
  const common = {
    ...validateInsuranceRecordPayload(basePayload, { mode: "create" }),
    insuranceStatus: "已投保",
  };
  assert.throws(() => validateMergedInsuranceRecord(common), /保险公司/);
  assert.throws(() => validateMergedInsuranceRecord({ ...common, insurerName: "示例保险公司" }), /保险金额/);
  assert.throws(
    () => validateMergedInsuranceRecord({ ...common, insurerName: "示例保险公司", insuredAmount: 100, insuredCurrency: "USD" }),
    /投保人/,
  );
  assert.doesNotThrow(() =>
    validateMergedInsuranceRecord({
      ...common,
      insurerName: "示例保险公司",
      insuredAmount: 100,
      insuredCurrency: "USD",
      applicantParty: "投保人",
      insuredParty: "被保险人",
    }),
  );
});

test("policy issued and in-force statuses enforce policy and coverage fields", () => {
  const insured = {
    ...validateInsuranceRecordPayload(basePayload, { mode: "create" }),
    insuranceStatus: "保单已出",
    insurerName: "示例保险公司",
    insuredAmount: 100,
    insuredCurrency: "USD",
    applicantParty: "投保人",
    insuredParty: "被保险人",
  };
  assert.throws(() => validateMergedInsuranceRecord(insured), /保单号/);
  assert.throws(() => validateMergedInsuranceRecord({ ...insured, policyNo: "POL-1" }), /签发时间/);
  assert.throws(
    () => validateMergedInsuranceRecord({ ...insured, insuranceStatus: "已生效", policyNo: "POL-1", policyIssuedAt: new Date() }),
    /保险起止时间/,
  );
});

test("amounts require matching currency and valid ranges", () => {
  assert.throws(
    () => validateInsuranceRecordPayload({ ...basePayload, insuredAmount: 0, insuredCurrency: "USD" }, { mode: "create" }),
    /必须大于 0/,
  );
  assert.throws(
    () => validateInsuranceRecordPayload({ ...basePayload, premiumAmount: -1, premiumCurrency: "USD" }, { mode: "create" }),
    /不能小于 0/,
  );
  assert.throws(
    () => validateMergedInsuranceRecord({ ...validateInsuranceRecordPayload(basePayload, { mode: "create" }), insuredAmount: 100 }),
    /必须同时填写/,
  );
});

test("coverage start cannot be after coverage end", () => {
  assert.throws(
    () =>
      validateMergedInsuranceRecord({
        ...validateInsuranceRecordPayload(basePayload, { mode: "create" }),
        coverageStartAt: new Date("2026-07-20T00:00:00Z"),
        coverageEndAt: new Date("2026-07-19T00:00:00Z"),
      }),
    /不能晚于/,
  );
});

test("non-empty claim status requires claim note", () => {
  assert.throws(
    () => validateMergedInsuranceRecord({ ...validateInsuranceRecordPayload(basePayload, { mode: "create" }), claimStatus: "索赔中" }),
    /索赔说明/,
  );
});

function referenceDb({ route, batch = null, node = null, user = null } = {}) {
  return {
    salesOrderExportRoute: { findFirst: async () => route },
    exportBatch: { findFirst: async () => batch },
    shippingNode: { findFirst: async () => node },
    user: { findFirst: async () => user },
  };
}

test("reference validation blocks missing and closed routes", async () => {
  await assert.rejects(() => buildReferenceData({ salesOrderExportRouteId: "route-1" }, null, referenceDb()), /不存在或已停用/);
  await assert.rejects(
    () => buildReferenceData({ salesOrderExportRouteId: "route-1" }, null, referenceDb({ route: { id: "route-1", routeNo: "R1", routeStatus: "取消" } })),
    /已取消或异常关闭/,
  );
});

test("reference validation blocks invalid, unlinked, closed and mismatched batches", async () => {
  const route = { id: "route-1", routeNo: "R1", routeStatus: "待确认" };
  const base = { salesOrderExportRouteId: route.id, exportBatchId: "batch-1" };
  await assert.rejects(() => buildReferenceData(base, null, referenceDb({ route })), /出口批次不存在/);
  await assert.rejects(
    () => buildReferenceData(base, null, referenceDb({ route, batch: { id: "batch-1", exportStatus: "异常", salesOrderExportRouteId: route.id } })),
    /已异常、取消或作废/,
  );
  await assert.rejects(
    () => buildReferenceData(base, null, referenceDb({ route, batch: { id: "batch-1", exportStatus: "待出库", salesOrderExportRouteId: null } })),
    /请先在出口批次中选择来源出口路径/,
  );
  await assert.rejects(
    () => buildReferenceData(base, null, referenceDb({ route, batch: { id: "batch-1", exportStatus: "待出库", salesOrderExportRouteId: "route-2" } })),
    /来源路径与保险记录路径不一致/,
  );
});

test("reference validation blocks invalid or inconsistent shipping nodes", async () => {
  const route = { id: "route-1", routeNo: "R1", routeStatus: "待确认" };
  const batch = { id: "batch-1", exportBatchNo: "EXP-1", exportStatus: "待出库", salesOrderExportRouteId: route.id };
  const base = { salesOrderExportRouteId: route.id, exportBatchId: batch.id, shippingNodeId: "node-1" };
  await assert.rejects(() => buildReferenceData(base, null, referenceDb({ route, batch })), /船务节点不存在/);
  await assert.rejects(
    () => buildReferenceData(base, null, referenceDb({ route, batch, node: { id: "node-1", salesOrderExportRouteId: "route-2" } })),
    /船务节点路径与保险记录路径不一致/,
  );
  await assert.rejects(
    () => buildReferenceData(base, null, referenceDb({ route, batch, node: { id: "node-1", salesOrderExportRouteId: route.id, exportBatchId: "batch-2" } })),
    /船务节点关联批次与保险记录出口批次不一致/,
  );
});

test("reference snapshots are authoritative and path-level preparation remains supported", async () => {
  const route = { id: "route-1", routeNo: "ROUTE-1", routeStatus: "待确认" };
  const pathLevel = await buildReferenceData(
    { salesOrderExportRouteId: route.id, shipmentRefNoSnapshot: "SHIP-PATH-1" },
    null,
    referenceDb({ route }),
  );
  assert.deepEqual(pathLevel, {
    salesOrderExportRouteNoSnapshot: "ROUTE-1",
    exportBatchNoSnapshot: null,
    shippingNodeNoSnapshot: null,
    shipmentRefNoSnapshot: "SHIP-PATH-1",
  });

  const batch = { id: "batch-1", exportBatchNo: "EXP-1", exportStatus: "待出库", salesOrderExportRouteId: route.id };
  const node = { id: "node-1", nodeNo: "SN-1", shipmentRefNo: "SHIP-1", salesOrderExportRouteId: route.id, exportBatchId: batch.id };
  const linked = await buildReferenceData(
    { salesOrderExportRouteId: route.id, exportBatchId: batch.id, shippingNodeId: node.id },
    null,
    referenceDb({ route, batch, node }),
  );
  assert.equal(linked.exportBatchNoSnapshot, "EXP-1");
  assert.equal(linked.shippingNodeNoSnapshot, "SN-1");
  assert.equal(linked.shipmentRefNoSnapshot, "SHIP-1");
});

test("expiration state returns signed days and seven-day alert", () => {
  const now = new Date("2026-07-10T00:00:00Z");
  const expiring = calculateInsuranceRecordState(
    { status: "启用", deletedAt: null, insuranceStatus: "已生效", coverageEndAt: new Date("2026-07-15T12:00:00Z") },
    { now },
  );
  assert.equal(expiring.isExpired, false);
  assert.equal(expiring.isExpiringSoon, true);
  assert.equal(expiring.daysUntilExpiry, 5.5);

  const expired = calculateInsuranceRecordState(
    { status: "启用", deletedAt: null, insuranceStatus: "已生效", coverageEndAt: new Date("2026-07-09T00:00:00Z") },
    { now },
  );
  assert.equal(expired.isExpired, true);
  assert.equal(expired.daysUntilExpiry, -1);
});

test("coverage window reports departure and arrival gaps", () => {
  const state = calculateInsuranceRecordState(
    {
      status: "启用",
      deletedAt: null,
      insuranceStatus: "已生效",
      coverageStartAt: new Date("2026-07-14T00:00:00Z"),
      coverageEndAt: new Date("2026-07-18T00:00:00Z"),
    },
    {
      now: new Date("2026-07-10T00:00:00Z"),
      coverageWindow: {
        plannedDepartureAt: new Date("2026-07-13T00:00:00Z"),
        plannedArrivalAt: new Date("2026-07-20T00:00:00Z"),
      },
    },
  );
  assert.equal(state.coveragePeriodRisk.length, 2);
});

test("CIF and CIP pending records return internal review hint", () => {
  assert.match(buildTradeTermInsuranceHint(createSerializedItem()), /CIF\/CIP/);
  assert.equal(
    buildTradeTermInsuranceHint(createSerializedItem({ salesOrderExportRoute: { tradeTerm: "FOB" } })),
    null,
  );
});

test("document flags identify policy reference and document gaps", () => {
  const flags = buildMissingDocumentFlags({ insuranceStatus: "保单已出", documentStatus: "准备中", policyNo: "POL-1" });
  assert.ok(flags.includes("缺少保单资料引用"));
  assert.ok(flags.includes("保单已出但资料尚未齐全"));
});

test("list filters support relations, expiry, text and keyword", () => {
  const url = new URL(
    "http://localhost/api/v1/insurance-records?keyword=演示市场甲&salesOrderExportRouteId=route-1&expired=true&insurerName=示例",
  );
  const where = buildInsuranceRecordListWhere(url, new Date("2026-07-10T00:00:00Z"));
  assert.ok(Array.isArray(where.AND));
  assert.ok(where.AND.some((item) => item.salesOrderExportRouteId === "route-1"));
  assert.ok(where.AND.some((item) => item.insurerName?.contains === "示例"));
  assert.ok(where.AND.some((item) => item.coverageEndAt?.lt));
  assert.ok(where.AND.some((item) => Array.isArray(item.OR)));
});

test("serialization returns controlled relations, numbers and boundary note", () => {
  const serialized = serializeInsuranceRecord(
    createSerializedItem({
      insuredAmount: "110000",
      insuredCurrency: "USD",
      coverageRate: "110",
      exportBatch: { id: "batch-1", exportBatchNo: "EXP-1", exportStatus: "待出库" },
      shippingNode: { id: "node-1", nodeNo: "SN-1", shipmentRefNo: "SHIP-1", nodeType: "vessel_departed", nodeName: "开船" },
      responsibleUser: { id: "user-1", name: "业务用户", email: "sales@example.com" },
    }),
    { now: new Date("2026-07-10T00:00:00Z") },
  );
  assert.equal(serialized.insuredAmount, 110000);
  assert.equal(serialized.salesOrderExportRoute.routeNo, "DEMO-ROUTE-DIRECT-001");
  assert.equal(serialized.exportBatch.exportBatchNo, "EXP-1");
  assert.equal(serialized.shippingNode.nodeNo, "SN-1");
  assert.equal(serialized.responsibleUser.email, "sales@example.com");
  assert.equal(serialized.boundaryNote, INSURANCE_RECORD_BOUNDARY_NOTE);
});

test("summary counts active statuses and groups money by currency without FX", () => {
  const activeA = createSerializedItem({
    id: "a",
    insuranceStatus: "已生效",
    insuredAmount: "100",
    insuredCurrency: "USD",
    premiumAmount: "2",
    premiumCurrency: "USD",
    coverageEndAt: new Date("2026-07-15T00:00:00Z"),
    policyNo: "POL-A",
    policyIssuedAt: new Date("2026-07-09T00:00:00Z"),
    documentStatus: "已齐全",
  });
  const activeB = createSerializedItem({
    id: "b",
    insuranceStatus: "待投保",
    insuredAmount: "200",
    insuredCurrency: "CNY",
    riskLevel: "高",
  });
  const disabled = createSerializedItem({ id: "c", status: "停用", deletedAt: new Date(), insuredAmount: "999", insuredCurrency: "USD" });
  const now = new Date("2026-07-10T00:00:00Z");
  const items = [activeA, activeB, disabled];
  const serialized = items.map((item) => serializeInsuranceRecord(item, { now }));
  const summary = buildInsuranceRecordSummary(items, serialized, now);
  assert.equal(summary.total, 3);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.inForceCount, 1);
  assert.equal(summary.pendingInsuranceCount, 1);
  assert.equal(summary.highRiskCount, 1);
  assert.deepEqual(summary.insuredAmountByCurrency, { USD: 100, CNY: 200 });
  assert.deepEqual(summary.premiumAmountByCurrency, { USD: 2 });
});
