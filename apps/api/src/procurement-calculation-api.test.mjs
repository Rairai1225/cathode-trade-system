import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_PROCUREMENT_CALCULATION_PAGE_PERMISSION,
  PROCUREMENT_CALCULATION_BOUNDARY_NOTE,
  buildProcurementCalculationPreview,
  getProcurementCalculationPermission,
  selectConsumptionForMaterial,
  validateProcurementCalculationPayload,
} from "./procurement-calculation-api.js";
import { DEFAULT_ROLE_PERMISSIONS } from "./access-control-data.js";

const manual = { id: "manual-1", manualNo: "B6200", status: "执行中" };
const product = { id: "product-1", code: "CP-NCM-D01", name: "NCM-D01", isFinalExportProduct: true, includedInManual: true };
const materialNi = { id: "material-ni", code: "YL-NI", name: "演示前驱原料甲", hsCode: "2833240000", unit: "千克", includedInManual: true };
const materialLi = { id: "material-li", code: "YL-LI", name: "演示混配料乙", hsCode: "2825201000", unit: "千克", includedInManual: true };
const materialMn = { id: "material-mn", code: "MAT-MN-DOM-001", name: "硫酸锰", hsCode: "283329xxxx", unit: "千克", includedInManual: false };

function baseContext(overrides = {}) {
  return {
    salesOrders: [
      {
        id: "order-1",
        orderNo: "SO-001",
        projectId: "project-1",
        manualId: manual.id,
        plannedDeliveryDate: "2026-07-08T00:00:00.000Z",
        orderStatus: "已确认",
        items: [{ id: "soi-1", productItemId: product.id, manualId: manual.id, orderQuantity: 100, occupiedQuantity: 100, unit: "千克", productItem: product }],
      },
    ],
    manuals: [manual],
    products: [product],
    materials: [materialNi, materialLi],
    projectMaterialItems: [],
    consumptions: [
      {
        id: "consumption-ni-unconfirmed",
        manualId: manual.id,
        productItemId: product.id,
        materialId: materialNi.id,
        declaredUnitConsumption: 1.2,
        netConsumption: 1.1,
        customsConfirmationStatus: "未确认",
        processConfirmationStatus: "已确认",
        status: "启用",
      },
      {
        id: "consumption-ni-confirmed",
        manualId: manual.id,
        productItemId: product.id,
        materialId: materialNi.id,
        declaredUnitConsumption: 1.08,
        netConsumption: 1.02,
        customsConfirmationStatus: "已确认",
        processConfirmationStatus: "已确认",
        status: "启用",
      },
      {
        id: "consumption-li-net",
        manualId: manual.id,
        productItemId: product.id,
        materialId: materialLi.id,
        declaredUnitConsumption: null,
        netConsumption: 0.5,
        customsConfirmationStatus: "未确认",
        processConfirmationStatus: "未确认",
        status: "启用",
      },
    ],
    manualBalanceItems: [
      { manualId: manual.id, materialId: materialNi.id, itemKind: "material", currentStockQuantity: 20, remainingQuantity: 500, balanceStatus: "正常" },
      { manualId: manual.id, materialId: materialLi.id, itemKind: "material", currentStockQuantity: 10, remainingQuantity: -1, balanceStatus: "异常" },
      { manualId: manual.id, productItemId: product.id, itemKind: "product_item", remainingQuantity: 1000, balanceStatus: "正常" },
    ],
    importProcurements: [
      {
        id: "ip-1",
        manualId: manual.id,
        procurementStatus: "已发运",
        transportStatus: "运输中",
        linkedImportBatchId: null,
        status: "启用",
        deletedAt: null,
        items: [
          { materialId: materialNi.id, plannedQuantity: 40, shippedQuantity: 30, arrivedQuantity: 0, linkedImportQuantity: 0, itemStatus: "已发运", status: "启用", deletedAt: null },
        ],
      },
      {
        id: "ip-2",
        manualId: manual.id,
        procurementStatus: "已关联进口批次",
        transportStatus: "已到厂",
        linkedImportBatchId: "imp-done",
        status: "启用",
        deletedAt: null,
        items: [
          { materialId: materialNi.id, plannedQuantity: 60, shippedQuantity: 60, arrivedQuantity: 60, linkedImportQuantity: 60, itemStatus: "已关联进口批次", status: "启用", deletedAt: null },
        ],
      },
    ],
    importBatches: [
      { manualId: manual.id, materialId: materialNi.id, declaredQuantity: 25, inboundQuantity: 5, status: "已报关", deletedAt: null },
      { manualId: manual.id, materialId: materialLi.id, declaredQuantity: 20, inboundQuantity: 20, status: "已入库", deletedAt: null },
    ],
    today: new Date("2026-07-01T00:00:00.000Z"),
    ...overrides,
  };
}

test("procurement calculation permissions follow task 61 naming and role boundaries", () => {
  assert.equal(DEFAULT_PROCUREMENT_CALCULATION_PAGE_PERMISSION, "page.procurement-calculations");
  assert.equal(getProcurementCalculationPermission("preview"), "action.procurementCalculations.preview");
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.procurement-calculations"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.procurementCalculations.preview"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.purchase.includes("action.procurementCalculations.preview"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.sales.includes("action.procurementCalculations.preview"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.readonly.includes("page.procurement-calculations"));
  assert.equal(DEFAULT_ROLE_PERMISSIONS.readonly.includes("action.procurementCalculations.preview"), true);
});

test("validateProcurementCalculationPayload supports sales order and manual product modes", () => {
  assert.throws(() => validateProcurementCalculationPayload({ mode: "salesOrder" }), /请选择销售订单/);
  assert.throws(() => validateProcurementCalculationPayload({ mode: "manualProduct", manualId: "m1", productItemId: "p1" }), /目标成品数量/);

  assert.deepEqual(validateProcurementCalculationPayload({ mode: "salesOrder", salesOrderId: "order-1" }), {
    mode: "salesOrder",
    salesOrderId: "order-1",
    manualId: undefined,
    productItemId: undefined,
    targetQuantity: 0,
    safetyBufferQuantity: 0,
    confirmedConsumptionOnly: false,
    includeInTransit: true,
    includeDeclaredNotInbound: true,
  });

  assert.equal(validateProcurementCalculationPayload({ mode: "manualProduct", manualId: "m1", productItemId: "p1", targetQuantity: "10" }).targetQuantity, 10);
});

test("selectConsumptionForMaterial prefers customs confirmed consumption and declared consumption", () => {
  const selected = selectConsumptionForMaterial(baseContext().consumptions, {
    manualId: manual.id,
    productItemId: product.id,
    materialId: materialNi.id,
    confirmedConsumptionOnly: false,
  });
  assert.equal(selected.consumption.id, "consumption-ni-confirmed");
  assert.equal(selected.unitConsumption, 1.08);
  assert.equal(selected.consumptionBasis, "申报单耗");

  const netOnly = selectConsumptionForMaterial(baseContext().consumptions, {
    manualId: manual.id,
    productItemId: product.id,
    materialId: materialLi.id,
    confirmedConsumptionOnly: false,
  });
  assert.equal(netOnly.unitConsumption, 0.5);
  assert.equal(netOnly.consumptionBasis, "净耗");
  assert.equal(netOnly.confirmationLevel, "未确认");
});

test("sales order preview calculates material demand, in-transit, declared-not-inbound and shortage", () => {
  const preview = buildProcurementCalculationPreview({
    input: validateProcurementCalculationPayload({ mode: "salesOrder", salesOrderId: "order-1", safetyBufferQuantity: 10 }),
    context: baseContext(),
  });

  const ni = preview.items.find((item) => item.materialId === materialNi.id);
  assert.equal(ni.requiredQuantity, 108);
  assert.equal(ni.currentStockQuantity, 20);
  assert.equal(ni.inTransitQuantity, 30);
  assert.equal(ni.declaredNotInboundQuantity, 20);
  assert.equal(ni.suggestedPurchaseQuantity, 48);
  assert.ok(preview.summary.suggestedPurchaseTotal >= 48);
  assert.match(PROCUREMENT_CALCULATION_BOUNDARY_NOTE, /不自动生成采购订单/);
});

test("manual product preview can exclude in-transit and declared-not-inbound quantities", () => {
  const preview = buildProcurementCalculationPreview({
    input: validateProcurementCalculationPayload({
      mode: "manualProduct",
      manualId: manual.id,
      productItemId: product.id,
      targetQuantity: 100,
      includeInTransit: false,
      includeDeclaredNotInbound: false,
    }),
    context: baseContext(),
  });
  const ni = preview.items.find((item) => item.materialId === materialNi.id);
  assert.equal(ni.requiredQuantity, 108);
  assert.equal(ni.inTransitQuantity, 0);
  assert.equal(ni.declaredNotInboundQuantity, 0);
  assert.equal(ni.suggestedPurchaseQuantity, 88);
});

test("missing consumption, unconfirmed consumption and abnormal balance produce risks without negative purchase suggestion", () => {
  const preview = buildProcurementCalculationPreview({
    input: validateProcurementCalculationPayload({ mode: "manualProduct", manualId: manual.id, productItemId: product.id, targetQuantity: 1000 }),
    context: baseContext({
      consumptions: baseContext().consumptions.filter((item) => item.materialId !== materialNi.id),
      materials: [materialNi, { ...materialLi, includedInManual: false }],
    }),
  });

  assert.ok(preview.risks.some((risk) => risk.message.includes("缺少单耗")));
  assert.ok(preview.risks.some((risk) => risk.message.includes("单耗未确认")));
  assert.ok(preview.risks.some((risk) => risk.message.includes("手册余额异常")));
  assert.ok(preview.risks.some((risk) => risk.message.includes("未纳入手册")));
  assert.ok(preview.items.every((item) => item.suggestedPurchaseQuantity >= 0));
});

test("domestic project materials are shown separately and do not affect bonded purchase total", () => {
  const preview = buildProcurementCalculationPreview({
    input: validateProcurementCalculationPayload({ mode: "salesOrder", salesOrderId: "order-1" }),
    context: baseContext({
      materials: [materialNi, materialLi, materialMn],
      projectMaterialItems: [
        {
          id: "pm-mn",
          projectId: "project-1",
          manualId: manual.id,
          productItemId: product.id,
          materialId: materialMn.id,
          material: materialMn,
          materialRole: "国产主料",
          materialControlType: "国产非保税主料",
          bondedAttribute: "domestic_non_bonded",
          sourceType: "国内采购",
          includedInManual: false,
          affectsManualBalance: false,
          affectsBondedDeduction: false,
          participatesInProcurementCalculation: true,
          estimatedUnitConsumption: 0.35,
          estimatedLossRate: 0.02,
          safetyBufferQuantity: 10,
          unit: "千克",
          status: "启用",
          deletedAt: null,
        },
      ],
    }),
  });

  assert.equal(preview.items.some((item) => item.materialId === materialMn.id), false);
  assert.equal(preview.domesticProjectMaterials.length, 1);
  assert.equal(preview.domesticProjectMaterials[0].materialName, "硫酸锰");
  assert.equal(preview.domesticProjectMaterials[0].bondedAttribute, "domestic_non_bonded");
  assert.equal(preview.domesticProjectMaterials[0].affectsManualBalance, false);
  assert.equal(preview.domesticProjectMaterials[0].affectsBondedDeduction, false);
  assert.equal(preview.domesticProjectMaterials[0].estimatedRequirementQuantity, 35.7);
  assert.equal(preview.domesticProjectMaterials[0].suggestedDomesticPurchaseQuantity, 45.7);
  assert.match(preview.domesticProjectMaterials[0].boundaryNote, /不影响手册余额/);
  assert.equal(preview.summary.domesticProjectMaterialCount, 1);
});

test("多票分摊在途仅计未分配余量，申报未入库与正式库存互不重记", () => {
  const context = baseContext();
  const item = context.importProcurements[0].items[0];
  Object.assign(item, { plannedQuantity: 0.1, shippedQuantity: 0.1, unit: "t" });
  const batch = { manualId: manual.id, materialId: item.materialId, unit: "kg", declaredQuantity: 40, inboundQuantity: 0 };
  item.allocations = [{ manualId: manual.id, materialId: item.materialId, unit: "t", quantity: 0.04, importBatch: batch }];
  context.importBatches = [batch];
  const input = validateProcurementCalculationPayload({ mode: "salesOrder", salesOrderId: "order-1" });
  const preview = () => buildProcurementCalculationPreview({ context, input }).items.find(row => row.materialId === item.materialId);
  assert.equal(preview().inTransitQuantity, 60);
  assert.equal(preview().declaredNotInboundQuantity, 40);
  batch.inboundQuantity = 40;
  assert.equal(preview().inTransitQuantity, 60);
  assert.equal(preview().declaredNotInboundQuantity, 0);
  item.allocations[0].unit = "箱";
  assert.throws(preview, /无法换算/);
});
