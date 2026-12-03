import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  PROJECT_MATERIAL_BOUNDARY_NOTE,
  buildProjectMaterialDuplicateWhere,
  buildProjectMaterialListWhere,
  getProjectMaterialPermission,
  normalizeDomesticManganeseDefaults,
  serializeProjectMaterialItem,
  validateProjectMaterialPayload,
} = require("./project-material-api.js");
const { DEFAULT_ROLE_PERMISSIONS } = require("./access-control-data.js");

test("project material permissions follow task 61 naming style", () => {
  assert.equal(getProjectMaterialPermission("view"), "page.project-materials");
  assert.equal(getProjectMaterialPermission("create"), "action.projectMaterials.create");
  assert.equal(getProjectMaterialPermission("edit"), "action.projectMaterials.edit");
  assert.equal(getProjectMaterialPermission("disable"), "action.projectMaterials.disable");
});

test("default role permissions keep admin maximum and readonly read-only", () => {
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.project-materials"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.projectMaterials.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.purchase.includes("action.projectMaterials.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.coordinator.includes("action.projectMaterials.edit"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.customs.includes("page.project-materials"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.production.includes("page.project-materials"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.quality.includes("page.project-materials"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.readonly.includes("page.project-materials"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.readonly.some((code) => code.startsWith("action.projectMaterials.")));
});

test("domestic manganese defaults are non-bonded and excluded from manual balance", () => {
  const defaults = normalizeDomesticManganeseDefaults({
    materialId: "mat-mn",
    projectId: "project-1",
    unit: "千克",
  });

  assert.equal(defaults.materialRole, "国产主料");
  assert.equal(defaults.materialControlType, "国产非保税主料");
  assert.equal(defaults.bondedAttribute, "domestic_non_bonded");
  assert.equal(defaults.sourceType, "国内采购");
  assert.equal(defaults.includedInManual, false);
  assert.equal(defaults.affectsManualBalance, false);
  assert.equal(defaults.affectsBondedDeduction, false);
  assert.equal(defaults.participatesInProcurementCalculation, true);
  assert.equal(defaults.participatesInProductionInput, true);
  assert.equal(defaults.participatesInQualityInspection, true);
  assert.equal(defaults.participatesInLabelTrace, true);
});

test("validateProjectMaterialPayload enforces required project and material", () => {
  assert.throws(
    () => validateProjectMaterialPayload({ projectId: "", materialId: "" }),
    /请选择项目/,
  );
  assert.throws(
    () => validateProjectMaterialPayload({ projectId: "project-1", materialId: "" }),
    /请选择料件/,
  );
});

test("validateProjectMaterialPayload normalizes flags and quantities", () => {
  const payload = validateProjectMaterialPayload({
    projectId: "project-1",
    materialId: "material-1",
    materialRole: "国产主料",
    materialControlType: "国产非保税主料",
    bondedAttribute: "domestic_non_bonded",
    sourceType: "国内采购",
    includedInManual: "否",
    affectsManualBalance: "否",
    affectsBondedDeduction: "否",
    participatesInProcurementCalculation: "是",
    estimatedUnitConsumption: "0.35",
    estimatedLossRate: "0.02",
    safetyBufferQuantity: "100",
    plannedQuantity: "",
  });

  assert.equal(payload.includedInManual, false);
  assert.equal(payload.affectsManualBalance, false);
  assert.equal(payload.affectsBondedDeduction, false);
  assert.equal(payload.participatesInProcurementCalculation, true);
  assert.equal(payload.estimatedUnitConsumption, 0.35);
  assert.equal(payload.estimatedLossRate, 0.02);
  assert.equal(payload.safetyBufferQuantity, 100);
  assert.equal(payload.plannedQuantity, null);
});

test("buildProjectMaterialListWhere supports project material filters", () => {
  const url = new URL(
    "http://localhost/api/v1/project-materials?keyword=锰&projectId=p1&bondedAttribute=domestic_non_bonded&includedInManual=false&affectsBondedDeduction=false&participatesInProcurementCalculation=true&status=启用",
  );
  const where = buildProjectMaterialListWhere(url);

  assert.equal(where.deletedAt, null);
  assert.equal(where.projectId, "p1");
  assert.equal(where.bondedAttribute, "domestic_non_bonded");
  assert.equal(where.includedInManual, false);
  assert.equal(where.affectsBondedDeduction, false);
  assert.equal(where.participatesInProcurementCalculation, true);
  assert.equal(where.status, "启用");
  assert.ok(Array.isArray(where.OR));
  assert.ok(where.OR.some((item) => item.productItem));
  assert.ok(where.OR.some((item) => item.salesOrder));
});

test("boundary note states domestic manganese does not affect bonded ledgers", () => {
  assert.match(PROJECT_MATERIAL_BOUNDARY_NOTE, /不参与保税扣减/);
  assert.match(PROJECT_MATERIAL_BOUNDARY_NOTE, /不影响手册余额/);
  assert.match(PROJECT_MATERIAL_BOUNDARY_NOTE, /不影响进口料件倒挂预警/);
});

test("duplicate where keeps nullable scope explicit and excludes current record", () => {
  const where = buildProjectMaterialDuplicateWhere(
    {
      projectId: "project-1",
      manualId: null,
      salesOrderId: "",
      productItemId: "product-1",
      materialId: "material-1",
    },
    "pm-1",
  );

  assert.equal(where.deletedAt, null);
  assert.equal(where.projectId, "project-1");
  assert.equal(where.manualId, null);
  assert.equal(where.salesOrderId, null);
  assert.equal(where.productItemId, "product-1");
  assert.equal(where.materialId, "material-1");
  assert.deepEqual(where.id, { not: "pm-1" });
});

test("serializeProjectMaterialItem preserves API relation summaries from Prisma include shape", () => {
  const serialized = serializeProjectMaterialItem({
    id: "pm-1",
    projectId: "project-1",
    manualId: "manual-1",
    salesOrderId: "order-1",
    productItemId: "product-1",
    materialId: "material-1",
    materialRole: "国产主料",
    materialControlType: "国产非保税主料",
    bondedAttribute: "domestic_non_bonded",
    sourceType: "国内采购",
    includedInManual: false,
    affectsManualBalance: false,
    affectsBondedDeduction: false,
    participatesInProcurementCalculation: true,
    participatesInProductionInput: true,
    participatesInQualityInspection: true,
    participatesInLabelTrace: true,
    estimatedUnitConsumption: { toString: () => "0.35" },
    estimatedLossRate: { toString: () => "0.02" },
    safetyBufferQuantity: { toString: () => "10" },
    plannedQuantity: null,
    unit: "千克",
    status: "启用",
    project: { id: "project-1", code: "P001", name: "三元材料项目", status: "进行中", customer: { name: "演示市场甲客户" } },
    manual: { id: "manual-1", manualNo: "H123", status: "执行中" },
    salesOrder: { id: "order-1", orderNo: "SO-001", orderStatus: "已确认", status: "启用" },
    productItem: { id: "product-1", code: "NCM-D01", name: "三元前驱体", unit: "千克", includedInManual: true },
    material: {
      id: "material-1",
      code: "MAT-MN-DOM-001",
      name: "硫酸锰",
      materialType: "国产主料",
      materialSource: "国内采购",
      unit: "千克",
      includedInManual: false,
      status: "启用",
    },
  });

  assert.equal(serialized.estimatedUnitConsumption, 0.35);
  assert.equal(serialized.estimatedLossRate, 0.02);
  assert.equal(serialized.safetyBufferQuantity, 10);
  assert.deepEqual(serialized.project, {
    id: "project-1",
    code: "P001",
    name: "三元材料项目",
    customerName: "演示市场甲客户",
    status: "进行中",
  });
  assert.equal(serialized.material.code, "MAT-MN-DOM-001");
  assert.equal(serialized.material.includedInManual, false);
  assert.match(serialized.boundaryNote, /不影响手册余额/);
});
