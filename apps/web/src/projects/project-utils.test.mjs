import test from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyProjectForm,
  formatManualSummary,
  mapProjectFormToPayload,
  projectToForm,
  validateProjectForm,
} from "./project-utils.mjs";

test("project form validation requires P0 core fields", () => {
  assert.deepEqual(validateProjectForm(createEmptyProjectForm()), [
    "请填写项目编号",
    "请填写项目名称",
    "请选择关联客户",
    "请选择项目状态",
    "请填写涉及产品",
  ]);
});

test("project payload trims text and maps optional owner to null", () => {
  const payload = mapProjectFormToPayload({
    ...createEmptyProjectForm(),
    code: " PRJ-100 ",
    name: " 测试项目 ",
    customerId: "customer-1",
    ownerId: "",
    status: "进行中",
    involvedProductNote: " NCM-D02 ",
    futureExportOrderExpected: true,
    futureExportOrderNote: " 后续关联出口订单 ",
  });

  assert.equal(payload.code, "PRJ-100");
  assert.equal(payload.name, "测试项目");
  assert.equal(payload.ownerId, null);
  assert.equal(payload.futureExportOrderExpected, true);
  assert.equal(payload.futureExportOrderNote, "后续关联出口订单");
});

test("projectToForm maps backend fields into editable form", () => {
  const form = projectToForm({
    code: "PRJ-001",
    name: "NCM-D02 项目",
    customerId: "customer-1",
    ownerId: "user-1",
    status: "进行中",
    involvedProductNote: "最终出口成品",
    futureExportOrderExpected: true,
    futureExportOrderNote: "P1 关联",
    remark: "备注",
  });

  assert.equal(form.customerId, "customer-1");
  assert.equal(form.futureExportOrderExpected, true);
});

test("formatManualSummary displays manual count and fallback text", () => {
  assert.equal(formatManualSummary([]), "未关联");
  assert.equal(formatManualSummary([{ manualNo: "E123" }]), "E123");
  assert.equal(formatManualSummary([{ manualNo: "E123" }, { unifiedNo: "U456" }]), "2 本手册");
});
