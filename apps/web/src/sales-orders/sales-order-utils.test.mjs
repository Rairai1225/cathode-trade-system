import assert from "node:assert/strict";
import test from "node:test";

import {
  createSalesOrderForm,
  createSalesOrderItemForm,
  getOccupancyDisplayUnits,
  getOccupancyRiskClass,
  getSalesOrderActionPermission,
  mapSalesOrderFormToPayload,
  mapSalesOrderItemFormToPayload,
  SALES_ORDER_PAGE_CONFIG,
  validateSalesOrderForm,
  validateSalesOrderItemForm,
} from "./sales-order-utils.mjs";

test("sales order page config exposes route, endpoint and task 61 permissions", () => {
  assert.equal(SALES_ORDER_PAGE_CONFIG.routeKey, "sales-orders");
  assert.equal(SALES_ORDER_PAGE_CONFIG.endpoint, "/sales-orders");
  assert.equal(SALES_ORDER_PAGE_CONFIG.pagePermission, "page.sales-orders");
  assert.equal(getSalesOrderActionPermission("create"), "action.salesOrders.create");
  assert.equal(getSalesOrderActionPermission("itemDisable"), "action.salesOrders.itemDisable");
});

test("sales order form defaults support draft entry without manual binding", () => {
  assert.deepEqual(createSalesOrderForm(), {
    orderNo: "",
    customerId: "",
    projectId: "",
    manualId: "",
    buyerName: "",
    finalCustomerName: "",
    destinationCountryOrRegion: "",
    deliveryMode: "CIF",
    tradeTerm: "CIF",
    plannedDeliveryDate: "",
    orderStatus: "草稿",
    reviewStatus: "未评审",
    documentStatus: "待补充",
    priority: "中",
    ownerId: "",
    customsOwnerId: "",
    warehouseOwnerId: "",
    unit: "千克",
    remark: "",
    status: "启用",
  });
});

test("sales order validation requires order number and customer only", () => {
  assert.deepEqual(validateSalesOrderForm({ orderNo: "", customerId: "" }), ["请填写销售订单编号", "请选择客户"]);
  assert.deepEqual(validateSalesOrderForm({ orderNo: "SO-001", customerId: "customer-1" }), []);
});

test("sales order payload trims text and maps optional ids and dates", () => {
  assert.deepEqual(
    mapSalesOrderFormToPayload({
      ...createSalesOrderForm(),
      orderNo: " SO-001 ",
      customerId: "customer-1",
      projectId: "",
      manualId: "",
      buyerName: " Buyer ",
      plannedDeliveryDate: "2026-07-20",
      remark: " 备注 ",
    }),
    {
      orderNo: "SO-001",
      customerId: "customer-1",
      projectId: null,
      manualId: null,
      buyerName: "Buyer",
      finalCustomerName: null,
      destinationCountryOrRegion: null,
      deliveryMode: "CIF",
      tradeTerm: "CIF",
      plannedDeliveryDate: "2026-07-20",
      orderStatus: "草稿",
      reviewStatus: "未评审",
      documentStatus: "待补充",
      priority: "中",
      ownerId: null,
      customsOwnerId: null,
      warehouseOwnerId: null,
      unit: "千克",
      remark: "备注",
      status: "启用",
    },
  );
});

test("sales order item defaults and validation keep occupied quantity explicit", () => {
  assert.deepEqual(createSalesOrderItemForm({ manualId: "manual-1" }), {
    productItemId: "",
    manualId: "manual-1",
    orderQuantity: "",
    occupiedQuantity: "",
    unit: "千克",
    specificationNote: "",
    customerRequirementNote: "",
    plannedDeliveryDate: "",
    itemStatus: "待确认",
    remark: "",
    status: "启用",
  });
  assert.deepEqual(validateSalesOrderItemForm({ productItemId: "", orderQuantity: "0", unit: "" }), [
    "请选择订单产品",
    "订单数量必须大于 0",
    "请填写单位",
  ]);
});

test("sales order item payload defaults occupied quantity to order quantity", () => {
  assert.deepEqual(
    mapSalesOrderItemFormToPayload({
      ...createSalesOrderItemForm(),
      productItemId: "product-1",
      manualId: "",
      orderQuantity: "100",
      occupiedQuantity: "",
      unit: "kg",
      specificationNote: " 规格 ",
    }),
    {
      productItemId: "product-1",
      manualId: null,
      orderQuantity: 100,
      occupiedQuantity: 100,
      unit: "kg",
      specificationNote: "规格",
      customerRequirementNote: null,
      plannedDeliveryDate: null,
      itemStatus: "待确认",
      remark: null,
      status: "启用",
    },
  );
});

test("occupancy risk class maps high, medium and low risk levels", () => {
  assert.equal(getOccupancyRiskClass("高"), "status-badge danger");
  assert.equal(getOccupancyRiskClass("中"), "status-badge warning");
  assert.equal(getOccupancyRiskClass("低"), "status-badge");
  assert.equal(getOccupancyRiskClass("无"), "status-badge success");
});

test("summary labels only use units supported by the displayed source rows", () => {
  const summaryUnits = (items, shippedQuantity = 0) =>
    getOccupancyDisplayUnits({ items, unit: "kg", occupancySummary: { shippedQuantity } });
  assert.deepEqual(summaryUnits([{ unit: "kg" }, { unit: "t", status: "停用" }]), { orderUnit: "kg", balanceUnit: "kg" });
  assert.deepEqual(summaryUnits([{ unit: "kg" }, { unit: "t" }]), { orderUnit: "", balanceUnit: "" });
  assert.deepEqual(summaryUnits([{ unit: "kg" }, { unit: "t" }], 2), { orderUnit: "", balanceUnit: "" });
  assert.deepEqual(summaryUnits([{ unit: "" }]), { orderUnit: "", balanceUnit: "" });
  assert.deepEqual(summaryUnits([{ unit: "t" }], 2), { orderUnit: "t", balanceUnit: "单位待核" });
});

test("a reconciled mixed-unit order uses the API total unit for sales and outbound figures", () => {
  assert.deepEqual(getOccupancyDisplayUnits({
    items: [{ unit: "t" }, { unit: "kg" }],
    occupancySummary: { quantityUnit: "t", shippedQuantity: 0.5 },
  }), { orderUnit: "t", balanceUnit: "t" });
});
