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

export function createEmptyMaterialForm() {
  return {
    code: "",
    name: "",
    materialType: "",
    materialSource: "",
    specification: "",
    hsCode: "",
    unit: "",
    includedInManual: true,
    status: "",
    remark: "",
  };
}

export function materialToForm(material) {
  return {
    code: material?.code || "",
    name: material?.name || "",
    materialType: material?.materialType || "",
    materialSource: material?.materialSource || "",
    specification: material?.specification || "",
    hsCode: material?.hsCode || "",
    unit: material?.unit || "",
    includedInManual: material?.includedInManual ?? true,
    status: material?.status || "",
    remark: material?.remark || "",
  };
}

export function validateMaterialForm(form) {
  const errors = [];
  if (!cleanText(form.code)) errors.push("请填写料件编号");
  if (!cleanText(form.name)) errors.push("请填写料件名称");
  if (!cleanText(form.materialType)) errors.push("请选择料件类型");
  if (!cleanText(form.materialSource)) errors.push("请选择料件来源");
  if (!cleanText(form.hsCode)) errors.push("请填写 HS 编码");
  if (!cleanText(form.unit)) errors.push("请填写计量单位");
  if (!cleanText(form.status)) errors.push("请选择状态");
  return errors;
}

export function mapMaterialFormToPayload(form) {
  return {
    code: cleanText(form.code),
    name: cleanText(form.name),
    materialType: cleanText(form.materialType),
    materialSource: cleanText(form.materialSource),
    specification: nullableText(form.specification),
    hsCode: cleanText(form.hsCode),
    unit: cleanText(form.unit),
    includedInManual: Boolean(form.includedInManual),
    status: cleanText(form.status),
    remark: nullableText(form.remark),
  };
}

export function createEmptyProductItemForm() {
  return {
    code: "",
    name: "",
    itemType: "",
    particleType: "",
    specification: "",
    hsCode: "",
    unit: "",
    includedInManual: true,
    isExportFinishedProduct: false,
    status: "",
    remark: "",
  };
}

export function productItemToForm(item) {
  return {
    code: item?.code || "",
    name: item?.name || "",
    itemType: item?.itemType || "",
    particleType: item?.particleType || "",
    specification: item?.specification || "",
    hsCode: item?.hsCode || "",
    unit: item?.unit || "",
    includedInManual: item?.includedInManual ?? true,
    isExportFinishedProduct: Boolean(item?.isExportFinishedProduct),
    status: item?.status || "",
    remark: item?.remark || "",
  };
}

export function validateProductItemForm(form) {
  const errors = [];
  if (!cleanText(form.code)) errors.push("请填写物料编号");
  if (!cleanText(form.name)) errors.push("请填写物料名称");
  if (!cleanText(form.itemType)) errors.push("请选择物料类型");
  if (!cleanText(form.particleType)) errors.push("请选择大小颗粒类型");
  if (!cleanText(form.unit)) errors.push("请填写计量单位");
  if (!cleanText(form.status)) errors.push("请选择状态");
  if (form.isExportFinishedProduct && !cleanText(form.hsCode)) errors.push("出口成品请填写 HS 编码");
  return errors;
}

export function mapProductItemFormToPayload(form) {
  return {
    code: cleanText(form.code),
    name: cleanText(form.name),
    itemType: cleanText(form.itemType),
    particleType: cleanText(form.particleType),
    specification: nullableText(form.specification),
    hsCode: nullableText(form.hsCode),
    unit: cleanText(form.unit),
    includedInManual: Boolean(form.includedInManual),
    isExportFinishedProduct: Boolean(form.isExportFinishedProduct),
    status: cleanText(form.status),
    remark: nullableText(form.remark),
  };
}
