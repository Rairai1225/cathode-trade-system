function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

export function createEmptyProjectForm() {
  return {
    code: "",
    name: "",
    customerId: "",
    ownerId: "",
    status: "",
    involvedProductNote: "",
    futureExportOrderExpected: false,
    futureExportOrderNote: "",
    remark: "",
  };
}

export function projectToForm(project) {
  return {
    code: project?.code || "",
    name: project?.name || "",
    customerId: project?.customerId || "",
    ownerId: project?.ownerId || "",
    status: project?.status || "",
    involvedProductNote: project?.involvedProductNote || "",
    futureExportOrderExpected: Boolean(project?.futureExportOrderExpected),
    futureExportOrderNote: project?.futureExportOrderNote || "",
    remark: project?.remark || "",
  };
}

export function validateProjectForm(form) {
  const errors = [];
  if (!cleanText(form.code)) errors.push("请填写项目编号");
  if (!cleanText(form.name)) errors.push("请填写项目名称");
  if (!cleanText(form.customerId)) errors.push("请选择关联客户");
  if (!cleanText(form.status)) errors.push("请选择项目状态");
  if (!cleanText(form.involvedProductNote)) errors.push("请填写涉及产品");
  return errors;
}

export function mapProjectFormToPayload(form) {
  return {
    code: cleanText(form.code),
    name: cleanText(form.name),
    customerId: cleanText(form.customerId),
    ownerId: nullableText(form.ownerId),
    status: cleanText(form.status),
    involvedProductNote: cleanText(form.involvedProductNote),
    futureExportOrderExpected: Boolean(form.futureExportOrderExpected),
    futureExportOrderNote: nullableText(form.futureExportOrderNote),
    remark: nullableText(form.remark),
  };
}

export function formatManualSummary(manuals) {
  const items = Array.isArray(manuals) ? manuals : [];
  if (!items.length) return "未关联";
  if (items.length === 1) return items[0].manualNo || items[0].unifiedNo || "1 本手册";
  return `${items.length} 本手册`;
}

export function formatCustomerOption(customer) {
  if (!customer) return "";
  return `${customer.code} - ${customer.name}`;
}

export function getManualLabel(manual) {
  if (!manual) return "-";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || "-";
}

export function yesNo(value) {
  return value ? "是" : "否";
}
