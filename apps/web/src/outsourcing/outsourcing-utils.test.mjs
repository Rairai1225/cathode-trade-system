import assert from "node:assert/strict";
import test from "node:test";

import {
  canDeleteIssueItem,
  canDeleteReturnItem,
  canEditIssueItemKeyFields,
  canEditReturnItemKeyFields,
  collectOutsourcingInventoryMovements,
  createAbnormalCloseForm,
  createConfirmIssueForm,
  createConfirmLossForm,
  createConfirmReturnForm,
  createEmptyOutsourcingOrderForm,
  generateNextOutsourcingNo,
  getInventoryLockLabel,
  getStatusClass,
  mapIssueItemFormToPayload,
  mapReturnItemFormToPayload,
  outsourcingActionHelpText,
  outsourcingInventoryEmptyText,
  outsourcingInventoryHelpText,
  outsourcingLockHelpText,
  validateAbnormalCloseForm,
  validateConfirmIssueForm,
  validateConfirmLossForm,
  validateConfirmReturnForm,
  validateIssueItemForm,
  validateOutsourcingOrderForm,
  validateReturnItemForm,
} from "./outsourcing-utils.mjs";

test("outsourcing order validation requires core fields", () => {
  const form = createEmptyOutsourcingOrderForm();
  form.outsourcingNo = "";
  form.manualId = "";
  form.outsourcingCompanyName = "";
  form.outsourcingFilingStatus = "";
  form.status = "";

  assert.deepEqual(validateOutsourcingOrderForm(form), [
    "请填写外发单号",
    "请选择所属手册",
    "请填写外发单位",
    "请选择外发备案状态",
    "请选择外发加工单状态",
  ]);
});

test("generateNextOutsourcingNo increments current monthly sequence", () => {
  const now = new Date("2026-06-20T00:00:00Z");
  const no = generateNextOutsourcingNo(
    [{ outsourcingNo: "OUT-202606-001" }, { outsourcingNo: "OUT-202606-009" }, { outsourcingNo: "OUT-202605-099" }],
    now,
  );

  assert.equal(no, "OUT-202606-010");
});

test("issue item validation requires material and positive issue quantity", () => {
  assert.deepEqual(validateIssueItemForm({ materialId: "", issueQuantity: "0", unit: "" }), [
    "请选择外发料件",
    "外发数量必须大于 0",
    "请填写单位",
  ]);
});

test("return item validation rejects negative quantities", () => {
  assert.deepEqual(
    validateReturnItemForm({
      productItemId: "item-1",
      returnQuantity: "-1",
      confirmedLossQuantity: "-2",
      pendingDifferenceQuantity: "-3",
      unit: "kg",
    }),
    ["返还数量不能为负数", "已确认损耗数量不能为负数", "待核对差异数量不能为负数"],
  );
});

test("linked inventory movement locks key issue item fields and delete action", () => {
  const item = { inventoryMovementId: "mov-1" };

  assert.equal(canEditIssueItemKeyFields(item), false);
  assert.equal(canDeleteIssueItem(item), false);
  assert.equal(getInventoryLockLabel(item), "已生成流水，关键字段已锁定");
  assert.deepEqual(mapIssueItemFormToPayload({ remark: "仅补备注", issueQuantity: "100" }, true), { remark: "仅补备注" });
});

test("linked inventory movement locks key return item fields but allows loss and difference", () => {
  const item = { inventoryMovementId: "mov-2" };

  assert.equal(canEditReturnItemKeyFields(item), false);
  assert.equal(canDeleteReturnItem(item), false);
  assert.deepEqual(
    mapReturnItemFormToPayload(
      { returnQuantity: "100", confirmedLossQuantity: "2", pendingDifferenceQuantity: "3", remark: "复核" },
      true,
    ),
    { confirmedLossQuantity: 2, pendingDifferenceQuantity: 3, remark: "复核" },
  );
});

test("confirm loss requires reason and validates adjustment quantities", () => {
  const form = createConfirmLossForm({
    returnItems: [{ id: "ret-1", confirmedLossQuantity: 0, pendingDifferenceQuantity: 0 }],
  });
  form.lossReason = "";
  form.returnItemAdjustments[0].confirmedLossQuantity = "-1";

  assert.deepEqual(validateConfirmLossForm(form), ["请填写损耗或差异原因", "已确认损耗数量不能为负数"]);
});

test("outsourcing confirm forms guard missing details and keep warehouse defaults", () => {
  assert.equal(createConfirmIssueForm({ issueDate: "" }).stockLocation, "运营工厂保税仓");
  assert.equal(createConfirmReturnForm().inboundLocation, "运营工厂中间品仓");

  assert.deepEqual(validateConfirmIssueForm({ issueDate: "", stockLocation: "" }, { issueItemCount: 0 }), [
    "确认外发出库前请先维护外发料件明细",
    "请选择外发日期",
    "请填写出库库存地点",
  ]);
  assert.deepEqual(validateConfirmReturnForm({ returnDate: "", inboundLocation: "" }, { returnItemCount: 0 }), [
    "确认返还入库前请先维护返还明细",
    "请选择返还日期",
    "请填写入库地点",
  ]);
});

test("abnormal close requires reason", () => {
  assert.deepEqual(validateAbnormalCloseForm(createAbnormalCloseForm()), ["请填写异常关闭原因"]);
});

test("collectOutsourcingInventoryMovements merges issue and return movement summaries", () => {
  const rows = collectOutsourcingInventoryMovements({
    issueItems: [
      {
        material: { code: "MAT-1", name: "硫酸镍" },
        inventoryMovement: { id: "mov-1", movementType: "外发出库" },
      },
    ],
    returnItems: [
      {
        productItem: { code: "PRE-1", name: "大颗粒前驱体" },
        inventoryMovement: { id: "mov-2", movementType: "外发返还入库" },
      },
    ],
  });

  assert.deepEqual(
    rows.map((row) => [row.id, row.itemName, row.sourceItemType]),
    [
      ["mov-1", "MAT-1 / 硫酸镍", "外发料件"],
      ["mov-2", "PRE-1 / 大颗粒前驱体", "返还物料"],
    ],
  );
});

test("outsourcing status and help text explain operation boundaries", () => {
  assert.match(getStatusClass("异常关闭"), /danger/);
  assert.match(getStatusClass("待外发"), /warning/);
  assert.match(outsourcingActionHelpText.confirmIssue, /不会重复生成/);
  assert.match(outsourcingActionHelpText.confirmReturn, /不会重复生成/);
  assert.match(outsourcingActionHelpText.confirmLoss, /不自动生成库存流水/);
  assert.match(outsourcingInventoryHelpText, /确认外发出库或确认返还入库/);
  assert.match(outsourcingInventoryEmptyText, /确认外发出库或确认返还入库后/);
  assert.match(outsourcingLockHelpText, /锁定关键字段/);
});
