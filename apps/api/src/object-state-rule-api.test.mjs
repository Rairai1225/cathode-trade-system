import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  OBJECT_STATE_RULE_SEED_ITEMS,
  buildObjectStateRuleSqlWhere,
  serializeObjectStateRule,
  validateObjectStateRulePayload,
} = require("./object-state-rule-api.js");

test("validateObjectStateRulePayload requires core transition fields", () => {
  assert.throws(
    () => validateObjectStateRulePayload({ ruleCode: "", objectTypeCode: "YL", actionCode: "inbound", fromStatus: "已生成", toStatus: "已入库" }),
    /请填写规则编号/,
  );
  assert.throws(
    () => validateObjectStateRulePayload({ ruleCode: "STATE-YL-INBOUND-001", objectTypeCode: "", actionCode: "inbound", fromStatus: "已生成", toStatus: "已入库" }),
    /请填写对象类型编码/,
  );
  assert.throws(
    () => validateObjectStateRulePayload({ ruleCode: "STATE-YL-INBOUND-001", objectTypeCode: "YL", actionCode: "", fromStatus: "已生成", toStatus: "已入库" }),
    /请填写动作编码/,
  );
  assert.throws(
    () =>
      validateObjectStateRulePayload({
        ruleCode: "STATE-YL-INBOUND-001",
        objectTypeCode: "YL",
        actionCode: "inbound",
        actionName: "入库",
        fromStatus: "",
        toStatus: "已入库",
      }),
    /请填写前置状态/,
  );
  assert.throws(
    () =>
      validateObjectStateRulePayload({
        ruleCode: "STATE-YL-INBOUND-001",
        objectTypeCode: "YL",
        actionCode: "inbound",
        actionName: "入库",
        fromStatus: "已生成",
        toStatus: "",
      }),
    /请填写目标状态/,
  );

  assert.deepEqual(
    validateObjectStateRulePayload({
      ruleCode: " state-yl-inbound-001 ",
      objectTypeCode: " yl ",
      objectTypeName: " 原料 ",
      objectCategory: "物料对象",
      actionCode: " inbound ",
      actionName: " 入库 ",
      fromStatus: " 已生成 ",
      toStatus: " 已入库 ",
      isInventoryImpact: "true",
      isPdaEnabled: "是",
      isReadOnly: "0",
      requiresConfirmation: true,
      requiresRemark: "否",
      isActive: false,
      sortOrder: "3",
      description: " 入库后可进入外发或生产 ",
      riskNote: " 重复入库风险 ",
    }),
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
      isActive: false,
      sortOrder: 3,
      description: "入库后可进入外发或生产",
      riskNote: "重复入库风险",
    },
  );
});

test("buildObjectStateRuleSqlWhere supports state rule filters", () => {
  const where = buildObjectStateRuleSqlWhere(
    new URL(
      "http://127.0.0.1/api/v1/object-state-rules?keyword=入库&objectTypeCode=YL&objectCategory=物料对象&actionCode=inbound&fromStatus=已生成&toStatus=已入库&isInventoryImpact=true&isPdaEnabled=false&isReadOnly=false&active=false",
    ),
  );

  assert.match(where.sql, /"objectTypeCode" = \?/);
  assert.match(where.sql, /"objectCategory" = \?/);
  assert.match(where.sql, /"actionCode" = \?/);
  assert.match(where.sql, /"fromStatus" = \?/);
  assert.match(where.sql, /"toStatus" = \?/);
  assert.match(where.sql, /"isInventoryImpact" = \?/);
  assert.match(where.sql, /"isPdaEnabled" = \?/);
  assert.match(where.sql, /"isReadOnly" = \?/);
  assert.match(where.sql, /"isActive" = \?/);
  assert.deepEqual(where.params, [
    "%入库%",
    "%入库%",
    "%入库%",
    "%入库%",
    "%入库%",
    "%入库%",
    "%入库%",
    "YL",
    "物料对象",
    "inbound",
    "已生成",
    "已入库",
    1,
    0,
    0,
    0,
  ]);
});

test("serializeObjectStateRule exposes readable labels and booleans", () => {
  const serialized = serializeObjectStateRule({
    id: "rule-1",
    ruleCode: "STATE-YL-INBOUND-001",
    qrObjectCodeId: "qr-1",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    objectCategory: "物料对象",
    actionCode: "inbound",
    actionName: "入库",
    fromStatus: "已生成",
    toStatus: "已入库",
    isInventoryImpact: 1,
    isPdaEnabled: 0,
    isReadOnly: 0,
    requiresConfirmation: 1,
    requiresRemark: 0,
    isActive: 1,
    sortOrder: 1,
    description: "原料码生成后可入库。",
    riskNote: "重复入库会造成库存重复。",
    createdAt: new Date("2026-06-20T00:00:00.000Z"),
    updatedAt: new Date("2026-06-20T01:00:00.000Z"),
  });

  assert.equal(serialized.value, "rule-1");
  assert.equal(serialized.label, "STATE-YL-INBOUND-001 - 原料 / 入库 / 已生成 → 已入库");
  assert.equal(serialized.transitionLabel, "已生成 → 已入库");
  assert.equal(serialized.isInventoryImpact, true);
  assert.equal(serialized.isPdaEnabled, false);
  assert.equal(serialized.requiresConfirmation, true);
});

test("seed rules cover all initial QR object code types and split multi-source void rules", () => {
  const codes = new Set(OBJECT_STATE_RULE_SEED_ITEMS.map((item) => item.objectTypeCode));
  for (const code of ["YL", "QQT", "CP", "BHG", "FCP", "WFD", "FHD", "RKD", "CKD", "TP"]) {
    assert.equal(codes.has(code), true, `${code} should have seed rules`);
  }

  const ylVoidRules = OBJECT_STATE_RULE_SEED_ITEMS.filter((item) => item.objectTypeCode === "YL" && item.actionCode === "void");
  assert.deepEqual(ylVoidRules.map((item) => item.fromStatus).sort(), ["已入库", "已生成", "待入库"].sort());
  assert.equal(OBJECT_STATE_RULE_SEED_ITEMS.some((item) => item.isInventoryImpact), true);
  assert.equal(OBJECT_STATE_RULE_SEED_ITEMS.some((item) => item.isReadOnly), true);
});
