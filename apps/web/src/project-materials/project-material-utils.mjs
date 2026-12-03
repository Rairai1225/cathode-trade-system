export const PROJECT_MATERIAL_PAGE_CONFIG = {
  routeKey: "project-materials",
  title: "项目物料清单",
  endpoint: "/project-materials",
  pagePermission: "page.project-materials",
};

export const PROJECT_MATERIAL_BOUNDARY_TEXT =
  "项目物料清单用于管理项目维度的物料范围。国产锰料可以纳入项目物料、采购准备、生产投入参考、质检和标签/PDA字段依据，但不参与保税扣减，不影响手册余额，不影响进口料件倒挂预警，不生成库存流水，也不是采购订单、库存流水或海关正式申报。";

export const DOMESTIC_MANGANESE_DEFAULTS = {
  materialRole: "国产主料",
  materialControlType: "国产非保税主料",
  bondedAttribute: "domestic_non_bonded",
  sourceType: "国内采购",
  includedInManual: false,
  affectsManualBalance: false,
  affectsBondedDeduction: false,
  participatesInProcurementCalculation: true,
  participatesInProductionInput: true,
  participatesInQualityInspection: true,
  participatesInLabelTrace: true,
};

export const PROJECT_MATERIAL_ROLE_OPTIONS = ["进口保税主料", "国产主料", "国产辅料", "外发返还物料", "生产过程物料", "包装物", "其他"];
export const PROJECT_MATERIAL_CONTROL_OPTIONS = ["保税料件", "国产非保税主料", "国产非保税辅料", "仅项目参考", "仅生产参考", "其他"];
export const PROJECT_MATERIAL_BONDED_OPTIONS = [
  { value: "bonded", label: "保税" },
  { value: "domestic_non_bonded", label: "国产非保税" },
  { value: "non_manual_reference", label: "非手册参考物料" },
];
export const PROJECT_MATERIAL_SOURCE_OPTIONS = ["进口", "国内采购", "自产", "外发返还", "客供", "其他"];

function trimText(value) {
  return String(value ?? "").trim();
}

function emptyToNull(value) {
  const text = trimText(value);
  return text || null;
}

function toNullableNonNegativeNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function getProjectMaterialActionPermission(action) {
  return `action.projectMaterials.${action}`;
}

export function createProjectMaterialForm(initial = {}) {
  return {
    projectId: "",
    manualId: "",
    salesOrderId: "",
    productItemId: "",
    materialId: "",
    ...DOMESTIC_MANGANESE_DEFAULTS,
    estimatedUnitConsumption: "",
    estimatedLossRate: "",
    safetyBufferQuantity: "",
    plannedQuantity: "",
    unit: "千克",
    complianceNote: "国产锰料不参与进料加工保税料件扣减，不影响手册余额，仅用于项目物料、生产投入和质量追溯。",
    usageNote: "作为三元材料项目国产主料纳入项目物料。",
    remark: "",
    status: "启用",
    ...initial,
  };
}

export function validateProjectMaterialForm(form = {}) {
  const errors = [];
  if (!trimText(form.projectId)) errors.push("请选择项目");
  if (!trimText(form.materialId)) errors.push("请选择料件");
  for (const [field, label] of [
    ["estimatedUnitConsumption", "预计单位用量"],
    ["estimatedLossRate", "预计损耗率"],
    ["safetyBufferQuantity", "安全余量"],
    ["plannedQuantity", "计划项目用量"],
  ]) {
    const raw = form[field];
    if (raw !== undefined && raw !== null && raw !== "" && toNullableNonNegativeNumber(raw) === null) {
      errors.push(`${label}必须大于或等于 0`);
    }
  }
  return errors;
}

export function mapProjectMaterialFormToPayload(form = {}) {
  return {
    projectId: trimText(form.projectId),
    manualId: emptyToNull(form.manualId),
    salesOrderId: emptyToNull(form.salesOrderId),
    productItemId: emptyToNull(form.productItemId),
    materialId: trimText(form.materialId),
    materialRole: trimText(form.materialRole) || DOMESTIC_MANGANESE_DEFAULTS.materialRole,
    materialControlType: trimText(form.materialControlType) || DOMESTIC_MANGANESE_DEFAULTS.materialControlType,
    bondedAttribute: trimText(form.bondedAttribute) || DOMESTIC_MANGANESE_DEFAULTS.bondedAttribute,
    sourceType: trimText(form.sourceType) || DOMESTIC_MANGANESE_DEFAULTS.sourceType,
    includedInManual: Boolean(form.includedInManual),
    affectsManualBalance: Boolean(form.affectsManualBalance),
    affectsBondedDeduction: Boolean(form.affectsBondedDeduction),
    participatesInProcurementCalculation: Boolean(form.participatesInProcurementCalculation),
    participatesInProductionInput: Boolean(form.participatesInProductionInput),
    participatesInQualityInspection: Boolean(form.participatesInQualityInspection),
    participatesInLabelTrace: Boolean(form.participatesInLabelTrace),
    estimatedUnitConsumption: toNullableNonNegativeNumber(form.estimatedUnitConsumption),
    estimatedLossRate: toNullableNonNegativeNumber(form.estimatedLossRate),
    safetyBufferQuantity: toNullableNonNegativeNumber(form.safetyBufferQuantity),
    plannedQuantity: toNullableNonNegativeNumber(form.plannedQuantity),
    unit: trimText(form.unit) || "千克",
    complianceNote: emptyToNull(form.complianceNote),
    usageNote: emptyToNull(form.usageNote),
    remark: emptyToNull(form.remark),
    status: trimText(form.status) || "启用",
  };
}

export function createProjectMaterialFormFromItem(item = {}) {
  return createProjectMaterialForm({
    projectId: item.projectId || "",
    manualId: item.manualId || "",
    salesOrderId: item.salesOrderId || "",
    productItemId: item.productItemId || "",
    materialId: item.materialId || "",
    materialRole: item.materialRole || DOMESTIC_MANGANESE_DEFAULTS.materialRole,
    materialControlType: item.materialControlType || DOMESTIC_MANGANESE_DEFAULTS.materialControlType,
    bondedAttribute: item.bondedAttribute || DOMESTIC_MANGANESE_DEFAULTS.bondedAttribute,
    sourceType: item.sourceType || DOMESTIC_MANGANESE_DEFAULTS.sourceType,
    includedInManual: item.includedInManual ?? false,
    affectsManualBalance: item.affectsManualBalance ?? false,
    affectsBondedDeduction: item.affectsBondedDeduction ?? false,
    participatesInProcurementCalculation: item.participatesInProcurementCalculation ?? true,
    participatesInProductionInput: item.participatesInProductionInput ?? true,
    participatesInQualityInspection: item.participatesInQualityInspection ?? true,
    participatesInLabelTrace: item.participatesInLabelTrace ?? true,
    estimatedUnitConsumption: item.estimatedUnitConsumption ?? "",
    estimatedLossRate: item.estimatedLossRate ?? "",
    safetyBufferQuantity: item.safetyBufferQuantity ?? "",
    plannedQuantity: item.plannedQuantity ?? "",
    unit: item.unit || "千克",
    complianceNote: item.complianceNote || "",
    usageNote: item.usageNote || "",
    remark: item.remark || "",
    status: item.status || "启用",
  });
}

export function formatDomesticProjectMaterialQuantity(value, digits = 2) {
  if (value === undefined || value === null || value === "") return "-";
  const number = Number(value);
  if (!Number.isFinite(number)) return "-";
  return number.toLocaleString("zh-CN", { maximumFractionDigits: digits });
}

export function getProjectMaterialBadgeClass(item = {}) {
  if (item.bondedAttribute === "bonded") return "status-badge warning";
  if (item.bondedAttribute === "domestic_non_bonded") return "status-badge success";
  return "status-badge";
}

export function yesNo(value) {
  return value ? "是" : "否";
}
