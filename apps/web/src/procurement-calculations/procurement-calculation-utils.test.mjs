import assert from "node:assert/strict";
import test from "node:test";

import {
  PROCUREMENT_CALCULATION_BOUNDARY_TEXT,
  PROCUREMENT_CALCULATION_PAGE_CONFIG,
  createProcurementCalculationForm,
  formatCalculationQuantity,
  getProcurementCalculationActionPermission,
  getProcurementCalculationRiskClass,
  mapProcurementCalculationFormToPayload,
  summarizeProcurementCalculationResult,
  validateProcurementCalculationForm,
} from "./procurement-calculation-utils.mjs";

test("procurement calculation config exposes route, endpoint and permissions", () => {
  assert.deepEqual(PROCUREMENT_CALCULATION_PAGE_CONFIG, {
    routeKey: "procurement-calculations",
    title: "采购量测算",
    endpoint: "/procurement-calculations/preview",
    pagePermission: "page.procurement-calculations",
  });
  assert.equal(getProcurementCalculationActionPermission("preview"), "action.procurementCalculations.preview");
});

test("form defaults keep read-only preview conservative", () => {
  const form = createProcurementCalculationForm();
  assert.equal(form.mode, "salesOrder");
  assert.equal(form.confirmedConsumptionOnly, false);
  assert.equal(form.includeInTransit, true);
  assert.equal(form.includeDeclaredNotInbound, true);
  assert.equal(form.safetyBufferQuantity, "0");
});

test("form validation follows selected mode", () => {
  assert.deepEqual(validateProcurementCalculationForm({ mode: "salesOrder" }), ["请选择销售订单"]);
  assert.deepEqual(validateProcurementCalculationForm({ mode: "salesOrder", salesOrderId: "so-1" }), []);
  assert.deepEqual(
    validateProcurementCalculationForm({ mode: "manualProduct", manualId: "m-1", productItemId: "p-1", targetQuantity: "" }),
    ["请填写大于 0 的目标成品数量"],
  );
});

test("payload mapping trims ids and converts numeric and boolean fields", () => {
  assert.deepEqual(
    mapProcurementCalculationFormToPayload({
      mode: "manualProduct",
      salesOrderId: " so-ignored ",
      manualId: " manual-1 ",
      productItemId: " product-1 ",
      targetQuantity: " 100 ",
      safetyBufferQuantity: " 5 ",
      confirmedConsumptionOnly: true,
      includeInTransit: false,
      includeDeclaredNotInbound: true,
    }),
    {
      mode: "manualProduct",
      salesOrderId: null,
      manualId: "manual-1",
      productItemId: "product-1",
      targetQuantity: 100,
      safetyBufferQuantity: 5,
      confirmedConsumptionOnly: true,
      includeInTransit: false,
      includeDeclaredNotInbound: true,
    },
  );
});

test("format helpers and summary tolerate empty results", () => {
  assert.equal(formatCalculationQuantity(12.3456), "12.35");
  assert.equal(formatCalculationQuantity(null), "-");
  assert.equal(getProcurementCalculationRiskClass("高"), "status-badge danger");
  assert.equal(getProcurementCalculationRiskClass("中"), "status-badge warning");
  assert.equal(getProcurementCalculationRiskClass("低"), "status-badge");
  assert.equal(getProcurementCalculationRiskClass("无"), "status-badge success");
  assert.deepEqual(summarizeProcurementCalculationResult(null), {
    itemCount: 0,
    domesticProjectMaterialCount: 0,
    highRiskCount: 0,
    mediumRiskCount: 0,
    suggestedPurchaseTotal: 0,
    suggestedDomesticPurchaseTotal: 0,
  });
});

test("summary separates domestic project materials from bonded purchase suggestions", () => {
  const summary = summarizeProcurementCalculationResult({
    summary: {
      suggestedPurchaseTotal: 120,
      domesticProjectMaterialCount: 1,
      suggestedDomesticPurchaseTotal: 45.7,
    },
    items: [{ materialId: "bonded-ni" }],
    domesticProjectMaterials: [{ materialId: "domestic-mn" }],
  });

  assert.equal(summary.itemCount, 1);
  assert.equal(summary.domesticProjectMaterialCount, 1);
  assert.equal(summary.suggestedPurchaseTotal, 120);
  assert.equal(summary.suggestedDomesticPurchaseTotal, 45.7);
});

test("boundary text excludes automatic purchasing and inventory effects", () => {
  assert.match(PROCUREMENT_CALCULATION_BOUNDARY_TEXT, /不自动生成采购订单/);
  assert.match(PROCUREMENT_CALCULATION_BOUNDARY_TEXT, /不冻结库存或手册余额/);
  assert.match(PROCUREMENT_CALCULATION_BOUNDARY_TEXT, /不是正式 MRP/);
});
