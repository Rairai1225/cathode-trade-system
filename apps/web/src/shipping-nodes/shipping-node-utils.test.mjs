import assert from "node:assert/strict";
import test from "node:test";

import {
  SHIPPING_NODE_BOUNDARY_TEXT,
  SHIPPING_NODE_DISABLE_CONFIRM_TEXT,
  createShippingNodeForm,
  displayShippingValue,
  getLegTypeLabel,
  getNodeTypeLabel,
  getShippingNodeActionPermission,
  getShippingNodeSaveWarnings,
  mapShippingNodeFormToPayload,
  normalizeShippingSummary,
  validateShippingNodeForm,
} from "./shipping-node-utils.mjs";

test("shipping node labels and empty values are stable", () => {
  assert.equal(getNodeTypeLabel("customs_cutoff"), "截关");
  assert.equal(getNodeTypeLabel("vessel_departed"), "已开船");
  assert.equal(getLegTypeLabel("domestic_precarriage"), "国内前段运输");
  assert.equal(displayShippingValue(""), "—");
});

test("shipping summary tolerates missing API fields", () => {
  const summary = normalizeShippingSummary({ total: 6, completedCount: 1 });
  assert.equal(summary.total, 6);
  assert.equal(summary.overdueCount, 0);
  assert.deepEqual(summary.nextCriticalNodes, []);
});

test("shipping form validates required and state-dependent fields", () => {
  const empty = createShippingNodeForm();
  assert.ok(validateShippingNodeForm(empty).length > 5);

  const valid = {
    ...empty,
    nodeNo: "SN-1",
    shipmentRefNo: "SHIP-1",
    salesOrderExportRouteId: "route-1",
    nodeName: "开船",
    plannedAt: "2026-07-12T10:00",
    responsibleDepartment: "业务",
    responsibleParty: "货代",
  };
  assert.deepEqual(validateShippingNodeForm(valid), []);
  assert.match(validateShippingNodeForm({ ...valid, nodeStatus: "已完成", actualAt: "" }).join(" "), /实际时间/);
  assert.match(validateShippingNodeForm({ ...valid, nodeStatus: "已延期", delayReason: "" }).join(" "), /延期原因/);
});

test("shipping form payload preserves dates, booleans, and immutable node number", () => {
  const form = {
    ...createShippingNodeForm(),
    nodeNo: "SN-1",
    sequence: "2",
    plannedAt: "2026-07-12T10:00",
    isCritical: true,
  };
  const createPayload = mapShippingNodeFormToPayload(form);
  assert.equal(createPayload.nodeNo, "SN-1");
  assert.equal(createPayload.sequence, 2);
  assert.equal(createPayload.isCritical, true);
  assert.match(createPayload.plannedAt, /^2026-07-12T/);
  const updatePayload = mapShippingNodeFormToPayload(form, { editing: true });
  assert.equal(Object.hasOwn(updatePayload, "nodeNo"), false);
});

test("shipping warnings and boundaries remain non-automatic", () => {
  const warnings = getShippingNodeSaveWarnings(
    { ...createShippingNodeForm(), nodeType: "booking_confirmed", riskLevel: "高" },
    { routeStatus: "待确认" },
  );
  assert.ok(warnings.some((item) => item.includes("未选择出口批次")));
  assert.ok(warnings.some((item) => item.includes("订舱号")));
  assert.match(SHIPPING_NODE_BOUNDARY_TEXT, /不等于出口批次已出库/);
  assert.match(SHIPPING_NODE_DISABLE_CONFIRM_TEXT, /不会修改出口路径/);
});

test("shipping node action permissions are dedicated and readonly-safe", () => {
  assert.equal(getShippingNodeActionPermission("create"), "action.shippingNodes.create");
  assert.equal(getShippingNodeActionPermission("edit"), "action.shippingNodes.edit");
  assert.equal(getShippingNodeActionPermission("disable"), "action.shippingNodes.disable");
});
