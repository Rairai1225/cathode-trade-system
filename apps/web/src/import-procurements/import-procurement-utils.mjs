export const IMPORT_PROCUREMENT_PAGE_CONFIG = {
  routeKey: "import-procurements",
  title: "进口采购与在途",
  endpoint: "/import-procurements",
  pagePermission: "page.import-procurements",
};

export const IMPORT_PROCUREMENT_STATUS_OPTIONS = ["草稿", "待采购", "已下单", "已发运", "已到港", "报关中", "已到厂", "已关联进口批次", "已取消"];
export const IMPORT_PROCUREMENT_TRANSPORT_STATUS_OPTIONS = ["未发运", "已发运", "运输中", "已到港", "已到厂", "异常"];
export const IMPORT_PROCUREMENT_CUSTOMS_STATUS_OPTIONS = ["未开始", "资料准备", "待报关", "报关中", "已报关", "待补正"];
export const IMPORT_PROCUREMENT_DOCUMENT_STATUS_OPTIONS = ["待补充", "准备中", "基本齐全", "已归档", "不涉及"];
export const IMPORT_PROCUREMENT_PRIORITY_OPTIONS = ["高", "中", "低"];
export const IMPORT_PROCUREMENT_ITEM_STATUS_OPTIONS = ["待采购", "已下单", "已发运", "部分到厂", "已到厂", "已关联进口批次", "已取消"];

export function getImportProcurementActionPermission(action) {
  return `action.importProcurements.${action}`;
}

export function createImportProcurementForm(initial = {}) {
  return {
    planNo: "",
    manualId: "",
    salesOrderId: "",
    supplierId: "",
    carrierId: "",
    buyerName: "",
    supplierContractNo: "",
    logisticsNo: "",
    transportMode: "",
    departurePort: "",
    destinationPort: "",
    expectedDepartureDate: "",
    actualDepartureDate: "",
    expectedArrivalPortDate: "",
    actualArrivalPortDate: "",
    expectedFactoryArrivalDate: "",
    actualFactoryArrivalDate: "",
    procurementStatus: "草稿",
    transportStatus: "未发运",
    customsStatus: "未开始",
    documentStatus: "待补充",
    ownerId: "",
    customsOwnerId: "",
    warehouseOwnerId: "",
    priority: "中",
    remark: "",
    status: "启用",
    ...initial,
  };
}

export function createImportProcurementItemForm(initial = {}) {
  return {
    materialId: "",
    salesOrderItemId: "",
    batchCodeId: "",
    plannedQuantity: "",
    shippedQuantity: "",
    arrivedQuantity: "",
    unit: "千克",
    supplierBatchNo: "",
    packageCount: "",
    packageSpec: "",
    itemStatus: "待采购",
    remark: "",
    status: "启用",
    ...initial,
  };
}

function trimText(value) {
  return String(value ?? "").trim();
}

function nullableText(value) {
  const text = trimText(value);
  return text || null;
}

function toPositiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function toNonNegativeNumber(value) {
  if (value === undefined || value === null || value === "") return 0;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function validateImportProcurementForm(form = {}) {
  const errors = [];
  if (!trimText(form.planNo)) errors.push("请填写采购/在途编号");
  if (!trimText(form.manualId)) errors.push("请选择关联手册");
  if (!trimText(form.supplierId)) errors.push("请选择供应商");
  return errors;
}

export function validateImportProcurementItemForm(form = {}) {
  const errors = [];
  if (!trimText(form.materialId)) errors.push("请选择采购料件");
  if (!toPositiveNumber(form.plannedQuantity)) errors.push("计划采购数量必须大于 0");
  if (!trimText(form.unit)) errors.push("请填写单位");
  for (const [field, label] of [
    ["shippedQuantity", "已发运数量"],
    ["arrivedQuantity", "已到厂数量"],
  ]) {
    if (trimText(form[field]) && toNonNegativeNumber(form[field]) === null) errors.push(`${label}必须大于或等于 0`);
  }
  return errors;
}

export function mapImportProcurementFormToPayload(form = {}) {
  return {
    planNo: trimText(form.planNo),
    manualId: trimText(form.manualId),
    salesOrderId: nullableText(form.salesOrderId),
    supplierId: trimText(form.supplierId),
    carrierId: nullableText(form.carrierId),
    buyerName: nullableText(form.buyerName),
    supplierContractNo: nullableText(form.supplierContractNo),
    logisticsNo: nullableText(form.logisticsNo),
    transportMode: nullableText(form.transportMode),
    departurePort: nullableText(form.departurePort),
    destinationPort: nullableText(form.destinationPort),
    expectedDepartureDate: nullableText(form.expectedDepartureDate),
    actualDepartureDate: nullableText(form.actualDepartureDate),
    expectedArrivalPortDate: nullableText(form.expectedArrivalPortDate),
    actualArrivalPortDate: nullableText(form.actualArrivalPortDate),
    expectedFactoryArrivalDate: nullableText(form.expectedFactoryArrivalDate),
    actualFactoryArrivalDate: nullableText(form.actualFactoryArrivalDate),
    procurementStatus: trimText(form.procurementStatus) || "草稿",
    transportStatus: trimText(form.transportStatus) || "未发运",
    customsStatus: trimText(form.customsStatus) || "未开始",
    documentStatus: trimText(form.documentStatus) || "待补充",
    ownerId: nullableText(form.ownerId),
    customsOwnerId: nullableText(form.customsOwnerId),
    warehouseOwnerId: nullableText(form.warehouseOwnerId),
    priority: trimText(form.priority) || "中",
    remark: nullableText(form.remark),
    status: trimText(form.status) || "启用",
  };
}

export function mapImportProcurementItemFormToPayload(form = {}) {
  return {
    materialId: trimText(form.materialId),
    salesOrderItemId: nullableText(form.salesOrderItemId),
    batchCodeId: nullableText(form.batchCodeId),
    plannedQuantity: toPositiveNumber(form.plannedQuantity) || 0,
    shippedQuantity: toNonNegativeNumber(form.shippedQuantity) ?? 0,
    arrivedQuantity: toNonNegativeNumber(form.arrivedQuantity) ?? 0,
    unit: trimText(form.unit) || "千克",
    supplierBatchNo: nullableText(form.supplierBatchNo),
    packageCount: trimText(form.packageCount) ? Number(form.packageCount) : null,
    packageSpec: nullableText(form.packageSpec),
    itemStatus: trimText(form.itemStatus) || "待采购",
    remark: nullableText(form.remark),
    status: trimText(form.status) || "启用",
  };
}

export function getImportProcurementRiskClass(level) {
  if (level === "高") return "status-badge danger";
  if (level === "中") return "status-badge warning";
  if (level === "无") return "status-badge success";
  return "status-badge";
}

export function getImportProcurementRiskLabel(summaryOrLevel) {
  if (typeof summaryOrLevel === "string") return summaryOrLevel || "待计算";
  return summaryOrLevel?.riskLevel || "待计算";
}

export function getImportProcurementEmptyText(hasFilters) {
  return hasFilters ? "没有符合筛选条件的进口采购与在途记录。" : "暂无进口采购与在途记录，请新增后跟踪采购、运输、资料和进口批次关联。";
}

export function getAllocationPayload(row, batch, quantity) {
  const amount = Number(quantity);
  if (!row?.id || !batch?.id) throw Error("请选择采购明细和进口批次。");
  if (!Number.isFinite(amount) || amount <= 0) throw Error("分配数量须大于零。");
  if (row.remainingToAllocate != null && amount > Number(row.remainingToAllocate)) throw Error("分配数量超过本行待分配量。");
  return { procurementItemId: row.id, importBatchId: batch.id, quantity: amount, unit: row.unit };
}
