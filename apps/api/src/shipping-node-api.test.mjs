import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  buildShippingNodeListWhere,
  buildShippingNodeSummary,
  calculateShippingNodeState,
  getShippingNodePermission,
  serializeShippingNode,
  validateMergedShippingNode,
  validateShippingNodePayload,
} = require("./shipping-node-api.js");
const { DEFAULT_ROLE_PERMISSIONS } = require("./access-control-data.js");

const basePayload = {
  nodeNo: "SN-MY-202607-001-01",
  shipmentRefNo: "SHIP-MY-202607-001",
  salesOrderExportRouteId: "route-1",
  nodeType: "booking_confirmed",
  nodeName: "演示市场甲直出订舱确认",
  legType: "international_main_carriage",
  sequence: 1,
  nodeStatus: "已完成",
  plannedAt: "2026-07-10T08:00:00.000Z",
  actualAt: "2026-07-10T07:00:00.000Z",
  responsibleDepartment: "海外业务部",
  responsibleParty: "海运货代",
};

test("shipping node permissions follow task 72 role boundaries", () => {
  assert.equal(getShippingNodePermission("view"), "page.shipping-nodes");
  assert.equal(getShippingNodePermission("create"), "action.shippingNodes.create");
  assert.equal(getShippingNodePermission("edit"), "action.shippingNodes.edit");
  assert.equal(getShippingNodePermission("disable"), "action.shippingNodes.disable");
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.shippingNodes.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.coordinator.includes("action.shippingNodes.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.sales.includes("action.shippingNodes.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.customs.includes("action.shippingNodes.edit"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.shippingNodes.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.readonly.includes("page.shipping-nodes"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.readonly.some((code) => code.startsWith("action.shippingNodes.")));
});

test("shipping node create payload normalizes defaults and required fields", () => {
  const result = validateShippingNodePayload(basePayload, { mode: "create" });
  assert.equal(result.nodeNo, basePayload.nodeNo);
  assert.equal(result.sequence, 1);
  assert.equal(result.status, "启用");
  assert.equal(result.timeZone, "Asia/Shanghai");
  assert.equal(result.riskLevel, "低");
  assert.equal(result.isCritical, false);
  assert.deepEqual(result.plannedAt, new Date(basePayload.plannedAt));
});

test("shipping node validation enforces status and responsibility rules", () => {
  assert.throws(
    () => validateMergedShippingNode({ nodeStatus: "已完成", actualAt: null, responsibleParty: "货代" }),
    /必须填写实际时间/,
  );
  assert.throws(
    () => validateMergedShippingNode({ nodeStatus: "已延期", delayReason: null, responsibleParty: "货代" }),
    /必须填写延期原因/,
  );
  assert.throws(
    () => validateMergedShippingNode({ nodeStatus: "待确认", responsibleUserId: null, responsibleParty: null }),
    /至少填写一项/,
  );
  assert.throws(
    () => validateShippingNodePayload({ ...basePayload, sequence: 0 }, { mode: "create" }),
    /正整数/,
  );
});

test("shipping node number is immutable during edit", () => {
  assert.throws(
    () => validateShippingNodePayload({ nodeNo: "SN-CHANGED" }, { mode: "update", existing: { nodeNo: basePayload.nodeNo } }),
    /创建后不可修改/,
  );
});

test("shipping node state calculates overdue upcoming and signed delay", () => {
  const now = new Date("2026-07-10T12:00:00.000Z");
  const overdue = calculateShippingNodeState(
    { plannedAt: new Date("2026-07-09T12:00:00.000Z"), actualAt: null, nodeStatus: "待确认", status: "启用", deletedAt: null },
    { now },
  );
  assert.equal(overdue.isOverdue, true);
  assert.equal(overdue.delayMinutesCalculated, 1440);
  assert.equal(overdue.delayDaysCalculated, 1);

  const upcoming = calculateShippingNodeState(
    { plannedAt: new Date("2026-07-12T12:00:00.000Z"), actualAt: null, nodeStatus: "未开始", status: "启用", deletedAt: null },
    { now },
  );
  assert.equal(upcoming.isUpcoming, true);

  const early = calculateShippingNodeState(
    { plannedAt: new Date("2026-07-10T12:00:00.000Z"), actualAt: new Date("2026-07-10T10:00:00.000Z"), nodeStatus: "已完成", status: "启用", deletedAt: null },
    { now },
  );
  assert.equal(early.delayMinutesCalculated, -120);
});

test("shipping node list where supports relation, overdue, and keyword filters", () => {
  const url = new URL("http://localhost/api/v1/shipping-nodes?keyword=演示市场甲&salesOrderExportRouteId=route-1&overdue=true");
  const where = buildShippingNodeListWhere(url, new Date("2026-07-10T12:00:00.000Z"));
  assert.ok(Array.isArray(where.AND));
  assert.ok(where.AND.some((item) => item.salesOrderExportRouteId === "route-1"));
  assert.ok(where.AND.some((item) => Array.isArray(item.OR)));
  assert.ok(where.AND.some((item) => item.plannedAt?.lt));
});

test("shipping node serialization returns controlled relation summaries", () => {
  const item = serializeShippingNode({
    id: "node-1",
    ...validateShippingNodePayload(basePayload, { mode: "create" }),
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    salesOrderExportRoute: {
      id: "route-1",
      routeNo: "DEMO-ROUTE-DIRECT-001",
      routeName: "演示市场甲直出",
      routeType: "direct_export",
      routeStatus: "待确认",
      destinationCountry: "演示市场甲",
      tradeTerm: "CIF",
    },
    exportBatch: { id: "batch-1", exportBatchNo: "EXP-202606-001", exportStatus: "待出库" },
    carrier: { id: "carrier-1", carrierCode: "CAR-SEA-001", carrierName: "海运货代" },
    responsibleUser: { id: "user-1", name: "张业务", email: "sales@example.com" },
    creator: null,
    updater: null,
  });
  assert.equal(item.salesOrderExportRoute.routeNo, "DEMO-ROUTE-DIRECT-001");
  assert.equal(item.exportBatch.exportBatchNo, "EXP-202606-001");
  assert.deepEqual(item.carrier, { id: "carrier-1", code: "CAR-SEA-001", name: "海运货代", transportMode: undefined });
  assert.ok(Array.isArray(item.riskFlags));
});

test("shipping node summary counts active, overdue, delayed, and responsibility gaps", () => {
  const now = new Date("2026-07-10T12:00:00.000Z");
  const common = {
    status: "启用",
    deletedAt: null,
    salesOrderExportRoute: null,
    exportBatch: null,
    carrier: null,
    responsibleUser: null,
    creator: null,
    updater: null,
    isCritical: true,
    riskLevel: "低",
    shipmentRefNo: "SHIP-1",
    legType: "international_main_carriage",
    nodeType: "customs_cutoff",
  };
  const summary = buildShippingNodeSummary(
    [
      { ...common, id: "1", nodeNo: "N1", nodeName: "截关", sequence: 1, plannedAt: new Date("2026-07-09T12:00:00Z"), nodeStatus: "待确认", responsibleUserId: null },
      { ...common, id: "2", nodeNo: "N2", nodeName: "延期", sequence: 2, plannedAt: new Date("2026-07-11T12:00:00Z"), nodeStatus: "已延期", responsibleUserId: "u1" },
      { ...common, id: "3", nodeNo: "N3", nodeName: "停用", sequence: 3, plannedAt: new Date(), nodeStatus: "未开始", status: "停用", deletedAt: new Date(), responsibleUserId: null },
    ],
    now,
  );
  assert.equal(summary.total, 3);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.delayedCount, 1);
  assert.equal(summary.withoutResponsibleUserCount, 1);
});
