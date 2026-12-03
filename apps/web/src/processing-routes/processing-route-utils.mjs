function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

export const statusOptions = [
  { label: "启用", value: "启用" },
  { label: "停用", value: "停用" },
];

export function yesNo(value) {
  return value ? "是" : "否";
}

export function createEmptyRouteTemplateForm() {
  return {
    name: "",
    applicableProductId: "",
    status: "",
    remark: "",
  };
}

export function routeTemplateToForm(template) {
  return {
    name: template?.name || "",
    applicableProductId: template?.applicableProductId || "",
    status: template?.status || "",
    remark: template?.remark || "",
  };
}

export function validateRouteTemplateForm(form) {
  const errors = [];
  if (!cleanText(form.name)) errors.push("请填写模板名称");
  if (!cleanText(form.applicableProductId)) errors.push("请选择适用产品");
  if (!cleanText(form.status)) errors.push("请选择状态");
  return errors;
}

export function mapRouteTemplateFormToPayload(form) {
  return {
    name: cleanText(form.name),
    applicableProductId: cleanText(form.applicableProductId),
    status: cleanText(form.status),
    remark: nullableText(form.remark),
  };
}

export function createEmptyRouteStepForm(routeTemplateId = "") {
  return {
    routeTemplateId,
    processStage: "",
    sequence: "",
    processingLocation: "",
    processingEnterprise: "",
    isOutsourcedNode: false,
    inputMaterialNote: "",
    outputMaterialNote: "",
    intermediateItemType: "",
    particleType: "",
    isPhysicalMixing: false,
    particleRatio: "",
    involvesBondedSupervision: false,
    filingDescription: "",
    status: "",
  };
}

export function routeStepToForm(step, fallbackRouteTemplateId = "") {
  return {
    routeTemplateId: step?.routeTemplateId || fallbackRouteTemplateId,
    processStage: step?.processStage || "",
    sequence: step?.sequence === undefined || step?.sequence === null ? "" : String(step.sequence),
    processingLocation: step?.processingLocation || "",
    processingEnterprise: step?.processingEnterprise || "",
    isOutsourcedNode: Boolean(step?.isOutsourcedNode),
    inputMaterialNote: step?.inputMaterialNote || "",
    outputMaterialNote: step?.outputMaterialNote || "",
    intermediateItemType: step?.intermediateItemType || "",
    particleType: step?.particleType || "",
    isPhysicalMixing: Boolean(step?.isPhysicalMixing),
    particleRatio: step?.particleRatio || "",
    involvesBondedSupervision: Boolean(step?.involvesBondedSupervision),
    filingDescription: step?.filingDescription || "",
    status: step?.status || "",
  };
}

export function validateRouteStepForm(form) {
  const errors = [];
  if (!cleanText(form.routeTemplateId)) errors.push("请选择所属路径模板");
  if (!cleanText(form.processStage)) errors.push("请填写工艺阶段");
  if (!cleanText(form.sequence)) {
    errors.push("请填写加工顺序");
  } else if (!Number.isInteger(Number(form.sequence))) {
    errors.push("加工顺序必须是整数");
  }
  if (!cleanText(form.processingLocation)) errors.push("请填写加工地点");
  if (!cleanText(form.processingEnterprise)) errors.push("请填写加工企业");
  if (!cleanText(form.inputMaterialNote)) errors.push("请填写投入物料");
  if (!cleanText(form.outputMaterialNote)) errors.push("请填写产出物料");
  if (!cleanText(form.particleType)) errors.push("请选择大小颗粒类型");
  if (form.isPhysicalMixing && !cleanText(form.particleRatio)) errors.push("物理混合节点请填写大小颗粒配比");
  if (!cleanText(form.filingDescription)) errors.push("请填写备案说明");
  if (!cleanText(form.status)) errors.push("请选择状态");
  return errors;
}

export function mapRouteStepFormToPayload(form) {
  return {
    routeTemplateId: cleanText(form.routeTemplateId),
    processStage: cleanText(form.processStage),
    sequence: Number(form.sequence),
    processingLocation: cleanText(form.processingLocation),
    processingEnterprise: cleanText(form.processingEnterprise),
    isOutsourcedNode: Boolean(form.isOutsourcedNode),
    inputMaterialNote: cleanText(form.inputMaterialNote),
    outputMaterialNote: cleanText(form.outputMaterialNote),
    intermediateItemType: nullableText(form.intermediateItemType),
    particleType: cleanText(form.particleType),
    isPhysicalMixing: Boolean(form.isPhysicalMixing),
    particleRatio: nullableText(form.particleRatio),
    involvesBondedSupervision: Boolean(form.involvesBondedSupervision),
    filingDescription: cleanText(form.filingDescription),
    status: cleanText(form.status),
  };
}

export function createEmptyFlowRecordForm(manualId = "", routeTemplateId = "") {
  return {
    manualId,
    routeTemplateId,
    flowStage: "",
    processingEnterprise: "",
    inputMaterialNote: "",
    outputMaterialNote: "",
    isOutsourcedProcessing: false,
    involvesBondedSupervision: false,
    consumptionVersion: "",
    simplifiedQuantityNote: "",
    remark: "",
  };
}

export function flowRecordToForm(record, fallbackManualId = "", fallbackRouteTemplateId = "") {
  return {
    manualId: record?.manualId || fallbackManualId,
    routeTemplateId: record?.routeTemplateId || fallbackRouteTemplateId,
    flowStage: record?.flowStage || "",
    processingEnterprise: record?.processingEnterprise || "",
    inputMaterialNote: record?.inputMaterialNote || "",
    outputMaterialNote: record?.outputMaterialNote || "",
    isOutsourcedProcessing: Boolean(record?.isOutsourcedProcessing),
    involvesBondedSupervision: Boolean(record?.involvesBondedSupervision),
    consumptionVersion: record?.consumptionVersion || "",
    simplifiedQuantityNote: record?.simplifiedQuantityNote || "",
    remark: record?.remark || "",
  };
}

export function validateFlowRecordForm(form) {
  const errors = [];
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (!cleanText(form.routeTemplateId)) errors.push("请选择关联路径模板");
  if (!cleanText(form.flowStage)) errors.push("请填写流向阶段");
  if (!cleanText(form.processingEnterprise)) errors.push("请填写加工企业");
  if (!cleanText(form.inputMaterialNote)) errors.push("请填写投入物料说明");
  if (!cleanText(form.outputMaterialNote)) errors.push("请填写产出物料说明");
  return errors;
}

export function mapFlowRecordFormToPayload(form) {
  return {
    manualId: cleanText(form.manualId),
    routeTemplateId: cleanText(form.routeTemplateId),
    flowStage: cleanText(form.flowStage),
    processingEnterprise: cleanText(form.processingEnterprise),
    inputMaterialNote: cleanText(form.inputMaterialNote),
    outputMaterialNote: cleanText(form.outputMaterialNote),
    isOutsourcedProcessing: Boolean(form.isOutsourcedProcessing),
    involvesBondedSupervision: Boolean(form.involvesBondedSupervision),
    consumptionVersion: nullableText(form.consumptionVersion),
    simplifiedQuantityNote: nullableText(form.simplifiedQuantityNote),
    remark: nullableText(form.remark),
  };
}

export function formatProductOption(product) {
  if (!product) return "";
  return [product.code, product.name].filter(Boolean).join(" - ") || product.id;
}

export function formatManualOption(manual) {
  if (!manual) return "";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || manual.id;
}

export function formatRouteTemplateOption(template) {
  if (!template) return "";
  return template.name || template.id;
}
