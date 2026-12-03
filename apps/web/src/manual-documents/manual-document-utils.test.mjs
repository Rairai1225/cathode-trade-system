import test from "node:test";
import assert from "node:assert/strict";
import {
  buildManualDocumentRiskTips,
  createEmptyManualDocumentForm,
  documentToForm,
  formatAttachmentOption,
  formatManualOption,
  isDocumentOverdue,
  mapManualDocumentFormToPayload,
  validateManualDocumentForm,
} from "./manual-document-utils.mjs";

test("manual document validation requires core fields", () => {
  assert.deepEqual(validateManualDocumentForm(createEmptyManualDocumentForm()), [
    "请选择所属手册",
    "请填写资料名称",
    "请选择资料类别",
    "请填写责任部门",
    "请选择责任人",
    "请填写截止日期",
    "请选择准备状态",
  ]);
});

test("manual document payload trims text and maps selected attachment note", () => {
  const payload = mapManualDocumentFormToPayload({
    ...createEmptyManualDocumentForm(),
    manualId: "manual-1",
    documentName: " 单耗测算表 ",
    documentCategory: " 单耗 ",
    responsibleDepartment: " 工艺部 ",
    responsibleUserId: "user-1",
    deadline: "2026-06-20",
    preparationStatus: "准备中",
    isRequired: true,
    attachmentId: "attachment-1",
    relatedAttachmentNote: "",
  }, [{ id: "attachment-1", fileName: "单耗测算表.xlsx", fileVersion: "V1.0" }]);

  assert.equal(payload.documentName, "单耗测算表");
  assert.equal(payload.documentCategory, "单耗");
  assert.equal(payload.relatedAttachmentNote, "单耗测算表.xlsx / V1.0");
  assert.equal(payload.isRequired, true);
});

test("documentToForm converts backend date and first attachment", () => {
  const form = documentToForm({
    manualId: "manual-1",
    documentName: "外发加工说明",
    deadline: "2026-06-18T00:00:00.000Z",
    attachments: [{ id: "attachment-1" }],
  });

  assert.equal(form.manualId, "manual-1");
  assert.equal(form.deadline, "2026-06-18");
  assert.equal(form.attachmentId, "attachment-1");
});

test("isDocumentOverdue ignores completed statuses", () => {
  const now = new Date("2026-06-21T00:00:00.000Z");
  assert.equal(isDocumentOverdue({ deadline: "2026-06-20", preparationStatus: "准备中" }, now), true);
  assert.equal(isDocumentOverdue({ deadline: "2026-06-20", preparationStatus: "已提交" }, now), false);
});

test("manual document risk tips explain missing and weak attachment states", () => {
  const tips = buildManualDocumentRiskTips(
    {
      isRequired: true,
      responsibleUserId: "",
      deadline: "",
      preparationStatus: "已提交",
      attachmentId: "",
      relatedAttachmentNote: "",
    },
    { selectedAttachment: { isOfficial: false, submittedToCustoms: false } },
  );

  assert.ok(tips.includes("必需资料未选择责任人，请补充责任人后再推进。"));
  assert.ok(tips.includes("必需资料未填写截止日期，请补充截止时间。"));
  assert.ok(tips.includes("资料状态为已提交，但未关联附件或附件说明，请补充资料台账。"));
  assert.ok(tips.includes("关联附件不是正式版，请复核是否可以用于正式提交。"));
  assert.ok(tips.includes("关联附件未标记提交海关，请确认提交状态。"));
});

test("format option helpers return readable labels", () => {
  assert.equal(formatManualOption({ manualNo: "E123", unifiedNo: "U123" }), "E123 / U123");
  assert.equal(formatAttachmentOption({ fileName: "附件.xlsx", fileVersion: "V2" }), "附件.xlsx / V2");
});
