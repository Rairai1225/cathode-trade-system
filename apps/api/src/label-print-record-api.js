const { randomUUID } = require("node:crypto");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { requirePermission } = require("./access-control-service");
const { safeRecordBusinessLog } = require("./audit-log-service");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_CODE = "K319_HORIZONTAL_MATERIAL_LABEL";
const LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_VERSION = "v1.0.0";
const LABEL_PRINT_RECORD_VIEW_PERMISSION = "action.labelPrint.view";
const LABEL_PRINT_RECORD_CREATE_PERMISSION = "action.labelPrint.create";
const LABEL_PRINT_RECORD_REPRINT_PERMISSION = "action.labelPrint.reprint";
const LABEL_PRINT_RECORD_VOID_PERMISSION = "action.labelPrint.void";
const LABEL_PRINT_RECORD_VOIDED_QR_STATUS = "已作废";
const FIRST_PHASE_OBJECT_TYPE_CODE = "YL";
const PRINT_MODES = ["PDA", "WEB"];
const FIRST_PHASE_PRINTER_TYPE = "K319";
const TERMINAL_RESULTS = ["success", "failed", "cancelled", "voided", "superseded"];
const LABEL_REPRINT_REASON_CODES = [
  "damaged",
  "lost",
  "unclear",
  "print_failed",
  "wrong_paste",
  "package_rebuild",
  "pallet_rebuild",
  "regulatory_required",
  "other",
];
const LABEL_REPRINT_REASON_TEXT_REQUIRED = new Set([
  "wrong_paste",
  "package_rebuild",
  "pallet_rebuild",
  "regulatory_required",
  "other",
]);
const LABEL_VOID_REASON_CODES = [
  "wrong_object",
  "wrong_content",
  "wrong_paste",
  "damaged",
  "misprint",
  "split",
  "merge",
  "transformed",
  "replaced",
  "other",
];
const LABEL_VOID_REASON_TEXT_REQUIRED = new Set([
  "wrong_object",
  "wrong_content",
  "wrong_paste",
  "split",
  "merge",
  "transformed",
  "replaced",
  "other",
]);
const LABEL_PRINT_AUDIT_EVENTS = {
  "label.print.requested": {
    businessEventType: "正式标签打印",
    actionName: "正式标签打印记录准备",
  },
  "label.print.started": {
    businessEventType: "正式标签打印",
    actionName: "正式标签打印开始",
  },
  "label.print.succeeded": {
    businessEventType: "正式标签打印",
    actionName: "正式标签打印成功",
  },
  "label.print.failed": {
    businessEventType: "正式标签打印",
    actionName: "正式标签打印失败",
  },
  "label.print.cancelled": {
    businessEventType: "正式标签打印",
    actionName: "正式标签打印取消",
  },
  "label.reprint.requested": {
    businessEventType: "正式标签补打",
    actionName: "正式标签补打记录创建",
  },
  "label.void.completed": {
    businessEventType: "正式标签作废",
    actionName: "正式标签打印记录作废",
  },
};
const LABEL_PRINT_STATE_AUDIT_EVENTS = {
  "mark-printing": "label.print.started",
  complete: "label.print.succeeded",
  fail: "label.print.failed",
  cancel: "label.print.cancelled",
};

const INTERNAL_QR_CODE_SELECT = `
SELECT
  q.*,
  ib."importBatchNo" AS "importBatchNo",
  m."code" AS "materialCode",
  m."name" AS "materialName",
  pi."code" AS "productItemCode",
  pi."name" AS "productItemName",
  pm."manualNo" AS "manualNo",
  eb."exportBatchNo" AS "exportBatchNo"
FROM "internal_qr_codes" q
LEFT JOIN "import_batches" ib ON ib."id" = q."importBatchId"
LEFT JOIN "materials" m ON m."id" = q."materialId"
LEFT JOIN "product_items" pi ON pi."id" = q."productItemId"
LEFT JOIN "processing_manuals" pm ON pm."id" = q."manualId"
LEFT JOIN "export_batches" eb ON eb."id" = q."exportBatchId"
`;

const LABEL_PRINT_RECORD_SELECT = `
SELECT
  r.*,
  q."objectCategory" AS "internalQrObjectCategory",
  q."status" AS "internalQrStatus",
  q."printStatus" AS "internalQrPrintStatus"
FROM "label_print_records" r
LEFT JOIN "internal_qr_codes" q ON q."id" = r."internalQrCodeId"
`;

function makeError(statusCode, code, message, details) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  error.details = details;
  return error;
}

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function requiredText(body, field, message) {
  const value = cleanText(body[field]);
  if (!value) {
    throw makeError(400, "VALIDATION_ERROR", message);
  }
  return value;
}

function normalizeQrCode(value) {
  return cleanText(value).toUpperCase();
}

function normalizeObjectTypeCode(value) {
  return cleanText(value).toUpperCase();
}

function normalizePrintMode(value) {
  return cleanText(value).toUpperCase();
}

function normalizePrinterType(value) {
  return cleanText(value).toUpperCase();
}

function parsePagination(url) {
  const page = Math.max(Number(url.searchParams.get("page") || 1), 1);
  const rawPageSize = Number(url.searchParams.get("pageSize") || url.searchParams.get("page_size") || DEFAULT_PAGE_SIZE);
  const pageSize = Math.min(Math.max(rawPageSize || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}

function parseOptionalDateTime(value, label) {
  if (value === undefined || value === null || value === "") return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw makeError(400, "VALIDATION_ERROR", `${label}格式不正确`);
  }
  return date;
}

function toDateTimeIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function toSqlDateTime(value) {
  return toDateTimeIso(value);
}

function toDateKey(value, label = "打印日期") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw makeError(400, "VALIDATION_ERROR", `${label}格式不正确`);
  }
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function buildLabelPrintRecordNo(printedAt, sequenceNo) {
  const sequence = Number(sequenceNo);
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw makeError(400, "VALIDATION_ERROR", "打印流水号必须是大于 0 的整数");
  }
  return `LPR-${toDateKey(printedAt)}-${String(sequence).padStart(6, "0")}`;
}

function validateLabelPrintPreparePayload(body = {}) {
  const internalQrCodeId = nullableText(body.internalQrCodeId);
  const qrCode = normalizeQrCode(body.qrCode);
  if (!internalQrCodeId && !qrCode) {
    throw makeError(400, "VALIDATION_ERROR", "请提供内部二维码台账 ID 或二维码编码");
  }

  const clientRequestId = requiredText(body, "clientRequestId", "请提供 clientRequestId");
  const printMode = normalizePrintMode(requiredText(body, "printMode", "请提供打印模式"));
  if (!PRINT_MODES.includes(printMode)) {
    throw makeError(400, "VALIDATION_ERROR", "打印模式必须是 PDA 或 WEB");
  }

  const printerType = normalizePrinterType(requiredText(body, "printerType", "请提供打印机类型"));
  if (printerType !== FIRST_PHASE_PRINTER_TYPE) {
    throw makeError(400, "VALIDATION_ERROR", "第一阶段正式打印记录仅支持 K319 打印机");
  }

  return {
    internalQrCodeId,
    qrCode: qrCode || null,
    clientRequestId,
    printMode,
    printerType,
    templateCode: nullableText(body.templateCode) || LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_CODE,
    templateVersion: nullableText(body.templateVersion) || LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_VERSION,
    printerDeviceName: nullableText(body.printerDeviceName),
    printerMacAddress: nullableText(body.printerMacAddress),
    deviceSessionId: nullableText(body.deviceSessionId),
    remark: nullableText(body.remark),
  };
}

function validateReasonCode(code, allowedCodes, message) {
  const normalized = cleanText(code);
  if (!normalized) {
    throw makeError(400, "VALIDATION_ERROR", message);
  }
  if (!allowedCodes.includes(normalized)) {
    throw makeError(400, "VALIDATION_ERROR", `${message}不在允许范围`);
  }
  return normalized;
}

function validateLabelPrintReprintPayload(body = {}) {
  const clientRequestId = requiredText(body, "clientRequestId", "请提供 clientRequestId");
  const printerType = normalizePrinterType(requiredText(body, "printerType", "请提供打印机类型"));
  if (printerType !== FIRST_PHASE_PRINTER_TYPE) {
    throw makeError(400, "VALIDATION_ERROR", "第一阶段补打记录仅支持 K319 打印机");
  }
  const reasonCode = validateReasonCode(body.reasonCode, LABEL_REPRINT_REASON_CODES, "补打原因");
  const reasonText = nullableText(body.reasonText);
  if (LABEL_REPRINT_REASON_TEXT_REQUIRED.has(reasonCode) && !reasonText) {
    throw makeError(400, "VALIDATION_ERROR", "请填写补打原因说明");
  }

  return {
    clientRequestId,
    printerType,
    reasonCode,
    reasonText,
    printerDeviceName: nullableText(body.printerDeviceName),
    printerMacAddress: nullableText(body.printerMacAddress),
    deviceSessionId: nullableText(body.deviceSessionId),
    remark: nullableText(body.remark),
  };
}

function validateLabelPrintVoidPayload(body = {}) {
  const reasonCode = validateReasonCode(body.reasonCode, LABEL_VOID_REASON_CODES, "作废原因");
  const reasonText = nullableText(body.reasonText);
  if (LABEL_VOID_REASON_TEXT_REQUIRED.has(reasonCode) && !reasonText) {
    throw makeError(400, "VALIDATION_ERROR", "请填写作废原因说明");
  }

  return {
    reasonCode,
    reasonText,
    remark: nullableText(body.remark),
  };
}

function ensureLabelPrintPrepareLedgerAllowed(ledger) {
  if (!ledger) {
    throw makeError(404, "NOT_FOUND", "二维码台账记录不存在");
  }
  if (ledger.status === LABEL_PRINT_RECORD_VOIDED_QR_STATUS) {
    throw makeError(400, "VOIDED_RECORD", "已作废二维码台账不能准备正式打印记录");
  }
  if (normalizeObjectTypeCode(ledger.objectTypeCode) !== FIRST_PHASE_OBJECT_TYPE_CODE) {
    throw makeError(400, "LABEL_PRINT_FIRST_PHASE_MATERIAL_ONLY", "第一阶段仅开放原料标签正式打印记录准备");
  }
}

function resolveObjectCode(ledger) {
  return nullableText(ledger.materialCode)
    || nullableText(ledger.productItemCode)
    || nullableText(ledger.importBatchNo)
    || nullableText(ledger.exportBatchNo);
}

function resolveItemName(ledger) {
  return nullableText(ledger.itemNameSnapshot)
    || nullableText(ledger.materialName)
    || nullableText(ledger.productItemName)
    || nullableText(ledger.objectTypeName)
    || "未维护";
}

function buildLabelPrintRecordInsertData({ id, recordNo, payload, ledger, user = null, now = new Date() }) {
  return {
    id,
    recordNo,
    internalQrCodeId: ledger.id,
    qrCode: ledger.qrCode,
    objectTypeCode: ledger.objectTypeCode,
    objectTypeName: ledger.objectTypeName,
    objectCode: resolveObjectCode(ledger),
    itemNameSnapshot: resolveItemName(ledger),
    batchNoSnapshot: nullableText(ledger.batchNoSnapshot) || nullableText(ledger.importBatchNo) || nullableText(ledger.exportBatchNo),
    manualNoSnapshot: nullableText(ledger.manualNoSnapshot) || nullableText(ledger.manualNo),
    locationSnapshot: nullableText(ledger.currentLocation),
    netWeightSnapshot: ledger.netWeight === undefined || ledger.netWeight === null || ledger.netWeight === "" ? null : String(ledger.netWeight),
    unitSnapshot: nullableText(ledger.weightUnit),
    templateCode: payload.templateCode,
    templateVersion: payload.templateVersion,
    printMode: payload.printMode,
    printerType: payload.printerType,
    printerDeviceName: payload.printerDeviceName,
    printerMacAddress: payload.printerMacAddress,
    printCopyNo: 1,
    printResult: "pending",
    failureReason: null,
    printedById: null,
    printedAt: null,
    clientRequestId: payload.clientRequestId,
    deviceSessionId: payload.deviceSessionId,
    isReprint: false,
    reprintReasonCode: null,
    reprintReasonText: null,
    reprintOfRecordId: null,
    reprintApprovedById: null,
    reprintApprovedAt: null,
    voidStatus: "none",
    voidReasonCode: null,
    voidReasonText: null,
    voidedById: null,
    voidedAt: null,
    voidApprovedById: null,
    voidApprovedAt: null,
    createdAt: now,
    createdById: user?.id || null,
    updatedAt: now,
    updatedById: user?.id || null,
    auditTraceId: null,
    remark: payload.remark,
  };
}

function ensureLabelPrintRecordCanReprint(record) {
  validateState(record);
  if (record.printResult !== "success") {
    throw makeError(400, "LABEL_PRINT_REPRINT_INVALID", "只有已成功打印的记录可以补打");
  }
  if (record.voidStatus === "voided") {
    throw makeError(400, "LABEL_PRINT_REPRINT_INVALID", "已作废打印记录不能发起补打");
  }
}

function buildLabelPrintRecordReprintData({
  id,
  recordNo,
  sourceRecord,
  payload,
  nextPrintCopyNo,
  user = null,
  now = new Date(),
}) {
  ensureLabelPrintRecordCanReprint(sourceRecord);
  return {
    id,
    recordNo,
    internalQrCodeId: sourceRecord.internalQrCodeId,
    qrCode: sourceRecord.qrCode,
    objectTypeCode: sourceRecord.objectTypeCode,
    objectTypeName: sourceRecord.objectTypeName,
    objectCode: sourceRecord.objectCode,
    itemNameSnapshot: sourceRecord.itemNameSnapshot,
    batchNoSnapshot: sourceRecord.batchNoSnapshot,
    manualNoSnapshot: sourceRecord.manualNoSnapshot,
    locationSnapshot: sourceRecord.locationSnapshot,
    netWeightSnapshot: sourceRecord.netWeightSnapshot === undefined || sourceRecord.netWeightSnapshot === null || sourceRecord.netWeightSnapshot === "" ? null : String(sourceRecord.netWeightSnapshot),
    unitSnapshot: sourceRecord.unitSnapshot,
    templateCode: sourceRecord.templateCode,
    templateVersion: sourceRecord.templateVersion,
    printMode: sourceRecord.printMode,
    printerType: payload.printerType,
    printerDeviceName: payload.printerDeviceName || sourceRecord.printerDeviceName || null,
    printerMacAddress: payload.printerMacAddress || sourceRecord.printerMacAddress || null,
    printCopyNo: Math.max(Number(nextPrintCopyNo || 2), 2),
    printResult: "pending",
    failureReason: null,
    printedById: null,
    printedAt: null,
    clientRequestId: payload.clientRequestId,
    deviceSessionId: payload.deviceSessionId || sourceRecord.deviceSessionId || null,
    isReprint: true,
    reprintReasonCode: payload.reasonCode,
    reprintReasonText: payload.reasonText,
    reprintOfRecordId: sourceRecord.id,
    reprintApprovedById: user?.id || null,
    reprintApprovedAt: now,
    voidStatus: "none",
    voidReasonCode: null,
    voidReasonText: null,
    voidedById: null,
    voidedAt: null,
    voidApprovedById: null,
    voidApprovedAt: null,
    createdAt: now,
    createdById: user?.id || null,
    updatedAt: now,
    updatedById: user?.id || null,
    auditTraceId: sourceRecord.auditTraceId || null,
    remark: payload.remark,
  };
}

function ensureLabelPrintReprintClientRequestMatches(existing, sourceRecordId) {
  if (!existing) return;
  if (!boolFromDb(existing.isReprint) || existing.reprintOfRecordId !== sourceRecordId) {
    throw makeError(409, "LABEL_PRINT_REPRINT_CLIENT_REQUEST_CONFLICT", "clientRequestId 已被其他补打记录使用");
  }
}

function buildLabelPrintRecordVoidUpdate({ record, payload, user = null, now = new Date() }) {
  validateState(record);
  if (record.voidStatus === "voided") return null;
  if (["pending", "printing"].includes(record.printResult)) {
    throw makeError(400, "LABEL_PRINT_VOID_INVALID", "待打印或打印中记录请先取消或标记失败");
  }
  return {
    voidStatus: "voided",
    voidReasonCode: payload.reasonCode,
    voidReasonText: payload.reasonText,
    voidedById: user?.id || null,
    voidedAt: now,
    voidApprovedById: user?.id || null,
    voidApprovedAt: now,
    updatedAt: now,
    updatedById: user?.id || null,
    ...(payload.remark ? { remark: payload.remark } : {}),
  };
}

function ensureLabelPrintClientRequestMatches(existing, payload) {
  if (!existing) return;
  const sameInternalQrCodeId = !payload.internalQrCodeId || existing.internalQrCodeId === payload.internalQrCodeId;
  const sameQrCode = !payload.qrCode || existing.qrCode === payload.qrCode;
  if (!sameInternalQrCodeId || !sameQrCode) {
    throw makeError(409, "LABEL_PRINT_CLIENT_REQUEST_CONFLICT", "clientRequestId 已被其他二维码使用");
  }
}

function buildEffectiveLabelPrintRecordPayload(qrCode, records = []) {
  const effectiveRecords = records.map(serializeLabelPrintRecord);
  return {
    qrCode: normalizeQrCode(qrCode),
    currentEffectiveRecord: effectiveRecords[0] || null,
    effectiveCount: effectiveRecords.length,
    hasMultipleEffectiveRecords: effectiveRecords.length > 1,
    effectiveRecords,
  };
}

function buildLabelPrintAuditSnapshot(record, details = null) {
  if (!record) return null;
  return {
    labelPrintRecord: serializeLabelPrintRecord(record),
    ...(details || {}),
  };
}

function buildLabelPrintBusinessLogPayload({
  req,
  event,
  user,
  beforeRecord = null,
  afterRecord = null,
  details = null,
  failureReason = "",
}) {
  const config = LABEL_PRINT_AUDIT_EVENTS[event];
  if (!config) {
    throw makeError(400, "VALIDATION_ERROR", "未知正式标签打印审计事件");
  }
  const target = afterRecord || beforeRecord;
  return {
    req,
    user,
    module: "label-print",
    businessEventType: config.businessEventType,
    actionCode: event,
    actionName: config.actionName,
    targetType: "LabelPrintRecord",
    targetId: target?.id || "",
    targetCode: target?.recordNo || target?.qrCode || "",
    result: "成功",
    failureReason: failureReason || "",
    beforeSnapshot: beforeRecord ? buildLabelPrintAuditSnapshot(beforeRecord) : null,
    afterSnapshot: afterRecord ? buildLabelPrintAuditSnapshot(afterRecord, details) : null,
    remark: "打印记录审计，不代表库存动作",
  };
}

async function recordLabelPrintBusinessLog(args) {
  return safeRecordBusinessLog(buildLabelPrintBusinessLogPayload(args));
}

function ensureLabelPrintRequestMatchesLedger(ledger, payload) {
  if (payload.qrCode && ledger?.qrCode !== payload.qrCode) {
    throw makeError(409, "LABEL_PRINT_QR_LEDGER_CONFLICT", "二维码编码与台账记录不一致");
  }
}

function validateState(record) {
  if (!record) {
    throw makeError(404, "NOT_FOUND", "正式打印记录不存在");
  }
}

function buildLabelPrintRecordStateUpdate({ record, action, body = {}, user = null, now = new Date() }) {
  validateState(record);
  const current = record.printResult;
  const updatedById = user?.id || null;

  if (action === "mark-printing") {
    if (current === "printing") return null;
    if (current !== "pending") {
      throw makeError(400, "LABEL_PRINT_STATE_INVALID", "只有待打印记录可以标记为打印中");
    }
    return {
      printResult: "printing",
      updatedAt: now,
      updatedById,
    };
  }

  if (action === "complete") {
    if (current === "success") return null;
    if (current === "failed") {
      throw makeError(400, "LABEL_PRINT_STATE_INVALID", "已失败的记录不能改为打印成功");
    }
    if (current === "cancelled") {
      throw makeError(400, "LABEL_PRINT_STATE_INVALID", "已取消的记录不能改为打印成功");
    }
    if (!["pending", "printing"].includes(current)) {
      throw makeError(400, "LABEL_PRINT_STATE_INVALID", "当前打印记录状态不允许标记成功");
    }
    return {
      printResult: "success",
      failureReason: null,
      printedAt: now,
      printedById: record.printedById || user?.id || null,
      printerDeviceName: nullableText(body.printerDeviceName) || record.printerDeviceName || null,
      printerMacAddress: nullableText(body.printerMacAddress) || record.printerMacAddress || null,
      deviceSessionId: nullableText(body.deviceSessionId) || record.deviceSessionId || null,
      updatedAt: now,
      updatedById,
    };
  }

  if (action === "fail") {
    if (current === "failed") return null;
    if (current === "success") {
      throw makeError(400, "LABEL_PRINT_STATE_INVALID", "已完成打印的记录不能改为失败");
    }
    if (current === "cancelled") {
      throw makeError(400, "LABEL_PRINT_STATE_INVALID", "已取消的记录不能改为失败");
    }
    if (!["pending", "printing"].includes(current)) {
      throw makeError(400, "LABEL_PRINT_STATE_INVALID", "当前打印记录状态不允许标记失败");
    }
    const failureReason = requiredText(body, "failureReason", "请填写打印失败原因");
    return {
      printResult: "failed",
      failureReason,
      printedAt: now,
      updatedAt: now,
      updatedById,
    };
  }

  if (action === "cancel") {
    if (current === "cancelled") return null;
    if (current !== "pending") {
      throw makeError(400, "LABEL_PRINT_STATE_INVALID", "只有待打印记录可以取消");
    }
    return {
      printResult: "cancelled",
      printedAt: now,
      updatedAt: now,
      updatedById,
    };
  }

  throw makeError(400, "VALIDATION_ERROR", "未知打印记录动作");
}

function buildLabelPrintRecordSqlWhere(url) {
  const clauses = [];
  const params = [];

  const qrCode = cleanText(url.searchParams.get("qrCode"));
  if (qrCode) {
    clauses.push('r."qrCode" LIKE ?');
    params.push(`%${qrCode.toUpperCase()}%`);
  }

  const internalQrCodeId = cleanText(url.searchParams.get("internalQrCodeId"));
  if (internalQrCodeId) {
    clauses.push('r."internalQrCodeId" = ?');
    params.push(internalQrCodeId);
  }

  const printResult = cleanText(url.searchParams.get("printResult"));
  if (printResult) {
    clauses.push('r."printResult" = ?');
    params.push(printResult);
  }

  const objectTypeCode = normalizeObjectTypeCode(url.searchParams.get("objectTypeCode"));
  if (objectTypeCode) {
    clauses.push('r."objectTypeCode" = ?');
    params.push(objectTypeCode);
  }

  const printedById = cleanText(url.searchParams.get("printedById"));
  if (printedById) {
    clauses.push('r."printedById" = ?');
    params.push(printedById);
  }

  const dateFrom = parseOptionalDateTime(url.searchParams.get("dateFrom"), "开始日期");
  if (dateFrom) {
    clauses.push('r."createdAt" >= ?');
    params.push(toSqlDateTime(dateFrom));
  }

  const dateTo = parseOptionalDateTime(url.searchParams.get("dateTo"), "结束日期");
  if (dateTo) {
    clauses.push('r."createdAt" <= ?');
    params.push(toSqlDateTime(dateTo));
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

function boolFromDb(value) {
  return value === true || value === 1 || value === "1";
}

function serializeLabelPrintRecord(record) {
  if (!record) return null;
  return {
    id: record.id,
    recordNo: record.recordNo,
    internalQrCodeId: record.internalQrCodeId,
    qrCode: record.qrCode,
    objectTypeCode: record.objectTypeCode,
    objectTypeName: record.objectTypeName,
    objectCode: record.objectCode,
    itemNameSnapshot: record.itemNameSnapshot,
    batchNoSnapshot: record.batchNoSnapshot,
    manualNoSnapshot: record.manualNoSnapshot,
    locationSnapshot: record.locationSnapshot,
    netWeightSnapshot: record.netWeightSnapshot === undefined || record.netWeightSnapshot === null ? null : String(record.netWeightSnapshot),
    unitSnapshot: record.unitSnapshot,
    templateCode: record.templateCode,
    templateVersion: record.templateVersion,
    printMode: record.printMode,
    printerType: record.printerType,
    printerDeviceName: record.printerDeviceName,
    printerMacAddress: record.printerMacAddress,
    printCopyNo: Number(record.printCopyNo || 1),
    printResult: record.printResult,
    failureReason: record.failureReason,
    printedById: record.printedById,
    printedAt: toDateTimeIso(record.printedAt),
    clientRequestId: record.clientRequestId,
    deviceSessionId: record.deviceSessionId,
    isReprint: boolFromDb(record.isReprint),
    reprintReasonCode: record.reprintReasonCode,
    reprintReasonText: record.reprintReasonText,
    reprintOfRecordId: record.reprintOfRecordId,
    reprintApprovedById: record.reprintApprovedById,
    reprintApprovedAt: toDateTimeIso(record.reprintApprovedAt),
    voidStatus: record.voidStatus,
    voidReasonCode: record.voidReasonCode,
    voidReasonText: record.voidReasonText,
    voidedById: record.voidedById,
    voidedAt: toDateTimeIso(record.voidedAt),
    voidApprovedById: record.voidApprovedById,
    voidApprovedAt: toDateTimeIso(record.voidApprovedAt),
    createdAt: toDateTimeIso(record.createdAt),
    createdById: record.createdById,
    updatedAt: toDateTimeIso(record.updatedAt),
    updatedById: record.updatedById,
    auditTraceId: record.auditTraceId,
    remark: record.remark,
    internalQrCode: record.internalQrObjectCategory || record.internalQrStatus || record.internalQrPrintStatus
      ? {
        id: record.internalQrCodeId,
        qrCode: record.qrCode,
        objectTypeCode: record.objectTypeCode,
        objectTypeName: record.objectTypeName,
        objectCategory: record.internalQrObjectCategory || null,
        status: record.internalQrStatus || null,
        printStatus: record.internalQrPrintStatus || null,
      }
      : undefined,
  };
}

function insertFields() {
  return [
    "id",
    "recordNo",
    "internalQrCodeId",
    "qrCode",
    "objectTypeCode",
    "objectTypeName",
    "objectCode",
    "itemNameSnapshot",
    "batchNoSnapshot",
    "manualNoSnapshot",
    "locationSnapshot",
    "netWeightSnapshot",
    "unitSnapshot",
    "templateCode",
    "templateVersion",
    "printMode",
    "printerType",
    "printerDeviceName",
    "printerMacAddress",
    "printCopyNo",
    "printResult",
    "failureReason",
    "printedById",
    "printedAt",
    "clientRequestId",
    "deviceSessionId",
    "isReprint",
    "reprintReasonCode",
    "reprintReasonText",
    "reprintOfRecordId",
    "reprintApprovedById",
    "reprintApprovedAt",
    "voidStatus",
    "voidReasonCode",
    "voidReasonText",
    "voidedById",
    "voidedAt",
    "voidApprovedById",
    "voidApprovedAt",
    "createdAt",
    "createdById",
    "updatedAt",
    "updatedById",
    "auditTraceId",
    "remark",
  ];
}

function toInsertParam(data, field) {
  if (field === "isReprint") return data[field] ? 1 : 0;
  if (field.endsWith("At") || field === "createdAt" || field === "updatedAt") return toSqlDateTime(data[field]);
  return data[field] === undefined ? null : data[field];
}

async function requireApiPermission(req, permissionCode) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  await requirePermission(user, permissionCode);
  return user;
}

async function findInternalQrCodeForPrint(db, payload) {
  if (payload.internalQrCodeId) {
    const rows = await db.$queryRawUnsafe(`${INTERNAL_QR_CODE_SELECT} WHERE q."id" = ? LIMIT 1`, payload.internalQrCodeId);
    return rows[0] || null;
  }
  const rows = await db.$queryRawUnsafe(`${INTERNAL_QR_CODE_SELECT} WHERE q."qrCode" = ? LIMIT 1`, payload.qrCode);
  return rows[0] || null;
}

async function findLabelPrintRecordById(db, id) {
  const rows = await db.$queryRawUnsafe(`${LABEL_PRINT_RECORD_SELECT} WHERE r."id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function findLabelPrintRecordByClientRequestId(db, clientRequestId) {
  const rows = await db.$queryRawUnsafe(`${LABEL_PRINT_RECORD_SELECT} WHERE r."clientRequestId" = ? LIMIT 1`, clientRequestId);
  return rows[0] || null;
}

async function getNextLabelPrintRecordSequenceNo(db, now) {
  const key = toDateKey(now);
  const rows = await db.$queryRawUnsafe(
    'SELECT MAX(CAST(substr("recordNo", -6) AS INTEGER)) AS "maxSequenceNo" FROM "label_print_records" WHERE "recordNo" LIKE ?',
    `LPR-${key}-%`,
  );
  return Number(rows[0]?.maxSequenceNo || 0) + 1;
}

async function getNextLabelPrintCopyNo(db, qrCode) {
  const rows = await db.$queryRawUnsafe(
    'SELECT MAX("printCopyNo") AS "maxPrintCopyNo" FROM "label_print_records" WHERE "qrCode" = ?',
    qrCode,
  );
  return Number(rows[0]?.maxPrintCopyNo || 1) + 1;
}

async function insertLabelPrintRecord(db, data) {
  const fields = insertFields();
  const quotedFields = fields.map((field) => `"${field}"`).join(", ");
  const placeholders = fields.map(() => "?").join(", ");
  await db.$executeRawUnsafe(
    `INSERT INTO "label_print_records" (${quotedFields}) VALUES (${placeholders})`,
    ...fields.map((field) => toInsertParam(data, field)),
  );
}

async function createPreparedLabelPrintRecord(db, payload, ledger, user, now = new Date()) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const sequenceNo = await getNextLabelPrintRecordSequenceNo(db, now);
    const data = buildLabelPrintRecordInsertData({
      id: randomUUID(),
      recordNo: buildLabelPrintRecordNo(now, sequenceNo + attempt),
      payload,
      ledger,
      user,
      now,
    });
    try {
      await insertLabelPrintRecord(db, data);
      return data.id;
    } catch (error) {
      const message = String(error?.message || "");
      if (attempt === 0 && (message.includes("label_print_records_recordNo_key") || message.includes("recordNo"))) {
        continue;
      }
      throw error;
    }
  }
  throw makeError(500, "LABEL_PRINT_RECORD_NO_FAILED", "正式打印记录编号生成失败");
}

async function createReprintLabelPrintRecord(db, payload, sourceRecord, user, now = new Date()) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const sequenceNo = await getNextLabelPrintRecordSequenceNo(db, now);
    const nextPrintCopyNo = await getNextLabelPrintCopyNo(db, sourceRecord.qrCode);
    const data = buildLabelPrintRecordReprintData({
      id: randomUUID(),
      recordNo: buildLabelPrintRecordNo(now, sequenceNo + attempt),
      sourceRecord,
      payload,
      nextPrintCopyNo,
      user,
      now,
    });
    try {
      await insertLabelPrintRecord(db, data);
      return data.id;
    } catch (error) {
      const message = String(error?.message || "");
      if (attempt === 0 && (message.includes("label_print_records_recordNo_key") || message.includes("recordNo"))) {
        continue;
      }
      throw error;
    }
  }
  throw makeError(500, "LABEL_PRINT_RECORD_NO_FAILED", "正式打印补打记录编号生成失败");
}

async function findEffectiveLabelPrintRecordsByQrCode(db, qrCode) {
  return db.$queryRawUnsafe(
    `${LABEL_PRINT_RECORD_SELECT}
WHERE r."qrCode" = ?
  AND r."printResult" = 'success'
  AND COALESCE(r."voidStatus", 'none') != 'voided'
ORDER BY COALESCE(r."printedAt", r."createdAt") DESC, r."createdAt" DESC`,
    normalizeQrCode(qrCode),
  );
}

async function listLabelPrintRecords(req, res, url) {
  await requireApiPermission(req, LABEL_PRINT_RECORD_VIEW_PERMISSION);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildLabelPrintRecordSqlWhere(url);
  const [items, totals] = await Promise.all([
    prisma.$queryRawUnsafe(
      `${LABEL_PRINT_RECORD_SELECT} ${where.sql} ORDER BY r."createdAt" DESC LIMIT ? OFFSET ?`,
      ...where.params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS "count" FROM "label_print_records" r ${where.sql}`,
      ...where.params,
    ),
  ]);
  ok(res, {
    items: items.map(serializeLabelPrintRecord),
    page,
    pageSize,
    total: Number(totals[0]?.count || 0),
  });
}

async function getLabelPrintRecord(req, res, id) {
  await requireApiPermission(req, LABEL_PRINT_RECORD_VIEW_PERMISSION);
  const item = await findLabelPrintRecordById(prisma, id);
  if (!item) return fail(res, 404, "NOT_FOUND", "正式打印记录不存在");
  ok(res, serializeLabelPrintRecord(item));
}

async function prepareLabelPrintRecord(req, res, readJson) {
  const user = await requireApiPermission(req, LABEL_PRINT_RECORD_CREATE_PERMISSION);
  const payload = validateLabelPrintPreparePayload(await readJson(req));
  const existing = await findLabelPrintRecordByClientRequestId(prisma, payload.clientRequestId);
  if (existing) {
    ensureLabelPrintClientRequestMatches(existing, payload);
    return ok(res, serializeLabelPrintRecord(existing), "正式打印记录已存在，已按 clientRequestId 幂等返回");
  }

  const prepared = await prisma.$transaction(async (tx) => {
    const duplicate = await findLabelPrintRecordByClientRequestId(tx, payload.clientRequestId);
    if (duplicate) {
      ensureLabelPrintClientRequestMatches(duplicate, payload);
      return { id: duplicate.id, created: false };
    }
    const ledger = await findInternalQrCodeForPrint(tx, payload);
    ensureLabelPrintPrepareLedgerAllowed(ledger);
    ensureLabelPrintRequestMatchesLedger(ledger, payload);
    return {
      id: await createPreparedLabelPrintRecord(tx, payload, ledger, user, new Date()),
      created: true,
    };
  }).catch(async (error) => {
    const message = String(error?.message || "");
    if (message.includes("label_print_records_clientRequestId_key") || message.includes("clientRequestId")) {
      const duplicate = await findLabelPrintRecordByClientRequestId(prisma, payload.clientRequestId);
      if (duplicate) {
        ensureLabelPrintClientRequestMatches(duplicate, payload);
        return { id: duplicate.id, created: false };
      }
    }
    throw error;
  });

  const item = await findLabelPrintRecordById(prisma, prepared.id);
  if (prepared.created) {
    await recordLabelPrintBusinessLog({
      req,
      user,
      event: "label.print.requested",
      afterRecord: item,
    });
  }
  ok(res, serializeLabelPrintRecord(item), "正式打印记录已准备，仅记录打印事实，未触发库存或扫码动作");
}

function updateSetClause(update) {
  const fields = Object.keys(update);
  return {
    fields,
    sql: fields.map((field) => `"${field}" = ?`).join(", "),
    params: fields.map((field) => {
      if (field.endsWith("At") || field === "updatedAt") return toSqlDateTime(update[field]);
      return update[field] === undefined ? null : update[field];
    }),
  };
}

async function updateLabelPrintRecordAction(req, res, id, action, readJson) {
  const user = await requireApiPermission(req, LABEL_PRINT_RECORD_CREATE_PERMISSION);
  const existing = await findLabelPrintRecordById(prisma, id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "正式打印记录不存在");
  const update = buildLabelPrintRecordStateUpdate({
    record: existing,
    action,
    body: await readJson(req),
    user,
    now: new Date(),
  });
  if (update) {
    const set = updateSetClause(update);
    await prisma.$executeRawUnsafe(
      `UPDATE "label_print_records" SET ${set.sql} WHERE "id" = ?`,
      ...set.params,
      id,
    );
  }
  const item = await findLabelPrintRecordById(prisma, id);
  if (update) {
    await recordLabelPrintBusinessLog({
      req,
      user,
      event: LABEL_PRINT_STATE_AUDIT_EVENTS[action],
      beforeRecord: existing,
      afterRecord: item,
      failureReason: update.failureReason || "",
    });
  }
  const messages = {
    "mark-printing": "正式打印记录已标记为打印中",
    complete: "正式打印记录已标记为打印成功，仅记录打印事实",
    fail: "正式打印记录已标记为打印失败",
    cancel: "正式打印记录已取消",
  };
  ok(res, serializeLabelPrintRecord(item), messages[action] || "正式打印记录已更新");
}

async function reprintLabelPrintRecord(req, res, id, readJson) {
  const user = await requireApiPermission(req, LABEL_PRINT_RECORD_REPRINT_PERMISSION);
  const payload = validateLabelPrintReprintPayload(await readJson(req));
  const existingByRequestId = await findLabelPrintRecordByClientRequestId(prisma, payload.clientRequestId);
  if (existingByRequestId) {
    ensureLabelPrintReprintClientRequestMatches(existingByRequestId, id);
    return ok(res, serializeLabelPrintRecord(existingByRequestId), "正式补打记录已存在，已按 clientRequestId 幂等返回");
  }

  const reprint = await prisma.$transaction(async (tx) => {
    const duplicate = await findLabelPrintRecordByClientRequestId(tx, payload.clientRequestId);
    if (duplicate) {
      ensureLabelPrintReprintClientRequestMatches(duplicate, id);
      return { id: duplicate.id, created: false };
    }
    const sourceRecord = await findLabelPrintRecordById(tx, id);
    ensureLabelPrintRecordCanReprint(sourceRecord);
    return {
      id: await createReprintLabelPrintRecord(tx, payload, sourceRecord, user, new Date()),
      created: true,
    };
  }).catch(async (error) => {
    const message = String(error?.message || "");
    if (message.includes("label_print_records_clientRequestId_key") || message.includes("clientRequestId")) {
      const duplicate = await findLabelPrintRecordByClientRequestId(prisma, payload.clientRequestId);
      if (duplicate) {
        ensureLabelPrintReprintClientRequestMatches(duplicate, id);
        return { id: duplicate.id, created: false };
      }
    }
    throw error;
  });

  const item = await findLabelPrintRecordById(prisma, reprint.id);
  if (reprint.created) {
    const sourceRecord = await findLabelPrintRecordById(prisma, id);
    await recordLabelPrintBusinessLog({
      req,
      user,
      event: "label.reprint.requested",
      beforeRecord: sourceRecord,
      afterRecord: item,
      details: {
        sourceRecordId: sourceRecord?.id || id,
        sourceRecordNo: sourceRecord?.recordNo || null,
        qrCode: item?.qrCode || null,
        reprintReasonCode: item?.reprintReasonCode || payload.reasonCode,
        reprintReasonText: item?.reprintReasonText || payload.reasonText,
      },
    });
  }
  ok(res, serializeLabelPrintRecord(item), "正式补打记录已创建，仅记录补打事实，未触发库存或扫码动作");
}

async function voidLabelPrintRecord(req, res, id, readJson) {
  const user = await requireApiPermission(req, LABEL_PRINT_RECORD_VOID_PERMISSION);
  const existing = await findLabelPrintRecordById(prisma, id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "正式打印记录不存在");
  const update = buildLabelPrintRecordVoidUpdate({
    record: existing,
    payload: validateLabelPrintVoidPayload(await readJson(req)),
    user,
    now: new Date(),
  });
  if (update) {
    const set = updateSetClause(update);
    await prisma.$executeRawUnsafe(
      `UPDATE "label_print_records" SET ${set.sql} WHERE "id" = ?`,
      ...set.params,
      id,
    );
  }
  const item = await findLabelPrintRecordById(prisma, id);
  if (update) {
    await recordLabelPrintBusinessLog({
      req,
      user,
      event: "label.void.completed",
      beforeRecord: existing,
      afterRecord: item,
      details: {
        voidReasonCode: item?.voidReasonCode || update.voidReasonCode,
        voidReasonText: item?.voidReasonText || update.voidReasonText,
      },
    });
  }
  ok(res, serializeLabelPrintRecord(item), "正式打印记录已作废，仅更新标签使用状态");
}

async function getEffectiveLabelPrintRecord(req, res, qrCode) {
  await requireApiPermission(req, LABEL_PRINT_RECORD_VIEW_PERMISSION);
  const normalizedQrCode = normalizeQrCode(qrCode);
  if (!normalizedQrCode) return fail(res, 400, "VALIDATION_ERROR", "请提供二维码编码");
  const records = await findEffectiveLabelPrintRecordsByQrCode(prisma, normalizedQrCode);
  ok(res, buildEffectiveLabelPrintRecordPayload(normalizedQrCode, records));
}

function matchLabelPrintRecordRoute(path, apiPrefix) {
  const basePath = `${apiPrefix}/label-print-records`;
  if (path === basePath) return { type: "collection" };
  if (path === `${basePath}/prepare`) return { type: "prepare" };
  const effectiveMatch = path.match(new RegExp(`^${basePath}/effective/([^/]+)$`));
  if (effectiveMatch) return { type: "effective", qrCode: decodeURIComponent(effectiveMatch[1]) };

  const actionMatch = path.match(new RegExp(`^${basePath}/([^/]+)/(mark-printing|complete|fail|cancel|reprint|void)$`));
  if (actionMatch) return { type: "action", id: actionMatch[1], action: actionMatch[2] };

  const detailMatch = path.match(new RegExp(`^${basePath}/([^/]+)$`));
  if (detailMatch) return { type: "detail", id: detailMatch[1] };

  return null;
}

async function handleLabelPrintRecordApi(req, res, path, url, readJson, apiPrefix) {
  const route = matchLabelPrintRecordRoute(path, apiPrefix);
  if (!route) return false;

  if (route.type === "collection" && req.method === "GET") {
    return listLabelPrintRecords(req, res, url);
  }

  if (route.type === "prepare" && req.method === "POST") {
    return prepareLabelPrintRecord(req, res, readJson);
  }

  if (route.type === "detail" && req.method === "GET") {
    return getLabelPrintRecord(req, res, route.id);
  }

  if (route.type === "effective" && req.method === "GET") {
    return getEffectiveLabelPrintRecord(req, res, route.qrCode);
  }

  if (route.type === "action" && req.method === "POST") {
    if (route.action === "reprint") {
      return reprintLabelPrintRecord(req, res, route.id, readJson);
    }
    if (route.action === "void") {
      return voidLabelPrintRecord(req, res, route.id, readJson);
    }
    return updateLabelPrintRecordAction(req, res, route.id, route.action, readJson);
  }

  return false;
}

module.exports = {
  LABEL_PRINT_RECORD_CREATE_PERMISSION,
  LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_CODE,
  LABEL_PRINT_RECORD_DEFAULT_TEMPLATE_VERSION,
  LABEL_PRINT_RECORD_REPRINT_PERMISSION,
  LABEL_PRINT_RECORD_VIEW_PERMISSION,
  LABEL_PRINT_RECORD_VOID_PERMISSION,
  buildEffectiveLabelPrintRecordPayload,
  buildLabelPrintBusinessLogPayload,
  buildLabelPrintRecordInsertData,
  buildLabelPrintRecordNo,
  buildLabelPrintRecordReprintData,
  buildLabelPrintRecordSqlWhere,
  buildLabelPrintRecordStateUpdate,
  buildLabelPrintRecordVoidUpdate,
  ensureLabelPrintClientRequestMatches,
  ensureLabelPrintPrepareLedgerAllowed,
  ensureLabelPrintReprintClientRequestMatches,
  ensureLabelPrintRequestMatchesLedger,
  handleLabelPrintRecordApi,
  matchLabelPrintRecordRoute,
  serializeLabelPrintRecord,
  validateLabelPrintPreparePayload,
  validateLabelPrintReprintPayload,
  validateLabelPrintVoidPayload,
};
