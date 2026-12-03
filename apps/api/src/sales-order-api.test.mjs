import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateSalesOrderOccupancySummary,
  DEFAULT_SALES_ORDER_PAGE_PERMISSION,
  getSalesOrderPermission,
  validateSalesOrderItemPayload,
  validateSalesOrderPayload,
} from "./sales-order-api.js";
import { DEFAULT_ROLE_PERMISSIONS } from "./access-control-data.js";

test("sales order permissions follow task 61 naming and role boundaries", () => {
  assert.equal(DEFAULT_SALES_ORDER_PAGE_PERMISSION, "page.sales-orders");
  assert.equal(getSalesOrderPermission("create"), "action.salesOrders.create");
  assert.equal(getSalesOrderPermission("itemDisable"), "action.salesOrders.itemDisable");

  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.sales-orders"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.salesOrders.itemDisable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.sales.includes("action.salesOrders.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.sales.includes("action.salesOrders.itemCreate"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.coordinator.includes("action.salesOrders.edit"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.purchase.includes("page.sales-orders"));
  assert.equal(DEFAULT_ROLE_PERMISSIONS.purchase.includes("action.salesOrders.edit"), false);
  assert.ok(DEFAULT_ROLE_PERMISSIONS.readonly.includes("page.sales-orders"));
  assert.equal(DEFAULT_ROLE_PERMISSIONS.readonly.includes("action.salesOrders.create"), false);
});

test("validateSalesOrderPayload requires order number and customer, but allows draft manual to be empty", () => {
  assert.throws(
    () => validateSalesOrderPayload({ customerId: "customer-1" }),
    /请填写销售订单编号/,
  );
  assert.throws(
    () => validateSalesOrderPayload({ orderNo: "SO-001" }),
    /请选择客户/,
  );

  assert.deepEqual(
    validateSalesOrderPayload({
      orderNo: " SO-001 ",
      customerId: "customer-1",
      projectId: "",
      manualId: "",
      plannedDeliveryDate: "2026-07-20",
      orderStatus: "",
      reviewStatus: "",
      documentStatus: "",
      priority: "",
      unit: "",
      remark: " 备注 ",
    }),
    {
      orderNo: "SO-001",
      customerId: "customer-1",
      projectId: null,
      manualId: null,
      plannedDeliveryDate: new Date("2026-07-20"),
      orderStatus: "草稿",
      reviewStatus: "未评审",
      documentStatus: "待补充",
      priority: "中",
      unit: "千克",
      remark: "备注",
    },
  );
});

test("validateSalesOrderItemPayload defaults occupied quantity and blocks invalid product quantity", () => {
  assert.throws(
    () => validateSalesOrderItemPayload({ orderQuantity: "1", unit: "千克" }),
    /请选择订单产品/,
  );
  assert.throws(
    () => validateSalesOrderItemPayload({ productItemId: "product-1", orderQuantity: "0", unit: "千克" }),
    /订单数量必须大于 0/,
  );

  assert.deepEqual(
    validateSalesOrderItemPayload({
      productItemId: "product-1",
      manualId: "",
      orderQuantity: "1200",
      occupiedQuantity: "",
      unit: "kg",
      plannedDeliveryDate: "",
      itemStatus: "",
      remark: " 明细 ",
    }),
    {
      productItemId: "product-1",
      manualId: null,
      orderQuantity: 1200,
      occupiedQuantity: 1200,
      unit: "kg",
      plannedDeliveryDate: null,
      itemStatus: "待确认",
      remark: "明细",
    },
  );
});

test("occupancy summary reports normal, near limit, exceeded, missing manual and missing balance risks", () => {
  const today = new Date("2026-07-01T00:00:00.000Z");
  const baseOrder = {
    id: "order-1",
    manualId: "manual-1",
    orderStatus: "已确认",
    documentStatus: "待补充",
    plannedDeliveryDate: "2026-07-10T00:00:00.000Z",
    exportBatches: [],
    items: [
      {
        id: "item-1",
        manualId: null,
        productItemId: "product-1",
        unit: "kg",
        occupiedQuantity: 90,
        orderQuantity: 90,
        productItem: { id: "product-1", name: "NCM-D01", includedInManual: true, isExportFinishedProduct: true },
      },
    ],
  };
  const balanceItems = [
    { manualId: "manual-1", productItemId: "product-1", remainingQuantity: 100, registeredQuantity: 100, registeredUnit: "kg", declaredExportQuantity: 0, balanceDirection: "出口" },
  ];

  const nearLimit = calculateSalesOrderOccupancySummary({ order: baseOrder, balanceItems, allOpenItems: baseOrder.items, today });
  assert.equal(nearLimit.riskLevel, "中");
  assert.ok(nearLimit.tips.some((tip) => tip.message.includes("80%")));

  const exceeded = calculateSalesOrderOccupancySummary({
    order: {
      ...baseOrder,
      items: [{ ...baseOrder.items[0], occupiedQuantity: 120, orderQuantity: 120 }],
    },
    balanceItems,
    allOpenItems: [{ ...baseOrder.items[0], occupiedQuantity: 120, orderQuantity: 120 }],
    today,
  });
  assert.equal(exceeded.riskLevel, "高");
  assert.ok(exceeded.tips.some((tip) => tip.message.includes("超过手册剩余数量")));

  const missingManual = calculateSalesOrderOccupancySummary({
    order: { ...baseOrder, manualId: null },
    balanceItems,
    allOpenItems: baseOrder.items,
    today,
  });
  assert.equal(missingManual.riskLevel, "高");
  assert.ok(missingManual.tips.some((tip) => tip.message.includes("未绑定手册")));

  const missingBalance = calculateSalesOrderOccupancySummary({
    order: {
      ...baseOrder,
      items: [{ ...baseOrder.items[0], productItemId: "product-missing" }],
    },
    balanceItems,
    allOpenItems: [{ ...baseOrder.items[0], productItemId: "product-missing" }],
    today,
  });
  assert.ok(missingBalance.tips.some((tip) => tip.message.includes("未找到对应手册余额项")));
});

test("order and handbook compare in their respective units, with genuine zero occupancy preserved", () => {
  const line = { unit: "t", orderQuantity: 1, occupiedQuantity: 0, productItemId: "P" };
  const shipment = { exportQuantity: 500, unit: "kg", inventoryMovementId: "DEMO-OUT" };
  const order = { manualId: "M", items: [line], exportBatches: [{ items: [shipment] }] };
  const balanceItems = [{ manualId: "M", productItemId: "P", remainingQuantity: 600, registeredQuantity: 600, declaredExportQuantity: 0, registeredUnit: "kg", balanceDirection: "出口" }];
  const result = calculateSalesOrderOccupancySummary({ order, balanceItems, allOpenItems: [line] });
  assert.equal(result.remainingUnshippedQuantity, 0.5);
  assert.equal(result.quantityUnit, "t");
  assert.equal(result.totalOccupiedQuantity, 0);
  assert.equal(result.riskLevel, "无");
  const over = calculateSalesOrderOccupancySummary({ order, balanceItems, allOpenItems: [{ ...line, occupiedQuantity: 0.8 }] });
  assert.equal(over.riskLevel, "高");
  const incomparable = calculateSalesOrderOccupancySummary({ order: { ...order, items: [{ ...line, unit: "箱" }] }, balanceItems });
  assert.equal(incomparable.remainingUnshippedQuantity, null);
  assert(incomparable.tips.some((tip) => tip.level === "复核"));
});

test("CASE-F01 occupancy reconciles declared postings before comparing open demand with remaining allowance", () => {
  const orderLine = { id: "line-A", salesOrderId: "order-A", productItemId: "product", manualId: "M", unit: "t",
    occupiedQuantity: 0.24, orderQuantity: 0.24 };
  const balance = { productItemId: "product", manualId: "M", registeredUnit: "kg", balanceDirection: "出口",
    registeredQuantity: 280, declaredExportQuantity: 220, remainingQuantity: 60 };
  const shipment = (id, quantity) => ({
    salesOrderItemId: orderLine.id, salesOrderItem: orderLine, productItemId: "product", unit: "kg", exportQuantity: quantity,
    exportBatch: { id, manualId: "M", salesOrderId: "order-A", customsDeclarationStatus: "已报关",
      customsConfirmedAt: "2026-10-21", customsConfirmedById: "customs", outboundDate: "2026-10-20", exportStatus: "已出库", exceptionCases: [] },
    inventoryMovementId: id + "-post", inventoryMovement: { id: id + "-post", sourceModule: "export_batches", sourceId: id,
      itemKind: "product_item", productItemId: "product", manualId: "M", unit: "kg", quantity, movementType: "出口出库",
      status: "已确认", direction: "减少", confirmedAt: "2026-10-20", affectsManualBalance: true, originalReversalRecords: [] },
  });
  const a = shipment("batch-A", 95);
  const b = shipment("batch-B", 125);
  const evaluate = ({ lines = [orderLine], shelf = balance, batches = [a, b], returns = [] } = {}) =>
    calculateSalesOrderOccupancySummary({ order: { manualId: "M", items: lines }, balanceItems: [shelf],
      allOpenItems: lines, declarationRows: batches, returns });
  const result = evaluate();
  assert.equal(result.totalOccupiedQuantity, 0.24);
  const rollup = result.occupancyByProduct[0];
  assert.deepEqual([rollup.gross, rollup.credited, rollup.outstanding, rollup.available], [240, 220, 20, 60]);
  assert.equal(result.riskLevel, "无");

  const unfiled = { ...b, exportBatch: { ...b.exportBatch, customsDeclarationStatus: "待报关",
    customsConfirmedAt: null, customsConfirmedById: null } };
  const partial = evaluate({ shelf: { ...balance, declaredExportQuantity: 95, remainingQuantity: 185 }, batches: [a, unfiled] });
  assert.equal(partial.occupancyByProduct[0].outstanding, 145);

  const zero = { ...orderLine, occupiedQuantity: 0 };
  const next = { ...orderLine, id: "line-B", occupiedQuantity: 0.02 };
  const independent = evaluate({ lines: [zero, next] }).occupancyByProduct[0];
  assert.equal(independent.gross, 20);
  assert.equal(independent.credited, 0);
  assert.equal(independent.outstanding, 20);

  for (const changed of [
    { batches: [a, { ...b, salesOrderItemId: null, salesOrderItem: null }] },
    { batches: [a, { ...b, exportBatch: { ...b.exportBatch, manualId: "OTHER" } }] },
    { batches: [a, { ...b, productItemId: "OTHER" }] },
    { batches: [a, { ...b, exportBatch: { ...b.exportBatch, salesOrderId: "OTHER" } }] },
    { batches: [a, { ...b, inventoryMovement: { ...b.inventoryMovement, quantity: 124 } }] },
    { batches: [a, { ...b, inventoryMovement: { ...b.inventoryMovement, originalReversalRecords: [{ status: "已确认" }] } }] },
    { batches: [a, { ...b, exportBatch: { ...b.exportBatch, exceptionCases: [{ nonconformingDisposition: "退货" }] } }] },
    { batches: [a, { ...b, inventoryMovementId: a.inventoryMovementId, inventoryMovement: a.inventoryMovement }] },
    { batches: [a] }, { returns: [{ manualId: "M", productItemId: "product" }] },
    { shelf: { ...balance, remainingQuantity: 50 } },
  ]) {
    const review = evaluate(changed);
    assert.equal(review.riskLevel, "待核");
    assert.equal(review.occupancyByProduct[0].outstanding, null);
    assert(!review.tips.some((tip) => tip.message.includes("超过手册剩余数量")));
  }
});
