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

export const DOCUMENT_LIBRARY_BOUNDARY_NOTE =
  "当前资料库 / 附件中心仍是资料台账，不代表真实文件上传；不做 OCR，不接 AI，不自动识别资料内容，也不自动生成海关资料。正式申报、核销、补税、单证和合规判断仍需结合原始资料人工复核。";

export const recommendedAttachmentCategories = [
  "手册备案资料",
  "单耗依据资料",
  "加工路径 / 工艺说明",
  "外发加工资料",
  "发料批次来源凭据",
  "生产投入产出资料",
  "出口报关资料",
  "客户合同 / 订单资料",
  "海关沟通 / 补正资料",
  "危化 / 资质资料",
  "会议纪要 / 内部确认资料",
  "风险处理资料",
  "其他资料",
];

const CATEGORY_ALIASES = {
  手册备案资料: ["手册备案资料", "手册资料"],
  单耗依据资料: ["单耗依据资料", "单耗依据", "单耗"],
  "加工路径 / 工艺说明": ["加工路径 / 工艺说明", "工艺说明"],
  外发加工资料: ["外发加工资料", "外发加工", "发料批次来源凭据"],
  生产投入产出资料: ["生产投入产出资料", "生产资料"],
  出口报关资料: ["出口报关资料", "出口资料"],
  "海关沟通 / 补正资料": ["海关沟通 / 补正资料", "补正材料"],
  风险处理资料: ["风险处理资料", "风险资料"],
};

export const attachmentEntityTypeOptions = [
  { label: "进料加工手册", value: "ProcessingManual" },
  { label: "手册资料清单", value: "ManualDocumentChecklist" },
  { label: "单耗记录", value: "Consumption" },
  { label: "外发加工", value: "OutsourcingOrder" },
  { label: "外发发料行", value: "OutsourcingIssueItem" },
  { label: "生产投入产出", value: "ProductionRecord" },
  { label: "出口批次", value: "ExportBatch" },
  { label: "项目", value: "Project" },
  { label: "客户", value: "Customer" },
  { label: "料件", value: "Material" },
  { label: "成品/中间品", value: "ProductItem" },
  { label: "任务", value: "TaskItem" },
  { label: "风险", value: "RiskItem" },
  { label: "其他", value: "Other" },
];

export function yesNo(value) {
  return value ? "是" : "否";
}

export function formatAttachmentDate(value) {
  return toDateInput(value) || "-";
}

export function formatAttachmentVersion(value) {
  return cleanText(value) || "未填写版本";
}

export function formatAttachmentStatus(attachment = {}) {
  const versionText = attachment.isOfficial ? "正式版" : "非正式版";
  const customsText = attachment.submittedToCustoms ? "已提交海关" : "未提交海关";
  return `${versionText} / ${customsText}`;
}

export function formatUserOption(user) {
  if (!user) return "";
  return `${user.name}（${user.role}）`;
}

export function createEmptyAttachmentForm() {
  return {
    fileName: "",
    fileCategory: "",
    relatedEntityType: "",
    relatedEntityId: "",
    fileVersion: "",
    isOfficial: false,
    submittedToCustoms: false,
    submittedAt: "",
    uploaderId: "",
    uploadedAt: "",
    storagePath: "",
    remark: "",
  };
}

export function attachmentToForm(attachment) {
  return {
    fileName: attachment?.fileName || "",
    fileCategory: attachment?.fileCategory || "",
    relatedEntityType: attachment?.relatedEntityType || "",
    relatedEntityId: attachment?.relatedEntityId || "",
    fileVersion: attachment?.fileVersion || "",
    isOfficial: Boolean(attachment?.isOfficial),
    submittedToCustoms: Boolean(attachment?.submittedToCustoms),
    submittedAt: toDateInput(attachment?.submittedAt),
    uploaderId: attachment?.uploaderId || "",
    uploadedAt: toDateInput(attachment?.uploadedAt),
    storagePath: attachment?.storagePath || "",
    remark: attachment?.remark || "",
  };
}

export function validateAttachmentForm(form) {
  const errors = [];
  if (!cleanText(form.fileName)) errors.push("请填写文件名称");
  if (!cleanText(form.fileCategory)) errors.push("请选择文件类别");
  if (!cleanText(form.relatedEntityType)) errors.push("请选择关联对象类型");
  if (!cleanText(form.relatedEntityId)) errors.push("请填写关联对象 ID");
  if (!cleanText(form.fileVersion)) errors.push("请填写文件版本");
  if (!cleanText(form.uploaderId)) errors.push("请选择上传人");
  if (form.submittedToCustoms && !cleanText(form.submittedAt)) errors.push("已提交海关时，请填写提交日期");
  return errors;
}

export function mapAttachmentFormToPayload(form) {
  return {
    fileName: cleanText(form.fileName),
    fileCategory: cleanText(form.fileCategory),
    relatedEntityType: cleanText(form.relatedEntityType),
    relatedEntityId: cleanText(form.relatedEntityId),
    fileVersion: cleanText(form.fileVersion),
    isOfficial: Boolean(form.isOfficial),
    submittedToCustoms: Boolean(form.submittedToCustoms),
    submittedAt: form.submittedToCustoms ? cleanText(form.submittedAt) : null,
    uploaderId: cleanText(form.uploaderId),
    uploadedAt: nullableText(form.uploadedAt),
    storagePath: nullableText(form.storagePath),
    remark: nullableText(form.remark),
  };
}

export function buildAttachmentRiskTips(attachment) {
  if (!attachment) return [];
  const tips = [];
  if (attachment.submittedToCustoms && !attachment.submittedAt) {
    tips.push("该资料标记为已提交海关，但未填写提交日期，请补充提交时间，便于后续追溯。");
  }
  if (!attachment.isOfficial && attachment.submittedToCustoms) {
    tips.push("该资料仍是非正式版但已标记提交海关，请复核实际提交版本。");
  } else if (!attachment.isOfficial) {
    tips.push("草稿/非正式版，请确认是否可用于正式提交。");
  }
  if (attachment.isOfficial && !attachment.submittedToCustoms) {
    tips.push("该资料已标记为正式版但尚未提交海关，请确认是否需要后续提交。");
  }
  if (!attachment.submittedToCustoms) {
    tips.push("未提交海关，请确认资料提交状态。");
  }
  if (!cleanText(attachment.storagePath)) {
    tips.push("文件路径或 URL 为空，当前仅能作为资料台账记录，后续追溯时可能需要补充共享盘或系统链接。");
  }
  if (!cleanText(attachment.relatedEntityType)) {
    tips.push("关联对象类型为空，请说明该资料对应手册、单耗、外发、生产、出口、任务或风险。");
  }
  if (!cleanText(attachment.relatedEntityId)) {
    tips.push("关联对象 ID 为空，请填写对象编号或系统 ID。");
  }
  if (!cleanText(attachment.fileVersion)) {
    tips.push("文件版本为空，请补充版本号，例如 V1.0、V2.0 或定稿版。");
  }
  if (!cleanText(attachment.fileCategory)) {
    tips.push("资料类别为空，请补充分类，便于按手册、单耗、外发、生产或出口场景查找。");
  }
  return tips;
}

export function getEntityTypeLabel(value) {
  return attachmentEntityTypeOptions.find((item) => item.value === value)?.label || value || "-";
}

export function getCategoryFilterValues(category) {
  return CATEGORY_ALIASES[category] || (cleanText(category) ? [category] : []);
}

export function getAttachmentQuickFilters() {
  return [
    { key: "all", label: "全部", filters: {} },
    { key: "manual", label: "手册备案资料", filters: { categoryGroup: "手册备案资料" } },
    { key: "consumption", label: "单耗依据资料", filters: { categoryGroup: "单耗依据资料" } },
    { key: "outsourcing", label: "外发加工资料", filters: { categoryGroup: "外发加工资料" } },
    { key: "production", label: "生产资料", filters: { categoryGroup: "生产投入产出资料" } },
    { key: "export", label: "出口报关资料", filters: { categoryGroup: "出口报关资料" } },
    { key: "customs", label: "海关沟通 / 补正资料", filters: { categoryGroup: "海关沟通 / 补正资料" } },
    { key: "official", label: "正式版", filters: { isOfficial: "true" } },
    { key: "submitted", label: "已提交海关", filters: { submittedToCustoms: "true" } },
    { key: "draft", label: "未正式确认", filters: { isOfficial: "false" } },
  ];
}

export function buildAttachmentStats(attachments = [], now = new Date()) {
  const sevenDaysAgo = dayjs(now).subtract(7, "day");
  return attachments.reduce(
    (stats, attachment) => {
      const tips = buildAttachmentRiskTips(attachment);
      const updatedAt = dayjs(attachment.updatedAt || attachment.uploadedAt || attachment.createdAt);
      return {
        totalCount: stats.totalCount + 1,
        officialCount: stats.officialCount + (attachment.isOfficial ? 1 : 0),
        submittedToCustomsCount: stats.submittedToCustomsCount + (attachment.submittedToCustoms ? 1 : 0),
        draftCount: stats.draftCount + (attachment.isOfficial ? 0 : 1),
        incompleteCount: stats.incompleteCount + (tips.length ? 1 : 0),
        recentUpdatedCount: stats.recentUpdatedCount + (updatedAt.isValid() && updatedAt.isAfter(sevenDaysAgo) ? 1 : 0),
      };
    },
    {
      totalCount: 0,
      officialCount: 0,
      submittedToCustomsCount: 0,
      draftCount: 0,
      incompleteCount: 0,
      recentUpdatedCount: 0,
    },
  );
}
