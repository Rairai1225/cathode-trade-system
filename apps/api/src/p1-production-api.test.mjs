import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  assertInputItemCanChange,
  assertOutputItemCanChange,
  buildProductionMovementNo,
  calculateProductionSummary,
  validateProductionInputItemPayload,
  validateProductionOutputItemPayload,
  validateProductionRecordPayload,
} = require("./p1-production-api.js");

test("buildProductionMovementNo creates stable unique input and output movement numbers", () => {
  assert.equal(
    buildProductionMovementNo("input", "PROD-202606-001", "cfa53a5ca4f1455d7b8d13545"),
    "MOV-PROD-IN-PROD-202606-001-cfa53a5ca4f1455d7b8d13545",
  );
  assert.equal(
    buildProductionMovementNo("output", "PROD-202606-001", "c51138a809f9f6c812a099af9"),
    "MOV-PROD-OUT-PROD-202606-001-c51138a809f9f6c812a099af9",
  );

  assert.notEqual(
    buildProductionMovementNo("input", "PROD-202606-001", "cfa53a5ca4f1455d7b8d13545"),
    buildProductionMovementNo("input", "PROD-202606-001", "c51138a809f9f6c812a099af9"),
  );
});

test("validateProductionRecordPayload requires production number, manual, stage, and status", () => {
  assert.throws(
    () => validateProductionRecordPayload({ productionNo: "", manualId: "manual-1", productionStage: "运营工厂烧结", status: "待工艺确认" }),
    /请填写生产记录号/,
  );
  assert.throws(
    () => validateProductionRecordPayload({ productionNo: "PROD-001", productionStage: "运营工厂烧结", status: "待工艺确认" }),
    /请填写所属手册/,
  );
  assert.deepEqual(
    validateProductionRecordPayload({ productionNo: "PROD-001", manualId: "manual-1", productionStage: "运营工厂烧结", status: "待工艺确认" }),
    {
      productionNo: "PROD-001",
      manualId: "manual-1",
      productionStage: "运营工厂烧结",
      status: "待工艺确认",
      processConfirmStatus: "待确认",
      customsConfirmStatus: "待确认",
    },
  );
});

test("validateProductionInputItemPayload enforces item kind references and positive quantity", () => {
  assert.throws(
    () => validateProductionInputItemPayload({ itemKind: "material", inputQuantity: 100, unit: "kg", sourceStockLocation: "运营工厂保税仓" }),
    /投入物料类型为 material 时必须选择料件/,
  );
  assert.throws(
    () => validateProductionInputItemPayload({ itemKind: "product_item", inputQuantity: 100, unit: "kg", sourceStockLocation: "运营工厂中间品仓" }),
    /投入物料类型为 product_item 时必须选择成品\/中间品/,
  );
  assert.throws(
    () => validateProductionInputItemPayload({ itemKind: "material", materialId: "material-1", inputQuantity: 0, unit: "kg", sourceStockLocation: "运营工厂保税仓" }),
    /投入数量必须大于 0/,
  );
  assert.deepEqual(
    validateProductionInputItemPayload({ itemKind: "material", materialId: "material-1", productItemId: "ignored", inputQuantity: 100, unit: "kg", sourceStockLocation: "运营工厂保税仓" }),
    {
      itemKind: "material",
      materialId: "material-1",
      productItemId: null,
      inputQuantity: 100,
      unit: "kg",
      sourceStockLocation: "运营工厂保税仓",
    },
  );
});

test("validateProductionOutputItemPayload requires product item, positive quantity, unit, and inbound location", () => {
  assert.throws(
    () => validateProductionOutputItemPayload({ outputQuantity: 100, unit: "kg", inboundLocation: "运营工厂成品仓" }),
    /请选择产出物料/,
  );
  assert.throws(
    () => validateProductionOutputItemPayload({ productItemId: "product-1", outputQuantity: -1, unit: "kg", inboundLocation: "运营工厂成品仓" }),
    /产出数量必须大于 0/,
  );
  assert.deepEqual(
    validateProductionOutputItemPayload({ productItemId: "product-1", outputQuantity: 100, unit: "kg", inboundLocation: "运营工厂成品仓", isFinalExportProduct: true }),
    {
      productItemId: "product-1",
      outputQuantity: 100,
      unit: "kg",
      inboundLocation: "运营工厂成品仓",
      isFinalExportProduct: true,
    },
  );
});

test("linked production input and output items reject key field changes", () => {
  assert.throws(
    () => assertInputItemCanChange({ inventoryMovementId: "mov-1" }, { inputQuantity: 99 }),
    /已生成库存流水的投入明细不能修改关键字段/,
  );
  assert.throws(
    () => assertOutputItemCanChange({ inventoryMovementId: "mov-1" }, { productItemId: "product-2" }),
    /已生成库存流水的产出明细不能修改关键字段/,
  );
  assert.doesNotThrow(() => assertInputItemCanChange({ inventoryMovementId: "mov-1" }, { remark: "只改备注" }));
  assert.doesNotThrow(() => assertOutputItemCanChange({ inventoryMovementId: "mov-1" }, { remark: "只改备注" }));
});

test("calculateProductionSummary totals active input and output quantities", () => {
  const summary = calculateProductionSummary({
    inputItems: [
      { inputQuantity: 120, deletedAt: null },
      { inputQuantity: "30.5", deletedAt: null },
      { inputQuantity: 999, deletedAt: new Date() },
    ],
    outputItems: [
      { outputQuantity: 90, deletedAt: null },
      { outputQuantity: "10.25", deletedAt: null },
      { outputQuantity: 999, deletedAt: new Date() },
    ],
  });

  assert.equal(summary.inputItemCount, 2);
  assert.equal(summary.outputItemCount, 2);
  assert.equal(summary.inputQuantitySummary, 150.5);
  assert.equal(summary.outputQuantitySummary, 100.25);
});
