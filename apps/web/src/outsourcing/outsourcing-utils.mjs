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

function addDaysInput(value, days) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function nullableDate(value) {
  const text = cleanText(value);
  return text || null;
}

function nonNegativeError(value, label, required = false) {
  if (value === undefined || value === null || value === "") {
    return required ? `请填写${label}` : "";
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return `${label}不能为负数`;
  return "";
}

function positiveError(value, label) {
  if (value === undefined || value === null || value === "") return `请填写${label}`;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return `${label}必须大于 0`;
  return "";
}

export const outsourcingBoundaryText =
  "当前外发加工页面只记录运营工厂外发委外工厂和委外工厂返还，不处理加工费结算、委外工厂独立登录、外发审批流或自动海关申报。";

export const outsourcingActionHelpText = {
  confirmIssue:
    "确认后，系统会为尚未生成流水的外发料件明细生成“外发出库”库存流水，方向为减少，并重算手册余额；已生成流水的明细不会重复生成。",
  confirmReturn:
    "确认后，系统会为尚未生成流水且返还数量大于 0 的返还明细生成“外发返还入库”库存流水，方向为增加，并重算手册余额；已生成流水的明细不会重复生成。",
  confirmLoss: "确认损耗/差异只记录说明和确认状态，不自动生成库存流水，也不自动生成风险事项。",
  abnormalClose: "异常关闭不会删除已生成库存流水。已发生的外发出库和返还入库记录仍保留追溯。",
};

export const outsourcingInventoryHelpText =
  "库存流水由确认外发出库或确认返还入库自动生成，用于追溯外发数量变化；不建议在库存流水页面手工修改这些正式流水。";

export const outsourcingInventoryEmptyText =
  "暂无外发相关库存流水。确认外发出库或确认返还入库后，这里会显示对应流水。";

export const outsourcingLockHelpText =
  "已生成库存流水的明细会锁定关键字段，避免库存追溯和手册余额被事后改乱。";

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

export function getMaterialLabel(material) {
  if (!material) return "-";
  return [material.code, material.name].filter(Boolean).join(" / ") || material.id || "-";
}

export function getProductItemLabel(productItem) {
  if (!productItem) return "-";
  return [productItem.code, productItem.name].filter(Boolean).join(" / ") || productItem.id || "-";
}

export function createEmptyOutsourcingOrderForm() {
  const issueDate = new Date().toISOString().slice(0, 10);
  return {
    outsourcingNo: "",
    manualId: "",
    routeTemplateId: "",
    outsourcingCompanyName: "委外工厂",
    outsourcingFilingStatus: "已备案",
    issueDate,
    expectedReturnDate: addDaysInput(issueDate, 7),
    status: "待外发",
    processConfirmStatus: "待确认",
    customsConfirmStatus: "待确认",
    lossReason: "",
    remark: "",
  };
}

export function outsourcingOrderToForm(order) {
  return {
    outsourcingNo: order?.outsourcingNo || "",
    manualId: order?.manualId || "",
    routeTemplateId: order?.routeTemplateId || "",
    outsourcingCompanyName: order?.outsourcingCompanyName || "委外工厂",
    outsourcingFilingStatus: order?.outsourcingFilingStatus || "已备案",
    issueDate: dateInput(order?.issueDate),
    expectedReturnDate: dateInput(order?.expectedReturnDate),
    status: order?.status || "待外发",
    processConfirmStatus: order?.processConfirmStatus || "待确认",
    customsConfirmStatus: order?.customsConfirmStatus || "待确认",
    lossReason: order?.lossReason || "",
    remark: order?.remark || "",
  };
}

export function validateOutsourcingOrderForm(form) {
  const errors = [];
  if (!cleanText(form.outsourcingNo)) errors.push("请填写外发单号");
  if (!cleanText(form.manualId)) errors.push("请选择所属手册");
  if (!cleanText(form.outsourcingCompanyName)) errors.push("请填写外发单位");
  if (!cleanText(form.outsourcingFilingStatus)) errors.push("请选择外发备案状态");
  if (!cleanText(form.status)) errors.push("请选择外发加工单状态");
  if (!cleanText(form.processConfirmStatus)) errors.push("请选择工艺确认状态");
  if (!cleanText(form.customsConfirmStatus)) errors.push("请选择关务确认状态");
  return errors;
}

export function mapOutsourcingOrderFormToPayload(form) {
  return {
    outsourcingNo: cleanText(form.outsourcingNo),
    manualId: cleanText(form.manualId),
    routeTemplateId: nullableText(form.routeTemplateId),
    outsourcingCompanyName: cleanText(form.outsourcingCompanyName),
    outsourcingFilingStatus: cleanText(form.outsourcingFilingStatus),
    issueDate: nullableDate(form.issueDate),
    expectedReturnDate: nullableDate(form.expectedReturnDate),
    status: cleanText(form.status),
    processConfirmStatus: cleanText(form.processConfirmStatus),
    customsConfirmStatus: cleanText(form.customsConfirmStatus),
    lossReason: nullableText(form.lossReason),
    remark: nullableText(form.remark),
  };
}

export function generateNextOutsourcingNo(orders, now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `OUT-${year}${month}-`;
  const maxSequence = (orders || []).reduce((max, order) => {
    const value = order?.outsourcingNo || "";
    if (!value.startsWith(prefix)) return max;
    const sequence = Number(value.slice(prefix.length));
    return Number.isInteger(sequence) && sequence > max ? sequence : max;
  }, 0);
  return `${prefix}${String(maxSequence + 1).padStart(3, "0")}`;
}

export function createEmptyIssueItemForm() {
  return {
    materialId: "",
    issueQuantity: "",
    unit: "kg",
    stockLocation: "运营工厂保税仓",
    remark: "",
  };
}

export function issueItemToForm(item) {
  return {
    materialId: item?.materialId || "",
    issueQuantity: item?.issueQuantity ?? "",
    unit: item?.unit || "kg",
    stockLocation: item?.stockLocation || "",
    remark: item?.remark || "",
  };
}

export function validateIssueItemForm(form, locked = false) {
  const errors = [];
  if (!cleanText(form.materialId)) errors.push("请选择外发料件");
  if (!locked) {
    const quantityError = positiveError(form.issueQuantity, "外发数量");
    if (quantityError) errors.push(quantityError);
    if (!cleanText(form.unit)) errors.push("请填写单位");
  }
  return errors;
}

export function mapIssueItemFormToPayload(form, locked = false) {
  if (locked) return { remark: nullableText(form.remark) };
  return {
    materialId: cleanText(form.materialId),
    issueQuantity: numberValue(form.issueQuantity, 0),
    unit: cleanText(form.unit),
    stockLocation: nullableText(form.stockLocation),
    remark: nullableText(form.remark),
  };
}

export function createEmptyReturnItemForm() {
  return {
    productItemId: "",
    returnQuantity: "0",
    confirmedLossQuantity: "0",
    pendingDifferenceQuantity: "0",
    unit: "kg",
    returnDate: "",
    inboundLocation: "运营工厂中间品仓",
    remark: "",
  };
}

export function returnItemToForm(item) {
  return {
    productItemId: item?.productItemId || "",
    returnQuantity: item?.returnQuantity ?? "0",
    confirmedLossQuantity: item?.confirmedLossQuantity ?? "0",
    pendingDifferenceQuantity: item?.pendingDifferenceQuantity ?? "0",
    unit: item?.unit || "kg",
    returnDate: dateInput(item?.returnDate),
    inboundLocation: item?.inboundLocation || "",
    remark: item?.remark || "",
  };
}

export function validateReturnItemForm(form, locked = false) {
  const errors = [];
  if (!cleanText(form.productItemId)) errors.push("请选择返还物料");
  if (!locked) {
    for (const [field, label] of [["returnQuantity", "返还数量"], ["confirmedLossQuantity", "已确认损耗数量"], ["pendingDifferenceQuantity", "待核对差异数量"]]) {
      const error = nonNegativeError(form[field], label, field === "returnQuantity");
      if (error) errors.push(error);
    }
    if (!cleanText(form.unit)) errors.push("请填写单位");
  } else {
    for (const [field, label] of [["confirmedLossQuantity", "已确认损耗数量"], ["pendingDifferenceQuantity", "待核对差异数量"]]) {
      const error = nonNegativeError(form[field], label, false);
      if (error) errors.push(error);
    }
  }
  return errors;
}

export function mapReturnItemFormToPayload(form, locked = false) {
  const shared = {
    confirmedLossQuantity: numberValue(form.confirmedLossQuantity, 0),
    pendingDifferenceQuantity: numberValue(form.pendingDifferenceQuantity, 0),
    remark: nullableText(form.remark),
  };
  if (locked) return shared;
  return {
    productItemId: cleanText(form.productItemId),
    returnQuantity: numberValue(form.returnQuantity, 0),
    unit: cleanText(form.unit),
    returnDate: nullableDate(form.returnDate),
    inboundLocation: nullableText(form.inboundLocation),
    ...shared,
  };
}

export function hasInventoryMovement(item) {
  return Boolean(item?.inventoryMovementId);
}

export function getInventoryLockLabel(item) {
  return hasInventoryMovement(item) ? "已生成流水，关键字段已锁定" : "未生成流水";
}

export function canEditIssueItemKeyFields(item) {
  return !hasInventoryMovement(item);
}

export function canDeleteIssueItem(item) {
  return !hasInventoryMovement(item);
}

export function canEditReturnItemKeyFields(item) {
  return !hasInventoryMovement(item);
}

export function canDeleteReturnItem(item) {
  return !hasInventoryMovement(item);
}

export function createConfirmIssueForm(order) {
  return {
    issueDate: dateInput(order?.issueDate) || new Date().toISOString().slice(0, 10),
    stockLocation: "运营工厂保税仓",
    confirmedById: "",
    remark: "",
  };
}

export function validateConfirmIssueForm(form, context = {}) {
  const errors = [];
  if (context.issueItemCount === 0) errors.push("确认外发出库前请先维护外发料件明细");
  if (!cleanText(form.issueDate)) errors.push("请选择外发日期");
  if (!cleanText(form.stockLocation)) errors.push("请填写出库库存地点");
  return errors;
}

export function mapConfirmIssueFormToPayload(form) {
  return {
    issueDate: cleanText(form.issueDate),
    stockLocation: cleanText(form.stockLocation),
    confirmedById: nullableText(form.confirmedById),
    remark: nullableText(form.remark),
  };
}

export function createConfirmReturnForm() {
  return {
    returnDate: new Date().toISOString().slice(0, 10),
    inboundLocation: "运营工厂中间品仓",
    confirmedById: "",
    remark: "",
  };
}

export function validateConfirmReturnForm(form, context = {}) {
  const errors = [];
  if (context.returnItemCount === 0) errors.push("确认返还入库前请先维护返还明细");
  if (!cleanText(form.returnDate)) errors.push("请选择返还日期");
  if (!cleanText(form.inboundLocation)) errors.push("请填写入库地点");
  return errors;
}

export function mapConfirmReturnFormToPayload(form) {
  return {
    returnDate: cleanText(form.returnDate),
    inboundLocation: cleanText(form.inboundLocation),
    confirmedById: nullableText(form.confirmedById),
    remark: nullableText(form.remark),
  };
}

export function createConfirmLossForm(order) {
  return {
    lossReason: order?.lossReason || "",
    processConfirmStatus: order?.processConfirmStatus || "待确认",
    customsConfirmStatus: order?.customsConfirmStatus || "待确认",
    processConfirmedById: order?.processConfirmedById || "",
    customsConfirmedById: order?.customsConfirmedById || "",
    processConfirmedAt: dateInput(order?.processConfirmedAt),
    customsConfirmedAt: dateInput(order?.customsConfirmedAt),
    remark: order?.remark || "",
    returnItemAdjustments: (order?.returnItems || []).map((item) => ({
      returnItemId: item.id,
      confirmedLossQuantity: item.confirmedLossQuantity ?? "0",
      pendingDifferenceQuantity: item.pendingDifferenceQuantity ?? "0",
      remark: item.remark || "",
    })),
  };
}

export function validateConfirmLossForm(form) {
  const errors = [];
  if (!cleanText(form.lossReason)) errors.push("请填写损耗或差异原因");
  for (const adjustment of form.returnItemAdjustments || []) {
    for (const [field, label] of [["confirmedLossQuantity", "已确认损耗数量"], ["pendingDifferenceQuantity", "待核对差异数量"]]) {
      const error = nonNegativeError(adjustment[field], label, false);
      if (error) errors.push(error);
    }
  }
  return errors;
}

export function mapConfirmLossFormToPayload(form) {
  return {
    lossReason: cleanText(form.lossReason),
    processConfirmStatus: nullableText(form.processConfirmStatus),
    customsConfirmStatus: nullableText(form.customsConfirmStatus),
    processConfirmedById: nullableText(form.processConfirmedById),
    customsConfirmedById: nullableText(form.customsConfirmedById),
    processConfirmedAt: nullableDate(form.processConfirmedAt),
    customsConfirmedAt: nullableDate(form.customsConfirmedAt),
    remark: nullableText(form.remark),
    returnItemAdjustments: (form.returnItemAdjustments || []).map((item) => ({
      returnItemId: cleanText(item.returnItemId),
      confirmedLossQuantity: numberValue(item.confirmedLossQuantity, 0),
      pendingDifferenceQuantity: numberValue(item.pendingDifferenceQuantity, 0),
      remark: nullableText(item.remark),
    })),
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

export function collectOutsourcingInventoryMovements(order) {
  const rows = [];
  for (const item of order?.issueItems || []) {
    if (!item.inventoryMovement) continue;
    rows.push({
      ...item.inventoryMovement,
      itemName: getMaterialLabel(item.material),
      sourceItemType: "外发料件",
    });
  }
  for (const item of order?.returnItems || []) {
    if (!item.inventoryMovement) continue;
    rows.push({
      ...item.inventoryMovement,
      itemName: getProductItemLabel(item.productItem),
      sourceItemType: "返还物料",
    });
  }
  return rows;
}

export function getStatusClass(status) {
  if (status === "异常关闭" || status === "作废") return "status-badge danger";
  if (status === "待外发" || status === "部分返还" || status === "需补充" || status === "需补正") {
    return "status-badge warning";
  }
  return "status-badge";
}
