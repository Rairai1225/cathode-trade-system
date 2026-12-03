import assert from "node:assert/strict";
import test from "node:test";

import {
  QR_OBJECT_CODE_BOUNDARY_TIPS,
  QR_OBJECT_CODE_CATEGORIES,
  QR_OBJECT_CODE_USAGE_EXAMPLES,
  buildQrObjectCodeCsv,
  createEmptyQrObjectCodeForm,
  mapQrObjectCodeFormToPayload,
  normalizeQrObjectCodeForm,
  qrObjectCodeToForm,
  validateQrObjectCodeForm,
  yesNo,
} from "./qr-object-code-utils.mjs";

test("qr object code form validation requires core business fields", () => {
  assert.deepEqual(validateQrObjectCodeForm(createEmptyQrObjectCodeForm()), [
    "请填写编码",
    "请填写中文名称",
    "请选择分类",
    "请填写大白话说明",
  ]);
});

test("qr object code form validation requires uppercase letters or numbers and integer sort order", () => {
  const errors = validateQrObjectCodeForm({
    ...createEmptyQrObjectCodeForm(),
    code: "原料",
    name: "原料",
    category: "物料对象",
    description: "保税料件",
    sortOrder: "1.5",
  });

  assert.deepEqual(errors, ["编码只能使用 2-12 位大写英文或数字", "排序必须是整数"]);
});

test("qr object code form normalizes code for readable maintenance", () => {
  assert.deepEqual(
    normalizeQrObjectCodeForm({
      ...createEmptyQrObjectCodeForm(),
      code: " yl ",
      name: " 原料 ",
      category: "物料对象",
      description: " 硫酸镍、硫酸钴 ",
      examples: " 硫酸镍 ",
      sortOrder: " 2 ",
      isActive: false,
    }),
    {
      code: "YL",
      name: "原料",
      category: "物料对象",
      description: "硫酸镍、硫酸钴",
      examples: "硫酸镍",
      sortOrder: "2",
      isActive: false,
    },
  );
});

test("qr object code form payload trims text and keeps active state", () => {
  assert.deepEqual(
    mapQrObjectCodeFormToPayload({
      code: " ckd ",
      name: " 出口单 ",
      category: "单据对象",
      description: " 出口出库或装柜时使用 ",
      examples: " 出口出库单、装柜单 ",
      sortOrder: "9",
      isActive: false,
    }),
    {
      code: "CKD",
      name: "出口单",
      category: "单据对象",
      description: "出口出库或装柜时使用",
      examples: "出口出库单、装柜单",
      sortOrder: 9,
      isActive: false,
    },
  );
});

test("qr object code form maps existing API item for editing", () => {
  assert.deepEqual(
    qrObjectCodeToForm({
      code: "TP",
      name: "托盘/吨袋",
      category: "包装对象",
      description: "现场一托一码、一吨袋一码使用的包装单元码。",
      examples: "吨袋、托盘",
      sortOrder: 11,
      isActive: false,
    }),
    {
      code: "TP",
      name: "托盘/吨袋",
      category: "包装对象",
      description: "现场一托一码、一吨袋一码使用的包装单元码。",
      examples: "吨袋、托盘",
      sortOrder: "11",
      isActive: false,
    },
  );
});

test("qr object code constants explain categories, examples and current boundaries", () => {
  assert.deepEqual(QR_OBJECT_CODE_CATEGORIES, ["物料对象", "单据对象", "业务对象", "包装对象"]);
  assert.ok(QR_OBJECT_CODE_USAGE_EXAMPLES.some((item) => item.code === "YL" && item.text.includes("原料")));
  assert.ok(QR_OBJECT_CODE_USAGE_EXAMPLES.some((item) => item.code === "CKD" && item.text.includes("出口")));
  assert.ok(QR_OBJECT_CODE_BOUNDARY_TIPS.includes("本页不生成二维码"));
  assert.ok(QR_OBJECT_CODE_BOUNDARY_TIPS.includes("本页不打印标签"));
  assert.ok(QR_OBJECT_CODE_BOUNDARY_TIPS.includes("本页不执行扫码"));
  assert.ok(QR_OBJECT_CODE_BOUNDARY_TIPS.includes("本页不改变库存"));
  assert.ok(QR_OBJECT_CODE_BOUNDARY_TIPS.includes("本页不生成台账"));
});

test("qr object code CSV export is Excel compatible and escapes Chinese content", () => {
  const csv = buildQrObjectCodeCsv([
    {
      code: "YL",
      name: "原料",
      category: "物料对象",
      description: "硫酸镍、硫酸钴等保税料件",
      examples: "硫酸镍, 硫酸钴",
      sortOrder: 1,
      isActive: true,
    },
    {
      code: "TP",
      name: "托盘/吨袋",
      category: "包装对象",
      description: "现场一托一码\n一吨袋一码",
      examples: '吨袋、"托盘"',
      sortOrder: 11,
      isActive: false,
    },
  ]);

  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /编码,中文名称,分类,说明,示例,是否启用,排序/);
  assert.match(csv, /YL,原料,物料对象,硫酸镍、硫酸钴等保税料件,"硫酸镍, 硫酸钴",启用,1/);
  assert.match(csv, /"现场一托一码\n一吨袋一码","吨袋、""托盘""",停用,11/);
});

test("yesNo displays active state for business users", () => {
  assert.equal(yesNo(true), "是");
  assert.equal(yesNo(false), "否");
});
