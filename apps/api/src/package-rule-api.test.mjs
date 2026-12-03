import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  PACKAGE_RULE_SEED_ITEMS,
  buildPackageRuleSqlWhere,
  serializePackageRule,
  validatePackageRulePayload,
} = require("./package-rule-api.js");

test("validatePackageRulePayload requires core fields and allows unknown default weights", () => {
  assert.throws(
    () => validatePackageRulePayload({ ruleCode: "", objectTypeCode: "YL", packageType: "托盘", packageUnit: "托" }),
    /请填写规则编号/,
  );
  assert.throws(
    () => validatePackageRulePayload({ ruleCode: "PACK-YL-001", objectTypeCode: "", packageType: "托盘", packageUnit: "托" }),
    /请填写对象类型编码/,
  );
  assert.throws(
    () =>
      validatePackageRulePayload({
        ruleCode: "PACK-YL-001",
        objectTypeCode: "YL",
        itemNameSnapshot: "演示前驱原料甲",
        packageType: "",
        packageUnit: "托",
      }),
    /请填写包装类型/,
  );
  assert.throws(
    () =>
      validatePackageRulePayload({
        ruleCode: "PACK-YL-001",
        objectTypeCode: "YL",
        materialId: "mat-1",
        productItemId: "prod-1",
        packageType: "托盘",
        packageUnit: "托",
      }),
    /不能同时关联料件和成品/,
  );
  assert.throws(
    () =>
      validatePackageRulePayload({
        ruleCode: "PACK-YL-001",
        objectTypeCode: "YL",
        packageType: "托盘",
        packageUnit: "托",
      }),
    /请填写物料名称快照/,
  );

  assert.deepEqual(
    validatePackageRulePayload({
      ruleCode: " pack-yl-001 ",
      objectTypeCode: " yl ",
      objectTypeName: "原料",
      itemNameSnapshot: " 演示前驱原料甲 ",
      packageType: " 吨袋+托盘 ",
      packageUnit: " 托 ",
      defaultGrossWeight: "",
      defaultNetWeight: "",
      weightUnit: "",
      quantityPerPackage: "1.5",
      quantityUnit: "",
      isDefault: "true",
      isBondedRelated: "是",
      allowWeightOverride: "1",
      isActive: false,
      sortOrder: "3",
      remark: " 待确认 ",
    }),
    {
      ruleCode: "PACK-YL-001",
      objectTypeCode: "YL",
      objectTypeName: "原料",
      materialId: null,
      productItemId: null,
      itemNameSnapshot: "演示前驱原料甲",
      packageType: "吨袋+托盘",
      packageUnit: "托",
      defaultGrossWeight: null,
      defaultNetWeight: null,
      weightUnit: "kg",
      quantityPerPackage: 1.5,
      quantityUnit: "kg",
      isDefault: true,
      isBondedRelated: true,
      allowWeightOverride: true,
      isActive: false,
      sortOrder: 3,
      remark: "待确认",
    },
  );
});

test("buildPackageRuleSqlWhere supports package rule filters", () => {
  const where = buildPackageRuleSqlWhere(
    new URL(
      "http://127.0.0.1/api/v1/package-rules?keyword=硫酸&objectTypeCode=YL&packageType=吨袋%2B托盘&active=false&materialId=mat-1&isBondedRelated=true",
    ),
  );

  assert.match(where.sql, /"objectTypeCode" = \?/);
  assert.match(where.sql, /"packageType" = \?/);
  assert.match(where.sql, /"isActive" = \?/);
  assert.match(where.sql, /"materialId" = \?/);
  assert.match(where.sql, /"isBondedRelated" = \?/);
  assert.deepEqual(where.params, [
    "%硫酸%",
    "%硫酸%",
    "%硫酸%",
    "%硫酸%",
    "YL",
    "吨袋+托盘",
    0,
    "mat-1",
    1,
  ]);
});

test("serializePackageRule exposes pending weight labels and linked item summaries", () => {
  const serialized = serializePackageRule({
    id: "rule-1",
    ruleCode: "PACK-YL-001",
    qrObjectCodeId: "qr-1",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    materialId: "mat-1",
    productItemId: null,
    itemNameSnapshot: "演示前驱原料甲",
    packageType: "吨袋+托盘",
    packageUnit: "托",
    defaultGrossWeight: null,
    defaultNetWeight: null,
    weightUnit: "kg",
    quantityPerPackage: 1,
    quantityUnit: "kg",
    isDefault: true,
    isBondedRelated: true,
    allowWeightOverride: true,
    isActive: true,
    sortOrder: 1,
    remark: "待确认",
    createdAt: new Date("2026-06-20T00:00:00.000Z"),
    updatedAt: new Date("2026-06-20T01:00:00.000Z"),
    materialCode: "DEMO-RAW-01",
    materialName: "演示前驱原料甲",
    productItemCode: null,
    productItemName: null,
  });

  assert.equal(serialized.value, "rule-1");
  assert.equal(serialized.label, "PACK-YL-001 - 演示前驱原料甲 / 吨袋+托盘");
  assert.equal(serialized.defaultNetWeightLabel, "待确认");
  assert.equal(serialized.itemSummary, "DEMO-RAW-01 / 演示前驱原料甲");
  assert.deepEqual(serialized.material, { id: "mat-1", code: "DEMO-RAW-01", name: "演示前驱原料甲" });
});

test("seed items cover initial package rules without inventing missing material links", () => {
  assert.deepEqual(
    PACKAGE_RULE_SEED_ITEMS.map((item) => item.ruleCode),
    ["PACK-YL-001", "PACK-YL-002", "PACK-YL-003", "PACK-QQT-001", "PACK-QQT-002", "PACK-CP-001", "PACK-CP-002"],
  );

  const cobaltRule = PACKAGE_RULE_SEED_ITEMS.find((item) => item.itemNameSnapshot === "演示原料丙");
  assert.equal(cobaltRule.materialCode, undefined);
  assert.match(cobaltRule.remark, /基础料件中暂无精确演示原料丙档案/);
});
