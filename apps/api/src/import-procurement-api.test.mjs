import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION,
  calculateImportProcurementRiskSummary,
  getImportProcurementPermission,
  validateImportProcurementItemPayload,
  validateImportProcurementPayload,
} from "./import-procurement-api.js";
import { DEFAULT_ROLE_PERMISSIONS } from "./access-control-data.js";

test("import procurement permissions follow task 61 naming and role boundaries", () => {
  assert.equal(DEFAULT_IMPORT_PROCUREMENT_PAGE_PERMISSION, "page.import-procurements");
  assert.equal(getImportProcurementPermission("create"), "action.importProcurements.create");
  assert.equal(getImportProcurementPermission("linkImportBatch"), "action.importProcurements.linkImportBatch");

  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.import-procurements"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.importProcurements.linkImportBatch"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.purchase.includes("action.importProcurements.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.customs.includes("action.importProcurements.linkImportBatch"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.importProcurements.edit"));
  assert.equal(DEFAULT_ROLE_PERMISSIONS.readonly.includes("action.importProcurements.create"), false);
});

test("validateImportProcurementPayload requires plan number, manual and supplier", () => {
  assert.throws(
    () => validateImportProcurementPayload({ manualId: "manual-1", supplierId: "supplier-1" }),
    /请填写采购\/在途编号/,
  );
  assert.throws(
    () => validateImportProcurementPayload({ planNo: "IP-001", supplierId: "supplier-1" }),
    /请选择关联手册/,
  );
  assert.throws(
    () => validateImportProcurementPayload({ planNo: "IP-001", manualId: "manual-1" }),
    /请选择供应商/,
  );

  assert.deepEqual(
    validateImportProcurementPayload({
      planNo: " IP-001 ",
      manualId: "manual-1",
      salesOrderId: "",
      supplierId: "supplier-1",
      carrierId: "",
      logisticsNo: "",
      expectedArrivalPortDate: "2026-07-10",
      expectedFactoryArrivalDate: "",
      procurementStatus: "",
      transportStatus: "",
      customsStatus: "",
      documentStatus: "",
      priority: "",
      remark: " 备注 ",
    }),
    {
      planNo: "IP-001",
      manualId: "manual-1",
      salesOrderId: null,
      supplierId: "supplier-1",
      carrierId: null,
      logisticsNo: null,
      expectedArrivalPortDate: new Date("2026-07-10"),
      expectedFactoryArrivalDate: null,
      procurementStatus: "草稿",
      transportStatus: "未发运",
      customsStatus: "未开始",
      documentStatus: "待补充",
      priority: "中",
      remark: "备注",
    },
  );
});

test("validateImportProcurementItemPayload requires material and positive planned quantity", () => {
  assert.throws(
    () => validateImportProcurementItemPayload({ plannedQuantity: "10", unit: "千克" }),
    /请选择采购料件/,
  );
  assert.throws(
    () => validateImportProcurementItemPayload({ materialId: "material-1", plannedQuantity: "0", unit: "千克" }),
    /计划采购数量必须大于 0/,
  );

  assert.deepEqual(
    validateImportProcurementItemPayload({
      materialId: "material-1",
      salesOrderItemId: "",
      batchCodeId: "",
      plannedQuantity: "1000",
      shippedQuantity: "",
      arrivedQuantity: "200",
      linkedImportQuantity: "",
      unit: "kg",
      itemStatus: "",
      remark: " 明细 ",
    }),
    {
      materialId: "material-1",
      salesOrderItemId: null,
      batchCodeId: null,
      plannedQuantity: 1000,
      shippedQuantity: 0,
      arrivedQuantity: 200,
      linkedImportQuantity: 0,
      unit: "kg",
      itemStatus: "待采购",
      remark: "明细",
    },
  );
});

test("risk summary covers overdue, document, manual, material and upcoming risks without creating formal risk", () => {
  const today = new Date("2026-07-01T00:00:00.000Z");
  const base = {
    id: "proc-1",
    manualId: "manual-1",
    salesOrderId: "sales-order-1",
    linkedImportBatchId: null,
    logisticsNo: "BL-001",
    carrierId: "carrier-1",
    ownerId: "purchase-1",
    customsOwnerId: "customs-1",
    warehouseOwnerId: "warehouse-1",
    procurementStatus: "已发运",
    transportStatus: "运输中",
    customsStatus: "未开始",
    documentStatus: "准备中",
    expectedArrivalPortDate: "2026-07-08T00:00:00.000Z",
    expectedFactoryArrivalDate: "2026-07-12T00:00:00.000Z",
    actualArrivalPortDate: null,
    actualFactoryArrivalDate: null,
    items: [
      {
        materialId: "material-1",
        plannedQuantity: 100,
        shippedQuantity: 100,
        arrivedQuantity: 0,
        material: { id: "material-1", name: "演示前驱原料甲", includedInManual: true },
      },
    ],
  };

  const upcoming = calculateImportProcurementRiskSummary({ procurement: base, today });
  assert.equal(upcoming.riskLevel, "中");
  assert.ok(upcoming.tips.some((tip) => tip.message.includes("7 天内预计到港")));
  assert.equal(upcoming.boundaryNote.includes("不自动生成风险事项"), true);

  const overdue = calculateImportProcurementRiskSummary({
    procurement: {
      ...base,
      expectedArrivalPortDate: "2026-06-25T00:00:00.000Z",
      expectedFactoryArrivalDate: "2026-06-28T00:00:00.000Z",
      logisticsNo: "",
      customsOwnerId: null,
      documentStatus: "待补充",
      items: [
        {
          ...base.items[0],
          plannedQuantity: 0,
          material: { id: "material-1", name: "演示前驱原料甲", includedInManual: false },
        },
      ],
    },
    today,
  });
  assert.equal(overdue.riskLevel, "高");
  assert.ok(overdue.tips.some((tip) => tip.message.includes("预计到港日期已过")));
  assert.ok(overdue.tips.some((tip) => tip.message.includes("资料仍待补充")));
  assert.ok(overdue.tips.some((tip) => tip.message.includes("未纳入手册")));
  assert.ok(overdue.tips.some((tip) => tip.message.includes("已发运但物流单号为空")));

  const arrivedWithoutBatch = calculateImportProcurementRiskSummary({
    procurement: {
      ...base,
      transportStatus: "已到厂",
      actualFactoryArrivalDate: "2026-07-01T00:00:00.000Z",
      linkedImportBatchId: null,
    },
    today,
  });
  assert.equal(arrivedWithoutBatch.riskLevel, "高");
  assert.ok(arrivedWithoutBatch.tips.some((tip) => tip.message.includes("已到厂但尚未关联进口批次")));

  const missingManual = calculateImportProcurementRiskSummary({
    procurement: { ...base, manualId: null },
    today,
  });
  assert.equal(missingManual.riskLevel, "高");
  assert.ok(missingManual.tips.some((tip) => tip.message.includes("未绑定手册")));
});

test("purchase totals convert mass and preserve dispatch risk with incompatible units", () => {
  const a = { unit: "t", plannedQuantity: 1 };
  const b = { unit: "公斤", plannedQuantity: 500, shippedQuantity: 500 };
  const procurement = { items: [a, b], documentStatus: "待补充" };
  const result = calculateImportProcurementRiskSummary({ procurement });
  assert.equal(result.totalPlannedQuantity, 1.5);
  assert.equal(result.totalShippedQuantity, 0.5);
  assert.equal(result.quantityUnit, "t");
  for (const unit of ["箱", ""]) {
    const mixed = calculateImportProcurementRiskSummary({ procurement: { ...procurement, items: [a, { ...b, unit }] } });
    assert.equal(mixed.totalPlannedQuantity, null);
    assert(mixed.tips.some((tip) => tip.message.includes("资料仍待补充")));
  }
});
