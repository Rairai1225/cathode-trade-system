import { translateUI } from "../i18n/locale.mjs";
export const SCAN_CONFIRMATION_STATUS_OPTIONS = ["待确认", "已确认", "已驳回", "确认失败", "已取消"];

export const SCAN_CONFIRMATION_RESULT_OPTIONS = [
  { value: "pending", label: "待处理" },
  { value: "confirmed", label: "已确认" },
  { value: "rejected", label: "已驳回" },
  { value: "failed", label: "确认失败" },
  { value: "cancelled", label: "已取消" },
];

export const SCAN_CONFIRMATION_REVIEW_DEPARTMENTS = ["仓库", "关务", "业务", "生产", "系统"];

export const SCAN_CONFIRMATION_BUSINESS_MODULE_OPTIONS = [
  { value: "import", label: "进口批次" },
  { value: "outsourcing", label: "外发加工" },
  { value: "production", label: "生产记录" },
  { value: "export", label: "出口批次" },
  { value: "qr_state", label: "二维码状态" },
  { value: "none", label: "无业务模块" },
];

export const SCAN_CONFIRMATION_ACTION_OPTIONS = [
  { value: "query", label: "查询" },
  { value: "inbound", label: "入库" },
  { value: "outsource_issue", label: "外发出库" },
  { value: "outsource_return", label: "返还入库" },
  { value: "production_issue", label: "生产领用 / 投料" },
  { value: "production_output", label: "成品入库" },
  { value: "export_outbound", label: "出口出库" },
  { value: "freeze", label: "冻结" },
  { value: "unfreeze", label: "解冻" },
  { value: "void", label: "作废" },
];

export const SCAN_CONFIRMATION_BOUNDARY_TIPS = [
  "本页仅支持已确认 YL 原料扫码的入库联动",
  "本页仅支持已确认 YL 原料扫码的外发出库联动",
  "本页仅支持已确认 QQT 前驱体/中间品扫码的返还入库联动",
  "本页仅支持已确认 YL 已入库原料码或 QQT 已返还前驱体/中间品码的生产领用联动",
  "本页仅支持已确认 CP 已生成成品码的生产产出联动",
  "本页仅支持已确认 CP 已成品入库成品码的出口出库联动",
  "外发出库是库存减少动作，必须完成二次确认",
  "返还入库会增加库存并影响手册余额，必须完成二次确认",
  "生产领用是库存减少动作，必须完成二次确认",
  "生产产出是库存增加动作，会影响手册余额和后续出口，必须完成二次确认",
  "出口出库是库存减少动作，会影响手册余额、出口批次和后续报关核销，必须完成二次确认",
  "出口出库联动不自动确认报关、出口完成或单证状态",
  "本页不执行 PDA 扫码",
  "本页只是人工复核扫码确认记录",
  "原料入库联动成功后才会生成进口入库库存流水、重算手册余额并更新二维码状态",
  "外发出库联动成功后才会生成外发出库库存流水、重算手册余额并更新二维码状态",
  "返还入库联动成功后才会生成外发返还入库库存流水、重算手册余额并更新 QQT 二维码状态",
  "生产领用联动成功后才会生成生产领用出库库存流水、重算手册余额并更新二维码状态为已投料",
  "生产产出联动成功后才会生成生产产出入库库存流水、重算手册余额并更新 CP 二维码状态为已成品入库",
  "出口出库联动成功后才会生成出口出库库存流水、重算手册余额并更新 CP 二维码状态为已出口",
];

export const SCAN_CONFIRMATION_ACTION_BOUNDARY_TEXT =
  "本次操作只更新扫码确认记录，不会生成库存流水，不会改变二维码状态，不会修改进口、外发、生产或出口单据。";

export const SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT =
  "本操作会调用原料入库联动接口。成功后将生成进口入库库存流水、重算手册余额，并更新二维码状态为已入库。请确认已经完成仓库和关务复核。当前仅支持 YL 原料二维码，不支持托盘/吨袋 TP 容器码。";

export const SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT =
  "外发出库是库存减少动作。本操作会调用外发出库联动接口。成功后将生成外发出库库存流水、重算手册余额，并更新二维码状态为已外发。请确认货物确实已外发，且当前二维码对应的外发明细数量与二维码净重一致；同一物料存在多条外发明细时必须填写 issueItemId。当前仅支持 YL 原料二维码，不支持 TP 托盘/吨袋容器码。";

export const SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT =
  "本操作会调用返还入库联动接口。成功后将生成外发返还入库库存流水、重算手册余额，并更新 QQT 二维码状态为已返还。当前第一版仅支持 QQT 前驱体/中间品二维码，不使用外发 YL 原料码，不支持 TP 托盘/吨袋容器码，不支持 CP 成品码。请确认返还物料、返还明细和二维码数量一致；同一返还物料存在多条返还明细时必须填写 returnItemId。";

export const SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT =
  "生产领用是库存减少动作。本操作会调用生产领用联动接口。成功后将生成生产领用出库库存流水、重算手册余额，并把二维码状态更新为已投料。当前第一版仅支持 YL 已入库原料码、QQT 已返还前驱体/中间品码，不支持 TP 容器码、CP 成品码、不合格品或副产品码。请确认本次只是生产领用，不会自动生成生产产出、成品入库或出口记录；同一物料/产品存在多条投入明细时必须填写 inputItemId。";

export const SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT =
  "生产产出是库存增加动作。本操作会调用生产产出联动接口。成功后将生成生产产出入库库存流水、重算手册余额，并把 CP 二维码状态更新为已成品入库。当前第一版仅支持 CP 已生成二维码，不支持 YL 原料码、QQT 前驱体/中间品码、TP 容器码、不合格品或副产品码。请确认本次只是生产产出入库，不会自动生成生产领用或出口记录；同一产品存在多条产出明细时必须填写 outputItemId。";

export const SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT =
  "出口出库是库存减少动作。本操作会调用出口出库联动接口。成功后将生成出口出库库存流水、重算手册余额，并把 CP 二维码状态更新为已出口。当前第一版仅支持 CP 已成品入库二维码，不支持 YL 原料码、QQT 前驱体/中间品码、TP 容器码、不合格品或副产品码。请确认本次只是出口出库，不会自动确认报关、出口完成或单证状态，也不会生成正式报关资料；同一产品存在多条出口明细时必须填写 exportBatchItemId。";

const INBOUND_LINK_BLOCKED_QR_STATUSES = new Set(["已入库", "已外发", "已投料", "已出口", "已作废", "冻结"]);
const OUTSOURCE_ISSUE_LINK_BLOCKED_QR_STATUSES = new Set(["已外发", "已投料", "已出口", "已作废", "冻结"]);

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

export function getConfirmationResultLabel(result) {
  return SCAN_CONFIRMATION_RESULT_OPTIONS.find((item) => item.value === result)?.label || result || "-";
}

export function getBusinessModuleLabel(module) {
  return SCAN_CONFIRMATION_BUSINESS_MODULE_OPTIONS.find((item) => item.value === module)?.label || module || "-";
}

export function getConfirmationActionLabel(actionCode, fallbackName = "") {
  return SCAN_CONFIRMATION_ACTION_OPTIONS.find((item) => item.value === actionCode)?.label || fallbackName || actionCode || "-";
}

export function getConfirmationStatusBadgeClass(status) {
  if (status === "已确认") return "status-badge success";
  if (status === "待确认") return "status-badge warning";
  if (status === "已驳回" || status === "确认失败") return "status-badge danger";
  return "status-badge";
}

export function getAllowedConfirmationActions(record = {}) {
  if (record.confirmationStatus === "待确认") return ["confirm", "reject", "fail", "cancel"];
  if (record.confirmationStatus === "已确认") return ["fail"];
  return [];
}

export function canRunConfirmationAction(record, action) {
  return getAllowedConfirmationActions(record).includes(action);
}

export function getObjectTypeCodeFromQrCode(qrCode = "") {
  const match = /^SIM-([A-Z]+)-[0-9]{8}-[0-9]{6}$/.exec(cleanText(qrCode).toUpperCase());
  return match?.[1] || "";
}

function resolveObjectTypeCode(record = {}) {
  return cleanText(record.objectTypeCode || record.qrCodeLedger?.objectTypeCode || getObjectTypeCodeFromQrCode(record.qrCode)).toUpperCase();
}

function resolveQrStatus(record = {}) {
  return cleanText(record.currentQrStatus || record.qrCodeLedger?.status || record.beforeQrStatus);
}

export function getInboundLinkBlockReason(record = {}) {
  if (record.confirmationStatus !== "已确认" || record.confirmationResult !== "confirmed") {
    return "扫码确认记录必须先完成人工确认";
  }
  if (record.actionCode !== "inbound") {
    return "只有 inbound 入库扫码动作可以执行原料入库联动";
  }
  if (record.inventoryMovementId || record.inventoryMovementNo) {
    return "该确认记录已关联库存流水，不能重复入库联动";
  }
  if (INBOUND_LINK_BLOCKED_QR_STATUSES.has(resolveQrStatus(record))) {
    return "二维码状态不允许入库联动";
  }
  if (!record.qrCodeId && !cleanText(record.qrCode)) {
    return "缺少内部二维码，不能执行原料入库联动";
  }
  const objectTypeCode = resolveObjectTypeCode(record);
  if (objectTypeCode === "TP") {
    return "托盘/吨袋容器码暂不支持直接入库联动，请使用原料 YL 二维码。";
  }
  if (objectTypeCode !== "YL") {
    return "当前记录不是 YL 原料二维码，不能执行原料入库联动";
  }
  return "";
}

export function canRunInboundLink(record = {}) {
  return getInboundLinkBlockReason(record) === "";
}

export function getOutsourceIssueLinkBlockReason(record = {}) {
  if (record.confirmationStatus !== "已确认" || record.confirmationResult !== "confirmed") {
    return "扫码确认记录必须先完成人工确认";
  }
  if (record.actionCode !== "outsource_issue") {
    return "只有 outsource_issue 外发出库扫码动作可以执行外发出库联动";
  }
  if (record.inventoryMovementId || record.inventoryMovementNo) {
    return "该确认记录已关联库存流水，不能重复外发联动";
  }
  if (!record.qrCodeId && !cleanText(record.qrCode)) {
    return "缺少内部二维码，不能执行外发出库联动";
  }
  const objectTypeCode = resolveObjectTypeCode(record);
  if (objectTypeCode === "TP") {
    return "托盘/吨袋容器码暂不支持直接外发联动，请使用 YL 原料二维码。";
  }
  if (objectTypeCode !== "YL") {
    return "当前记录不是 YL 原料二维码，不能执行外发出库联动";
  }
  const qrStatus = resolveQrStatus(record);
  if (OUTSOURCE_ISSUE_LINK_BLOCKED_QR_STATUSES.has(qrStatus)) {
    return "二维码状态不允许外发出库联动";
  }
  if (qrStatus !== "已入库") {
    return "二维码当前状态必须为已入库，才能执行外发出库联动";
  }
  return "";
}

export function canRunOutsourceIssueLink(record = {}) {
  return getOutsourceIssueLinkBlockReason(record) === "";
}

export function getOutsourceReturnLinkBlockReason(record = {}) {
  if (record.confirmationStatus !== "已确认" || record.confirmationResult !== "confirmed") {
    return "扫码确认记录必须先完成人工确认";
  }
  if (record.actionCode !== "outsource_return") {
    return "只有 outsource_return 返还入库扫码动作可以执行返还入库联动";
  }
  if (record.inventoryMovementId || record.inventoryMovementNo) {
    return "该确认记录已关联库存流水，不能重复返还入库联动";
  }
  if (!record.qrCodeId && !cleanText(record.qrCode)) {
    return "缺少内部二维码，不能执行返还入库联动";
  }
  const objectTypeCode = resolveObjectTypeCode(record);
  if (objectTypeCode === "YL") {
    return "返还入库第一版使用 QQT 前驱体/中间品二维码，不使用外发原料 YL 码";
  }
  if (objectTypeCode === "TP") {
    return "托盘/吨袋容器码暂不支持直接返还联动，请使用 QQT 前驱体/中间品二维码。";
  }
  if (objectTypeCode === "CP") {
    return "CP 成品码第一版不支持返还入库联动，请使用 QQT 前驱体/中间品二维码。";
  }
  if (objectTypeCode !== "QQT") {
    return "当前记录不是 QQT 前驱体/中间品二维码，不能执行返还入库联动";
  }
  if (resolveQrStatus(record) !== "已生成") {
    return "二维码当前状态必须为已生成，才能执行返还入库联动";
  }
  return "";
}

export function canRunOutsourceReturnLink(record = {}) {
  return getOutsourceReturnLinkBlockReason(record) === "";
}

export function getProductionInputLinkBlockReason(record = {}) {
  if (record.confirmationStatus !== "已确认" || record.confirmationResult !== "confirmed") {
    return "扫码确认记录必须先完成人工确认";
  }
  if (record.actionCode !== "production_issue") {
    return "只有 production_issue 生产领用扫码动作可以执行生产领用联动";
  }
  if (record.inventoryMovementId || record.inventoryMovementNo) {
    return "该确认记录已关联库存流水，不能重复生产领用联动";
  }
  if (!record.qrCodeId && !cleanText(record.qrCode)) {
    return "缺少内部二维码，不能执行生产领用联动";
  }
  const objectTypeCode = resolveObjectTypeCode(record);
  if (objectTypeCode === "TP") {
    return "托盘/吨袋容器码暂不支持直接生产领用联动，请使用 YL 原料二维码或 QQT 前驱体/中间品二维码。";
  }
  if (objectTypeCode === "CP") {
    return "CP 成品码不能作为生产投入领用";
  }
  if (objectTypeCode === "BHG" || objectTypeCode === "FCP") {
    return "不合格品/副产品码第一版不参与生产领用联动";
  }
  if (objectTypeCode !== "YL" && objectTypeCode !== "QQT") {
    return "当前记录不是 YL 原料或 QQT 前驱体/中间品二维码，不能执行生产领用联动";
  }
  const qrStatus = resolveQrStatus(record);
  if (objectTypeCode === "YL" && qrStatus !== "已入库") {
    return "YL 原料二维码当前状态必须为已入库，才能执行生产领用联动";
  }
  if (objectTypeCode === "QQT" && qrStatus !== "已返还") {
    return "QQT 前驱体/中间品二维码当前状态必须为已返还，才能执行生产领用联动";
  }
  return "";
}

export function canRunProductionInputLink(record = {}) {
  return getProductionInputLinkBlockReason(record) === "";
}

export function getProductionOutputLinkBlockReason(record = {}) {
  if (record.confirmationStatus !== "已确认" || record.confirmationResult !== "confirmed") {
    return "扫码确认记录必须先完成人工确认";
  }
  if (record.actionCode !== "production_output") {
    return "只有 production_output 生产产出扫码动作可以执行生产产出联动";
  }
  if (record.inventoryMovementId || record.inventoryMovementNo) {
    return "该确认记录已关联库存流水，不能重复生产产出联动";
  }
  if (!record.qrCodeId && !cleanText(record.qrCode)) {
    return "缺少内部二维码，不能执行生产产出联动";
  }
  const objectTypeCode = resolveObjectTypeCode(record);
  if (objectTypeCode === "YL") {
    return "原料码不能作为生产产出入库对象，请使用 CP 成品二维码";
  }
  if (objectTypeCode === "QQT") {
    return "前驱体/中间品码第一版不作为生产产出入库对象，请使用 CP 成品二维码";
  }
  if (objectTypeCode === "TP") {
    return "托盘/吨袋容器码暂不支持直接生产产出联动，请使用 CP 成品二维码。";
  }
  if (objectTypeCode === "BHG" || objectTypeCode === "FCP") {
    return "不合格品/副产品码第一版不参与生产产出联动";
  }
  if (objectTypeCode !== "CP") {
    return "当前记录不是 CP 成品二维码，不能执行生产产出联动";
  }
  if (resolveQrStatus(record) !== "已生成") {
    return "CP 成品二维码当前状态必须为已生成，才能执行生产产出联动";
  }
  return "";
}

export function canRunProductionOutputLink(record = {}) {
  return getProductionOutputLinkBlockReason(record) === "";
}

export function getExportOutboundLinkBlockReason(record = {}) {
  if (record.confirmationStatus !== "已确认" || record.confirmationResult !== "confirmed") {
    return "扫码确认记录必须先完成人工确认";
  }
  if (record.actionCode !== "export_outbound") {
    return "只有 export_outbound 出口出库扫码动作可以执行出口出库联动";
  }
  if (record.inventoryMovementId || record.inventoryMovementNo) {
    return "该确认记录已关联库存流水，不能重复出口出库联动";
  }
  if (!record.qrCodeId && !cleanText(record.qrCode)) {
    return "缺少内部二维码，不能执行出口出库联动";
  }
  const objectTypeCode = resolveObjectTypeCode(record);
  if (objectTypeCode === "YL") {
    return "原料码不能作为出口成品出库对象，请使用 CP 成品二维码";
  }
  if (objectTypeCode === "QQT") {
    return "前驱体/中间品码不能直接作为最终出口成品，请使用 CP 成品二维码";
  }
  if (objectTypeCode === "TP") {
    return "托盘/吨袋容器码暂不支持直接出口出库联动，请使用 CP 成品二维码。";
  }
  if (objectTypeCode === "BHG" || objectTypeCode === "FCP") {
    return "不合格品/副产品码第一版不参与出口出库联动";
  }
  if (objectTypeCode !== "CP") {
    return "当前记录不是 CP 成品二维码，不能执行出口出库联动";
  }
  if (resolveQrStatus(record) !== "已成品入库") {
    return "CP 成品二维码当前状态必须为已成品入库，才能执行出口出库联动";
  }
  return "";
}

export function canRunExportOutboundLink(record = {}) {
  return getExportOutboundLinkBlockReason(record) === "";
}

export function buildScanConfirmationFilterPayload(filters = {}) {
  return {
    keyword: cleanText(filters.keyword),
    qrCode: cleanText(filters.qrCode).toUpperCase(),
    actionCode: cleanText(filters.actionCode).toLowerCase(),
    confirmationStatus: cleanText(filters.confirmationStatus),
    confirmationResult: cleanText(filters.confirmationResult),
    reviewDepartment: cleanText(filters.reviewDepartment),
    businessModule: cleanText(filters.businessModule),
    createdAtFrom: cleanText(filters.createdAtFrom),
    createdAtTo: cleanText(filters.createdAtTo),
  };
}

export function validateCreateConfirmationForm(form = {}) {
  const errors = {};
  if (!cleanText(form.scanEventId)) errors.scanEventId = "请选择扫码事件或填写扫码事件 ID";
  return errors;
}

export function validateActionForm(action, form = {}) {
  const errors = {};
  if (action === "reject" && !cleanText(form.rejectReason)) errors.rejectReason = "请填写驳回原因";
  if (action === "fail" && !cleanText(form.failureReason)) errors.failureReason = "请填写失败原因";
  if (action === "cancel" && !cleanText(form.cancelReason || form.remark)) errors.cancelReason = "请填写取消说明";
  return errors;
}

export function validateInboundLinkForm(form = {}) {
  const errors = {};
  if (!form.confirmedInboundLink) errors.confirmedInboundLink = "请先确认本次为原料入库联动";
  return errors;
}

export function validateOutsourceIssueLinkForm(form = {}) {
  const errors = {};
  if (!form.confirmedOutsourceIssueLink) errors.confirmedOutsourceIssueLink = "请先确认本次为外发出库联动";
  return errors;
}

export function validateOutsourceReturnLinkForm(form = {}) {
  const errors = {};
  if (!form.confirmedOutsourceReturnLink) errors.confirmedOutsourceReturnLink = "请先确认本次为返还入库联动";
  return errors;
}

export function validateProductionInputLinkForm(form = {}) {
  const errors = {};
  if (!form.confirmedProductionInputLink) errors.confirmedProductionInputLink = "请先确认本次为生产领用联动";
  return errors;
}

export function validateProductionOutputLinkForm(form = {}) {
  const errors = {};
  if (!form.confirmedProductionOutputLink) errors.confirmedProductionOutputLink = "请先确认本次为生产产出联动";
  return errors;
}

export function validateExportOutboundLinkForm(form = {}) {
  const errors = {};
  if (!form.confirmedExportOutboundLink) errors.confirmedExportOutboundLink = "请先确认本次为出口出库联动";
  return errors;
}

export function buildCreateConfirmationPayload(form = {}) {
  return {
    scanEventId: cleanText(form.scanEventId),
    reviewDepartment: cleanText(form.reviewDepartment) || "系统",
    businessModule: cleanText(form.businessModule),
    businessRecordId: cleanText(form.businessRecordId),
    businessRecordNoSnapshot: cleanText(form.businessRecordNoSnapshot),
    afterQrStatus: cleanText(form.afterQrStatus),
    remark: cleanText(form.remark),
  };
}

export function buildActionPayload(action, form = {}) {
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

export function buildInboundLinkPayload(form = {}) {
  const payload = {
    reviewDepartment: cleanText(form.reviewDepartment) || "仓库",
  };
  const stockLocation = cleanText(form.stockLocation);
  const remark = cleanText(form.remark);
  if (stockLocation) payload.stockLocation = stockLocation;
  if (remark) payload.remark = remark;
  return payload;
}

export function buildOutsourceIssueLinkPayload(form = {}) {
  const payload = {
    reviewDepartment: cleanText(form.reviewDepartment) || "仓库",
  };
  const outsourcingOrderId = cleanText(form.outsourcingOrderId);
  const issueItemId = cleanText(form.issueItemId);
  const stockLocation = cleanText(form.stockLocation);
  const remark = cleanText(form.remark);
  if (outsourcingOrderId) payload.outsourcingOrderId = outsourcingOrderId;
  if (issueItemId) payload.issueItemId = issueItemId;
  if (stockLocation) payload.stockLocation = stockLocation;
  if (remark) payload.remark = remark;
  return payload;
}

export function buildOutsourceReturnLinkPayload(form = {}) {
  const payload = {
    reviewDepartment: cleanText(form.reviewDepartment) || "仓库",
  };
  const outsourcingOrderId = cleanText(form.outsourcingOrderId);
  const returnItemId = cleanText(form.returnItemId);
  const inboundLocation = cleanText(form.inboundLocation);
  const remark = cleanText(form.remark);
  if (outsourcingOrderId) payload.outsourcingOrderId = outsourcingOrderId;
  if (returnItemId) payload.returnItemId = returnItemId;
  if (inboundLocation) payload.inboundLocation = inboundLocation;
  if (remark) payload.remark = remark;
  return payload;
}

export function buildProductionInputLinkPayload(form = {}) {
  const payload = {
    reviewDepartment: cleanText(form.reviewDepartment) || "生产",
  };
  const productionRecordId = cleanText(form.productionRecordId);
  const inputItemId = cleanText(form.inputItemId);
  const sourceStockLocation = cleanText(form.sourceStockLocation);
  const remark = cleanText(form.remark);
  if (productionRecordId) payload.productionRecordId = productionRecordId;
  if (inputItemId) payload.inputItemId = inputItemId;
  if (sourceStockLocation) payload.sourceStockLocation = sourceStockLocation;
  if (remark) payload.remark = remark;
  return payload;
}

export function buildProductionOutputLinkPayload(form = {}) {
  const payload = {
    reviewDepartment: cleanText(form.reviewDepartment) || "仓库",
  };
  const productionRecordId = cleanText(form.productionRecordId);
  const outputItemId = cleanText(form.outputItemId);
  const inboundLocation = cleanText(form.inboundLocation);
  const remark = cleanText(form.remark);
  if (productionRecordId) payload.productionRecordId = productionRecordId;
  if (outputItemId) payload.outputItemId = outputItemId;
  if (inboundLocation) payload.inboundLocation = inboundLocation;
  if (remark) payload.remark = remark;
  return payload;
}

export function buildExportOutboundLinkPayload(form = {}) {
  const payload = {
    reviewDepartment: cleanText(form.reviewDepartment) || "仓库",
  };
  const exportBatchId = cleanText(form.exportBatchId);
  const exportBatchItemId = cleanText(form.exportBatchItemId);
  const remark = cleanText(form.remark);
  if (exportBatchId) payload.exportBatchId = exportBatchId;
  if (exportBatchItemId) payload.exportBatchItemId = exportBatchItemId;
  if (remark) payload.remark = remark;
  return payload;
}

function displayConfirmedBy(item) {
  return item.confirmedBy?.name || item.confirmedByNameSnapshot || "";
}

function displayScanEvent(item) {
  return item.scanEvent?.eventCode || item.scanEventId || "";
}

export function buildScanConfirmationCsv(items = []) {
  const columns = [
    "确认编号",
    "扫码事件",
    "二维码编号",
    "动作编码",
    "动作名称",
    "确认状态",
    "确认结果",
    "复核部门",
    "确认人",
    "确认时间",
    "二维码前状态",
    "二维码后状态",
    "库存流水编号",
    "业务模块",
    "业务记录",
    "失败原因",
    "驳回原因",
    "冲正说明",
    "备注",
    "创建时间",
  ];
  const rows = items.map((item) => [
    item.confirmationCode,
    displayScanEvent(item),
    item.qrCode,
    item.actionCode,
    translateUI(getConfirmationActionLabel(item.actionCode, item.actionName)),
    translateUI(item.confirmationStatus),
    translateUI(getConfirmationResultLabel(item.confirmationResult)),
    translateUI(item.reviewDepartment),
    displayConfirmedBy(item),
    item.confirmedAt,
    translateUI(item.beforeQrStatus),
    translateUI(item.afterQrStatus),
    item.inventoryMovementNo,
    translateUI(getBusinessModuleLabel(item.businessModule)),
    item.businessRecordNoSnapshot || item.businessRecordId,
    item.failureReason,
    item.rejectReason,
    item.rollbackNote,
    item.remark,
    item.createdAt,
  ]);

  return `\uFEFF${[columns.map(label => translateUI(label)), ...rows].map((row) => row.map((value) => csvEscape(display(value))).join(",")).join("\n")}`;
}

export function buildScanConfirmationCsvFilename() {
  return "scan-event-confirmations.csv";
}
