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

function pad(value, length = 2) {
  return String(value).padStart(length, "0");
}

function dateInput(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function positiveError(value, label) {
  if (value === undefined || value === null || value === "") return `请填写${label}`;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return `${label}必须大于 0`;
  return "";
}

export function formatDirection(value) {
  return value || "-";
}

export function formatMovementType(value) {
  return value || "-";
}

export function createAdjustmentMovementNo(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `MOV-ADJ-${yyyy}${mm}${dd}-${hh}${mi}${ss}`;
}

export function createEmptyAdjustmentForm(date = new Date()) {
  return {
    movementNo: createAdjustmentMovementNo(date),
    manualId: "",
    itemKind: "material",
    materialId: "",
    productItemId: "",
    movementType: "调整",
    direction: "",
    quantity: "",
    unit: "kg",
    stockLocation: "运营工厂保税仓",
    warehouseId: "",
    storageLocationId: "",
    movementAt: date.toISOString().slice(0, 10),
    adjustmentReason: "",
    remark: "",
  };
}

export function inventoryMovementToPatchForm(movement) {
  return {
    status: movement?.status || "",
    adjustmentReason: movement?.adjustmentReason || "",
    remark: movement?.remark || "",
  };
}

export function validateAdjustmentForm(form) {
  const errors = [];
  if (!cleanText(form.movementNo)) errors.push("请填写库存流水号");
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (form.itemKind === "material" && !cleanText(form.materialId)) errors.push("料件维度请选择料件");
  if (form.itemKind === "product_item" && !cleanText(form.productItemId)) {
    errors.push("成品/中间品维度请选择成品或中间品");
  }
  if (!cleanText(form.direction)) errors.push("请选择库存方向");
  const quantityError = positiveError(form.quantity, "数量");
  if (quantityError) errors.push(quantityError);
  if (!cleanText(form.unit)) errors.push("请填写单位");
  if (!cleanText(form.stockLocation)) errors.push("请填写库存地点");
  if (!cleanText(form.movementAt)) errors.push("请选择动作时间");
  if (!cleanText(form.adjustmentReason)) errors.push("调整库存时请填写调整原因");
  return errors;
}

export function mapAdjustmentFormToPayload(form) {
  const itemKind = cleanText(form.itemKind);
  return {
    movementNo: cleanText(form.movementNo),
    manualId: cleanText(form.manualId),
    itemKind,
    materialId: itemKind === "material" ? cleanText(form.materialId) : null,
    productItemId: itemKind === "product_item" ? cleanText(form.productItemId) : null,
    movementType: "调整",
    direction: cleanText(form.direction),
    quantity: numberValue(form.quantity, 0),
    unit: cleanText(form.unit),
    stockLocation: cleanText(form.stockLocation),
    warehouseId: nullableText(form.warehouseId),
    storageLocationId: nullableText(form.storageLocationId),
    movementAt: cleanText(form.movementAt),
    adjustmentReason: cleanText(form.adjustmentReason),
    remark: nullableText(form.remark),
  };
}

export function validateMovementPatchForm(form) {
  const errors = [];
  if (!cleanText(form.status)) errors.push("请选择状态");
  if (form.status === "作废" && !cleanText(form.adjustmentReason) && !cleanText(form.remark)) {
    errors.push("作废库存流水时请填写调整原因或备注");
  }
  return errors;
}

export function mapInventoryMovementPatchToPayload(form) {
  return {
    status: cleanText(form.status),
    adjustmentReason: nullableText(form.adjustmentReason),
    remark: nullableText(form.remark),
  };
}

export function summarizeMovementItem(item) {
  const material = item?.material;
  if (material) return `${material.code || "-"} / ${material.name || "-"}`;
  const productItem = item?.productItem;
  if (productItem) return `${productItem.code || "-"} / ${productItem.name || "-"}`;
  return "-";
}

export function getMovementStatusClass(status) {
  if (status === "作废") return "status-badge danger";
  if (status === "待确认") return "status-badge warning";
  return "status-badge";
}

export function formatDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}
