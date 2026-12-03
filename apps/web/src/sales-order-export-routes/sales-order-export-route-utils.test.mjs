import assert from "node:assert/strict";
import test from "node:test";

import {
  SALES_ORDER_EXPORT_ROUTE_BOUNDARY_TEXT,
  SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG,
  createRemainingRouteDraft,
  createSalesOrderExportRouteForm,
  createSalesOrderExportRouteFormFromItem,
  displayRouteValue,
  formatRouteDate,
  formatRouteNumber,
  formatRouteQuantity,
  getRouteActionPermission,
  getRouteTypeLabel,
  getRouteQuantityWarningText,
  getRouteUnlinkedBatchWarningText,
  getSalesOrderExportRouteDisableConfirmText,
  mapSalesOrderExportRouteFormToPayload,
  normalizeRouteExecutionSummary,
  normalizeRouteSummary,
  validateSalesOrderExportRouteForm,
  getSalesOrderExportRouteSaveWarnings,
} from "./sales-order-export-route-utils.mjs";

test("route quantities keep measured zero, missing values and unresolved units distinct", () => {
  assert.equal(formatRouteQuantity(0, "kg"), "0 kg");
  assert.equal(formatRouteQuantity(null, "kg"), "—");
  assert.equal(formatRouteQuantity(0.035, ""), "0.035 单位待核");
  assert.equal(normalizeRouteExecutionSummary({}).remainingQuantityCalculated, null);
  assert.equal(normalizeRouteExecutionSummary({ linkedQuantityCalculated: "n/a" }).linkedQuantityCalculated, null);
});

test("sales order export route page config exposes route endpoint and permission", () => {
  assert.deepEqual(SALES_ORDER_EXPORT_ROUTE_PAGE_CONFIG, {
    routeKey: "sales-order-export-routes",
    title: "销售订单出口路径",
    endpoint: "/sales-order-export-routes",
    pagePermission: "page.sales-order-export-routes",
  });
  assert.equal(getRouteActionPermission("create"), "action.salesOrderExportRoutes.create");
  assert.equal(getRouteActionPermission("edit"), "action.salesOrderExportRoutes.edit");
  assert.equal(getRouteActionPermission("disable"), "action.salesOrderExportRoutes.disable");
});

test("route type labels cover path A and path B display wording", () => {
  assert.equal(getRouteTypeLabel("direct_export"), "直接出口");
  assert.equal(
    getRouteTypeLabel("transfer_delivery"),
    "结转交付",
  );
  assert.equal(getRouteTypeLabel("unknown_type"), "unknown_type");
});

test("display formatters are stable for empty values, dates and quantities", () => {
  assert.equal(displayRouteValue(""), "—");
  assert.equal(displayRouteValue(null), "—");
  assert.equal(displayRouteValue("模拟目的地 A"), "模拟目的地 A");
  assert.equal(formatRouteNumber(1234.567), "1,234.57");
  assert.equal(formatRouteNumber(null), "—");
  assert.equal(formatRouteDate("2026-08-15T00:00:00.000Z"), "2026-08-15");
  assert.equal(formatRouteDate("bad date"), "—");
});

test("sales order export route form validates first-version required fields", () => {
  const form = createSalesOrderExportRouteForm({
    sellerEntity: "",
    tradeTerm: "",
    documentResponsibleParty: "",
  });
  assert.deepEqual(validateSalesOrderExportRouteForm(form), [
    "请填写路径编号",
    "请填写路径名称",
    "请选择销售订单",
    "请填写计划数量",
    "请填写销售主体",
    "请填写买方",
    "请填写目的国",
    "请填写贸易术语",
    "请选择计划出口日期",
    "请填写单证责任方",
    "请填写合规说明",
  ]);

  assert.deepEqual(
    validateSalesOrderExportRouteForm({
      ...form,
      routeNo: "ROUTE-TEST-001",
      routeName: "测试路径",
      salesOrderId: "so-1",
      plannedQuantity: "100",
      sellerEntity: "运营工厂",
      buyerEntity: "境外客户 A",
      destinationCountry: "模拟目的地 A",
      tradeTerm: "CIF",
      plannedExportDate: "2026-08-15",
      documentResponsibleParty: "运营工厂关务",
      complianceNote: "内部路径留痕，不代表法律或税务最终判断。",
    }),
    [],
  );
});

test("sales order export route form maps empty strings and numbers for API payload", () => {
  const payload = mapSalesOrderExportRouteFormToPayload({
    ...createSalesOrderExportRouteForm(),
    routeNo: " ROUTE-TEST-001 ",
    routeName: " 测试路径 ",
    salesOrderId: " so-1 ",
    salesOrderItemId: "",
    projectId: " project-1 ",
    manualId: "",
    productItemId: " product-1 ",
    plannedQuantity: "1000",
    executedQuantity: "",
    remainingQuantitySnapshot: "800",
    sellerEntity: "运营工厂",
    buyerEntity: "示例采购商",
    payerEntity: "",
    destinationCountry: "模拟目的地 A",
    tradeTerm: "CIF",
    plannedExportDate: "2026-08-15",
    documentResponsibleParty: "运营工厂关务",
    complianceNote: "内部路径留痕",
  });

  assert.equal(payload.routeNo, "ROUTE-TEST-001");
  assert.equal(payload.routeName, "测试路径");
  assert.equal(payload.salesOrderId, "so-1");
  assert.equal(payload.salesOrderItemId, null);
  assert.equal(payload.projectId, "project-1");
  assert.equal(payload.manualId, null);
  assert.equal(payload.productItemId, "product-1");
  assert.equal(payload.plannedQuantity, 1000);
  assert.equal(payload.executedQuantity, null);
  assert.equal(payload.remainingQuantitySnapshot, 800);
  assert.equal(payload.payerEntity, null);
});

test("existing route item maps back to edit form without losing routeNo", () => {
  const form = createSalesOrderExportRouteFormFromItem({
    routeNo: "ROUTE-DEMO-DIRECT-001",
    routeName: "直接出口演示路径",
    salesOrderId: "so-1",
    plannedQuantity: 1200,
    routeType: "direct_export",
    routeStatus: "待确认",
    status: "启用",
    plannedExportDate: "2026-08-15T00:00:00.000Z",
  });

  assert.equal(form.routeNo, "ROUTE-DEMO-DIRECT-001");
  assert.equal(form.routeType, "direct_export");
  assert.equal(form.plannedQuantity, 1200);
  assert.equal(form.plannedExportDate, "2026-08-15");
});

test("existing route item maps nullable text fields to controlled empty strings", () => {
  const form = createSalesOrderExportRouteFormFromItem({
    routeNo: "ROUTE-NULLABLE-001",
    routeName: "空字段路径",
    salesOrderId: "so-1",
    plannedQuantity: 1200,
    payerEntity: null,
    consigneeEntity: null,
    riskNote: null,
    linkedAttachmentIdsJson: null,
  });

  assert.equal(form.payerEntity, "");
  assert.equal(form.consigneeEntity, "");
  assert.equal(form.riskNote, "");
  assert.equal(form.linkedAttachmentIdsJson, "");
});

test("summary normalization tolerates missing fields", () => {
  const summary = normalizeRouteSummary({ total: 2, byRouteStatus: { 待确认: 2 } });
  assert.equal(summary.total, 2);
  assert.deepEqual(summary.byRouteType, {});
  assert.deepEqual(summary.byDestinationCountry, {});
  assert.deepEqual(summary.upcomingExports, []);
  assert.equal(summary.linkedExportBatchCount, 0);
  assert.equal(summary.routesWithLinkedBatches, 0);
  assert.equal(summary.routesWithoutLinkedBatches, 0);
  assert.equal(summary.routesOverPlannedQuantity, 0);
  assert.deepEqual(summary.upcomingRoutesWithoutBatch, []);
  assert.deepEqual(summary.routeExecutionSummary, []);
  assert.equal(displayRouteValue(summary.boundaryNote), "—");
});

test("route execution summary normalization and warning text are stable", () => {
  const execution = normalizeRouteExecutionSummary({
    exportBatchCount: 2,
    linkedQuantityCalculated: "900",
    executedQuantityCalculated: "200",
    remainingQuantityCalculated: "600",
    linkedRemainingQuantityCalculated: "-100",
    quantityWarning: { code: "ROUTE_LINKED_QUANTITY_OVER_PLANNED", message: "关联数量超计划" },
  });

  assert.equal(execution.exportBatchCount, 2);
  assert.equal(execution.linkedQuantityCalculated, 900);
  assert.equal(execution.executedQuantityCalculated, 200);
  assert.equal(execution.remainingQuantityCalculated, 600);
  assert.equal(execution.linkedRemainingQuantityCalculated, -100);
  assert.match(getRouteQuantityWarningText({ executionSummary: execution }), /关联数量超计划/);
  assert.match(getRouteQuantityWarningText({ quantityWarning: execution.quantityWarning }), /关联数量超计划/);
});

test("unlinked batch warning only appears for near planned export routes", () => {
  assert.match(
    getRouteUnlinkedBatchWarningText(
      {
        plannedExportDate: "2026-07-12",
        executionSummary: { exportBatchCount: 0 },
      },
      new Date("2026-07-09T00:00:00.000Z"),
    ),
    /尚未关联出口批次/,
  );

  assert.equal(
    getRouteUnlinkedBatchWarningText(
      {
        plannedExportDate: "2026-08-12",
        executionSummary: { exportBatchCount: 0 },
      },
      new Date("2026-07-09T00:00:00.000Z"),
    ),
    "",
  );
});

test("save warnings are non-blocking internal review hints", () => {
  const warnings = getSalesOrderExportRouteSaveWarnings({
    buyerEntity: "示例采购商",
    payerEntity: "示例加工商",
    consigneeEntity: "海外收货工厂",
    domesticProcessor: "示例加工商",
    insuranceResponsibleParty: "",
    complianceNote: "短",
    plannedExportDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  });

  assert.ok(warnings.some((item) => item.includes("付款主体")));
  assert.ok(warnings.some((item) => item.includes("收货主体")));
  assert.ok(warnings.some((item) => item.includes("国内加工主体")));
  assert.ok(warnings.some((item) => item.includes("保险责任方")));
  assert.ok(warnings.some((item) => item.includes("合规说明")));
  assert.ok(warnings.some((item) => item.includes("计划出口日期已临近")));
});

test("boundary and disable confirmation wording are explicit", () => {
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_TEXT, /不自动生成出口批次/);
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_TEXT, /不生成库存流水/);
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_TEXT, /不修改手册余额/);
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_TEXT, /不影响保税扣减/);
  assert.match(SALES_ORDER_EXPORT_ROUTE_BOUNDARY_TEXT, /不代表合同、收汇、税务或海关最终结论/);
  assert.match(getSalesOrderExportRouteDisableConfirmText({ routeNo: "ROUTE-001" }), /只会将路径状态设为停用/);
  assert.match(getSalesOrderExportRouteDisableConfirmText({ routeNo: "ROUTE-001" }), /不会影响销售订单、出口批次、库存流水或手册余额/);
});

test("unresolved route balances remain distinct from a verified zero", () => {
  const display = normalizeRouteExecutionSummary({
    quantityUnit: "t", linkedQuantityCalculated: null, executedQuantityCalculated: 0,
    remainingQuantityCalculated: 1, linkedRemainingQuantityCalculated: null, excludedLineCount: 1,
  });
  assert.equal(display.linkedQuantityCalculated, null);
  assert.equal(display.linkedRemainingQuantityCalculated, null);
  assert.equal(display.quantityUnit, "t");
  assert.equal(display.executedQuantityCalculated, 0);
  assert.equal(display.excludedLineCount, 1);
});

test("a balance draft carries only unallocated quantity and preserves order parties independently", () => {
  const source = { routeNo: "TEST-ROUTE", salesOrderId: "order", routeType: "transfer_delivery",
    sellerEntity: "示例经营方", buyerEntity: "示例买方", payerEntity: "示例付款方", consigneeEntity: "原收货方",
    historyLockedFields: ["routeType"], executionSummary: { quantityUnit: "t",
      remainingQuantityCalculated: 0.04, linkedRemainingQuantityCalculated: 0.02 } };
  const draft = createRemainingRouteDraft(source);
  assert.equal(draft.plannedQuantity, 0.02);
  assert.equal(draft.unit, "t");
  assert.equal(draft.routeStatus, "草稿");
  assert.equal(draft.routeType, "");
  assert.equal(draft.salesOrderId, "order");
  assert.equal(draft.payerEntity, "示例付款方");
  assert.equal(draft.consigneeEntity, "");
  assert.equal(draft.routeNo, "");
  assert.equal(createRemainingRouteDraft({ ...source, historyLockedFields: [] }), null);
  for (const remaining of [0, null]) {
    assert.equal(createRemainingRouteDraft({ ...source, executionSummary: { ...source.executionSummary,
      linkedRemainingQuantityCalculated: remaining } }), null);
  }
});

test("editing a remark only sends the changed field, preserving historical data", () => {
  const original = { routeNo: "TEST-ROUTE", unit: "t", plannedQuantity: 0.24, remainingQuantitySnapshot: null };
  const form = createSalesOrderExportRouteFormFromItem(original);
  form.remark = "补充交接记录";
  assert.deepEqual(mapSalesOrderExportRouteFormToPayload(form, original), { remark: form.remark });
});
