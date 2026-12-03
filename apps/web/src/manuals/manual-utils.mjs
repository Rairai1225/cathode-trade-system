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

export function getDefaultManualEnterprise() {
  return {
    enterpriseName: "运营工厂",
    customsCode: "待确认",
  };
}

export function createEmptyManualForm() {
  const defaultEnterprise = getDefaultManualEnterprise();
  return {
    manualNo: "",
    unifiedNo: "",
    dataStatus: "",
    supervisingCustoms: "",
    operatingEnterprise: defaultEnterprise.enterpriseName,
    operatingEnterpriseCustomsCode: defaultEnterprise.customsCode,
    processingEnterprise: defaultEnterprise.enterpriseName,
    processingEnterpriseCustomsCode: defaultEnterprise.customsCode,
    validFrom: "",
    validTo: "",
    verificationDeadline: "",
    involvesDomesticMaterials: false,
    involvesOutsourcedProcessing: false,
    outsourcedFilingStatus: "不涉及",
    consumptionDeclarationStatus: "",
    changeCount: "0",
    returnOrCorrectionNotes: "",
    status: "",
    futureExportOrderExpected: false,
    projectId: "",
    remark: "",
  };
}

export function manualToForm(manual) {
  return {
    manualNo: manual?.manualNo || "",
    unifiedNo: manual?.unifiedNo || "",
    dataStatus: manual?.dataStatus || "",
    supervisingCustoms: manual?.supervisingCustoms || "",
    operatingEnterprise: manual?.operatingEnterprise || "",
    operatingEnterpriseCustomsCode: manual?.operatingEnterpriseCustomsCode || "",
    processingEnterprise: manual?.processingEnterprise || "",
    processingEnterpriseCustomsCode: manual?.processingEnterpriseCustomsCode || "",
    validFrom: toDateInput(manual?.validFrom),
    validTo: toDateInput(manual?.validTo),
    verificationDeadline: toDateInput(manual?.verificationDeadline),
    involvesDomesticMaterials: Boolean(manual?.involvesDomesticMaterials),
    involvesOutsourcedProcessing: Boolean(manual?.involvesOutsourcedProcessing),
    outsourcedFilingStatus: manual?.outsourcedFilingStatus || "不涉及",
    consumptionDeclarationStatus: manual?.consumptionDeclarationStatus || "",
    changeCount: String(manual?.changeCount ?? 0),
    returnOrCorrectionNotes: manual?.returnOrCorrectionNotes || "",
    status: manual?.status || "",
    futureExportOrderExpected: Boolean(manual?.futureExportOrderExpected),
    projectId: manual?.projectId || "",
    remark: manual?.remark || "",
  };
}

export function validateManualForm(form) {
  const errors = [];
  if (!cleanText(form.manualNo)) errors.push("请填写手册编号");
  if (!cleanText(form.unifiedNo)) errors.push("请填写手册统一编号");
  if (!cleanText(form.dataStatus)) errors.push("请选择数据状态");
  if (!cleanText(form.supervisingCustoms)) errors.push("请填写主管海关");
  if (!cleanText(form.operatingEnterprise)) errors.push("请填写经营企业");
  if (!cleanText(form.operatingEnterpriseCustomsCode)) errors.push("请填写经营企业海关编码");
  if (!cleanText(form.processingEnterprise)) errors.push("请填写加工企业");
  if (!cleanText(form.processingEnterpriseCustomsCode)) errors.push("请填写加工企业海关编码");
  if (!cleanText(form.validFrom)) errors.push("请填写有效期起");
  if (!cleanText(form.validTo)) errors.push("请填写有效期止");
  if (!cleanText(form.verificationDeadline)) errors.push("请填写核销截止日期");
  if (!cleanText(form.consumptionDeclarationStatus)) errors.push("请选择单耗申报状态");
  if (!cleanText(form.status)) errors.push("请选择手册状态");

  const validFrom = cleanText(form.validFrom);
  const validTo = cleanText(form.validTo);
  const verificationDeadline = cleanText(form.verificationDeadline);
  if (validFrom && validTo && new Date(validTo) < new Date(validFrom)) {
    errors.push("有效期止不能早于有效期起");
  }
  if (validFrom && verificationDeadline && new Date(verificationDeadline) < new Date(validFrom)) {
    errors.push("核销截止日期不能早于有效期起");
  }
  if (form.involvesOutsourcedProcessing && !cleanText(form.outsourcedFilingStatus)) {
    errors.push("涉及外发加工时，请选择外发加工备案状态");
  }

  const changeCountText = cleanText(form.changeCount);
  if (changeCountText && (!Number.isInteger(Number(changeCountText)) || Number(changeCountText) < 0)) {
    errors.push("手册变更次数必须是非负整数");
  }

  return errors;
}

export function mapManualFormToPayload(form) {
  const involvesOutsourcedProcessing = Boolean(form.involvesOutsourcedProcessing);
  const outsourcedFilingStatus = involvesOutsourcedProcessing
    ? cleanText(form.outsourcedFilingStatus)
    : cleanText(form.outsourcedFilingStatus) || "不涉及";

  return {
    manualNo: cleanText(form.manualNo),
    unifiedNo: cleanText(form.unifiedNo),
    dataStatus: cleanText(form.dataStatus),
    supervisingCustoms: cleanText(form.supervisingCustoms),
    operatingEnterprise: cleanText(form.operatingEnterprise),
    operatingEnterpriseCustomsCode: cleanText(form.operatingEnterpriseCustomsCode),
    processingEnterprise: cleanText(form.processingEnterprise),
    processingEnterpriseCustomsCode: cleanText(form.processingEnterpriseCustomsCode),
    validFrom: cleanText(form.validFrom),
    validTo: cleanText(form.validTo),
    verificationDeadline: cleanText(form.verificationDeadline),
    involvesDomesticMaterials: Boolean(form.involvesDomesticMaterials),
    involvesOutsourcedProcessing,
    outsourcedFilingStatus,
    consumptionDeclarationStatus: cleanText(form.consumptionDeclarationStatus),
    changeCount: Number(cleanText(form.changeCount) || 0),
    returnOrCorrectionNotes: nullableText(form.returnOrCorrectionNotes),
    status: cleanText(form.status),
    futureExportOrderExpected: Boolean(form.futureExportOrderExpected),
    projectId: nullableText(form.projectId),
    remark: nullableText(form.remark),
  };
}

export function formatProjectOption(project) {
  if (!project) return "";
  return `${project.code} - ${project.name}`;
}

export function getProjectLabel(project) {
  if (!project) return "-";
  return `${project.code} / ${project.name}`;
}

export function yesNo(value) {
  return value ? "是" : "否";
}
