import assert from "node:assert/strict";
import test from "node:test";

import {
  PACKAGE_RULE_BOUNDARY_TIPS,
  buildPackageRuleCsv,
  buildPackageRuleCsvFilename,
  createEmptyPackageRuleForm,
  formatWeightLabel,
  mapPackageRuleFormToPayload,
  packageRuleToForm,
  validatePackageRuleForm,
} from "./package-rule-utils.mjs";

test("package rule validation requires core business fields", () => {
  assert.deepEqual(validatePackageRuleForm(createEmptyPackageRuleForm()), [
    "请填写规则编号",
    "请选择对象类型编码",
    "请填写物料名称快照",
    "请填写包装类型",
    "请填写包装单位",
  ]);

  assert.deepEqual(
    validatePackageRuleForm({
      ...createEmptyPackageRuleForm(),
      ruleCode: " pack-yl-001 ",
      objectTypeCode: " yl ",
      materialId: "mat-1",
      productItemId: "prod-1",
      itemNameSnapshot: "硫酸镍",
      packageType: "托盘",
      packageUnit: "托",
      defaultNetWeight: "-1",
    }),
    ["不能同时关联料件和成品/中间品", "默认净重必须是大于等于 0 的数字"],
  );
});

test("package rule payload normalizes codes and preserves unknown weights as null", () => {
  const payload = mapPackageRuleFormToPayload({
    ...createEmptyPackageRuleForm(),
    ruleCode: " pack-yl-001 ",
    objectTypeCode: " yl ",
    objectTypeName: "原料",
    itemNameSnapshot: " 硫酸镍 ",
    packageType: " 吨袋+托盘 ",
    packageUnit: " 托 ",
    defaultGrossWeight: "",
    defaultNetWeight: "",
    weightUnit: "",
    quantityPerPackage: "1",
    quantityUnit: "",
    isDefault: true,
    isBondedRelated: true,
    allowWeightOverride: true,
    isActive: false,
    sortOrder: "2",
    remark: " 待确认 ",
  });

  assert.deepEqual(payload, {
    ruleCode: "PACK-YL-001",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    materialId: null,
    productItemId: null,
    itemNameSnapshot: "硫酸镍",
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
    isActive: false,
    sortOrder: 2,
    remark: "待确认",
  });
});

test("package rule form maps API items into editable values", () => {
  assert.deepEqual(
    packageRuleToForm({
      ruleCode: "PACK-CP-001",
      objectTypeCode: "CP",
      objectTypeName: "成品",
      productItemId: "prod-1",
      itemNameSnapshot: "最终出口成品 NCM-D02",
      packageType: "托盘",
      packageUnit: "托",
      defaultGrossWeight: 1010,
      defaultNetWeight: null,
      weightUnit: "kg",
      quantityPerPackage: 1,
      quantityUnit: "托",
      isDefault: true,
      isBondedRelated: true,
      allowWeightOverride: false,
      isActive: true,
      sortOrder: 7,
      remark: "备注",
    }),
    {
      ruleCode: "PACK-CP-001",
      objectTypeCode: "CP",
      objectTypeName: "成品",
      materialId: "",
      productItemId: "prod-1",
      itemNameSnapshot: "最终出口成品 NCM-D02",
      packageType: "托盘",
      packageUnit: "托",
      defaultGrossWeight: "1010",
      defaultNetWeight: "",
      weightUnit: "kg",
      quantityPerPackage: "1",
      quantityUnit: "托",
      isDefault: true,
      isBondedRelated: true,
      allowWeightOverride: false,
      isActive: true,
      sortOrder: "7",
      remark: "备注",
    },
  );
});

test("package rule display and CSV export keep pending weights readable", () => {
  assert.equal(formatWeightLabel(null, "kg"), "待确认");
  assert.equal(formatWeightLabel(1000, "kg"), "1000 kg");

  const csv = buildPackageRuleCsv([
    {
      ruleCode: "PACK-YL-001",
      objectTypeCode: "YL",
      objectTypeName: "原料",
      itemSummary: "MAT-NI-001 / 硫酸镍",
      packageType: "吨袋+托盘",
      packageUnit: "托",
      defaultNetWeight: null,
      defaultGrossWeight: 1020,
      weightUnit: "kg",
      isDefault: true,
      allowWeightOverride: true,
      isBondedRelated: true,
      isActive: true,
      remark: '现场称重，"可改"',
    },
  ]);

  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /规则编号,对象类型编码,对象类型名称,关联物料 \/ 成品,包装类型,包装单位,默认净重,默认毛重,重量单位,是否默认,是否允许修改重量,是否保税相关,是否启用,备注/);
  assert.match(csv, /PACK-YL-001,YL,原料,MAT-NI-001 \/ 硫酸镍,吨袋\+托盘,托,待确认,1020 kg,kg,是,是,是,启用,"现场称重，""可改"""/);
  assert.equal(buildPackageRuleCsvFilename(), "package-rules.csv");
});

test("package rule boundary text excludes execution features", () => {
  const text = PACKAGE_RULE_BOUNDARY_TIPS.join(" ");
  assert.match(text, /本页不生成二维码/);
  assert.match(text, /本页不打印标签/);
  assert.match(text, /本页不执行扫码/);
  assert.match(text, /本页不改变库存/);
  assert.match(text, /正式数量仍应以实际称重或单据为准/);
});
