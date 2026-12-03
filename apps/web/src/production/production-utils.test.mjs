import assert from "node:assert/strict";
import test from "node:test";

import {
  canDeleteInputItem,
  canDeleteOutputItem,
  canEditInputItemKeyFields,
  canEditOutputItemKeyFields,
  collectProductionInventoryMovements,
  createAbnormalCloseForm,
  createConfirmCustomsForm,
  createConfirmLossForm,
  createConfirmProcessForm,
  createEmptyInputItemForm,
  createEmptyOutputItemForm,
  createEmptyProductionRecordForm,
  generateNextProductionNo,
  mapProductionRecordFormToPayload,
  mapInputItemFormToPayload,
  mapOutputItemFormToPayload,
  productionActionHelpText,
  productionActionSuccessText,
  productionCustomsRiskText,
  productionInventoryEmptyText,
  productionInventoryHelpText,
  productionLockHelpText,
  productionOperationGuideText,
  validateAbnormalCloseForm,
  validateConfirmCustomsForm,
  validateConfirmLossForm,
  validateConfirmProcessForm,
  validateInputItemForm,
  validateOutputItemForm,
  validateProductionRecordForm,
} from "./production-utils.mjs";

test("production record validation requires core fields", () => {
  const form = createEmptyProductionRecordForm();
  form.productionNo = "";
  form.manualId = "";
  form.productionStage = "";

  assert.deepEqual(validateProductionRecordForm(form), ["请填写生产记录号", "请选择所属手册", "请选择生产阶段"]);
});

test("generateNextProductionNo increments current monthly sequence", () => {
  const now = new Date("2026-06-12T08:00:00.000Z");
  const records = [{ productionNo: "PROD-202606-001" }, { productionNo: "PROD-202606-009" }, { productionNo: "PROD-202605-099" }];

  assert.equal(generateNextProductionNo(records, now), "PROD-202606-010");
});

test("locked production record payload only exposes safe editable fields", () => {
  const form = {
    productionNo: "PROD-202606-001",
    manualId: "manual-1",
    routeTemplateId: "route-1",
    consumptionId: "cons-1",
    productionStage: "运营工厂烧结",
    productionDate: "2026-06-12",
    productionBatchNo: "B-1",
    status: "已确认",
    processConfirmStatus: "已确认",
    customsConfirmStatus: "已确认",
    lossReason: "正常损耗",
    remark: "保留说明",
  };

  assert.deepEqual(mapProductionRecordFormToPayload(form, true), {
    processConfirmStatus: "已确认",
    customsConfirmStatus: "已确认",
    lossReason: "正常损耗",
    remark: "保留说明",
  });
});

test("input item validation follows itemKind and positive quantity rules", () => {
  const form = createEmptyInputItemForm();

  form.itemKind = "material";
  form.materialId = "";
  form.inputQuantity = "0";
  assert.deepEqual(validateInputItemForm(form), ["请选择料件", "投入数量必须大于 0"]);

  form.itemKind = "product_item";
  form.productItemId = "";
  form.inputQuantity = "3";
  assert.deepEqual(validateInputItemForm(form), ["请选择成品/中间品"]);
});

test("input item payload clears the unused item reference", () => {
  const form = {
    itemKind: "material",
    materialId: "mat-1",
    productItemId: "prod-1",
    inputQuantity: "12.5",
    unit: "kg",
    sourceStockLocation: "运营工厂保税仓",
    remark: "  test  ",
  };

  assert.deepEqual(mapInputItemFormToPayload(form), {
    itemKind: "material",
    materialId: "mat-1",
    productItemId: null,
    inputQuantity: 12.5,
    unit: "kg",
    sourceStockLocation: "运营工厂保税仓",
    remark: "test",
  });
});

test("output item validation requires product item and positive quantity", () => {
  const form = createEmptyOutputItemForm();
  form.productItemId = "";
  form.outputQuantity = "-1";

  assert.deepEqual(validateOutputItemForm(form), ["请选择产出物料", "产出数量必须大于 0"]);
});

test("output item payload maps final export flag", () => {
  const form = {
    productItemId: "prod-1",
    outputQuantity: "8",
    unit: "kg",
    inboundLocation: "运营工厂成品仓",
    isFinalExportProduct: true,
    remark: "",
  };

  assert.deepEqual(mapOutputItemFormToPayload(form), {
    productItemId: "prod-1",
    outputQuantity: 8,
    unit: "kg",
    inboundLocation: "运营工厂成品仓",
    isFinalExportProduct: true,
    remark: null,
  });
});

test("linked inventory movement locks production detail key fields and delete actions", () => {
  const linked = { inventoryMovementId: "mov-1" };

  assert.equal(canEditInputItemKeyFields(linked), false);
  assert.equal(canEditOutputItemKeyFields(linked), false);
  assert.equal(canDeleteInputItem(linked), false);
  assert.equal(canDeleteOutputItem(linked), false);
  assert.deepEqual(validateInputItemForm(createEmptyInputItemForm(), true), []);
  assert.deepEqual(validateOutputItemForm(createEmptyOutputItemForm(), true), []);
});

test("action form validation and help text explain inventory behavior", () => {
  assert.match(productionActionHelpText.confirmProcess, /不生成库存流水/);
  assert.match(productionActionHelpText.confirmCustoms, /生产领用出库/);
  assert.match(productionActionHelpText.confirmCustoms, /生产产出入库/);
  assert.match(productionActionHelpText.confirmCustoms, /重算手册余额/);
  assert.match(productionCustomsRiskText, /关键字段会锁定/);
  assert.match(productionCustomsRiskText, /重复确认不会重复生成/);
  assert.match(productionOperationGuideText, /工艺确认只是复核/);
  assert.match(productionOperationGuideText, /关务确认才会生成正式/);
  assert.match(productionActionSuccessText.confirmCustoms, /保持不重复/);
  assert.match(productionActionSuccessText.confirmProcess, /不会生成库存流水/);
  assert.match(productionInventoryHelpText, /关务确认动作生成/);
  assert.match(productionInventoryEmptyText, /关务确认/);
  assert.match(productionLockHelpText, /避免库存流水和手册余额被手工改乱/);

  assert.deepEqual(validateConfirmProcessForm(createConfirmProcessForm({})), []);
  assert.deepEqual(validateConfirmCustomsForm(createConfirmCustomsForm({})), []);
  assert.deepEqual(validateConfirmLossForm(createConfirmLossForm({ lossReason: "" })), ["请填写损耗或差异原因"]);
  assert.deepEqual(validateAbnormalCloseForm(createAbnormalCloseForm()), ["请填写异常关闭原因"]);
});

test("production customs confirmation defaults locations and blocks incomplete inventory data", () => {
  const form = createConfirmCustomsForm({ productionDate: "2026-06-12" });
  assert.equal(form.sourceStockLocation, "运营工厂保税仓");
  assert.equal(form.inboundLocation, "运营工厂成品仓");

  assert.deepEqual(
    validateConfirmCustomsForm(
      { inputMovementAt: "", outputMovementAt: "", sourceStockLocation: "", inboundLocation: "" },
      { inputItemCount: 0, outputItemCount: 0 },
    ),
    [
      "关务确认前请至少维护一条生产投入明细",
      "关务确认前请至少维护一条生产产出明细",
      "请选择生产领用出库日期",
      "请选择生产产出入库日期",
      "请填写来源库存地点",
      "请填写产出入库地点",
    ],
  );
});

test("collectProductionInventoryMovements merges input and output movement summaries", () => {
  const record = {
    inputItems: [
      {
        itemKind: "material",
        material: { code: "M-NI", name: "硫酸镍" },
        inventoryMovement: { id: "mov-in", movementType: "生产领用出库", direction: "减少" },
      },
    ],
    outputItems: [
      {
        productItem: { code: "P-D01", name: "最终出口成品 NCM-D01" },
        inventoryMovement: { id: "mov-out", movementType: "生产产出入库", direction: "增加" },
      },
    ],
  };

  assert.deepEqual(
    collectProductionInventoryMovements(record).map((item) => [item.id, item.itemName, item.sourceItemType]),
    [
      ["mov-in", "M-NI / 硫酸镍", "生产投入"],
      ["mov-out", "P-D01 / 最终出口成品 NCM-D01", "生产产出"],
    ],
  );
});
