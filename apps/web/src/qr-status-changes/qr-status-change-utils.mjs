import { translateUI } from "../i18n/locale.mjs";
export const QR_STATUS_CHANGE_STATUS_OPTIONS = ["待确认", "已确认", "已驳回", "确认失败", "已取消"];

export const QR_STATUS_CHANGE_RESULT_OPTIONS = [
  { value: "pending", label: "待处理" },
  { value: "confirmed", label: "已确认" },
  { value: "rejected", label: "已驳回" },
  { value: "failed", label: "确认失败" },
  { value: "cancelled", label: "已取消" },
];

export const QR_STATUS_CHANGE_TYPE_OPTIONS = ["状态纠正", "冻结", "解冻", "异常标记", "作废", "恢复", "其他"];

export const QR_STATUS_CHANGE_REVIEW_DEPARTMENTS = ["仓库", "关务", "业务", "生产", "财务", "系统"];

export const QR_STATUS_CHANGE_OBJECT_TYPE_OPTIONS = ["YL", "QQT", "CP", "BHG", "FCP", "WFD", "FHD", "RKD", "CKD", "TP"];

export const QR_STATUS_CHANGE_BUSINESS_MODULE_OPTIONS = [
  { value: "import", label: "进口批次" },
  { value: "outsourcing", label: "外发加工" },
  { value: "production", label: "生产记录" },
  { value: "export", label: "出口批次" },
  { value: "inventory", label: "库存流水" },
  { value: "manual", label: "手册余额" },
  { value: "other", label: "其它" },
];

export const QR_STATUS_CHANGE_BOUNDARY_TIPS = [
  "本页会在确认后修改二维码状态",
  "创建申请不会立即修改二维码状态",
  "本页不会生成库存流水",
  "本页不会重算手册余额",
  "本页不会自动创建风险事项",
  "本页不会自动判断海关合规",
  "本页不删除扫码记录、确认记录或库存流水",
  "如果错误已经影响库存，应先走库存冲正",
];

export const QR_STATUS_CHANGE_CONFIRM_BOUNDARY_TEXT =
  "确认后修改二维码状态，但不会生成库存流水，不会重算手册余额，也不会自动创建风险事项。如库存已经受影响，请先确认是否已完成库存冲正。";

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

function compactPayload(payload) {
  return Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== ""));
}

export function getQrStatusChangeResultLabel(result) {
  return QR_STATUS_CHANGE_RESULT_OPTIONS.find((item) => item.value === result)?.label || result || "-";
}

export function getBusinessModuleLabel(module) {
  return QR_STATUS_CHANGE_BUSINESS_MODULE_OPTIONS.find((item) => item.value === module)?.label || module || "-";
}

export function getQrStatusChangeStatusBadgeClass(status) {
  if (status === "已确认") return "status-badge success";
  if (status === "待确认") return "status-badge warning";
  if (status === "已驳回" || status === "确认失败") return "status-badge danger";
  return "status-badge";
}

export function getAllowedQrStatusChangeActions(record = {}) {
  if (record.status === "待确认" && record.result === "pending") return ["confirm", "reject", "fail", "cancel"];
  return [];
}

export function canRunQrStatusChangeAction(record = {}, action) {
  return getAllowedQrStatusChangeActions(record).includes(action);
}

export function buildQrStatusChangeFilterPayload(filters = {}) {
  return {
    keyword: cleanText(filters.keyword),
    qrCode: cleanText(filters.qrCode).toUpperCase(),
    objectTypeCode: cleanText(filters.objectTypeCode).toUpperCase(),
    fromStatus: cleanText(filters.fromStatus),
    toStatus: cleanText(filters.toStatus),
    changeType: cleanText(filters.changeType),
    status: cleanText(filters.status),
    result: cleanText(filters.result),
    reviewDepartment: cleanText(filters.reviewDepartment),
    createdAtFrom: cleanText(filters.createdAtFrom),
    createdAtTo: cleanText(filters.createdAtTo),
  };
}

export function validateCreateQrStatusChangeForm(form = {}) {
  const errors = {};
  if (!cleanText(form.qrCodeId) && !cleanText(form.qrCode)) errors.qrCode = "请填写二维码 ID 或二维码编号";
  if (!cleanText(form.fromStatus)) errors.fromStatus = "请填写纠正前状态";
  if (!cleanText(form.toStatus)) errors.toStatus = "请填写纠正后状态";
  if (!cleanText(form.changeType)) errors.changeType = "请选择变更类型";
  if (!cleanText(form.changeReason)) errors.changeReason = "请填写变更原因";
  if (cleanText(form.fromStatus) && cleanText(form.fromStatus) === cleanText(form.toStatus)) {
    errors.toStatus = "纠正前状态和纠正后状态不能相同";
  }
  return errors;
}

export function validateQrStatusChangeActionForm(action, form = {}) {
  const errors = {};
  if (action === "reject" && !cleanText(form.rejectReason)) errors.rejectReason = "请填写驳回原因";
  if (action === "fail" && !cleanText(form.failureReason)) errors.failureReason = "请填写失败原因";
  if (action === "cancel" && !cleanText(form.cancelReason || form.remark)) errors.cancelReason = "请填写取消说明";
  return errors;
}

export function buildCreateQrStatusChangePayload(form = {}) {
  return compactPayload({
    qrCodeId: cleanText(form.qrCodeId),
    qrCode: cleanText(form.qrCode).toUpperCase(),
    fromStatus: cleanText(form.fromStatus),
    toStatus: cleanText(form.toStatus),
    changeType: cleanText(form.changeType),
    changeReason: cleanText(form.changeReason),
    relatedInventoryReversalRecordId: cleanText(form.relatedInventoryReversalRecordId),
    relatedInventoryMovementId: cleanText(form.relatedInventoryMovementId),
    scanEventId: cleanText(form.scanEventId),
    scanEventConfirmationId: cleanText(form.scanEventConfirmationId),
    businessModule: cleanText(form.businessModule),
    businessRecordId: cleanText(form.businessRecordId),
    businessRecordNoSnapshot: cleanText(form.businessRecordNoSnapshot),
    reviewDepartment: cleanText(form.reviewDepartment),
    remark: cleanText(form.remark),
  });
}

export function buildQrStatusChangeActionPayload(action, form = {}) {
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

function displayInventoryReversal(item) {
  return item.relatedInventoryReversalRecord?.reversalCode || item.relatedInventoryReversalRecordId || "";
}

function displayInventoryMovement(item) {
  return item.relatedInventoryMovement?.movementNo || item.relatedInventoryMovementId || "";
}

function displayScanEvent(item) {
  return item.scanEvent?.eventCode || item.scanEventId || "";
}

function displayScanConfirmation(item) {
  return item.scanEventConfirmation?.confirmationCode || item.scanEventConfirmationId || "";
}

function displayChangedBy(item) {
  return item.changedBy?.name || item.changedByNameSnapshot || "";
}

function displayConfirmedBy(item) {
  return item.confirmedBy?.name || item.confirmedByNameSnapshot || "";
}

export function buildQrStatusChangeCsv(items = []) {
  const columns = [
    "状态变更编号",
    "二维码",
    "对象类型",
    "前状态",
    "后状态",
    "变更类型",
    "变更原因",
    "关联库存冲正",
    "关联库存流水",
    "关联扫码流水",
    "关联扫码确认",
    "业务模块",
    "业务记录",
    "复核部门",
    "操作人",
    "操作时间",
    "确认人",
    "确认时间",
    "状态",
    "结果",
    "驳回原因",
    "失败原因",
    "备注",
    "创建时间",
  ];
  const rows = items.map((item) => [
    item.changeCode,
    item.qrCode,
    item.objectTypeCode,
    translateUI(item.fromStatus),
    translateUI(item.toStatus),
    translateUI(item.changeType),
    item.changeReason,
    displayInventoryReversal(item),
    displayInventoryMovement(item),
    displayScanEvent(item),
    displayScanConfirmation(item),
    translateUI(getBusinessModuleLabel(item.businessModule)),
    item.businessRecordNoSnapshot || item.businessRecordId,
    translateUI(item.reviewDepartment),
    displayChangedBy(item),
    item.changedAt,
    displayConfirmedBy(item),
    item.confirmedAt,
    translateUI(item.status),
    translateUI(getQrStatusChangeResultLabel(item.result)),
    item.rejectReason,
    item.failureReason,
    item.remark,
    item.createdAt,
  ]);

  return `\uFEFF${[columns.map(label => translateUI(label)), ...rows].map((row) => row.map((value) => csvEscape(display(value))).join(",")).join("\n")}`;
}

export function buildQrStatusChangeCsvFilename() {
  return "qr-status-change-records.csv";
}
