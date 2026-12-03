import test from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyMaterialForm,
  createEmptyProductItemForm,
  mapMaterialFormToPayload,
  mapProductItemFormToPayload,
  materialToForm,
  productItemToForm,
  validateMaterialForm,
  validateProductItemForm,
  yesNo,
} from "./item-utils.mjs";

test("material validation requires core fields", () => {
  assert.deepEqual(validateMaterialForm(createEmptyMaterialForm()), [
    "请填写料件编号",
    "请填写料件名称",
    "请选择料件类型",
    "请选择料件来源",
    "请填写 HS 编码",
    "请填写计量单位",
    "请选择状态",
  ]);
});

test("material payload trims text and maps booleans", () => {
  const payload = mapMaterialFormToPayload({
    ...createEmptyMaterialForm(),
    code: " MAT-100 ",
    name: " 氢氧化锂 ",
    materialType: "保税料件",
    materialSource: "进口",
    hsCode: " 2825xxxx ",
    unit: " 千克 ",
    includedInManual: true,
    status: "启用",
  });

  assert.equal(payload.code, "MAT-100");
  assert.equal(payload.name, "氢氧化锂");
  assert.equal(payload.includedInManual, true);
});

test("materialToForm maps backend material fields", () => {
  const form = materialToForm({
    code: "MAT-001",
    name: "氢氧化锂",
    includedInManual: false,
    status: "启用",
  });

  assert.equal(form.code, "MAT-001");
  assert.equal(form.includedInManual, false);
});

test("product item validation requires core fields and export HS code", () => {
  assert.deepEqual(validateProductItemForm(createEmptyProductItemForm()), [
    "请填写物料编号",
    "请填写物料名称",
    "请选择物料类型",
    "请选择大小颗粒类型",
    "请填写计量单位",
    "请选择状态",
  ]);

  assert.deepEqual(
    validateProductItemForm({
      ...createEmptyProductItemForm(),
      code: "FG-100",
      name: "最终出口成品",
      itemType: "最终出口成品",
      particleType: "混合",
      unit: "千克",
      status: "启用",
      isExportFinishedProduct: true,
      hsCode: "",
    }),
    ["出口成品请填写 HS 编码"],
  );
});

test("product item payload trims text and maps export flag", () => {
  const payload = mapProductItemFormToPayload({
    ...createEmptyProductItemForm(),
    code: " FG-100 ",
    name: " 最终出口成品 ",
    itemType: "最终出口成品",
    particleType: "混合",
    hsCode: " 2841xxxx ",
    unit: " 千克 ",
    includedInManual: true,
    isExportFinishedProduct: true,
    status: "启用",
  });

  assert.equal(payload.code, "FG-100");
  assert.equal(payload.isExportFinishedProduct, true);
  assert.equal(payload.hsCode, "2841xxxx");
});

test("productItemToForm and yesNo provide display-friendly values", () => {
  const form = productItemToForm({
    code: "WIP-001",
    name: "大颗粒前驱体",
    includedInManual: true,
    isExportFinishedProduct: false,
  });

  assert.equal(form.code, "WIP-001");
  assert.equal(form.isExportFinishedProduct, false);
  assert.equal(yesNo(true), "是");
  assert.equal(yesNo(false), "否");
});
