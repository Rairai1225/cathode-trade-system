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

function dateInput(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function nullableDate(value) {
  const text = cleanText(value);
  return text || null;
}

function positiveError(value, label) {
  if (value === undefined || value === null || value === "") return `请填写${label}`;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return `${label}必须大于 0`;
  return "";
}

export const productionBoundaryText =
  "当前生产投入产出页面不接 ERP/MES，不做生产设备报工、财务成本核算、自动单耗倒算；出口批次和业务异常提醒由独立页面处理。";

export const productionActionHelpText = {
  confirmProcess: "工艺确认只记录工艺复核状态、确认人和确认时间，不生成库存流水，也不重算手册余额。",
  confirmCustoms:
    "关务确认后，系统会为尚未生成流水的生产投入明细生成“生产领用出库”库存流水，方向为减少；为尚未生成流水的生产产出明细生成“生产产出入库”库存流水，方向为增加，并重算手册余额。已生成流水的明细不会重复生成。",
  confirmLoss: "确认损耗/差异只记录说明和确认状态，不自动生成库存流水，也不自动生成风险事项。",
  abnormalClose: "异常关闭不会删除已生成库存流水。已发生的生产领用和生产产出记录仍会保留追溯。",
};

export const productionActionSuccessText = {
  confirmProcess: "工艺确认已保存；不会生成库存流水，也不会重算手册余额。",
  confirmCustoms: "关务确认已完成；生产领用出库和生产产出入库流水已生成或保持不重复。",
  confirmLoss: "损耗/差异已确认；不会自动生成库存流水或风险事项。",
  abnormalClose: "生产记录已异常关闭；已生成库存流水仍保留追溯。",
};

export const productionOperationGuideText =
  "工艺确认只是复核，不影响库存；关务确认才会生成正式生产领用出库和生产产出入库库存流水，并重算手册余额。";

export const productionCustomsRiskText =
  "请先确认投入、产出、库存地点和日期无误。提交后，已生成流水的投入/产出关键字段会锁定；重复确认不会重复生成库存流水。";

export const productionInventoryHelpText =
  "生产库存流水由关务确认动作生成，不建议手工修改。若发现生产数据错误，后续应通过异常关闭或冲正机制处理。";

export const productionInventoryEmptyText = "暂无生产相关库存流水。关务确认后会显示生产领用出库和生产产出入库流水。";

export const productionLockHelpText =
  "已生成库存流水的投入/产出明细会锁定关键字段，避免库存流水和手册余额被手工改乱。";

export function formatQuantity(value) {
  const number = numberValue(value, 0);
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 6 }).format(number);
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

export function getManualLabel(manual) {
  if (!manual) return "-";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || manual.id || "-";
}

export function getRouteTemplateLabel(routeTemplate) {
  if (!routeTemplate) return "-";
  return [routeTemplate.code, routeTemplate.name].filter(Boolean).join(" / ") || routeTemplate.id || "-";
}

export function getConsumptionLabel(consumption) {
  if (!consumption) return "-";
  return [consumption.code, consumption.version, consumption.status].filter(Boolean).join(" / ") || consumption.id || "-";
}

export function getMaterialLabel(material) {
  if (!material) return "-";
  return [material.code, material.name].filter(Boolean).join(" / ") || material.id || "-";
}

export function getProductItemLabel(productItem) {
  if (!productItem) return "-";
  return [productItem.code, productItem.name].filter(Boolean).join(" / ") || productItem.id || "-";
}

export function createEmptyProductionRecordForm() {
  return {
    productionNo: "",
    manualId: "",
    routeTemplateId: "",
    consumptionId: "",
    productionStage: "",
    productionDate: "",
    productionBatchNo: "",
    status: "待工艺确认",
    processConfirmStatus: "待确认",
    customsConfirmStatus: "待确认",
    lossReason: "",
    remark: "",
  };
}

export function productionRecordToForm(record) {
  return {
    productionNo: record?.productionNo || "",
    manualId: record?.manualId || "",
    routeTemplateId: record?.routeTemplateId || "",
    consumptionId: record?.consumptionId || "",
    productionStage: record?.productionStage || "",
    productionDate: dateInput(record?.productionDate),
    productionBatchNo: record?.productionBatchNo || "",
    status: record?.status || "待工艺确认",
    processConfirmStatus: record?.processConfirmStatus || "待确认",
    customsConfirmStatus: record?.customsConfirmStatus || "待确认",
    lossReason: record?.lossReason || "",
    remark: record?.remark || "",
  };
}

export function validateProductionRecordForm(form) {
  const errors = [];
  if (!cleanText(form.productionNo)) errors.push("请填写生产记录号");
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (!cleanText(form.productionStage)) errors.push("请选择生产阶段");
  if (!cleanText(form.status)) errors.push("请选择生产状态");
  if (!cleanText(form.processConfirmStatus)) errors.push("请选择工艺确认状态");
  if (!cleanText(form.customsConfirmStatus)) errors.push("请选择关务确认状态");
  return errors;
}

export function mapProductionRecordFormToPayload(form, locked = false) {
  if (locked) {
    return {
      processConfirmStatus: cleanText(form.processConfirmStatus),
      customsConfirmStatus: cleanText(form.customsConfirmStatus),
      lossReason: nullableText(form.lossReason),
      remark: nullableText(form.remark),
    };
  }
  return {
    productionNo: cleanText(form.productionNo),
    manualId: cleanText(form.manualId),
    routeTemplateId: nullableText(form.routeTemplateId),
    consumptionId: nullableText(form.consumptionId),
    productionStage: cleanText(form.productionStage),
    productionDate: nullableDate(form.productionDate),
    productionBatchNo: nullableText(form.productionBatchNo),
    status: cleanText(form.status),
    processConfirmStatus: cleanText(form.processConfirmStatus),
    customsConfirmStatus: cleanText(form.customsConfirmStatus),
    lossReason: nullableText(form.lossReason),
    remark: nullableText(form.remark),
  };
}

export function generateNextProductionNo(records, now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `PROD-${year}${month}-`;
  const maxSequence = (records || []).reduce((max, record) => {
    const value = record?.productionNo || "";
    if (!value.startsWith(prefix)) return max;
    const sequence = Number(value.slice(prefix.length));
    return Number.isInteger(sequence) && sequence > max ? sequence : max;
  }, 0);
  return `${prefix}${String(maxSequence + 1).padStart(3, "0")}`;
}

export function createEmptyInputItemForm() {
  return {
    itemKind: "material",
    materialId: "",
    productItemId: "",
    inputQuantity: "",
    unit: "kg",
    sourceStockLocation: "运营工厂保税仓",
    remark: "",
  };
}

export function inputItemToForm(item) {
  return {
    itemKind: item?.itemKind || "material",
    materialId: item?.materialId || "",
    productItemId: item?.productItemId || "",
    inputQuantity: item?.inputQuantity ?? "",
    unit: item?.unit || "kg",
    sourceStockLocation: item?.sourceStockLocation || "",
    remark: item?.remark || "",
  };
}

export function validateInputItemForm(form, locked = false) {
  if (locked) return [];
  const errors = [];
  const itemKind = cleanText(form.itemKind);
  if (!itemKind) errors.push("请选择投入物料类型");
  if (itemKind === "material" && !cleanText(form.materialId)) errors.push("请选择料件");
  if (itemKind === "product_item" && !cleanText(form.productItemId)) errors.push("请选择成品/中间品");
  if (itemKind && !["material", "product_item"].includes(itemKind)) errors.push("投入物料类型必须是 material 或 product_item");
  const quantityError = positiveError(form.inputQuantity, "投入数量");
  if (quantityError) errors.push(quantityError);
  if (!cleanText(form.unit)) errors.push("请填写单位");
  if (!cleanText(form.sourceStockLocation)) errors.push("请填写来源库存地点");
  return errors;
}

export function mapInputItemFormToPayload(form, locked = false) {
  if (locked) return { remark: nullableText(form.remark) };
  const itemKind = cleanText(form.itemKind);
  return {
    itemKind,
    materialId: itemKind === "material" ? cleanText(form.materialId) : null,
    productItemId: itemKind === "product_item" ? cleanText(form.productItemId) : null,
    inputQuantity: numberValue(form.inputQuantity, 0),
    unit: cleanText(form.unit),
    sourceStockLocation: cleanText(form.sourceStockLocation),
    remark: nullableText(form.remark),
  };
}

export function createEmptyOutputItemForm() {
  return {
    productItemId: "",
    outputQuantity: "",
    unit: "kg",
    inboundLocation: "运营工厂成品仓",
    isFinalExportProduct: false,
    remark: "",
  };
}

export function outputItemToForm(item) {
  return {
    productItemId: item?.productItemId || "",
    outputQuantity: item?.outputQuantity ?? "",
    unit: item?.unit || "kg",
    inboundLocation: item?.inboundLocation || "",
    isFinalExportProduct: Boolean(item?.isFinalExportProduct),
    remark: item?.remark || "",
  };
}

export function validateOutputItemForm(form, locked = false) {
  if (locked) return [];
  const errors = [];
  if (!cleanText(form.productItemId)) errors.push("请选择产出物料");
  const quantityError = positiveError(form.outputQuantity, "产出数量");
  if (quantityError) errors.push(quantityError);
  if (!cleanText(form.unit)) errors.push("请填写单位");
  if (!cleanText(form.inboundLocation)) errors.push("请填写产出入库地点");
  return errors;
}

export function mapOutputItemFormToPayload(form, locked = false) {
  if (locked) return { remark: nullableText(form.remark) };
  return {
    productItemId: cleanText(form.productItemId),
    outputQuantity: numberValue(form.outputQuantity, 0),
    unit: cleanText(form.unit),
    inboundLocation: cleanText(form.inboundLocation),
    isFinalExportProduct: Boolean(form.isFinalExportProduct),
    remark: nullableText(form.remark),
  };
}

export function hasInventoryMovement(item) {
  return Boolean(item?.inventoryMovementId);
}

export function getInventoryLockLabel(item) {
  return hasInventoryMovement(item) ? "已生成流水，关键字段已锁定" : "未生成流水";
}

export function canEditInputItemKeyFields(item) {
  return !hasInventoryMovement(item);
}

export function canEditOutputItemKeyFields(item) {
  return !hasInventoryMovement(item);
}

export function canDeleteInputItem(item) {
  return !hasInventoryMovement(item);
}

export function canDeleteOutputItem(item) {
  return !hasInventoryMovement(item);
}

export function createConfirmProcessForm(record) {
  return {
    processConfirmStatus: "已确认",
    processConfirmedAt: dateInput(record?.processConfirmedAt) || new Date().toISOString().slice(0, 10),
    lossReason: record?.lossReason || "",
    remark: record?.remark || "",
  };
}

export function validateConfirmProcessForm() {
  return [];
}

export function mapConfirmProcessFormToPayload(form) {
  return {
    processConfirmStatus: cleanText(form.processConfirmStatus) || "已确认",
    processConfirmedAt: nullableDate(form.processConfirmedAt),
    lossReason: nullableText(form.lossReason),
    remark: nullableText(form.remark),
  };
}

export function createConfirmCustomsForm(record) {
  const today = new Date().toISOString().slice(0, 10);
  return {
    customsConfirmStatus: "已确认",
    customsConfirmedAt: dateInput(record?.customsConfirmedAt) || today,
    inputMovementAt: dateInput(record?.productionDate) || today,
    outputMovementAt: dateInput(record?.productionDate) || today,
    sourceStockLocation: "运营工厂保税仓",
    inboundLocation: "运营工厂成品仓",
    remark: "",
  };
}

export function validateConfirmCustomsForm(form = {}, context = {}) {
  const errors = [];
  if (context.inputItemCount === 0) errors.push("关务确认前请至少维护一条生产投入明细");
  if (context.outputItemCount === 0) errors.push("关务确认前请至少维护一条生产产出明细");
  if (!cleanText(form.inputMovementAt)) errors.push("请选择生产领用出库日期");
  if (!cleanText(form.outputMovementAt)) errors.push("请选择生产产出入库日期");
  if (!cleanText(form.sourceStockLocation)) errors.push("请填写来源库存地点");
  if (!cleanText(form.inboundLocation)) errors.push("请填写产出入库地点");
  return errors;
}

export function mapConfirmCustomsFormToPayload(form) {
  return {
    customsConfirmStatus: cleanText(form.customsConfirmStatus) || "已确认",
    customsConfirmedAt: nullableDate(form.customsConfirmedAt),
    inputMovementAt: nullableDate(form.inputMovementAt),
    outputMovementAt: nullableDate(form.outputMovementAt),
    sourceStockLocation: nullableText(form.sourceStockLocation),
    inboundLocation: nullableText(form.inboundLocation),
    remark: nullableText(form.remark),
  };
}

export function createConfirmLossForm(record) {
  return {
    lossReason: record?.lossReason || "",
    processConfirmStatus: record?.processConfirmStatus || "",
    customsConfirmStatus: record?.customsConfirmStatus || "",
    remark: record?.remark || "",
  };
}

export function validateConfirmLossForm(form) {
  return cleanText(form.lossReason) ? [] : ["请填写损耗或差异原因"];
}

export function mapConfirmLossFormToPayload(form) {
  return {
    lossReason: cleanText(form.lossReason),
    processConfirmStatus: nullableText(form.processConfirmStatus),
    customsConfirmStatus: nullableText(form.customsConfirmStatus),
    remark: nullableText(form.remark),
  };
}

export function createAbnormalCloseForm() {
  return {
    reason: "",
    remark: "",
  };
}

export function validateAbnormalCloseForm(form) {
  return cleanText(form.reason) ? [] : ["请填写异常关闭原因"];
}

export function mapAbnormalCloseFormToPayload(form) {
  return {
    reason: cleanText(form.reason),
    remark: nullableText(form.remark),
  };
}

export function collectProductionInventoryMovements(record) {
  const rows = [];
  for (const item of record?.inputItems || []) {
    if (!item.inventoryMovement) continue;
    rows.push({
      ...item.inventoryMovement,
      itemName: item.itemKind === "material" ? getMaterialLabel(item.material) : getProductItemLabel(item.productItem),
      sourceItemType: "生产投入",
    });
  }
  for (const item of record?.outputItems || []) {
    if (!item.inventoryMovement) continue;
    rows.push({
      ...item.inventoryMovement,
      itemName: getProductItemLabel(item.productItem),
      sourceItemType: "生产产出",
    });
  }
  return rows;
}

export function getStatusClass(status) {
  if (status === "异常" || status === "作废") return "status-badge danger";
  if (status === "待生产" || status === "生产中" || status === "待工艺确认" || status === "待关务确认" || status === "需补充") {
    return "status-badge warning";
  }
  return "status-badge";
}
