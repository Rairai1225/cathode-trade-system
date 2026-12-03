import test from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyManualForm,
  formatDate,
  formatProjectOption,
  getDefaultManualEnterprise,
  manualToForm,
  mapManualFormToPayload,
  validateManualForm,
} from "./manual-utils.mjs";

test("manual form validation requires P0 core fields", () => {
  assert.deepEqual(validateManualForm(createEmptyManualForm()), [
    "请填写手册编号",
    "请填写手册统一编号",
    "请选择数据状态",
    "请填写主管海关",
    "请填写有效期起",
    "请填写有效期止",
    "请填写核销截止日期",
    "请选择单耗申报状态",
    "请选择手册状态",
  ]);
});

test("manual validation checks date order and outsourced filing status", () => {
  const form = {
    ...createEmptyManualForm(),
    manualNo: "E-1",
    unifiedNo: "U-1",
    dataStatus: "正常",
    supervisingCustoms: "成都海关",
    operatingEnterprise: "经营企业",
    operatingEnterpriseCustomsCode: "5101",
    processingEnterprise: "加工企业",
    processingEnterpriseCustomsCode: "5102",
    validFrom: "2026-06-01",
    validTo: "2026-05-31",
    verificationDeadline: "2026-05-30",
    involvesOutsourcedProcessing: true,
    outsourcedFilingStatus: "",
    consumptionDeclarationStatus: "待申报",
    status: "备案中",
  };

  assert.deepEqual(validateManualForm(form), [
    "有效期止不能早于有效期起",
    "核销截止日期不能早于有效期起",
    "涉及外发加工时，请选择外发加工备案状态",
  ]);
});

test("manual payload trims fields and defaults outsourced filing status when not involved", () => {
  const payload = mapManualFormToPayload({
    ...createEmptyManualForm(),
    manualNo: " E-100 ",
    unifiedNo: " U-100 ",
    dataStatus: "正常",
    supervisingCustoms: " 成都海关 ",
    operatingEnterprise: " 经营企业 ",
    operatingEnterpriseCustomsCode: " 5101 ",
    processingEnterprise: " 加工企业 ",
    processingEnterpriseCustomsCode: " 5102 ",
    validFrom: "2026-06-01",
    validTo: "2027-05-31",
    verificationDeadline: "2027-08-31",
    involvesDomesticMaterials: true,
    involvesOutsourcedProcessing: false,
    outsourcedFilingStatus: "",
    consumptionDeclarationStatus: "待申报",
    changeCount: "2",
    status: "备案中",
    projectId: "",
  });

  assert.equal(payload.manualNo, "E-100");
  assert.equal(payload.supervisingCustoms, "成都海关");
  assert.equal(payload.outsourcedFilingStatus, "不涉及");
  assert.equal(payload.projectId, null);
  assert.equal(payload.changeCount, 2);
});

test("manualToForm converts backend dates into date input values", () => {
  const form = manualToForm({
    manualNo: "E123",
    unifiedNo: "U123",
    validFrom: "2026-06-01T00:00:00.000Z",
    validTo: "2027-05-31T00:00:00.000Z",
    verificationDeadline: "2027-08-31T00:00:00.000Z",
  });

  assert.equal(form.validFrom, "2026-06-01");
  assert.equal(form.validTo, "2027-05-31");
  assert.equal(form.verificationDeadline, "2027-08-31");
});

test("format helpers provide readable labels", () => {
  assert.equal(formatDate("2026-06-01T00:00:00.000Z"), "2026-06-01");
  assert.equal(formatDate(null), "-");
  assert.equal(formatProjectOption({ code: "PRJ-1", name: "备案项目" }), "PRJ-1 - 备案项目");
});

test("default manual enterprise uses the demo operator for P0 manual creation", () => {
  assert.deepEqual(getDefaultManualEnterprise(), {
    enterpriseName: "运营工厂",
    customsCode: "待确认",
  });
});
