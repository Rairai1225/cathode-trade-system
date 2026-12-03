import test from "node:test";
import assert from "node:assert/strict";
import {
  buildConsumptionRiskTips,
  consumptionToForm,
  createEmptyConsumptionForm,
  formatAttachmentOption,
  formatConsumptionDate,
  formatManualOption,
  formatMaterialOption,
  formatNumber,
  formatProductOption,
  mapConsumptionFormToPayload,
  validateConsumptionForm,
  yesNo,
} from "./consumption-utils.mjs";

test("consumption validation requires P0 core fields", () => {
  assert.deepEqual(validateConsumptionForm(createEmptyConsumptionForm()), [
    "请选择所属手册",
    "请选择成品/中间品",
    "请选择料件",
    "请填写申报单耗",
    "请填写净耗",
    "请填写损耗原因说明",
    "请填写计算依据附件说明",
    "请选择工艺确认状态",
    "请选择关务确认状态",
    "请选择单耗状态",
  ]);
});

test("consumption validation checks numbers and required confirm people", () => {
  const errors = validateConsumptionForm({
    ...createEmptyConsumptionForm(),
    manualId: "manual-1",
    productItemId: "product-1",
    materialId: "material-1",
    declaredUnitConsumption: "abc",
    netConsumption: "1.02",
    lossReason: "烧结损耗",
    calculationAttachmentNote: "单耗测算表 V1",
    processConfirmationStatus: "已确认",
    customsConfirmationStatus: "已确认",
    declarationVersion: "V1.0",
    submittedToCustoms: true,
    customsSubmittedAt: "",
    status: "已申报",
  });

  assert.deepEqual(errors, [
    "申报单耗必须是数字",
    "工艺确认状态为已确认时，请选择工艺确认人",
    "关务确认状态为已确认时，请选择关务确认人",
    "已向海关申报时，请填写海关申报日期",
  ]);
});

test("consumption validation blocks declared consumption below net and negative loss values", () => {
  const errors = validateConsumptionForm({
    ...createEmptyConsumptionForm(),
    manualId: "manual-1",
    productItemId: "product-1",
    materialId: "material-1",
    declaredUnitConsumption: "0.8",
    netConsumption: "1",
    processLoss: "-0.1",
    visibleLossRate: "-2",
    invisibleLossRate: "-3",
    lossReason: "正常损耗",
    calculationAttachmentNote: "单耗测算表",
    processConfirmationStatus: "待确认",
    customsConfirmationStatus: "待确认",
    declarationVersion: "V1.0",
    status: "待工艺确认",
  });

  assert.deepEqual(errors, [
    "申报单耗不能小于净耗",
    "工艺损耗不能为负数",
    "有形损耗率不能为负数",
    "无形损耗率不能为负数",
  ]);
});

test("consumption payload trims text, converts numbers, and maps selected attachment", () => {
  const payload = mapConsumptionFormToPayload(
    {
      ...createEmptyConsumptionForm(),
      manualId: "manual-1",
      productItemId: "product-1",
      materialId: "material-1",
      declaredUnitConsumption: " 1.08 ",
      netConsumption: "1.02",
      processLoss: "",
      visibleLossRate: "2",
      invisibleLossRate: "",
      lossReason: " 烧结、筛分损耗 ",
      calculationAttachmentNote: "",
      attachmentId: "attachment-1",
      processConfirmationStatus: "待确认",
      processConfirmedBy: "",
      customsConfirmationStatus: "待确认",
      customsConfirmedBy: "",
      declarationVersion: " V1.0 ",
      submittedToCustoms: false,
      customsSubmittedAt: "",
      status: "待工艺确认",
      remark: " 备注 ",
    },
    [{ id: "attachment-1", fileName: "单耗测算表.xlsx", fileVersion: "V1.0" }],
  );

  assert.equal(payload.declaredUnitConsumption, 1.08);
  assert.equal(payload.processLoss, null);
  assert.equal(payload.visibleLossRate, 2);
  assert.equal(payload.calculationAttachmentNote, "单耗测算表.xlsx / V1.0");
  assert.equal(payload.processConfirmedBy, null);
  assert.equal(payload.customsSubmittedAt, null);
});

test("consumptionToForm maps backend fields into editable values", () => {
  const form = consumptionToForm({
    manualId: "manual-1",
    productItemId: "product-1",
    materialId: "material-1",
    declaredUnitConsumption: 1.08,
    netConsumption: 1.02,
    processLoss: null,
    visibleLossRate: 2,
    submittedToCustoms: true,
    customsSubmittedAt: "2026-06-20T00:00:00.000Z",
  });

  assert.equal(form.manualId, "manual-1");
  assert.equal(form.declaredUnitConsumption, "1.08");
  assert.equal(form.processLoss, "");
  assert.equal(form.visibleLossRate, "2");
  assert.equal(form.submittedToCustoms, true);
  assert.equal(form.customsSubmittedAt, "2026-06-20");
});

test("risk tips cover unit consumption, confirmations, manual, item, material, and attachment", () => {
  const tips = buildConsumptionRiskTips(
    {
      declaredUnitConsumption: 0.99,
      netConsumption: 1.02,
      lossReason: "",
      submittedToCustoms: true,
      customsSubmittedAt: null,
      processConfirmationStatus: "已确认",
      processConfirmedBy: null,
      customsConfirmationStatus: "已确认",
      customsConfirmedBy: null,
      manualId: "manual-1",
      productItemId: "product-1",
      materialId: "material-1",
      calculationAttachmentNote: "单耗测算表.xlsx / V1.0",
    },
    {
      manuals: [{ id: "manual-1", involvesOutsourcedProcessing: true }],
      productItems: [{ id: "product-1", includedInManual: false }],
      materials: [{ id: "material-1", includedInManual: false }],
      attachments: [
        {
          fileName: "单耗测算表.xlsx",
          fileVersion: "V1.0",
          isOfficial: false,
          submittedToCustoms: false,
        },
      ],
    },
  );

  assert.ok(tips.includes("申报单耗小于净耗，请复核申报口径"));
  assert.ok(tips.includes("损耗原因说明为空，请补充测算或工艺原因"));
  assert.ok(tips.includes("已向海关申报但海关申报日期为空"));
  assert.ok(tips.includes("工艺确认状态为已确认但确认人为空"));
  assert.ok(tips.includes("关务确认状态为已确认但确认人为空"));
  assert.ok(tips.includes("该手册涉及外发加工，请关注外发加工备案和流向说明"));
  assert.ok(tips.includes("料件未纳入手册，请确认是否适合用于单耗"));
  assert.ok(tips.includes("成品/中间品未纳入手册，请确认是否适合用于单耗"));
  assert.ok(tips.includes("计算依据附件不是正式版，请确认提交版本"));
  assert.ok(tips.includes("计算依据附件未提交海关，请确认备案资料状态"));
});

test("format helpers return business-friendly labels", () => {
  assert.equal(formatConsumptionDate("2026-06-20T00:00:00.000Z"), "2026-06-20");
  assert.equal(formatNumber(1.2), "1.2");
  assert.equal(formatNumber(null), "-");
  assert.equal(formatManualOption({ manualNo: "E123", unifiedNo: "U123" }), "E123 / U123");
  assert.equal(formatProductOption({ code: "FG-001", name: "最终出口成品" }), "FG-001 - 最终出口成品");
  assert.equal(formatMaterialOption({ code: "MAT-001", name: "氢氧化锂" }), "MAT-001 - 氢氧化锂");
  assert.equal(formatAttachmentOption({ fileName: "依据.xlsx", fileVersion: "V2" }), "依据.xlsx / V2");
  assert.equal(yesNo(false), "否");
});
