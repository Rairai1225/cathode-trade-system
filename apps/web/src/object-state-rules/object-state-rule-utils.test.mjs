import assert from "node:assert/strict";
import test from "node:test";

import {
  OBJECT_STATE_RULE_BOUNDARY_TIPS,
  buildObjectStateRuleCsv,
  buildObjectStateRuleCsvFilename,
  createEmptyObjectStateRuleForm,
  mapObjectStateRuleFormToPayload,
  objectStateRuleToForm,
  validateObjectStateRuleForm,
} from "./object-state-rule-utils.mjs";

test("object state rule validation requires core transition fields", () => {
  const emptyErrors = validateObjectStateRuleForm(createEmptyObjectStateRuleForm());
  assert.ok(emptyErrors.includes("请填写规则编号"));
  assert.ok(emptyErrors.includes("请选择对象类型编码"));
  assert.ok(emptyErrors.includes("请填写动作编码"));
  assert.ok(emptyErrors.includes("请填写动作名称"));
  assert.ok(emptyErrors.includes("请填写前置状态"));
  assert.ok(emptyErrors.includes("请填写目标状态"));
  assert.ok(emptyErrors.includes("请填写大白话说明"));

  assert.deepEqual(
    validateObjectStateRuleForm({
      ...createEmptyObjectStateRuleForm(),
      ruleCode: "STATE-YL-INBOUND-001",
      objectTypeCode: "YL",
      actionCode: "inbound",
      actionName: "入库",
      fromStatus: "已生成",
      toStatus: "已入库",
      description: "原料码生成后允许入库。",
      sortOrder: "1",
    }),
    [],
  );
});

test("object state rule payload normalizes codes and preserves booleans", () => {
  const payload = mapObjectStateRuleFormToPayload({
    ruleCode: " state-yl-inbound-001 ",
    objectTypeCode: " yl ",
    objectTypeName: "原料",
    objectCategory: "物料对象",
    actionCode: " InBound ",
    actionName: " 入库 ",
    fromStatus: " 已生成 ",
    toStatus: " 已入库 ",
    isInventoryImpact: true,
    isPdaEnabled: false,
    isReadOnly: false,
    requiresConfirmation: true,
    requiresRemark: false,
    isActive: true,
    sortOrder: "2",
    description: " 原料码生成后允许入库。 ",
    riskNote: " 重复入库风险 ",
  });

  assert.deepEqual(payload, {
    ruleCode: "STATE-YL-INBOUND-001",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    objectCategory: "物料对象",
    actionCode: "inbound",
    actionName: "入库",
    fromStatus: "已生成",
    toStatus: "已入库",
    isInventoryImpact: true,
    isPdaEnabled: false,
    isReadOnly: false,
    requiresConfirmation: true,
    requiresRemark: false,
    isActive: true,
    sortOrder: 2,
    description: "原料码生成后允许入库。",
    riskNote: "重复入库风险",
  });
});

test("object state rule form maps API items into editable values", () => {
  assert.deepEqual(
    objectStateRuleToForm({
      ruleCode: "STATE-CP-EXPORT-001",
      objectTypeCode: "CP",
      objectTypeName: "成品",
      objectCategory: "物料对象",
      actionCode: "export_outbound",
      actionName: "出口出库",
      fromStatus: "已成品入库",
      toStatus: "已出口",
      isInventoryImpact: true,
      isPdaEnabled: true,
      isReadOnly: false,
      requiresConfirmation: true,
      requiresRemark: true,
      isActive: false,
      sortOrder: 5,
      description: "已入库成品允许出口出库。",
      riskNote: "已出口不能再次出库。",
    }),
    {
      ruleCode: "STATE-CP-EXPORT-001",
      objectTypeCode: "CP",
      objectTypeName: "成品",
      objectCategory: "物料对象",
      actionCode: "export_outbound",
      actionName: "出口出库",
      fromStatus: "已成品入库",
      toStatus: "已出口",
      isInventoryImpact: true,
      isPdaEnabled: true,
      isReadOnly: false,
      requiresConfirmation: true,
      requiresRemark: true,
      isActive: false,
      sortOrder: "5",
      description: "已入库成品允许出口出库。",
      riskNote: "已出口不能再次出库。",
    },
  );
});

test("object state rule CSV export keeps Chinese columns and booleans readable", () => {
  const csv = buildObjectStateRuleCsv([
    {
      ruleCode: "STATE-YL-INBOUND-001",
      objectTypeCode: "YL",
      objectTypeName: "原料",
      objectCategory: "物料对象",
      actionCode: "inbound",
      actionName: "入库",
      fromStatus: "已生成",
      toStatus: "已入库",
      isInventoryImpact: true,
      isPdaEnabled: true,
      isReadOnly: false,
      requiresConfirmation: true,
      requiresRemark: false,
      isActive: true,
      description: "原料码生成后允许入库。",
      riskNote: "重复入库风险",
    },
  ]);

  assert.ok(csv.startsWith("\uFEFF规则编号,对象类型编码"));
  assert.match(csv, /STATE-YL-INBOUND-001,YL,原料,物料对象/);
  assert.match(csv, /是,是,否,是,否,启用/);
  assert.equal(buildObjectStateRuleCsvFilename(), "object-state-rules.csv");
});

test("object state rule boundary text excludes execution features", () => {
  const text = OBJECT_STATE_RULE_BOUNDARY_TIPS.join(" ");
  assert.match(text, /不执行扫码/);
  assert.match(text, /不生成二维码/);
  assert.match(text, /不打印标签/);
  assert.match(text, /不改变库存/);
  assert.match(text, /不生成库存流水/);
  assert.match(text, /不自动生成风险/);
  assert.match(text, /后续 PDA 扫码和扫码流水会读取这里的状态规则/);
});
