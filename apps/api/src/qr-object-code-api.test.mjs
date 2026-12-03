import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  QR_OBJECT_CODE_SEED_ITEMS,
  buildQrObjectCodeListWhere,
  serializeQrObjectCode,
  validateQrObjectCodePayload,
} = require("./qr-object-code-api.js");

test("validateQrObjectCodePayload requires core fields and normalizes code", () => {
  assert.throws(
    () => validateQrObjectCodePayload({ code: "", name: "原料", category: "物料对象", description: "说明" }),
    /请填写编码/,
  );
  assert.throws(
    () => validateQrObjectCodePayload({ code: "YL", name: "", category: "物料对象", description: "说明" }),
    /请填写中文名称/,
  );
  assert.throws(
    () => validateQrObjectCodePayload({ code: "YL", name: "原料", category: "", description: "说明" }),
    /请填写分类/,
  );
  assert.throws(
    () => validateQrObjectCodePayload({ code: "YL", name: "原料", category: "物料对象", description: "" }),
    /请填写大白话说明/,
  );

  assert.deepEqual(
    validateQrObjectCodePayload({
      code: " yl ",
      name: " 原料 ",
      category: "物料对象",
      description: " 保税料件 ",
      examples: "演示前驱原料甲、演示原料丙",
      sortOrder: "3",
      isActive: false,
    }),
    {
      code: "YL",
      name: "原料",
      category: "物料对象",
      description: "保税料件",
      examples: "演示前驱原料甲、演示原料丙",
      sortOrder: 3,
      isActive: false,
    },
  );
});

test("buildQrObjectCodeListWhere supports keyword, category and active filters", () => {
  const where = buildQrObjectCodeListWhere(
    new URL("http://127.0.0.1/api/v1/qr-object-codes?keyword=原料&category=物料对象&active=false"),
  );

  assert.equal(where.category, "物料对象");
  assert.equal(where.isActive, false);
  assert.ok(where.OR.some((condition) => condition.code?.contains === "原料"));
  assert.ok(where.OR.some((condition) => condition.name?.contains === "原料"));
  assert.ok(where.OR.some((condition) => condition.description?.contains === "原料"));
  assert.ok(where.OR.some((condition) => condition.examples?.contains === "原料"));
});

test("serializeQrObjectCode exposes label and value for future selectors", () => {
  const serialized = serializeQrObjectCode({
    id: "code-1",
    code: "TP",
    name: "托盘/吨袋",
    category: "包装对象",
    description: "现场一托一码、一吨袋一码使用的包装单元码。",
    examples: "吨袋、托盘",
    sortOrder: 11,
    isActive: true,
    createdAt: new Date("2026-06-20T00:00:00.000Z"),
    updatedAt: new Date("2026-06-20T01:00:00.000Z"),
  });

  assert.equal(serialized.value, "TP");
  assert.equal(serialized.label, "TP - 托盘/吨袋");
  assert.equal(serialized.description, "现场一托一码、一吨袋一码使用的包装单元码。");
  assert.equal(serialized.examples, "吨袋、托盘");
});

test("seed items include the initial QR object code library", () => {
  assert.deepEqual(
    QR_OBJECT_CODE_SEED_ITEMS.map((item) => item.code),
    ["YL", "QQT", "CP", "BHG", "FCP", "WFD", "FHD", "RKD", "CKD", "PC", "TP"],
  );
  assert.ok(QR_OBJECT_CODE_SEED_ITEMS.every((item) => item.description && item.examples));
});
