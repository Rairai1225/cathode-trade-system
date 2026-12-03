function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function numberValue(value, fallback = 0) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function nonNegativeError(value, label, required = false) {
  if (value === undefined || value === null || value === "") {
    return required ? `请填写${label}` : "";
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return `${label}不能为负数`;
  return "";
}

export const manualBalanceRecalculateHint =
  "余额按本条登记单位显示。重算读取进口批次和库存流水，可换算的重量单位先统一。外发、生产和出口按已生成的库存流水计入库存结存。";

export const itemKindOptions = [
  { label: "料件", value: "material" },
  { label: "成品/中间品", value: "product_item" },
];

export const balanceDirectionOptions = [
  { label: "进口料件维度", value: "import_material" },
  { label: "出口成品维度", value: "export_product" },
];

export function formatQuantity(value) {
  const number = numberValue(value, 0);
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 6,
  }).format(number);
}

export function formatDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}

export function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function getItemKindLabel(value) {
  return itemKindOptions.find((item) => item.value === value)?.label || value || "-";
}

export function getBalanceDirectionLabel(value) {
  return balanceDirectionOptions.find((item) => item.value === value)?.label || value || "-";
}

export function balanceItemName(item) {
  const material = item?.material;
  if (material) return `${material.code || "-"} / ${material.name || "-"}`;
  const productItem = item?.productItem;
  if (productItem) return `${productItem.code || "-"} / ${productItem.name || "-"}`;
  return "-";
}

export function getManualLabel(manual) {
  if (!manual) return "-";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || manual.id || "-";
}

export function createEmptyManualBalanceForm() {
  return {
    manualId: "",
    itemKind: "material",
    materialId: "",
    productItemId: "",
    balanceDirection: "import_material",
    registeredQuantity: "",
    balanceStatus: "草稿",
    reconciliationNote: "",
  };
}

export function manualBalanceToForm(item) {
  return {
    manualId: item?.manualId || "",
    itemKind: item?.itemKind || "material",
    materialId: item?.materialId || "",
    productItemId: item?.productItemId || "",
    balanceDirection: item?.balanceDirection || "import_material",
    registeredQuantity: item?.registeredQuantity ?? "",
    balanceStatus: item?.balanceStatus || "草稿",
    reconciliationNote: item?.reconciliationNote || "",
  };
}

export function validateManualBalanceForm(form) {
  const errors = [];
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (!cleanText(form.itemKind)) errors.push("请选择物料类型");
  if (form.itemKind === "material" && !cleanText(form.materialId)) errors.push("料件维度请选择料件");
  if (form.itemKind === "product_item" && !cleanText(form.productItemId)) {
    errors.push("成品/中间品维度请选择成品或中间品");
  }
  if (!cleanText(form.balanceDirection)) errors.push("请选择余额方向");
  const quantityError = nonNegativeError(form.registeredQuantity, "备案数量", true);
  if (quantityError) errors.push(quantityError);
  if (!cleanText(form.balanceStatus)) errors.push("请选择余额状态");
  return errors;
}

export function mapManualBalanceFormToPayload(form) {
  const itemKind = cleanText(form.itemKind);
  return {
    manualId: cleanText(form.manualId),
    itemKind,
    materialId: itemKind === "material" ? cleanText(form.materialId) : null,
    productItemId: itemKind === "product_item" ? cleanText(form.productItemId) : null,
    balanceDirection: cleanText(form.balanceDirection),
    registeredQuantity: numberValue(form.registeredQuantity, 0),
    balanceStatus: cleanText(form.balanceStatus),
    reconciliationNote: nullableText(form.reconciliationNote),
  };
}

export function getBalanceStatusClass(status) {
  if (status === "超量") return "status-badge danger";
  if (status === "接近用完" || status === "待核对") return "status-badge warning";
  return "status-badge";
}
