import { buildQueryString } from "../customers/customer-utils.mjs";

export const LABEL_PRINT_RECORD_BOUNDARY_NOTICE =
  "本页只展示正式标签打印记录。打印记录仅表示标签打印事实，不代表入库，不代表扫码确认，不生成库存流水。手册余额仍以正式库存流水为准。测试打印不会出现在本页；补打不新增库存，作废不删除二维码台账。";

export const LABEL_PRINT_RECORD_EMPTY_TEXT = "暂无正式打印记录。测试打印不会显示在这里。";
export const LABEL_PRINT_RECORD_ERROR_TEXT = "打印记录加载失败，请检查后端服务或稍后重试。";
export const LABEL_PRINT_RECORD_FORBIDDEN_TEXT =
  "本页不提供补打、作废、入库、确认库存或二维码状态修改操作。";
export const LABEL_PRINT_RECORD_LIST_ACTIONS = [];
export const LABEL_PRINT_RECORD_DETAIL_BOUNDARY_NOTICE =
  "本页只展示标签打印事实。打印记录不代表入库，不代表扫码确认，不生成库存流水。手册余额以正式库存流水为准。补打不新增库存，作废不删除二维码台账。";
export const LABEL_PRINT_RECORD_DETAIL_LOADING_TEXT = "正在加载打印记录详情...";
export const LABEL_PRINT_RECORD_DETAIL_ERROR_TEXT = "打印记录详情加载失败，请检查后端服务或稍后重试。";
export const LABEL_PRINT_RECORD_DETAIL_NOT_FOUND_TEXT = "未找到该打印记录。";
export const LABEL_PRINT_RECORD_DETAIL_EFFECTIVE_ERROR_TEXT = "当前有效标签判断加载失败，详情信息仍可查看。";
export const LABEL_PRINT_RECORD_EFFECTIVE_BOUNDARY_TEXT =
  "当前有效标签仅用于现场纸面追溯，不代表入库，不代表库存变化。";
export const LABEL_PRINT_RECORD_AUDIT_BOUNDARY_NOTICE =
  "以下审计仅用于追溯打印、补打和作废动作，不代表入库、扫码确认或库存变化。";
export const LABEL_PRINT_RECORD_AUDIT_EMPTY_TEXT = "暂无关联打印审计记录。";
export const LABEL_PRINT_RECORD_AUDIT_ERROR_TEXT = "打印审计加载失败，详情信息仍可查看。";
export const LABEL_PRINT_RECORD_AUDIT_FORBIDDEN_TEXT = "当前账号无权查看打印审计。";
export const LABEL_PRINT_RECORD_DETAIL_ACTIONS = [];
export const LABEL_PRINT_REPRINT_PERMISSION = "action.labelPrint.reprint";
export const LABEL_PRINT_VOID_PERMISSION = "action.labelPrint.void";
export const LABEL_PRINT_REPRINT_SUCCESS_TEXT =
  "已创建补打记录。补打记录不代表纸面已经打印，补打记录尚未出纸，不是当前有效标签，不新增库存，不修改二维码状态。";
export const LABEL_PRINT_VOID_SUCCESS_TEXT =
  "打印记录已作废。作废只表示该纸面标签不应继续使用，作废不删除二维码台账，不冲正库存。";
export const LABEL_PRINT_REPRINT_FAILURE_TEXT = "补打记录创建失败，请检查权限、记录状态或稍后重试。";
export const LABEL_PRINT_VOID_FAILURE_TEXT = "作废失败，请检查权限、记录状态或稍后重试。";
export const LABEL_PRINT_REPRINT_BOUNDARY_TEXT =
  "我确认补打只创建补打记录，不直接出纸，不新增库存，不重新生成二维码，不修改二维码状态。";
export const LABEL_PRINT_VOID_SITE_CONFIRM_TEXT = "我确认对应纸面标签已取下、标记失效或完成现场隔离。";
export const LABEL_PRINT_VOID_BOUNDARY_TEXT = "我确认作废不删除二维码台账，不冲正库存，不修改手册余额。";

export const LABEL_PRINT_RESULT_OPTIONS = [
  { value: "pending", label: "待打印" },
  { value: "printing", label: "打印中" },
  { value: "success", label: "打印成功" },
  { value: "failed", label: "打印失败" },
  { value: "cancelled", label: "已取消" },
  { value: "reprinted", label: "已补打" },
  { value: "voided", label: "已作废" },
  { value: "superseded", label: "已被替代" },
];

export const LABEL_PRINT_OBJECT_TYPE_OPTIONS = [
  { value: "YL", label: "YL / 原料" },
  { value: "CP", label: "CP / 成品" },
];

export const LABEL_PRINT_REPRINT_REASON_OPTIONS = [
  { value: "damaged", label: "标签破损" },
  { value: "lost", label: "标签脱落 / 丢失" },
  { value: "unclear", label: "打印模糊" },
  { value: "print_failed", label: "打印失败" },
  { value: "wrong_paste", label: "贴错标签" },
  { value: "package_rebuild", label: "包装重组" },
  { value: "pallet_rebuild", label: "托盘重组" },
  { value: "regulatory_required", label: "监管要求补贴" },
  { value: "other", label: "其他" },
];

export const LABEL_PRINT_VOID_REASON_OPTIONS = [
  { value: "wrong_object", label: "对象错误" },
  { value: "wrong_content", label: "内容错误" },
  { value: "wrong_paste", label: "贴错" },
  { value: "damaged", label: "标签损坏" },
  { value: "misprint", label: "误打印" },
  { value: "split", label: "对象拆分" },
  { value: "merge", label: "对象合并" },
  { value: "transformed", label: "对象转化" },
  { value: "replaced", label: "已换标" },
  { value: "other", label: "其他" },
];

const PRINT_RESULT_LABELS = new Map(LABEL_PRINT_RESULT_OPTIONS.map((item) => [item.value, item.label]));

const VOID_STATUS_LABELS = new Map([
  ["none", "未作废"],
  ["requested", "作废申请中"],
  ["approved", "作废已批准"],
  ["rejected", "作废已驳回"],
  ["voided", "已作废"],
]);

const LABEL_PRINT_AUDIT_ACTION_LABELS = new Map([
  ["label.print.requested", "发起正式打印"],
  ["label.print.started", "开始打印"],
  ["label.print.succeeded", "打印成功"],
  ["label.print.failed", "打印失败"],
  ["label.print.cancelled", "打印取消"],
  ["label.reprint.requested", "创建补打记录"],
  ["label.void.completed", "作废打印记录"],
]);

const LABEL_PRINT_AUDIT_RESULT_LABELS = new Map([
  ["success", "成功"],
  ["成功", "成功"],
  ["failed", "失败"],
  ["失败", "失败"],
  ["cancelled", "已取消"],
  ["canceled", "已取消"],
  ["已取消", "已取消"],
]);

const REPRINT_REASON_TEXT_REQUIRED = new Set([
  "wrong_paste",
  "package_rebuild",
  "pallet_rebuild",
  "regulatory_required",
  "other",
]);

const VOID_REASON_TEXT_REQUIRED = new Set([
  "wrong_object",
  "wrong_content",
  "wrong_paste",
  "split",
  "merge",
  "transformed",
  "replaced",
  "other",
]);

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function normalizeStatus(value) {
  return cleanText(value).toLowerCase();
}

function display(value) {
  const text = cleanText(value);
  return text || "-";
}

function detailDisplay(value) {
  const text = cleanText(value);
  return text || "未维护";
}

function cleanUpperText(value) {
  return cleanText(value).toUpperCase();
}

function cleanLowerText(value) {
  return cleanText(value).toLowerCase();
}

function nullableFormText(value) {
  const text = cleanText(value);
  return text || null;
}

function availability(enabled, reason = "") {
  return { enabled, reason };
}

function isFirstPhaseMaterialRecord(record = {}) {
  return cleanUpperText(record.objectTypeCode) === "YL";
}

function isVoidedRecord(record = {}) {
  return normalizeStatus(record.voidStatus || "none") === "voided";
}

function getEffectivePayloadCount(effectivePayload) {
  return Number(effectivePayload?.effectiveCount || 0);
}

function getEffectiveRecordLabel(record) {
  const label = cleanText(record?.recordNo) || cleanText(record?.id);
  return label || "未维护";
}

function getRecordQrCodeLabel(record = {}, effectivePayload = null) {
  return detailDisplay(record.qrCode || effectivePayload?.qrCode);
}

function buildEffectiveStatus({
  currentEffectiveRecord = null,
  effectiveCount = 0,
  isCurrentEffectiveRecord = false,
  hasMultipleEffectiveRecords = false,
  qrCodeLabel,
  statusLabel,
  text,
  title,
  tone,
}) {
  return {
    tone,
    title,
    text,
    statusLabel,
    qrCodeLabel,
    currentEffectiveRecordLabel: currentEffectiveRecord ? getEffectiveRecordLabel(currentEffectiveRecord) : "未维护",
    effectiveCountLabel: String(effectiveCount),
    isCurrentEffectiveRecord,
    hasMultipleEffectiveRecords,
    boundaryText: LABEL_PRINT_RECORD_EFFECTIVE_BOUNDARY_TEXT,
  };
}

function parseAuditSnapshot(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  const text = cleanText(value);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function snapshotContainsRecordReference(snapshot, record = {}) {
  const parsed = parseAuditSnapshot(snapshot);
  if (!parsed) return false;
  const needles = [record.id, record.recordNo, record.qrCode].map(cleanText).filter(Boolean);
  if (!needles.length) return false;

  function visit(value) {
    if (value === null || value === undefined) return false;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      return needles.includes(String(value));
    }
    if (Array.isArray(value)) return value.some(visit);
    if (typeof value === "object") return Object.values(value).some(visit);
    return false;
  }

  return visit(parsed);
}

function isLabelPrintAuditAction(actionCode) {
  const code = cleanLowerText(actionCode);
  return code.startsWith("label.print.") || code === "label.reprint.requested" || code === "label.void.completed";
}

function isRelatedLabelPrintAudit(log = {}, record = {}) {
  if (!isLabelPrintAuditAction(log.actionCode)) return false;
  const recordRefs = [record.id, record.recordNo, record.qrCode].map(cleanText).filter(Boolean);
  const targetId = cleanText(log.targetId);
  const targetCode = cleanText(log.targetCode);
  if (targetId && recordRefs.includes(targetId)) return true;
  if (targetCode && recordRefs.includes(targetCode)) return true;
  return snapshotContainsRecordReference(log.beforeSnapshot, record) || snapshotContainsRecordReference(log.afterSnapshot, record);
}

function hasAllowedReason(reasonCode, options) {
  const normalized = cleanText(reasonCode);
  return Boolean(normalized) && options.some((item) => item.value === normalized);
}

function formatClientRequestDatePart(date) {
  const safeDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const parts = [
    safeDate.getFullYear(),
    safeDate.getMonth() + 1,
    safeDate.getDate(),
    safeDate.getHours(),
    safeDate.getMinutes(),
    safeDate.getSeconds(),
  ];
  return parts.map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0")).join("");
}

export function buildLabelPrintRecordQuery(params = {}) {
  return buildQueryString({
    qrCode: cleanText(params.qrCode),
    printResult: normalizeStatus(params.printResult),
    objectTypeCode: cleanUpperText(params.objectTypeCode),
    dateFrom: cleanText(params.dateFrom),
    dateTo: cleanText(params.dateTo),
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function buildLabelPrintRecordDetailRoute(id) {
  return `p1-label-print-records/${encodeURIComponent(cleanText(id))}`;
}

export function buildLabelPrintAuditQuery(record = {}) {
  const keyword = cleanText(record.recordNo) || cleanText(record.qrCode) || cleanText(record.id);
  return `/audit/business-logs${buildQueryString({ module: "label-print", pageSize: 100, keyword })}`;
}

export function createEmptyLabelPrintReprintForm() {
  return {
    reasonCode: "",
    reasonText: "",
    remark: "",
    confirmed: false,
  };
}

export function createEmptyLabelPrintVoidForm() {
  return {
    reasonCode: "",
    reasonText: "",
    remark: "",
    onsiteConfirmed: false,
    boundaryConfirmed: false,
  };
}

export function getLabelPrintReprintAvailability(record = {}, canReprint = false, submitting = false) {
  if (!record?.id) return availability(false, "记录不存在");
  if (submitting) return availability(false, "提交中，请勿重复操作");
  if (!canReprint) return availability(false, "当前账号无补打权限");
  if (!isFirstPhaseMaterialRecord(record)) return availability(false, "第一阶段仅支持原料标签补打");
  if (normalizeStatus(record.voidStatus || "none") === "voided") return availability(false, "当前记录已作废，不能补打");
  if (normalizeStatus(record.printResult) !== "success") return availability(false, "当前记录尚未打印成功，不能补打");
  return availability(true);
}

export function getLabelPrintVoidAvailability(record = {}, canVoid = false, submitting = false) {
  if (!record?.id) return availability(false, "记录不存在");
  if (submitting) return availability(false, "提交中，请勿重复操作");
  if (!canVoid) return availability(false, "当前账号无作废权限");
  if (!isFirstPhaseMaterialRecord(record)) return availability(false, "第一阶段仅支持原料标签作废");
  if (normalizeStatus(record.voidStatus || "none") === "voided") return availability(false, "当前记录已作废");

  const printResult = normalizeStatus(record.printResult);
  if (printResult === "printing") return availability(false, "当前记录正在打印中，不能直接作废");
  if (printResult === "pending") return availability(false, "当前记录尚未进入可作废状态");
  if (!["success", "failed", "cancelled"].includes(printResult)) {
    return availability(false, "当前记录状态不允许作废");
  }
  return availability(true);
}

export function validateLabelPrintReprintForm(form = {}) {
  const errors = [];
  const reasonCode = cleanText(form.reasonCode);
  if (!hasAllowedReason(reasonCode, LABEL_PRINT_REPRINT_REASON_OPTIONS)) {
    errors.push("请选择补打原因");
  }
  if (REPRINT_REASON_TEXT_REQUIRED.has(reasonCode) && !cleanText(form.reasonText)) {
    errors.push("请填写补打原因说明");
  }
  if (!form.confirmed) {
    errors.push("请确认补打边界");
  }
  return errors;
}

export function validateLabelPrintVoidForm(form = {}) {
  const errors = [];
  const reasonCode = cleanText(form.reasonCode);
  if (!hasAllowedReason(reasonCode, LABEL_PRINT_VOID_REASON_OPTIONS)) {
    errors.push("请选择作废原因");
  }
  if (VOID_REASON_TEXT_REQUIRED.has(reasonCode) && !cleanText(form.reasonText)) {
    errors.push("请填写作废原因说明");
  }
  if (!form.onsiteConfirmed) {
    errors.push("请确认现场纸面标签已处理");
  }
  if (!form.boundaryConfirmed) {
    errors.push("请确认作废不会删除二维码台账或冲正库存");
  }
  return errors;
}

export function generateLabelPrintReprintClientRequestId(date = new Date(), randomSuffix = "") {
  const suffixSource = cleanText(randomSuffix) || Math.random().toString(36).slice(2, 8);
  const suffix = suffixSource.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6).padEnd(6, "0");
  return `WEB-REPRINT-${formatClientRequestDatePart(date)}-${suffix}`;
}

export function mapLabelPrintReprintFormToPayload(form = {}, date = new Date(), randomSuffix = "") {
  return {
    reasonCode: cleanText(form.reasonCode),
    reasonText: nullableFormText(form.reasonText),
    remark: nullableFormText(form.remark),
    printerType: "K319",
    clientRequestId: generateLabelPrintReprintClientRequestId(date, randomSuffix),
  };
}

export function mapLabelPrintVoidFormToPayload(form = {}) {
  return {
    reasonCode: cleanText(form.reasonCode),
    reasonText: nullableFormText(form.reasonText),
    remark: nullableFormText(form.remark),
  };
}

export function formatLabelPrintResult(value) {
  const normalized = normalizeStatus(value);
  return PRINT_RESULT_LABELS.get(normalized) || display(value);
}

export function formatLabelVoidStatus(value) {
  const normalized = normalizeStatus(value || "none");
  return VOID_STATUS_LABELS.get(normalized) || display(value);
}

export function formatLabelPrintAuditAction(value) {
  const code = cleanLowerText(value);
  return LABEL_PRINT_AUDIT_ACTION_LABELS.get(code) || display(value);
}

export function formatLabelPrintAuditResult(value) {
  const text = cleanText(value);
  if (!text) return "未记录";
  return LABEL_PRINT_AUDIT_RESULT_LABELS.get(text) || LABEL_PRINT_AUDIT_RESULT_LABELS.get(cleanLowerText(text)) || display(value);
}

export function formatLabelPrintRecordBoolean(value) {
  return value ? "是" : "否";
}

export function formatLabelPrintRecordWeight(value, unit) {
  if (value === undefined || value === null || value === "") return "-";
  return `${value} ${unit || "kg"}`;
}

export function formatLabelPrintRecordDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { hour12: false });
}

export function normalizeLabelPrintAuditError(error) {
  if (error?.status === 401 || error?.status === 403) return LABEL_PRINT_RECORD_AUDIT_FORBIDDEN_TEXT;
  return LABEL_PRINT_RECORD_AUDIT_ERROR_TEXT;
}

export function getLabelPrintResultBadgeClass(value) {
  const normalized = normalizeStatus(value);
  if (normalized === "success") return "status-badge success";
  if (normalized === "failed" || normalized === "voided") return "status-badge danger";
  if (normalized === "pending" || normalized === "printing") return "status-badge warning";
  if (normalized === "cancelled" || normalized === "superseded") return "status-badge";
  return "status-badge";
}

export function getLabelVoidStatusBadgeClass(value) {
  const normalized = normalizeStatus(value || "none");
  if (normalized === "voided") return "status-badge danger";
  if (normalized === "requested" || normalized === "approved") return "status-badge warning";
  if (normalized === "rejected") return "status-badge";
  return "status-badge";
}

export function formatLabelPrintRecordEffectiveListStatus(record = {}) {
  const printResult = normalizeStatus(record.printResult);
  if (isVoidedRecord(record)) {
    return { label: "已作废", className: "status-badge danger" };
  }
  if (record.isReprint && (printResult === "pending" || printResult === "printing")) {
    return { label: "补打待打印", className: "status-badge warning" };
  }
  if (printResult === "success") {
    return { label: "详情页确认", className: "status-badge warning" };
  }
  if (printResult === "pending" || printResult === "printing") {
    return { label: "未完成打印", className: "status-badge warning" };
  }
  if (printResult === "failed" || printResult === "cancelled") {
    return { label: "未成功", className: "status-badge" };
  }
  return { label: "待判断", className: "status-badge" };
}

export function mapLabelPrintRecordRow(record = {}) {
  const effectiveStatus = formatLabelPrintRecordEffectiveListStatus(record);
  return {
    id: record.id,
    recordNo: display(record.recordNo),
    qrCode: display(record.qrCode),
    objectLabel: `${display(record.objectTypeCode)} / ${display(record.objectTypeName)}`,
    itemName: display(record.itemNameSnapshot),
    batchNo: display(record.batchNoSnapshot),
    netWeightLabel: formatLabelPrintRecordWeight(record.netWeightSnapshot, record.unitSnapshot),
    manualNo: display(record.manualNoSnapshot),
    location: display(record.locationSnapshot),
    printResultLabel: formatLabelPrintResult(record.printResult),
    printResultClassName: getLabelPrintResultBadgeClass(record.printResult),
    isReprintLabel: formatLabelPrintRecordBoolean(record.isReprint),
    voidStatusLabel: formatLabelVoidStatus(record.voidStatus),
    voidStatusClassName: getLabelVoidStatusBadgeClass(record.voidStatus),
    effectiveStatusLabel: effectiveStatus.label,
    effectiveStatusClassName: effectiveStatus.className,
    printMode: display(record.printMode),
    printerLabel: [record.printerType, record.printerDeviceName].map(cleanText).filter(Boolean).join(" / ") || "-",
    printedAtLabel: formatLabelPrintRecordDateTime(record.printedAt),
    templateLabel: [record.templateCode, record.templateVersion].map(cleanText).filter(Boolean).join(" / ") || "-",
  };
}

export function mapLabelPrintRecordDetail(record = {}) {
  const isReprint = Boolean(record.isReprint);
  const normalizedVoidStatus = normalizeStatus(record.voidStatus || "none");
  return {
    id: record.id,
    recordNo: detailDisplay(record.recordNo),
    qrCode: detailDisplay(record.qrCode),
    internalQrCodeId: detailDisplay(record.internalQrCodeId),
    objectLabel: `${detailDisplay(record.objectTypeCode)} / ${detailDisplay(record.objectTypeName)}`,
    objectCode: detailDisplay(record.objectCode),
    itemName: detailDisplay(record.itemNameSnapshot),
    batchNo: detailDisplay(record.batchNoSnapshot),
    netWeightLabel: formatLabelPrintRecordWeight(record.netWeightSnapshot, record.unitSnapshot).replace(/^-$/, "未维护"),
    unit: detailDisplay(record.unitSnapshot),
    manualNo: detailDisplay(record.manualNoSnapshot),
    location: detailDisplay(record.locationSnapshot),
    printResultLabel: formatLabelPrintResult(record.printResult),
    printResultClassName: getLabelPrintResultBadgeClass(record.printResult),
    failureReason: detailDisplay(record.failureReason),
    printMode: detailDisplay(record.printMode),
    printedById: detailDisplay(record.printedById),
    printedAtLabel: formatLabelPrintRecordDateTime(record.printedAt).replace(/^-$/, "未维护"),
    createdAtLabel: formatLabelPrintRecordDateTime(record.createdAt).replace(/^-$/, "未维护"),
    printerType: detailDisplay(record.printerType),
    printerDeviceName: detailDisplay(record.printerDeviceName),
    printerMacAddress: detailDisplay(record.printerMacAddress),
    printCopyNo: detailDisplay(record.printCopyNo),
    templateCode: detailDisplay(record.templateCode),
    templateVersion: detailDisplay(record.templateVersion),
    clientRequestId: detailDisplay(record.clientRequestId),
    deviceSessionId: detailDisplay(record.deviceSessionId),
    isReprintLabel: formatLabelPrintRecordBoolean(isReprint),
    reprintSummary: isReprint ? "补打记录" : "非补打记录",
    reprintOfRecordId: detailDisplay(record.reprintOfRecordId),
    reprintReasonCode: detailDisplay(record.reprintReasonCode),
    reprintReasonText: detailDisplay(record.reprintReasonText),
    reprintApprovedById: detailDisplay(record.reprintApprovedById),
    reprintApprovedAtLabel: formatLabelPrintRecordDateTime(record.reprintApprovedAt).replace(/^-$/, "未维护"),
    voidStatusLabel: formatLabelVoidStatus(record.voidStatus),
    voidStatusClassName: getLabelVoidStatusBadgeClass(record.voidStatus),
    voidSummary: normalizedVoidStatus === "none" ? "未作废" : formatLabelVoidStatus(record.voidStatus),
    voidReasonCode: detailDisplay(record.voidReasonCode),
    voidReasonText: detailDisplay(record.voidReasonText),
    voidedById: detailDisplay(record.voidedById),
    voidedAtLabel: formatLabelPrintRecordDateTime(record.voidedAt).replace(/^-$/, "未维护"),
    voidApprovedById: detailDisplay(record.voidApprovedById),
    voidApprovedAtLabel: formatLabelPrintRecordDateTime(record.voidApprovedAt).replace(/^-$/, "未维护"),
    auditTraceId: detailDisplay(record.auditTraceId),
    remark: detailDisplay(record.remark),
  };
}

export function mapLabelPrintAuditRows(logs = [], record = {}) {
  return (Array.isArray(logs) ? logs : [])
    .filter((log) => isRelatedLabelPrintAudit(log, record))
    .map((log) => ({
      id: log.id || `${log.actionCode}-${log.createdAt || ""}-${log.targetId || log.targetCode || ""}`,
      actionLabel: formatLabelPrintAuditAction(log.actionCode),
      resultLabel: formatLabelPrintAuditResult(log.result),
      operatorLabel: display(log.userNameSnapshot || log.email || log.userId),
      createdAtLabel: formatLabelPrintRecordDateTime(log.createdAt),
      failureReasonLabel: display(log.failureReason),
      targetLabel: display(log.targetCode || log.targetId),
      remarkLabel: display(log.remark),
      rawActionCode: display(log.actionCode),
    }));
}

export function getLabelPrintRecordEffectiveStatus(record = {}, effectivePayload, hasError = false) {
  const qrCodeLabel = getRecordQrCodeLabel(record, effectivePayload);
  const currentEffectiveRecord = effectivePayload?.currentEffectiveRecord || null;
  const effectiveCount = getEffectivePayloadCount(effectivePayload);
  const hasMultipleEffectiveRecords = Boolean(effectivePayload?.hasMultipleEffectiveRecords);
  const currentEffectiveId = currentEffectiveRecord?.id;
  const printResult = normalizeStatus(record.printResult);

  if (hasError) {
    return buildEffectiveStatus({
      tone: "warning",
      title: "当前有效标签判断",
      text: LABEL_PRINT_RECORD_DETAIL_EFFECTIVE_ERROR_TEXT,
      statusLabel: "判断失败",
      qrCodeLabel,
      currentEffectiveRecord,
      effectiveCount,
      hasMultipleEffectiveRecords,
    });
  }

  if (isVoidedRecord(record)) {
    return buildEffectiveStatus({
      tone: "danger",
      title: "当前记录已作废",
      text: "当前打印记录已作废，不应继续使用对应纸面标签。",
      statusLabel: "已作废",
      qrCodeLabel,
      currentEffectiveRecord,
      effectiveCount,
      hasMultipleEffectiveRecords,
    });
  }

  if (record.isReprint && (printResult === "pending" || printResult === "printing")) {
    return buildEffectiveStatus({
      tone: "warning",
      title: "补打记录尚未出纸",
      text: "当前补打记录尚未完成打印，不是有效标签。",
      statusLabel: "补打未出纸",
      qrCodeLabel,
      currentEffectiveRecord,
      effectiveCount,
      hasMultipleEffectiveRecords,
    });
  }

  if (printResult === "pending" || printResult === "printing") {
    return buildEffectiveStatus({
      tone: "warning",
      title: "当前记录未完成打印",
      text: "当前记录尚未完成打印，不是有效标签。",
      statusLabel: "未完成打印",
      qrCodeLabel,
      currentEffectiveRecord,
      effectiveCount,
      hasMultipleEffectiveRecords,
    });
  }

  if (printResult === "failed" || printResult === "cancelled") {
    return buildEffectiveStatus({
      tone: "warning",
      title: "当前记录未成功",
      text: "当前记录未打印成功，不是有效标签。",
      statusLabel: "未成功",
      qrCodeLabel,
      currentEffectiveRecord,
      effectiveCount,
      hasMultipleEffectiveRecords,
    });
  }

  if (hasMultipleEffectiveRecords) {
    return buildEffectiveStatus({
      tone: "danger",
      title: "多有效标签风险",
      text: "当前二维码存在多条成功且未作废的正式打印记录，请核对现场标签是否已作废、替换或回收。",
      statusLabel: "多有效风险",
      qrCodeLabel,
      currentEffectiveRecord,
      effectiveCount,
      hasMultipleEffectiveRecords,
    });
  }

  if (!currentEffectiveId || effectiveCount === 0) {
    return buildEffectiveStatus({
      tone: "warning",
      title: "暂无当前有效标签",
      text: "当前二维码暂无成功且未作废的正式打印标签。",
      statusLabel: "暂无有效标签",
      qrCodeLabel,
      currentEffectiveRecord,
      effectiveCount,
      hasMultipleEffectiveRecords,
    });
  }

  if (currentEffectiveId === record.id) {
    return buildEffectiveStatus({
      tone: "success",
      title: "当前有效标签",
      text: "当前记录是该二维码的当前有效正式打印标签。",
      statusLabel: "当前有效",
      qrCodeLabel,
      currentEffectiveRecord,
      effectiveCount,
      isCurrentEffectiveRecord: true,
      hasMultipleEffectiveRecords,
    });
  }

  return buildEffectiveStatus({
    tone: "warning",
    title: "非当前有效记录",
    text: "当前记录不是该二维码的当前有效标签，请核对现场纸面标签。",
    statusLabel: "非当前有效",
    qrCodeLabel,
    currentEffectiveRecord,
    effectiveCount,
    hasMultipleEffectiveRecords,
  });
}

export function buildLabelPrintRecordEffectiveNotice(record = {}, effectivePayload, hasError = false) {
  return getLabelPrintRecordEffectiveStatus(record, effectivePayload, hasError);
}
