import assert from "node:assert/strict";
import test from "node:test";

import {
  buildDictionaryCautionTips,
  createEmptyDictionaryForm,
  deriveDictionaryCategoryOptions,
  dictionaryToForm,
  mapDictionaryFormToPayload,
  validateDictionaryForm,
  yesNo,
} from "./dictionary-utils.mjs";

test("dictionary validation requires P0 core fields", () => {
  const errors = validateDictionaryForm(createEmptyDictionaryForm());

  assert.deepEqual(errors, ["请填写字典类别", "请填写字典名称", "请填写字典值"]);
});

test("dictionary validation requires integer sort order", () => {
  const errors = validateDictionaryForm({
    ...createEmptyDictionaryForm(),
    category: "客户类型",
    label: "海外最终客户",
    value: "海外最终客户",
    sortOrder: "1.5",
  });

  assert.deepEqual(errors, ["排序必须是整数"]);
});

test("dictionary form payload trims text and keeps enabled state", () => {
  const payload = mapDictionaryFormToPayload({
    category: " 客户类型 ",
    label: " 海外最终客户 ",
    value: " OVERSEA_END_CUSTOMER ",
    isEnabled: false,
    sortOrder: " 20 ",
    remark: " 影响客户管理下拉 ",
  });

  assert.deepEqual(payload, {
    category: "客户类型",
    label: "海外最终客户",
    value: "OVERSEA_END_CUSTOMER",
    isEnabled: false,
    sortOrder: 20,
    remark: "影响客户管理下拉",
  });
});

test("dictionary form maps existing item for editing", () => {
  const form = dictionaryToForm({
    category: "文件类别",
    label: "单耗依据",
    value: "单耗依据",
    isEnabled: false,
    sortOrder: 3,
    remark: "测试",
  });

  assert.deepEqual(form, {
    category: "文件类别",
    label: "单耗依据",
    value: "单耗依据",
    isEnabled: false,
    sortOrder: "3",
    remark: "测试",
  });
});

test("dictionary categories are derived from existing data", () => {
  const options = deriveDictionaryCategoryOptions([
    { category: "客户类型" },
    { category: "风险等级" },
    { category: "客户类型" },
    { category: "" },
    null,
  ]);

  assert.deepEqual(options, [
    { label: "客户类型", value: "客户类型" },
    { label: "风险等级", value: "风险等级" },
  ]);
});

test("dictionary caution tips highlight risky edits and disable action", () => {
  const tips = buildDictionaryCautionTips(
    {
      category: "客户状态",
      label: "启用",
      value: "ACTIVE",
      isEnabled: false,
    },
    {
      category: "客户类型",
      value: "CUSTOMER",
      isEnabled: true,
    },
  );

  assert.deepEqual(tips, [
    "字典类别变更会影响相关页面读取下拉选项，请谨慎",
    "字典值变更可能影响已有业务数据的筛选和展示，请谨慎",
    "停用后可能影响相关页面下拉选项和筛选",
  ]);
});

test("yesNo displays boolean values for business users", () => {
  assert.equal(yesNo(true), "是");
  assert.equal(yesNo(false), "否");
});
