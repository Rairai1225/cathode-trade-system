import { translateUI } from "../i18n/locale.mjs";
export const INVENTORY_REVERSAL_STATUS_OPTIONS = ["待确认", "已确认", "已驳回", "确认失败", "已取消"];

export const INVENTORY_REVERSAL_RESULT_OPTIONS = [
  { value: "pending", label: "待处理" },
  { value: "confirmed", label: "已确认" },
  { value: "rejected", label: "已驳回" },
  { value: "failed", label: "确认失败" },
  { value: "cancelled", label: "已取消" },
];

export const INVENTORY_REVERSAL_TYPE_OPTIONS = ["全额冲正", "部分冲正"];

export const INVENTORY_REVERSAL_REVIEW_DEPARTMENTS = ["仓库", "关务", "业务", "生产", "财务", "系统"];

export const INVENTORY_REVERSAL_BUSINESS_MODULE_OPTIONS = [
  { value: "import", label: "进口批次" },
  { value: "outsourcing", label: "外发加工" },
  { value: "production", label: "生产记录" },
  { value: "export", label: "出口批次" },
  { value: "inventory", label: "库存流水" },
  { value: "manual", label: "手册余额" },
  { value: "other", label: "其它" },
];

export const INVENTORY_REVERSAL_BOUNDARY_TIPS = [
  "本页不删除原库存流水",
  "确认冲正后会生成反向库存流水",
  "确认冲正后会重算手册余额",
  "本页不自动修改二维码状态",
  "本页不自动创建风险事项",
  "本页不自动判断海关合规",
  "重大异常应人工登记风险事项",
];

export const INVENTORY_REVERSAL_CONFIRM_BOUNDARY_TEXT =
  "确认后将生成反向库存流水并重算手册余额。原库存流水不会删除。当前不会自动修改二维码状态，也不会自动创建风险事项。";

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function csvEscape(value) {
  const text = value === undefined || value === null || value === "" ? "" : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

function display(value) {
  return value === undefined || value === null || value === "" ? "" : String(value);
}

function positiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0;
}

export function getReversalResultLabel(result) {
  return INVENTORY_REVERSAL_RESULT_OPTIONS.find((item) => item.value === result)?.label || result || "-";
}

export function getBusinessModuleLabel(module) {
  return INVENTORY_REVERSAL_BUSINESS_MODULE_OPTIONS.find((item) => item.value === module)?.label || module || "-";
}

export function getReversalStatusBadgeClass(status) {
  if (status === "已确认") return "status-badge success";
  if (status === "待确认") return "status-badge warning";
  if (status === "已驳回" || status === "确认失败") return "status-badge danger";
  return "status-badge";
}

export function getAllowedReversalActions(record = {}) {
  if (record.status === "待确认" && record.result === "pending") return ["confirm", "reject", "fail", "cancel"];
  return [];
}

export function canRunReversalAction(record = {}, action) {
  return getAllowedReversalActions(record).includes(action);
}

export function buildInventoryReversalFilterPayload(filters = {}) {
  return {
    keyword: cleanText(filters.keyword),
    originalInventoryMovementId: cleanText(filters.originalInventoryMovementId),
    reversalInventoryMovementId: cleanText(filters.reversalInventoryMovementId),
    qrCode: cleanText(filters.qrCode).toUpperCase(),
    businessModule: cleanText(filters.businessModule),
    status: cleanText(filters.status),
    result: cleanText(filters.result),
    reviewDepartment: cleanText(filters.reviewDepartment),
    createdAtFrom: cleanText(filters.createdAtFrom),
    createdAtTo: cleanText(filters.createdAtTo),
  };
}

export function validateCreateReversalForm(form = {}) {
  const errors = {};
  if (!cleanText(form.originalInventoryMovementId)) {
    errors.originalInventoryMovementId = "请选择原库存流水或填写真实 ID";
  }
  if (!cleanText(form.reversalReason)) errors.reversalReason = "请填写冲正原因";
  if (cleanText(form.reversalType) === "部分冲正" && !positiveNumber(form.reversalQuantity)) {
    errors.reversalQuantity = "请填写大于 0 的冲正数量";
  }
  return errors;
}

export function validateReversalActionForm(action, form = {}) {
  const errors = {};
  if (action === "reject" && !cleanText(form.rejectReason)) errors.rejectReason = "请填写驳回原因";
  if (action === "fail" && !cleanText(form.failureReason)) errors.failureReason = "请填写失败原因";
  if (action === "cancel" && !cleanText(form.cancelReason || form.remark)) errors.cancelReason = "请填写取消说明";
  return errors;
}

export function buildCreateReversalPayload(form = {}) {
  const payload = {
    originalInventoryMovementId: cleanText(form.originalInventoryMovementId),
    reversalReason: cleanText(form.reversalReason),
    reversalType: cleanText(form.reversalType) || "全额冲正",
    reviewDepartment: cleanText(form.reviewDepartment) || "关务",
    remark: cleanText(form.remark),
  };
  if (payload.reversalType === "部分冲正") {
    payload.reversalQuantity = cleanText(form.reversalQuantity);
  }
  return payload;
}

export function buildReversalActionPayload(action, form = {}) {
  const payload = {
    reviewDepartment: cleanText(form.reviewDepartment),
  };
  if (action === "confirm") {
    return { ...payload, remark: cleanText(form.remark) };
  }
  if (action === "reject") {
    return { ...payload, rejectReason: cleanText(form.rejectReason), remark: cleanText(form.remark) };
  }
  if (action === "fail") {
    return { ...payload, failureReason: cleanText(form.failureReason), remark: cleanText(form.remark) };
  }
  if (action === "cancel") {
    const cancelReason = cleanText(form.cancelReason || form.remark);
    return { ...payload, cancelReason, remark: cancelReason };
  }
  return payload;
}

function displayScanEvent(item) {
  return item.scanEvent?.eventCode || item.scanEventId || "";
}

function displayScanConfirmation(item) {
  return item.scanEventConfirmation?.confirmationCode || item.scanEventConfirmationId || "";
}

function displayRequestedBy(item) {
  return item.requestedBy?.name || item.requestedByNameSnapshot || "";
}

function displayConfirmedBy(item) {
  return item.confirmedBy?.name || item.confirmedByNameSnapshot || "";
}

export function buildInventoryReversalCsv(items = []) {
  const columns = [
    "冲正编号",
    "原库存流水",
    "反向库存流水",
    "关联扫码流水",
    "关联扫码确认",
    "二维码",
    "业务模块",
    "业务记录",
    "冲正类型",
    "冲正数量",
    "数量单位",
    "冲正原因",
    "复核部门",
    "申请人",
    "申请时间",
    "确认人",
    "确认时间",
    "状态",
    "结果",
    "失败原因",
    "驳回原因",
    "备注",
    "创建时间",
  ];
  const rows = items.map((item) => [
    item.reversalCode,
    item.originalInventoryMovementNo,
    item.reversalInventoryMovementNo,
    displayScanEvent(item),
    displayScanConfirmation(item),
    item.qrCode,
    translateUI(getBusinessModuleLabel(item.businessModule)),
    item.businessRecordNoSnapshot || item.businessRecordId,
    translateUI(item.reversalType),
    item.reversalQuantity,
    item.quantityUnit,
    item.reversalReason,
    translateUI(item.reviewDepartment),
    displayRequestedBy(item),
    item.requestedAt,
    displayConfirmedBy(item),
    item.confirmedAt,
    translateUI(item.status),
    translateUI(getReversalResultLabel(item.result)),
    item.failureReason,
    item.rejectReason,
    item.remark,
    item.createdAt,
  ]);

  return `\uFEFF${[columns.map(label => translateUI(label)), ...rows].map((row) => row.map((value) => csvEscape(display(value))).join(",")).join("\n")}`;
}

export function buildInventoryReversalCsvFilename() {
  return "inventory-reversal-records.csv";
}
