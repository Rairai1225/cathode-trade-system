import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { withIsolatedCaseApi } from "../scripts/verify-manual-case-operations.mjs";

const require = createRequire(import.meta.url);

const {
  assertDomesticDeliveryData,
  assertExportItemCanChange,
  buildExportMovementNo,
  calculateExportSummary,
  exportActionCreatesInventoryMovement,
  getExportBatchLedgerPermission,
  serializeExportBatch,
  validateExportBatchItemPayload,
  validateExportBatchPayload,
} = require("./p1-export-api.js");

test("buildExportMovementNo creates stable unique export outbound movement numbers", () => {
  assert.equal(
    buildExportMovementNo("EXP-202606-001", "cfa53a5ca4f1455d7b8d13545"),
    "MOV-EXP-OUT-EXP-202606-001-cfa53a5ca4f1455d7b8d13545",
  );
  assert.notEqual(
    buildExportMovementNo("EXP-202606-001", "cfa53a5ca4f1455d7b8d13545"),
    buildExportMovementNo("EXP-202606-001", "c51138a809f9f6c812a099af9"),
  );
});

test("validateExportBatchPayload requires export batch number and manual with default statuses", () => {
  assert.throws(
    () => validateExportBatchPayload({ exportBatchNo: "", manualId: "manual-1" }),
    /请填写出口批次号/,
  );
  assert.throws(
    () => validateExportBatchPayload({ exportBatchNo: "EXP-001" }),
    /请填写所属手册/,
  );
  assert.deepEqual(validateExportBatchPayload({ exportBatchNo: "EXP-001", manualId: "manual-1" }), {
    exportBatchNo: "EXP-001",
    manualId: "manual-1",
    exportStatus: "待出库",
    customsDeclarationStatus: "待报关",
    documentStatus: "待准备",
  });
});

test("validateExportBatchPayload accepts optional sales order export route link", () => {
  assert.deepEqual(
    validateExportBatchPayload({
      exportBatchNo: "EXP-001",
      manualId: "manual-1",
      salesOrderExportRouteId: " route-1 ",
    }),
    {
      exportBatchNo: "EXP-001",
      manualId: "manual-1",
      salesOrderExportRouteId: "route-1",
      exportStatus: "待出库",
      customsDeclarationStatus: "待报关",
      documentStatus: "待准备",
    },
  );

  assert.deepEqual(validateExportBatchPayload({ salesOrderExportRouteId: "" }, false), {
    salesOrderExportRouteId: null,
  });
});

test("export batch ledger write permissions reuse existing common actions", () => {
  assert.equal(getExportBatchLedgerPermission("create"), "action.common.create");
  assert.equal(getExportBatchLedgerPermission("edit"), "action.common.edit");
  assert.equal(getExportBatchLedgerPermission("disable"), "action.common.disable");
});

test("validateExportBatchItemPayload requires product, positive quantity, unit, and stock location", () => {
  assert.throws(
    () => validateExportBatchItemPayload({ exportQuantity: 100, unit: "kg", stockLocation: "运营工厂成品仓" }),
    /请选择出口产品/,
  );
  assert.throws(
    () => validateExportBatchItemPayload({ productItemId: "product-1", exportQuantity: 0, unit: "kg", stockLocation: "运营工厂成品仓" }),
    /出口数量必须大于 0/,
  );
  assert.throws(
    () => validateExportBatchItemPayload({ productItemId: "product-1", exportQuantity: 10, unit: "kg" }),
    /请填写出库库存地点/,
  );
  assert.deepEqual(
    validateExportBatchItemPayload({
      productItemId: "product-1",
      exportQuantity: 10,
      unit: "kg",
      stockLocation: "运营工厂成品仓",
      grossWeight: 11,
      netWeight: 10,
      packageCount: 2,
      packageType: "托盘",
    }),
    {
      productItemId: "product-1",
      exportQuantity: 10,
      unit: "kg",
      stockLocation: "运营工厂成品仓",
      grossWeight: 11,
      netWeight: 10,
      packageCount: 2,
      packageType: "托盘",
    },
  );
});

test("linked export items reject key field changes but allow remark", () => {
  assert.throws(
    () => assertExportItemCanChange({ inventoryMovementId: "mov-1" }, { exportQuantity: 99 }),
    /已生成库存流水的出口明细不能修改关键字段/,
  );
  assert.throws(
    () => assertExportItemCanChange({ inventoryMovementId: "mov-1" }, { productItemId: "product-2" }),
    /已生成库存流水的出口明细不能修改关键字段/,
  );
  assert.doesNotThrow(() => assertExportItemCanChange({ inventoryMovementId: "mov-1" }, { remark: "只改备注" }));
});

test("calculateExportSummary totals active export quantities", () => {
  const summary = calculateExportSummary({
    items: [
      { exportQuantity: 800, unit: "kg", deletedAt: null },
      { exportQuantity: "200.5", unit: "kg", deletedAt: null },
      { exportQuantity: 999, deletedAt: new Date() },
    ],
  });

  assert.equal(summary.exportItemCount, 2);
  assert.equal(summary.exportQuantitySummary, 1000.5);
  assert.equal(summary.exportQuantityUnit, "kg");
  for (const items of [
    [{ unit: "kg", exportQuantity: 1 }, { unit: "t", exportQuantity: 2 }],
    [{ exportQuantity: 1 }, { exportQuantity: 2 }],
    [{ unit: "kg", exportQuantity: null }], [],
  ]) {
    assert.equal(calculateExportSummary({ items }).exportQuantitySummary, null);
  }
  assert.equal(calculateExportSummary({ items: [{ unit: "kg", exportQuantity: 0 }] }).exportQuantitySummary, 0);
});

test("serializeExportBatch returns controlled sales order export route summary", () => {
  const batch = serializeExportBatch({
    id: "batch-1",
    exportBatchNo: "EXP-202606-001",
    manualId: "manual-1",
    projectId: "project-1",
    customerId: "customer-1",
    salesOrderId: "so-1",
    salesOrderNoSnapshot: "SO-001",
    salesOrderExportRouteId: "route-1",
    salesOrderExportRouteNoSnapshot: "DEMO-ROUTE-DIRECT-001",
    salesOrderExportRoute: {
      id: "route-1",
      routeNo: "DEMO-ROUTE-DIRECT-001",
      routeName: "运营工厂直出演示市场甲工厂路径",
      routeType: "direct_export",
      routeStatus: "待确认",
      destinationCountry: "演示市场甲",
      tradeTerm: "CIF",
      plannedQuantity: "800",
      executedQuantity: "0",
      remainingQuantitySnapshot: "800",
      unit: "千克",
    },
    manual: { id: "manual-1", manualNo: "H123" },
    project: { id: "project-1", code: "P001", name: "项目" },
    customer: { id: "customer-1", code: "CUS-1", name: "客户" },
    salesOrder: { id: "so-1", orderNo: "SO-001" },
    items: [
      { exportQuantity: "800", deletedAt: null },
      { exportQuantity: "100", deletedAt: new Date() },
    ],
  });

  assert.equal(batch.shipmentKind, "direct");
  assert.equal(batch.salesOrderExportRouteId, "route-1");
  assert.equal(batch.salesOrderExportRouteNoSnapshot, "DEMO-ROUTE-DIRECT-001");
  assert.deepEqual(batch.salesOrderExportRoute, {
    id: "route-1",
    routeNo: "DEMO-ROUTE-DIRECT-001",
    routeName: "运营工厂直出演示市场甲工厂路径",
    routeType: "direct_export",
    routeStatus: "待确认",
    destinationCountry: "演示市场甲",
    tradeTerm: "CIF",
    plannedQuantity: 800,
    executedQuantity: 0,
    remainingQuantitySnapshot: 800,
    unit: "千克",
  });
});

test("only confirm-outbound creates inventory movements", () => {
  assert.equal(exportActionCreatesInventoryMovement("confirm-outbound"), true);
  assert.equal(exportActionCreatesInventoryMovement("confirm-declared"), false);
  assert.equal(exportActionCreatesInventoryMovement("confirm-exported"), false);
  assert.equal(exportActionCreatesInventoryMovement("update-documents"), false);
  assert.equal(exportActionCreatesInventoryMovement("abnormal-close"), false);
});

test("posted export detail persists packing information without altering the outbound entry", async () => {
  await withIsolatedCaseApi({}, async ({ base, editorPassword }) => {
    let token;
    async function request(method, path, body, expected = 200) {
      const response = await fetch(base + path, {
        method,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const result = await response.json();
      assert.equal(response.status, expected, method + " " + path + ": " + result.message);
      return result.data;
    }
    const login = (email, password) => request("POST", "/auth/login", { email, password });
    token = (await login("editor@example.test", editorPassword)).token;
    const listing = await request("GET", "/p1/export-batches?keyword=DEMO-EXPORT-01");
    const batch = listing.items.find(row => row.exportBatchNo === "DEMO-EXPORT-01");
    const itemsPath = "/p1/export-batches/" + batch.id + "/items";
    const item = (await request("GET", itemsPath)).find(row => row.inventoryMovementId);
    assert.ok(item, "The sample must contain a posted outbound entry");
    const path = "/p1/export-batch-items/" + item.id;
    const packing = { grossWeight: 21.75, netWeight: 20, packageCount: 2, packageType: "样本桶", remark: "样本复称" };
    await request("PATCH", path, packing);
    const afterSupplement = (await request("GET", itemsPath)).find(row => row.id === item.id);
    assert.deepEqual(afterSupplement, { ...item, ...packing, updatedAt: afterSupplement.updatedAt });
    await request("PATCH", path, { grossWeight: 0, packageCount: 0 });
    await request("PATCH", path, { netWeight: null, remark: "" });
    await request("PATCH", path, { packageType: "错误改动", packageCount: 1.5 }, 400);
    await request("PATCH", path, { grossWeight: -1 }, 400);
    await request("PATCH", path, { exportQuantity: 1, packageType: "错误改动" }, 409);
    await request("PATCH", path, { salesOrderItemId: null }, 409);
    await request("DELETE", path, undefined, 409);
    token = (await login("viewer@example.test", "portfolio-demo")).token;
    await request("PATCH", path, { packageType: "错误改动" }, 403);
    const saved = (await request("GET", itemsPath)).find(row => row.id === item.id);
    assert.deepEqual(saved, {
      ...item, ...packing, grossWeight: 0, netWeight: null, packageCount: 0, remark: null, updatedAt: saved.updatedAt,
    });
  });
});

test("domestic deliveries reject new company export evidence and preserve unrelated edits to old entries", () => {
  for (const routeType of ["transfer_delivery", "domestic_transfer_then_export"]) {
    const route = { id: "synthetic-route", routeType };
    assert.throws(() => assertDomesticDeliveryData(route, { exportStatus: "已出口" }), { code: "DOMESTIC_DELIVERY_NOT_EXPORT" });
    assert.throws(() => assertDomesticDeliveryData(route, { actualExportDate: "2026-03-12" }), { code: "DOMESTIC_DELIVERY_NOT_EXPORT" });
    const legacy = { salesOrderExportRouteId: route.id, exportStatus: "已出口", actualExportDate: new Date("2026-03-12") };
    assert.doesNotThrow(() => assertDomesticDeliveryData(route, { remark: "补记交接凭证" }, legacy));
    assert.doesNotThrow(() => assertDomesticDeliveryData(route, { exportStatus: "已出库", actualExportDate: null }, legacy));
    assert.throws(() => assertDomesticDeliveryData(route, { actualExportDate: "2026-03-13" }, legacy));
  }
  assert.doesNotThrow(() => assertDomesticDeliveryData({ routeType: "direct_export" }, { exportStatus: "已出口" }));
});
