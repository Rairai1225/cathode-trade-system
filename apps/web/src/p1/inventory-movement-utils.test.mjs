import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptyAdjustmentForm,
  formatDirection,
  formatMovementType,
  mapAdjustmentFormToPayload,
  mapInventoryMovementPatchToPayload,
  summarizeMovementItem,
  validateAdjustmentForm,
} from "./inventory-movement-utils.mjs";

test("inventory movement helpers display directions and movement type", () => {
  assert.equal(formatDirection("增加"), "增加");
  assert.equal(formatDirection("减少"), "减少");
  assert.equal(formatMovementType("进口入库"), "进口入库");
  assert.equal(formatMovementType("unknown"), "unknown");
});

test("empty adjustment form generates editable adjustment movement number", () => {
  const form = createEmptyAdjustmentForm(new Date("2026-06-05T09:08:07"));
  assert.equal(form.movementType, "调整");
  assert.match(form.movementNo, /^MOV-ADJ-20260605-090807$/);
});

test("inventory adjustment validation requires item reference, positive quantity and reason", () => {
  assert.deepEqual(
    validateAdjustmentForm({
      movementNo: "",
      manualId: "",
      itemKind: "material",
      materialId: "",
      productItemId: "",
      movementType: "调整",
      direction: "",
      quantity: "0",
      unit: "",
      stockLocation: "",
      movementAt: "",
      adjustmentReason: "",
      remark: "",
    }),
    [
      "请填写库存流水号",
      "请选择所属手册",
      "料件维度请选择料件",
      "请选择库存方向",
      "数量必须大于 0",
      "请填写单位",
      "请填写库存地点",
      "请选择动作时间",
      "调整库存时请填写调整原因",
    ],
  );
});

test("inventory adjustment payload fixes movement type and clears unused reference", () => {
  assert.deepEqual(
    mapAdjustmentFormToPayload({
      movementNo: "MOV-ADJ-001",
      manualId: "manual-1",
      itemKind: "product_item",
      materialId: "mat-1",
      productItemId: "item-1",
      movementType: "调整",
      direction: "减少",
      quantity: "10",
      unit: "kg",
      stockLocation: "运营工厂保税仓",
      movementAt: "2026-06-15",
      adjustmentReason: " 盘点差异 ",
      remark: "",
    }),
    {
      movementNo: "MOV-ADJ-001",
      manualId: "manual-1",
      itemKind: "product_item",
      materialId: null,
      productItemId: "item-1",
      movementType: "调整",
      direction: "减少",
      quantity: 10,
      unit: "kg",
      stockLocation: "运营工厂保税仓",
      warehouseId: null,
      storageLocationId: null,
      movementAt: "2026-06-15",
      adjustmentReason: "盘点差异",
      remark: null,
    },
  );
});

test("inventory patch payload only exposes safe editable fields", () => {
  assert.deepEqual(
    mapInventoryMovementPatchToPayload({ status: "作废", adjustmentReason: " 作废说明 ", remark: " 备注 " }),
    { status: "作废", adjustmentReason: "作废说明", remark: "备注" },
  );
});

test("inventory summary displays material or product item name", () => {
  assert.equal(summarizeMovementItem({ material: { code: "MAT-001", name: "硫酸镍" } }), "MAT-001 / 硫酸镍");
  assert.equal(summarizeMovementItem({ productItem: { code: "ITEM-001", name: "NCM-D01" } }), "ITEM-001 / NCM-D01");
});
