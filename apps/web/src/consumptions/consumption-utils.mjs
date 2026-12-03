import dayjs from "dayjs";

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function numberToForm(value) {
  if (value === undefined || value === null) return "";
  return String(value);
}

function nullableNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  return Number(value);
}

function isFiniteNumber(value) {
  return Number.isFinite(Number(value));
}

function toDateInput(value) {
  if (!value) return "";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("YYYY-MM-DD") : "";
}

export function formatConsumptionDate(value) {
  return toDateInput(value) || "-";
}

export function formatNumber(value) {
  if (value === undefined || value === null || value === "") return "-";
  return String(value);
}

export function yesNo(value) {
  return value ? "是" : "否";
}

export function createEmptyConsumptionForm() {
  return {
    manualId: "",
    productItemId: "",
    materialId: "",
    declaredUnitConsumption: "",
    netConsumption: "",
    processLoss: "",
    visibleLossRate: "",
    invisibleLossRate: "",
    lossReason: "",
    calculationAttachmentNote: "",
    attachmentId: "",
    processConfirmationStatus: "",
    processConfirmedBy: "",
    customsConfirmationStatus: "",
    customsConfirmedBy: "",
    declarationVersion: "V1.0",
    submittedToCustoms: false,
    customsSubmittedAt: "",
    status: "",
    remark: "",
  };
}

export function consumptionToForm(consumption) {
  return {
    manualId: consumption?.manualId || "",
    productItemId: consumption?.productItemId || "",
    materialId: consumption?.materialId || "",
    declaredUnitConsumption: numberToForm(consumption?.declaredUnitConsumption),
    netConsumption: numberToForm(consumption?.netConsumption),
    processLoss: numberToForm(consumption?.processLoss),
    visibleLossRate: numberToForm(consumption?.visibleLossRate),
    invisibleLossRate: numberToForm(consumption?.invisibleLossRate),
    lossReason: consumption?.lossReason || "",
    calculationAttachmentNote: consumption?.calculationAttachmentNote || "",
    attachmentId: "",
    processConfirmationStatus: consumption?.processConfirmationStatus || "",
    processConfirmedBy: consumption?.processConfirmedBy || "",
    customsConfirmationStatus: consumption?.customsConfirmationStatus || "",
    customsConfirmedBy: consumption?.customsConfirmedBy || "",
    declarationVersion: consumption?.declarationVersion || "",
    submittedToCustoms: Boolean(consumption?.submittedToCustoms),
    customsSubmittedAt: toDateInput(consumption?.customsSubmittedAt),
    status: consumption?.status || "",
    remark: consumption?.remark || "",
  };
}

export function validateConsumptionForm(form) {
  const errors = [];
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (!cleanText(form.productItemId)) errors.push("请选择成品/中间品");
  if (!cleanText(form.materialId)) errors.push("请选择料件");
  if (!cleanText(form.declaredUnitConsumption)) {
    errors.push("请填写申报单耗");
  } else if (!isFiniteNumber(form.declaredUnitConsumption)) {
    errors.push("申报单耗必须是数字");
  }
  if (!cleanText(form.netConsumption)) {
    errors.push("请填写净耗");
  } else if (!isFiniteNumber(form.netConsumption)) {
    errors.push("净耗必须是数字");
  }
  if (isFiniteNumber(form.declaredUnitConsumption) && isFiniteNumber(form.netConsumption)) {
    if (Number(form.declaredUnitConsumption) < Number(form.netConsumption)) errors.push("申报单耗不能小于净耗");
  }
  for (const [field, label] of [
    ["processLoss", "工艺损耗"],
    ["visibleLossRate", "有形损耗率"],
    ["invisibleLossRate", "无形损耗率"],
  ]) {
    if (cleanText(form[field]) && !isFiniteNumber(form[field])) {
      errors.push(`${label}必须是数字`);
    } else if (cleanText(form[field]) && Number(form[field]) < 0) {
      errors.push(`${label}不能为负数`);
    }
  }
  if (!cleanText(form.lossReason)) errors.push("请填写损耗原因说明");
  if (!cleanText(form.calculationAttachmentNote) && !cleanText(form.attachmentId)) {
    errors.push("请填写计算依据附件说明");
  }
  if (!cleanText(form.processConfirmationStatus)) errors.push("请选择工艺确认状态");
  if (!cleanText(form.customsConfirmationStatus)) errors.push("请选择关务确认状态");
  if (form.processConfirmationStatus === "已确认" && !cleanText(form.processConfirmedBy)) {
    errors.push("工艺确认状态为已确认时，请选择工艺确认人");
  }
  if (form.customsConfirmationStatus === "已确认" && !cleanText(form.customsConfirmedBy)) {
    errors.push("关务确认状态为已确认时，请选择关务确认人");
  }
  if (!cleanText(form.declarationVersion)) errors.push("请填写申报版本");
  if (form.submittedToCustoms && !cleanText(form.customsSubmittedAt)) errors.push("已向海关申报时，请填写海关申报日期");
  if (!cleanText(form.status)) errors.push("请选择单耗状态");
  return errors;
}

export function formatAttachmentOption(attachment) {
  if (!attachment) return "";
  return [attachment.fileName, attachment.fileVersion].filter(Boolean).join(" / ") || attachment.id;
}

export function mapConsumptionFormToPayload(form, attachments = []) {
  const selectedAttachment = attachments.find((attachment) => attachment.id === form.attachmentId);
  return {
    manualId: cleanText(form.manualId),
    productItemId: cleanText(form.productItemId),
    materialId: cleanText(form.materialId),
    declaredUnitConsumption: Number(form.declaredUnitConsumption),
    netConsumption: Number(form.netConsumption),
    processLoss: nullableNumber(form.processLoss),
    visibleLossRate: nullableNumber(form.visibleLossRate),
    invisibleLossRate: nullableNumber(form.invisibleLossRate),
    lossReason: cleanText(form.lossReason),
    calculationAttachmentNote: cleanText(selectedAttachment ? formatAttachmentOption(selectedAttachment) : form.calculationAttachmentNote),
    processConfirmationStatus: cleanText(form.processConfirmationStatus),
    processConfirmedBy: nullableText(form.processConfirmedBy),
    customsConfirmationStatus: cleanText(form.customsConfirmationStatus),
    customsConfirmedBy: nullableText(form.customsConfirmedBy),
    declarationVersion: cleanText(form.declarationVersion),
    submittedToCustoms: Boolean(form.submittedToCustoms),
    customsSubmittedAt: form.submittedToCustoms ? cleanText(form.customsSubmittedAt) : null,
    status: cleanText(form.status),
    remark: nullableText(form.remark),
  };
}

export function formatManualOption(manual) {
  if (!manual) return "";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || manual.id;
}

export function formatProductOption(product) {
  if (!product) return "";
  return [product.code, product.name].filter(Boolean).join(" - ") || product.id;
}

export function formatMaterialOption(material) {
  if (!material) return "";
  return [material.code, material.name].filter(Boolean).join(" - ") || material.id;
}

export function formatUserOption(user) {
  if (!user) return "";
  return `${user.name}（${user.role}）`;
}

function findById(items, id) {
  return (items || []).find((item) => item.id === id) || null;
}

function findAttachmentByNote(attachments, note) {
  const text = cleanText(note);
  if (!text) return null;
  return (attachments || []).find((attachment) => formatAttachmentOption(attachment) === text) || null;
}

export function buildConsumptionRiskTips(consumption, options = {}) {
  if (!consumption) return [];
  const tips = [];
  const declared = Number(consumption.declaredUnitConsumption);
  const net = Number(consumption.netConsumption);
  if (Number.isFinite(declared) && Number.isFinite(net) && declared < net) {
    tips.push("申报单耗小于净耗，请复核申报口径");
  }
  if (!cleanText(consumption.lossReason)) tips.push("损耗原因说明为空，请补充测算或工艺原因");
  if (consumption.submittedToCustoms && !consumption.customsSubmittedAt) {
    tips.push("已向海关申报但海关申报日期为空");
  }
  if (consumption.processConfirmationStatus === "已确认" && !cleanText(consumption.processConfirmedBy)) {
    tips.push("工艺确认状态为已确认但确认人为空");
  }
  if (consumption.customsConfirmationStatus === "已确认" && !cleanText(consumption.customsConfirmedBy)) {
    tips.push("关务确认状态为已确认但确认人为空");
  }

  const manual = consumption.manual || findById(options.manuals, consumption.manualId);
  if (manual?.involvesOutsourcedProcessing) tips.push("该手册涉及外发加工，请关注外发加工备案和流向说明");

  const material = findById(options.materials, consumption.materialId) || consumption.material;
  if (material && material.includedInManual === false) tips.push("料件未纳入手册，请确认是否适合用于单耗");

  const product = findById(options.productItems, consumption.productItemId) || consumption.productItem;
  if (product && product.includedInManual === false) tips.push("成品/中间品未纳入手册，请确认是否适合用于单耗");

  const matchedAttachment =
    findAttachmentByNote(options.attachments, consumption.calculationAttachmentNote) ||
    (options.relatedAttachments || [])[0] ||
    null;
  if (matchedAttachment && matchedAttachment.isOfficial === false) {
    tips.push("计算依据附件不是正式版，请确认提交版本");
  }
  if (matchedAttachment && matchedAttachment.submittedToCustoms === false) {
    tips.push("计算依据附件未提交海关，请确认备案资料状态");
  }

  return tips;
}

export function getStatusTone(status) {
  if (["待工艺确认", "待关务确认", "待申报"].includes(status)) return "warning";
  if (["作废", "异常"].includes(status)) return "danger";
  return "neutral";
}
