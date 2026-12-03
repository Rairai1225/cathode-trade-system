import assert from "node:assert/strict";
import test from "node:test";
import {
  balanceItemName,
  formatDateTime,
  formatQuantity,
  getBalanceDirectionLabel,
  getItemKindLabel,
  manualBalanceRecalculateHint,
  mapManualBalanceFormToPayload,
  validateManualBalanceForm,
} from "./manual-balance-utils.mjs";

test("manual balance helpers display quantities and business labels", () => {
  assert.equal(formatQuantity(1234.5), "1,234.5");
  assert.equal(formatQuantity(null), "0");
  assert.equal(getItemKindLabel("material"), "料件");
  assert.equal(getItemKindLabel("product_item"), "成品/中间品");
  assert.equal(getBalanceDirectionLabel("import_material"), "进口料件维度");
  assert.equal(getBalanceDirectionLabel("export_product"), "出口成品维度");
  assert.equal(formatDateTime("2026-06-05T08:30:00.000Z").startsWith("2026-06-05"), true);
});

test("manual balance validation checks itemKind references and negative numbers", () => {
  assert.deepEqual(
    validateManualBalanceForm({
      manualId: "manual-1",
      itemKind: "material",
      materialId: "",
      productItemId: "",
      balanceDirection: "import_material",
      registeredQuantity: "100",
      balanceStatus: "正常",
      reconciliationNote: "",
    }),
    ["料件维度请选择料件"],
  );

  assert.deepEqual(
    validateManualBalanceForm({
      manualId: "manual-1",
      itemKind: "product_item",
      materialId: "mat-1",
      productItemId: "",
      balanceDirection: "export_product",
      registeredQuantity: "-1",
      balanceStatus: "正常",
      reconciliationNote: "",
    }),
    ["成品/中间品维度请选择成品或中间品", "备案数量不能为负数"],
  );
});

test("manual balance payload clears unused item reference", () => {
  assert.deepEqual(
    mapManualBalanceFormToPayload({
      manualId: "manual-1",
      itemKind: "material",
      materialId: "mat-1",
      productItemId: "item-1",
      balanceDirection: "import_material",
      registeredQuantity: "1000",
      balanceStatus: "正常",
      reconciliationNote: " 已核对 ",
    }),
    {
      manualId: "manual-1",
      itemKind: "material",
      materialId: "mat-1",
      productItemId: null,
      balanceDirection: "import_material",
      registeredQuantity: 1000,
      balanceStatus: "正常",
      reconciliationNote: "已核对",
    },
  );
});

test("manual balance display and recalculate hint are business friendly", () => {
  assert.equal(balanceItemName({ material: { code: "MAT-001", name: "硫酸镍" } }), "MAT-001 / 硫酸镍");
  assert.equal(balanceItemName({ productItem: { code: "ITEM-001", name: "NCM-D01" } }), "ITEM-001 / NCM-D01");
  assert.match(manualBalanceRecalculateHint, /进口批次和库存流水/);
  assert.match(manualBalanceRecalculateHint, /登记单位/);
  assert.match(manualBalanceRecalculateHint, /按已生成的库存流水计入/);
});
