import dayjs from "dayjs";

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
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("YYYY-MM-DD") : "";
}

export const workItemEntityTypeOptions = [
  { label: "进料加工手册", value: "ProcessingManual" },
  { label: "手册资料清单", value: "ManualDocumentChecklist" },
  { label: "单耗记录", value: "Consumption" },
  { label: "项目", value: "Project" },
  { label: "客户", value: "Customer" },
  { label: "料件", value: "Material" },
  { label: "成品/中间品", value: "ProductItem" },
  { label: "附件", value: "Attachment" },
  { label: "其他", value: "Other" },
];

const CLOSED_TASK_STATUSES = ["已完成", "取消"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解"];

export function createEmptyTaskForm() {
  return {
    title: "",
    relatedEntityType: "",
    relatedEntityId: "",
    taskType: "",
    assigneeId: "",
    dueDate: "",
    priority: "",
    status: "",
    completionNote: "",
    attachmentNote: "",
    attachmentId: "",
    remark: "",
  };
}

export function createEmptyTaskCompleteForm() {
  return {
    completionNote: "",
    attachmentNote: "",
    attachmentId: "",
  };
}

export function createEmptyRiskForm() {
  return {
    title: "",
    relatedEntityType: "",
    relatedEntityId: "",
    riskType: "",
    riskLevel: "",
    description: "",
    ownerId: "",
    discoveredAt: "",
    requiredResolutionDate: "",
    mitigationAction: "",
    status: "",
    remark: "",
  };
}

export function taskToForm(task) {
  return {
    title: task?.title || "",
    relatedEntityType: task?.relatedEntityType || "",
    relatedEntityId: task?.relatedEntityId || "",
    taskType: task?.taskType || "",
    assigneeId: task?.assigneeId || "",
    dueDate: toDateInput(task?.dueDate),
    priority: task?.priority || "",
    status: task?.status || "",
    completionNote: task?.completionNote || "",
    attachmentNote: task?.attachmentNote || "",
    attachmentId: "",
    remark: task?.remark || "",
  };
}

export function riskToForm(risk) {
  return {
    title: risk?.title || "",
    relatedEntityType: risk?.relatedEntityType || "",
    relatedEntityId: risk?.relatedEntityId || "",
    riskType: risk?.riskType || "",
    riskLevel: risk?.riskLevel || "",
    description: risk?.description || "",
    ownerId: risk?.ownerId || "",
    discoveredAt: toDateInput(risk?.discoveredAt),
    requiredResolutionDate: toDateInput(risk?.requiredResolutionDate),
    mitigationAction: risk?.mitigationAction || "",
    status: risk?.status || "",
    remark: risk?.remark || "",
  };
}

export function validateTaskForm(form) {
  const errors = [];
  if (!cleanText(form.title)) errors.push("请填写任务标题");
  if (!cleanText(form.relatedEntityType)) errors.push("请选择关联对象类型");
  if (!cleanText(form.relatedEntityId)) errors.push("请填写关联对象 ID");
  if (!cleanText(form.taskType)) errors.push("请选择任务类型");
  if (!cleanText(form.assigneeId)) errors.push("请选择负责人");
  if (!cleanText(form.dueDate)) errors.push("请选择截止日期");
  if (!cleanText(form.priority)) errors.push("请选择优先级");
  if (!cleanText(form.status)) errors.push("请选择任务状态");
  return errors;
}

export function validateTaskCompleteForm(form) {
  const errors = [];
  if (!cleanText(form.completionNote)) errors.push("请填写完成说明");
  return errors;
}

export function validateRiskForm(form) {
  const errors = [];
  if (!cleanText(form.title)) errors.push("请填写风险标题");
  if (!cleanText(form.relatedEntityType)) errors.push("请选择关联对象类型");
  if (!cleanText(form.relatedEntityId)) errors.push("请填写关联对象 ID");
  if (!cleanText(form.riskType)) errors.push("请选择风险类型");
  if (!cleanText(form.riskLevel)) errors.push("请选择风险等级");
  if (!cleanText(form.description)) errors.push("请填写风险描述");
  if (!cleanText(form.ownerId)) errors.push("请选择责任人");
  if (!cleanText(form.discoveredAt)) errors.push("请选择发现日期");
  if (!cleanText(form.requiredResolutionDate)) errors.push("请选择要求解决日期");
  if (!cleanText(form.status)) errors.push("请选择风险状态");
  return errors;
}

export function formatAttachmentOption(attachment) {
  if (!attachment) return "";
  return [attachment.fileName, attachment.fileVersion].filter(Boolean).join(" / ") || attachment.id;
}

function attachmentNoteFromForm(form, attachments = []) {
  const selectedAttachment = attachments.find((attachment) => attachment.id === form.attachmentId);
  return selectedAttachment ? formatAttachmentOption(selectedAttachment) : cleanText(form.attachmentNote);
}

export function mapTaskFormToPayload(form, attachments = []) {
  return {
    title: cleanText(form.title),
    relatedEntityType: cleanText(form.relatedEntityType),
    relatedEntityId: cleanText(form.relatedEntityId),
    taskType: cleanText(form.taskType),
    assigneeId: cleanText(form.assigneeId),
    dueDate: cleanText(form.dueDate),
    priority: cleanText(form.priority),
    status: cleanText(form.status),
    completionNote: nullableText(form.completionNote),
    attachmentNote: nullableText(attachmentNoteFromForm(form, attachments)),
    remark: nullableText(form.remark),
  };
}

export function mapTaskCompleteFormToPayload(form, attachments = []) {
  return {
    completionNote: cleanText(form.completionNote),
    attachmentNote: nullableText(attachmentNoteFromForm(form, attachments)),
  };
}

export function mapRiskFormToPayload(form) {
  return {
    title: cleanText(form.title),
    relatedEntityType: cleanText(form.relatedEntityType),
    relatedEntityId: cleanText(form.relatedEntityId),
    riskType: cleanText(form.riskType),
    riskLevel: cleanText(form.riskLevel),
    description: cleanText(form.description),
    ownerId: cleanText(form.ownerId),
    discoveredAt: cleanText(form.discoveredAt),
    requiredResolutionDate: cleanText(form.requiredResolutionDate),
    mitigationAction: nullableText(form.mitigationAction),
    status: cleanText(form.status),
    remark: nullableText(form.remark),
  };
}

export function mapRiskCloseFormToPayload(form) {
  return {
    mitigationAction: nullableText(form.mitigationAction),
  };
}

export function formatWorkItemDate(value) {
  return toDateInput(value) || "-";
}

export function formatUserOption(user) {
  if (!user) return "";
  return `${user.name}（${user.role}）`;
}

export function taskSourceTarget(type, id) {
  if (!id) return null;
  const normalized = String(type || "").toLowerCase().replaceAll("_", "");
  if (["manual", "processingmanual"].includes(normalized)) {
    return { page: "manual-overview", route: `manual-overview?${new URLSearchParams({ manualId: id })}`, label: "手册", endpoint: `/manuals/${encodeURIComponent(id)}`, field: "manualNo" };
  }
  if (normalized === "exportbatch") {
    return { page: "p1-export-batches", route: `p1-export-batches?${new URLSearchParams({ exportBatchId: id })}`, label: "出口批次", endpoint: `/p1/export-batches/${encodeURIComponent(id)}`, field: "exportBatchNo" };
  }
  return null;
}

export function getEntityTypeLabel(value) {
  if (value === "manual") return "进料加工手册";
  if (["export_batch", "ExportBatch"].includes(value)) return "出口批次";
  return workItemEntityTypeOptions.find((item) => item.value === value)?.label || value || "-";
}

export function isTaskClosed(task) {
  return CLOSED_TASK_STATUSES.includes(task?.status);
}

export function isRiskClosed(risk) {
  return CLOSED_RISK_STATUSES.includes(risk?.status);
}

export function isDateOverdue(value, currentDate = dayjs()) {
  if (!value) return false;
  const dueDate = dayjs(value).startOf("day");
  const today = dayjs(currentDate).startOf("day");
  return dueDate.isValid() && dueDate.isBefore(today);
}

export function isTaskOverdue(task, options = {}) {
  return !isTaskClosed(task) && isDateOverdue(task?.dueDate, options.currentDate);
}

export function isRiskOverdue(risk, options = {}) {
  return !isRiskClosed(risk) && isDateOverdue(risk?.requiredResolutionDate, options.currentDate);
}

export function buildTaskBusinessTips(task, options = {}) {
  if (!task) return [];
  const tips = [];
  if (isTaskOverdue(task, options)) tips.push("任务已逾期，请尽快处理");
  if (task.priority === "高") tips.push("高优先级任务，请优先跟进");
  return tips;
}

export function buildRiskBusinessTips(risk, options = {}) {
  if (!risk) return [];
  const tips = [];
  if (risk.riskLevel === "高") tips.push("高风险事项，请优先处理");
  if (isRiskOverdue(risk, options)) tips.push("风险已逾期且未关闭，请尽快跟进");
  return tips;
}
