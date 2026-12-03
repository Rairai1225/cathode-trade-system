import assert from "node:assert/strict";
import test from "node:test";

import { applyRiskTemplate, getRiskTemplates, riskTemplateOptions } from "./risk-template-utils.mjs";

test("risk templates expose P0 common risks", () => {
  assert.deepEqual(
    riskTemplateOptions.map((item) => item.label),
    ["手册即将到期", "资料未补正", "单耗未确认", "外发加工备案未完成", "附件未提交海关", "物料流向不清"],
  );
});

test("each risk template includes title, type, level, description and handling measure", () => {
  for (const template of getRiskTemplates()) {
    assert.ok(template.title, `${template.label} missing title`);
    assert.ok(template.riskType, `${template.label} missing risk type`);
    assert.ok(template.riskLevel, `${template.label} missing risk level`);
    assert.ok(template.description, `${template.label} missing description`);
    assert.ok(template.mitigationAction, `${template.label} missing mitigation action`);
  }
});

test("applyRiskTemplate fills editable risk fields and keeps relation and owner fields", () => {
  const form = applyRiskTemplate("单耗未确认", {
    title: "旧标题",
    relatedEntityType: "Consumption",
    relatedEntityId: "consumption-001",
    ownerId: "user-001",
    discoveredAt: "2026-06-04",
    requiredResolutionDate: "2026-06-30",
    status: "新建",
    riskType: "",
    riskLevel: "",
    description: "",
    mitigationAction: "",
    remark: "用户备注",
  });

  assert.equal(form.title, "单耗尚未完成工艺或关务确认");
  assert.equal(form.riskType, "单耗风险");
  assert.match(form.description, /可能影响手册备案、单耗申报或后续核销/);
  assert.match(form.mitigationAction, /工艺确认净耗/);
  assert.equal(form.riskLevel, "高");
  assert.equal(form.relatedEntityType, "Consumption");
  assert.equal(form.relatedEntityId, "consumption-001");
  assert.equal(form.ownerId, "user-001");
  assert.equal(form.discoveredAt, "2026-06-04");
  assert.equal(form.requiredResolutionDate, "2026-06-30");
  assert.equal(form.status, "新建");
  assert.equal(form.remark, "用户备注");
});

test("risk templates can be copied without mutating the source list", () => {
  const templates = getRiskTemplates();
  templates[0].title = "被误改的标题";

  assert.equal(getRiskTemplates()[0].title, "手册有效期或核销截止日期临近");
});
