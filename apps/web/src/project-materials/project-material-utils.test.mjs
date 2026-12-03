import assert from "node:assert/strict";
import test from "node:test";

import {
  DOMESTIC_MANGANESE_DEFAULTS,
  PROJECT_MATERIAL_BOUNDARY_TEXT,
  PROJECT_MATERIAL_PAGE_CONFIG,
  createProjectMaterialForm,
  formatDomesticProjectMaterialQuantity,
  getProjectMaterialActionPermission,
  mapProjectMaterialFormToPayload,
  validateProjectMaterialForm,
} from "./project-material-utils.mjs";

test("project material page config exposes route endpoint and permission", () => {
  assert.deepEqual(PROJECT_MATERIAL_PAGE_CONFIG, {
    routeKey: "project-materials",
    title: "项目物料清单",
    endpoint: "/project-materials",
    pagePermission: "page.project-materials",
  });
  assert.equal(getProjectMaterialActionPermission("create"), "action.projectMaterials.create");
  assert.equal(getProjectMaterialActionPermission("disable"), "action.projectMaterials.disable");
});

test("domestic manganese defaults are non-bonded and separated from manual balance", () => {
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.materialRole, "国产主料");
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.materialControlType, "国产非保税主料");
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.bondedAttribute, "domestic_non_bonded");
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.includedInManual, false);
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.affectsManualBalance, false);
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.affectsBondedDeduction, false);
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.participatesInProcurementCalculation, true);
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.participatesInProductionInput, true);
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.participatesInQualityInspection, true);
  assert.equal(DOMESTIC_MANGANESE_DEFAULTS.participatesInLabelTrace, true);
});

test("project material form defaults and validation are explicit", () => {
  const form = createProjectMaterialForm();
  assert.equal(form.status, "启用");
  assert.equal(form.unit, "千克");
  assert.equal(form.affectsManualBalance, false);
  assert.deepEqual(validateProjectMaterialForm(form), ["请选择项目", "请选择料件"]);
  assert.deepEqual(validateProjectMaterialForm({ ...form, projectId: "project-1", materialId: "material-1" }), []);
});

test("project material form maps text booleans and numeric fields for API payload", () => {
  const payload = mapProjectMaterialFormToPayload({
    ...createProjectMaterialForm(),
    projectId: " project-1 ",
    manualId: "",
    salesOrderId: " order-1 ",
    productItemId: " product-1 ",
    materialId: " material-1 ",
    estimatedUnitConsumption: "0.35",
    estimatedLossRate: "0.02",
    safetyBufferQuantity: "",
    plannedQuantity: "1000",
    complianceNote: " 国产非保税 ",
  });

  assert.equal(payload.projectId, "project-1");
  assert.equal(payload.manualId, null);
  assert.equal(payload.salesOrderId, "order-1");
  assert.equal(payload.productItemId, "product-1");
  assert.equal(payload.materialId, "material-1");
  assert.equal(payload.estimatedUnitConsumption, 0.35);
  assert.equal(payload.estimatedLossRate, 0.02);
  assert.equal(payload.safetyBufferQuantity, null);
  assert.equal(payload.plannedQuantity, 1000);
  assert.equal(payload.complianceNote, "国产非保税");
});

test("boundary text states domestic manganese does not affect bonded ledgers", () => {
  assert.match(PROJECT_MATERIAL_BOUNDARY_TEXT, /不参与保税扣减/);
  assert.match(PROJECT_MATERIAL_BOUNDARY_TEXT, /不影响手册余额/);
  assert.match(PROJECT_MATERIAL_BOUNDARY_TEXT, /不影响进口料件倒挂预警/);
  assert.match(PROJECT_MATERIAL_BOUNDARY_TEXT, /不是采购订单/);
});

test("domestic project material quantity formatter is stable", () => {
  assert.equal(formatDomesticProjectMaterialQuantity(45.678), "45.68");
  assert.equal(formatDomesticProjectMaterialQuantity(null), "-");
});
