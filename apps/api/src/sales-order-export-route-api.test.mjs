import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE,
  buildSalesOrderExportRouteListWhere,
  buildSalesOrderExportRouteSummary,
  calculateRouteExecutionSummary,
  serializeLinkedExportBatch,
  getSalesOrderExportRoutePermission,
  serializeSalesOrderExportRoute,
  validateSalesOrderExportRoutePayload,
} = require("./sales-order-export-route-api.js");
const { DEFAULT_ROLE_PERMISSIONS } = require("./access-control-data.js");

test("sales order export route permissions follow task 71B boundaries", () => {
  assert.equal(getSalesOrderExportRoutePermission("view"), "page.sales-order-export-routes");
  assert.equal(getSalesOrderExportRoutePermission("create"), "action.salesOrderExportRoutes.create");
  assert.equal(getSalesOrderExportRoutePermission("edit"), "action.salesOrderExportRoutes.edit");
  assert.equal(getSalesOrderExportRoutePermission("disable"), "action.salesOrderExportRoutes.disable");
  assert.equal(getSalesOrderExportRoutePermission("confirm"), "action.salesOrderExportRoutes.confirm");
  assert.equal(getSalesOrderExportRoutePermission("cancel"), "action.salesOrderExportRoutes.cancel");

  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.sales-order-export-routes"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.salesOrderExportRoutes.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.sales.includes("action.salesOrderExportRoutes.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.sales.includes("action.salesOrderExportRoutes.edit"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.sales.includes("action.salesOrderExportRoutes.cancel"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.coordinator.includes("action.salesOrderExportRoutes.edit"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.customs.includes("action.salesOrderExportRoutes.edit"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("page.sales-order-export-routes"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.production.includes("page.sales-order-export-routes"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.quality.includes("page.sales-order-export-routes"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.finance.includes("page.sales-order-export-routes"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.readonly.includes("page.sales-order-export-routes"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.readonly.some((code) => code.startsWith("action.salesOrderExportRoutes.")));
});

test("validateSalesOrderExportRoutePayload enforces first-version required fields", () => {
  assert.throws(
    () => validateSalesOrderExportRoutePayload({ routeNo: "ROUTE-001" }),
    /请选择销售订单/,
  );
  assert.throws(
    () => validateSalesOrderExportRoutePayload({ salesOrderId: "so-1", routeNo: "" }),
    /请填写路径编号/,
  );
  assert.throws(
    () =>
      validateSalesOrderExportRoutePayload({
        salesOrderId: "so-1",
        routeNo: "ROUTE-001",
        routeName: "直出路径",
        routeType: "direct_export",
        routeStatus: "待确认",
        plannedQuantity: "0",
        unit: "千克",
        sellerEntity: "运营工厂",
        buyerEntity: "演示市场甲客户",
        destinationCountry: "演示市场甲",
        tradeTerm: "CIF",
        plannedExportDate: "2026-07-20",
        documentResponsibleParty: "运营工厂关务",
        complianceNote: "内部路径留痕。",
      }),
    /计划数量必须大于 0/,
  );
});

test("validateSalesOrderExportRoutePayload normalizes create and update payloads", () => {
  const createPayload = validateSalesOrderExportRoutePayload({
    salesOrderId: "so-1",
    salesOrderItemId: "",
    projectId: "project-1",
    manualId: "",
    productItemId: "product-1",
    routeNo: " DEMO-ROUTE-DIRECT-001 ",
    routeName: " 运营工厂直出演示市场甲工厂路径 ",
    routeType: "direct_export",
    routeStatus: "",
    plannedQuantity: "800",
    executedQuantity: "",
    unit: "千克",
    plannedDeliveryDate: "",
    plannedExportDate: "2026-07-20",
    sellerEntity: "运营工厂",
    buyerEntity: "演示市场甲客户",
    destinationCountry: "演示市场甲",
    tradeTerm: "CIF",
    documentResponsibleParty: "运营工厂关务 / 业务协同",
    complianceNote: "仅作内部出口路径留痕。",
    riskTagsJson: ["单证待确认", "OQC待放行"],
  });

  assert.equal(createPayload.routeNo, "DEMO-ROUTE-DIRECT-001");
  assert.equal(createPayload.routeStatus, "待确认");
  assert.equal(createPayload.status, "启用");
  assert.equal(createPayload.salesOrderItemId, null);
  assert.equal(createPayload.manualId, null);
  assert.equal(createPayload.plannedQuantity, 800);
  assert.equal(createPayload.executedQuantity, 0);
  assert.equal(createPayload.remainingQuantitySnapshot, 800);
  assert.deepEqual(createPayload.plannedDeliveryDate, null);
  assert.deepEqual(createPayload.plannedExportDate, new Date("2026-07-20"));
  assert.equal(createPayload.riskTagsJson, JSON.stringify(["单证待确认", "OQC待放行"]));

  assert.throws(
    () => validateSalesOrderExportRoutePayload({ routeNo: "ROUTE-002" }, { mode: "update", existing: { routeNo: "ROUTE-001" } }),
    /路径编号创建后不可修改/,
  );

  const updatePayload = validateSalesOrderExportRoutePayload(
    {
      routeName: "更新路径",
      plannedQuantity: "1000",
      executedQuantity: "200",
      remainingQuantitySnapshot: "",
      routeStatus: "执行中",
    },
    { mode: "update", existing: { routeNo: "ROUTE-001", plannedQuantity: 800, executedQuantity: 0 } },
  );

  assert.equal(updatePayload.routeName, "更新路径");
  assert.equal(updatePayload.plannedQuantity, 1000);
  assert.equal(updatePayload.executedQuantity, 200);
  assert.equal(updatePayload.remainingQuantitySnapshot, 800);
  assert.equal(updatePayload.routeStatus, "执行中");
});

test("buildSalesOrderExportRouteListWhere supports filters and keyword relation search", () => {
  const url = new URL(
    "http://localhost/api/v1/sales-order-export-routes?keyword=演示市场甲&salesOrderId=so-1&routeType=direct_export&routeStatus=待确认&status=启用&buyerEntity=演示采购方&plannedExportDateFrom=2026-07-01&plannedExportDateTo=2026-07-31",
  );
  const where = buildSalesOrderExportRouteListWhere(url);

  assert.equal(where.deletedAt, null);
  assert.equal(where.salesOrderId, "so-1");
  assert.equal(where.routeType, "direct_export");
  assert.equal(where.routeStatus, "待确认");
  assert.equal(where.status, "启用");
  assert.equal(where.buyerEntity, "演示采购方");
  assert.deepEqual(where.plannedExportDate.gte, new Date("2026-07-01"));
  assert.deepEqual(where.plannedExportDate.lte, new Date("2026-07-31T23:59:59.999Z"));
  assert.ok(where.OR.some((item) => item.salesOrder));
  assert.ok(where.OR.some((item) => item.productItem));
  assert.ok(where.OR.some((item) => item.complianceNote));
});

test("serializeSalesOrderExportRoute preserves number conversion and relation summaries", () => {
  const serialized = serializeSalesOrderExportRoute({
    id: "route-1",
    routeNo: "DEMO-ROUTE-DIRECT-001",
    routeName: "运营工厂直出演示市场甲工厂路径",
    routeType: "direct_export",
    routeStatus: "待确认",
    salesOrderId: "so-1",
    salesOrderItemId: "soi-1",
    projectId: "project-1",
    manualId: "manual-1",
    productItemId: "product-1",
    plannedQuantity: { toString: () => "800" },
    executedQuantity: { toString: () => "0" },
    remainingQuantitySnapshot: { toString: () => "800" },
    unit: "千克",
    destinationCountry: "演示市场甲",
    tradeTerm: "CIF",
    salesOrder: {
      id: "so-1",
      orderNo: "SO-202607-MY-001",
      buyerName: "演示采购方",
      finalCustomerName: "演示市场甲客户",
      destinationCountryOrRegion: "演示市场甲",
      tradeTerm: "CIF",
      orderStatus: "已确认",
      status: "启用",
    },
    salesOrderItem: {
      id: "soi-1",
      orderQuantity: { toString: () => "800" },
      occupiedQuantity: { toString: () => "800" },
      unit: "千克",
      itemStatus: "已确认",
    },
    project: { id: "project-1", code: "P001", name: "三元材料项目", status: "进行中", customer: { name: "演示市场甲客户" } },
    manual: { id: "manual-1", manualNo: "H123", status: "执行中" },
    productItem: { id: "product-1", code: "CP-NCM-D01", name: "NCM-D01", unit: "千克", includedInManual: true },
    creator: { id: "u1", name: "Admin", email: "editor@example.test" },
    updater: { id: "u1", name: "Admin", email: "editor@example.test" },
  });

  assert.equal(serialized.plannedQuantity, 800);
  assert.equal(serialized.executedQuantity, 0);
  assert.equal(serialized.remainingQuantitySnapshot, 800);
  assert.deepEqual(serialized.salesOrder, {
    id: "so-1",
    orderNo: "SO-202607-MY-001",
    buyerName: "演示采购方",
    finalCustomerName: "演示市场甲客户",
    destinationCountryOrRegion: "演示市场甲",
    tradeTerm: "CIF",
    orderStatus: "已确认",
    status: "启用",
  });
  assert.equal(serialized.salesOrderItem.orderQuantity, 800);
  assert.equal(serialized.project.customerName, "演示市场甲客户");
  assert.match(serialized.boundaryNote, /不生成库存流水/);
});

test("calculateRouteExecutionSummary separates linked quantity from outbound executed quantity", () => {
  const summary = calculateRouteExecutionSummary(
    { plannedQuantity: "800", unit: "kg" },
    [
      {
        id: "batch-1",
        exportStatus: "待出库",
        deletedAt: null,
        items: [
          { unit: "kg", exportQuantity: "500", inventoryMovementId: null, deletedAt: null },
          { unit: "kg", exportQuantity: "200", inventoryMovementId: "mov-1", deletedAt: null },
          { unit: "kg", exportQuantity: "999", inventoryMovementId: "mov-ignored", deletedAt: new Date() },
        ],
      },
      {
        id: "batch-2",
        exportStatus: "异常",
        deletedAt: null,
        items: [{ unit: "kg", exportQuantity: "100", inventoryMovementId: "mov-2", deletedAt: null }],
      },
    ],
  );

  assert.equal(summary.exportBatchCount, 1);
  assert.equal(summary.linkedQuantityCalculated, 700);
  assert.equal(summary.executedQuantityCalculated, 200);
  assert.equal(summary.remainingQuantityCalculated, 600);
  assert.equal(summary.linkedRemainingQuantityCalculated, 100);
  assert.equal(summary.quantityWarning, null);
  assert.match(summary.quantityBoundaryNote, /只读摘要/);
});

test("calculateRouteExecutionSummary flags over planned quantity without blocking", () => {
  const summary = calculateRouteExecutionSummary(
    { plannedQuantity: "800", unit: "kg" },
    [
      {
        id: "batch-1",
        exportStatus: "待出库",
        deletedAt: null,
        items: [{ unit: "kg", exportQuantity: "900", inventoryMovementId: null, deletedAt: null }],
      },
    ],
  );

  assert.equal(summary.linkedQuantityCalculated, 900);
  assert.equal(summary.remainingQuantityCalculated, 800);
  assert.equal(summary.quantityWarning.code, "ROUTE_LINKED_QUANTITY_OVER_PLANNED");
  assert.match(summary.quantityWarning.message, /不会自动阻断/);
});

test("serializeLinkedExportBatch returns compact batch summary for route details", () => {
  const batch = serializeLinkedExportBatch({
    id: "batch-1",
    exportBatchNo: "EXP-202606-001",
    exportStatus: "待出库",
    customsDeclarationStatus: "待报关",
    documentStatus: "待准备",
    plannedExportDate: "2026-06-28",
    actualExportDate: null,
    destinationCountryOrRegion: "演示市场甲",
    tradeTerm: "CIF",
    items: [
      { unit: "kg", exportQuantity: "800", deletedAt: null },
      { unit: "kg", exportQuantity: "100", deletedAt: new Date() },
    ],
  });

  assert.deepEqual(batch, {
    id: "batch-1",
    exportBatchNo: "EXP-202606-001",
    exportStatus: "待出库",
    customsDeclarationStatus: "待报关",
    documentStatus: "待准备",
    plannedExportDate: "2026-06-28",
    actualExportDate: null,
    destinationCountryOrRegion: "演示市场甲",
    tradeTerm: "CIF",
    unit: "kg",
    totalExportQuantity: 800,
  });
});

test("buildSalesOrderExportRouteSummary groups route dimensions without writing data", () => {
  const summary = buildSalesOrderExportRouteSummary([
    {
      id: "route-1",
      routeNo: "DEMO-ROUTE-DIRECT-001",
      routeName: "直出路径",
      routeType: "direct_export",
      routeStatus: "待确认",
      destinationCountry: "演示市场甲",
      tradeTerm: "CIF",
      riskLevel: "中",
      plannedExportDate: new Date("2026-07-20T00:00:00.000Z"),
      status: "启用",
      executionSummary: { exportBatchCount: 1, quantityWarning: null },
    },
    {
      id: "route-2",
      routeNo: "ROUTE-DEMO-BUYER-ZJG-MY-001",
      routeName: "结转交付路径",
      routeType: "transfer_delivery",
      routeStatus: "执行中",
      destinationCountry: "演示市场甲",
      tradeTerm: "FOB",
      riskLevel: "高",
      plannedExportDate: new Date("2026-07-12T00:00:00.000Z"),
      status: "启用",
      executionSummary: {
        exportBatchCount: 0,
        quantityWarning: { code: "ROUTE_LINKED_QUANTITY_OVER_PLANNED", message: "超计划" },
      },
    },
  ], new Date("2026-07-01T00:00:00.000Z"));

  assert.equal(summary.total, 2);
  assert.equal(summary.byRouteType.direct_export, 1);
  assert.equal(summary.byRouteStatus["待确认"], 1);
  assert.equal(summary.byDestinationCountry["演示市场甲"], 2);
  assert.equal(summary.byTradeTerm.CIF, 1);
  assert.equal(summary.riskSummary["高"], 1);
  assert.equal(summary.upcomingExports[0].routeNo, "ROUTE-DEMO-BUYER-ZJG-MY-001");
  assert.equal(summary.linkedExportBatchCount, 1);
  assert.equal(summary.routesWithLinkedBatches, 1);
  assert.equal(summary.routesWithoutLinkedBatches, 1);
  assert.equal(summary.routesOverPlannedQuantity, 1);
  assert.equal(summary.upcomingRoutesWithoutBatch[0].routeNo, "ROUTE-DEMO-BUYER-ZJG-MY-001");
  assert.match(summary.boundaryNote, /不影响手册余额/);
});

test("boundary note states export routes do not affect inventory, balance or confirmation logic", () => {
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE, /不生成库存流水/);
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE, /不修改手册余额/);
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE, /不自动生成出口批次/);
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_NOTE, /不改变进口、外发、生产、出口确认逻辑/);
});

test("route quantities compare the selected product in the planned unit and retain incompatible rows for review", () => {
  const route = { plannedQuantity: 1, unit: "t", productItemId: "DEMO-P" };
  const batch = { items: [
    { productItemId: "DEMO-P", exportQuantity: 500, unit: "kg", inventoryMovementId: "posted" },
    { productItemId: "DEMO-OTHER", exportQuantity: 2, unit: "t", inventoryMovementId: "other" },
  ] };
  const result = calculateRouteExecutionSummary(route, [batch]);
  assert.equal(result.remainingQuantityCalculated, 0.5);
  assert.equal(result.quantityWarning, null);
  assert.equal(result.excludedLineCount, 1);
  assert.equal(serializeLinkedExportBatch(batch).totalExportQuantity, 2500);
  assert.equal(serializeLinkedExportBatch(batch).unit, "kg");
  batch.items.push({ productItemId: "DEMO-P", exportQuantity: 7, unit: "箱" });
  const pending = calculateRouteExecutionSummary(route, [batch]);
  assert.equal(pending.linkedQuantityCalculated, null);
  assert.equal(pending.executedQuantityCalculated, 0.5);
  assert.equal(pending.quantityWarning, null);
  assert.equal(serializeLinkedExportBatch(batch).totalExportQuantity, null);
});

test("outbound routes expose protected identity fields and a remark patch leaves snapshots untouched", () => {
  const route = { routeNo: "TEST-ROUTE", plannedQuantity: 0.24, executedQuantity: 0, unit: "t" };
  const locked = serializeSalesOrderExportRoute({ ...route, _count: { exportBatches: 1 } }).historyLockedFields;
  for (const field of ["routeType", "manualId", "productItemId", "salesOrderId", "salesOrderItemId", "payerEntity", "consigneeEntity"]) {
    assert.ok(locked.includes(field), field);
  }
  assert.ok(!locked.includes("remark"));
  assert.deepEqual(serializeSalesOrderExportRoute({ ...route, _count: { exportBatches: 0 } }).historyLockedFields, []);
  assert.deepEqual(validateSalesOrderExportRoutePayload({ remark: "复核完成" }, { mode: "update", existing: route }),
    { remark: "复核完成" });
});
