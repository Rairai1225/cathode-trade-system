function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function toDateInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function formatDate(value) {
  return toDateInput(value) || "-";
}

export function createEmptyManualDocumentForm() {
  return {
    manualId: "",
    documentName: "",
    documentCategory: "",
    responsibleDepartment: "",
    responsibleUserId: "",
    deadline: "",
    preparationStatus: "",
    isRequired: true,
    attachmentId: "",
    relatedAttachmentNote: "",
    remark: "",
  };
}

export function documentToForm(document) {
  const firstAttachment = document?.attachments?.[0];
  return {
    manualId: document?.manualId || "",
    documentName: document?.documentName || "",
    documentCategory: document?.documentCategory || "",
    responsibleDepartment: document?.responsibleDepartment || "",
    responsibleUserId: document?.responsibleUserId || "",
    deadline: toDateInput(document?.deadline),
    preparationStatus: document?.preparationStatus || "",
    isRequired: document?.isRequired ?? true,
    attachmentId: firstAttachment?.id || "",
    relatedAttachmentNote: document?.relatedAttachmentNote || "",
    remark: document?.remark || "",
  };
}

export function validateManualDocumentForm(form) {
  const errors = [];
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (!cleanText(form.documentName)) errors.push("请填写资料名称");
  if (!cleanText(form.documentCategory)) errors.push("请选择资料类别");
  if (!cleanText(form.responsibleDepartment)) errors.push("请填写责任部门");
  if (!cleanText(form.responsibleUserId)) errors.push("请选择责任人");
  if (!cleanText(form.deadline)) errors.push("请填写截止日期");
  if (!cleanText(form.preparationStatus)) errors.push("请选择准备状态");
  return errors;
}

export function formatAttachmentOption(attachment) {
  if (!attachment) return "";
  return [attachment.fileName, attachment.fileVersion].filter(Boolean).join(" / ") || attachment.id;
}

export function mapManualDocumentFormToPayload(form, attachments = []) {
  const selectedAttachment = attachments.find((attachment) => attachment.id === form.attachmentId);
  return {
    manualId: cleanText(form.manualId),
    documentName: cleanText(form.documentName),
    documentCategory: cleanText(form.documentCategory),
    responsibleDepartment: cleanText(form.responsibleDepartment),
    responsibleUserId: cleanText(form.responsibleUserId),
    deadline: cleanText(form.deadline),
    preparationStatus: cleanText(form.preparationStatus),
    isRequired: Boolean(form.isRequired),
    relatedAttachmentNote: nullableText(
      selectedAttachment ? formatAttachmentOption(selectedAttachment) : form.relatedAttachmentNote,
    ),
    remark: nullableText(form.remark),
  };
}

export function isDocumentOverdue(document, now = new Date()) {
  if (!document?.deadline) return false;
  if (["已提交", "已确认"].includes(document.preparationStatus)) return false;
  const deadline = new Date(document.deadline);
  if (Number.isNaN(deadline.getTime())) return false;
  return deadline < now;
}

export function buildManualDocumentRiskTips(document, options = {}) {
  if (!document) return [];
  const tips = [];
  if (document.isRequired && !cleanText(document.responsibleUserId)) {
    tips.push("必需资料未选择责任人，请补充责任人后再推进。");
  }
  if (document.isRequired && !cleanText(document.deadline)) {
    tips.push("必需资料未填写截止日期，请补充截止时间。");
  }
  if (
    ["已提交", "已确认"].includes(cleanText(document.preparationStatus)) &&
    !cleanText(document.attachmentId) &&
    !cleanText(document.relatedAttachmentNote)
  ) {
    tips.push("资料状态为已提交，但未关联附件或附件说明，请补充资料台账。");
  }
  const attachment = options.selectedAttachment || options.attachment || null;
  if (attachment && attachment.isOfficial === false) {
    tips.push("关联附件不是正式版，请复核是否可以用于正式提交。");
  }
  if (attachment && attachment.submittedToCustoms === false) {
    tips.push("关联附件未标记提交海关，请确认提交状态。");
  }
  if (isDocumentOverdue(document, options.now || new Date())) {
    tips.push("资料已超过截止日期且尚未完成，请优先跟进。");
  }
  return tips;
}

export function getPreparationTone(document, now = new Date()) {
  if (document?.preparationStatus === "需补正") return "danger";
  if (isDocumentOverdue(document, now)) return "warning";
  return "neutral";
}

export function formatManualOption(manual) {
  if (!manual) return "";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || manual.id;
}

export function formatUserOption(user) {
  if (!user) return "";
  return `${user.name}（${user.role}）`;
}

export function yesNo(value) {
  return value ? "是" : "否";
}
