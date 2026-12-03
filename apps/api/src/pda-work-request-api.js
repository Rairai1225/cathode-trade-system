const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { serializeInventoryMovement } = require("./p1-quantity-utils");
const { findOrConfirmScanEventConfirmationForPdaWorkRequest } = require("./scan-event-confirmation-api");
const { linkInboundScanConfirmation } = require("./scan-inbound-link-service");
const { linkOutsourceIssueScanConfirmation } = require("./scan-outsource-issue-link-service");
const { linkOutsourceReturnScanConfirmation } = require("./scan-outsource-return-link-service");
const { linkProductionInputScanConfirmation } = require("./scan-production-input-link-service");
const { linkProductionOutputScanConfirmation } = require("./scan-production-output-link-service");
const { linkExportOutboundScanConfirmation } = require("./scan-export-outbound-link-service");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const PDA_WORK_REQUEST_BOUNDARY_NOTE =
  "PDA 作业申请只进入待审核层，不生成库存流水，不重算手册余额，不修改二维码状态；库存动作必须由管理员审核后另行执行。";

const STOCK_WORK_TYPES = [
  "inbound",
  "outsource_issue",
  "outsource_return",
  "production_issue",
  "production_output",
  "export_outbound",
];

const WORK_TYPE_NAMES = {
  inbound: "原料入库申请",
  outsource_issue: "外发出库申请",
  outsource_return: "返还入库申请",
  production_issue: "生产领用申请",
  production_output: "生产产出申请",
  export_outbound: "出口出库申请",
};

const PRIORITIES = ["low", "normal", "high", "urgent"];
const TERMINAL_STATUSES = ["approved", "executed", "rejected", "voided", "failed"];
const OPEN_DUPLICATE_STATUSES = ["draft", "submitted", "supplement_required"];
const SUPPLEMENT_EDITABLE_STATUSES = ["submitted", "supplement_required"];
const VOIDABLE_STATUSES = ["draft", "submitted", "supplement_required"];
const EXECUTABLE_STATUSES = ["submitted", "supplement_required"];
const EXECUTION_VALIDATION_FAILURE_CODES = new Set([
  "VALIDATION_ERROR",
  "PDA_WORK_REQUEST_QUERY_NOT_EXECUTABLE",
  "PDA_WORK_REQUEST_WORK_TYPE_NOT_SUPPORTED",
  "PDA_WORK_REQUEST_SCAN_EVENT_REQUIRED",
  "PDA_WORK_REQUEST_QUANTITY_REQUIRED",
  "PDA_WORK_REQUEST_UNIT_REQUIRED",
  "PDA_WORK_REQUEST_CONFIRMATION_NOT_CONFIRMABLE",
  "SCAN_EVENT_NOT_FOUND",
]);

function makeError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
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

function toDateKey(value, label = "申请日期") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw makeError(400, "VALIDATION_ERROR", `${label}格式不正确`);
  }
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function buildPdaWorkRequestCode(submittedAt, sequenceNo) {
  const sequence = Number(sequenceNo);
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw makeError(400, "VALIDATION_ERROR", "流水号必须是大于 0 的整数");
  }
  return `PDAREQ-${toDateKey(submittedAt)}-${String(sequence).padStart(6, "0")}`;
}

function normalizeWorkType(value) {
  return cleanText(value).toLowerCase();
}

function parseOptionalQuantity(value) {
  if (value === undefined || value === null || value === "") return null;
  const text = cleanText(value);
  const number = Number(text);
  if (!Number.isFinite(number) || number <= 0) {
    throw makeError(400, "VALIDATION_ERROR", "数量必须是大于 0 的数字");
  }
  return text;
}

function requirePositiveQuantity(value, message = "请确认作业数量，数量必须是大于 0 的数字") {
  const quantity = parseOptionalQuantity(value);
  if (!quantity) {
    throw makeError(400, "PDA_WORK_REQUEST_QUANTITY_REQUIRED", message);
  }
  return quantity;
}

function validatePriority(value) {
  const priority = cleanText(value) || "normal";
  if (!PRIORITIES.includes(priority)) {
    throw makeError(400, "VALIDATION_ERROR", `优先级必须是 ${PRIORITIES.join(" / ")}`);
  }
  return priority;
}

function validatePdaWorkRequestCreatePayload(body = {}) {
  const workType = normalizeWorkType(requiredText(body, "workType", "请选择作业类型"));
  if (workType === "query") {
    throw makeError(400, "VALIDATION_ERROR", "查询动作不创建作业申请，请仅保留扫码流水。");
  }
  if (!STOCK_WORK_TYPES.includes(workType)) {
    throw makeError(400, "VALIDATION_ERROR", `作业类型必须是 ${STOCK_WORK_TYPES.join(" / ")}`);
  }

  const scanEventId = nullableText(body.scanEventId);
  const rawScanContent = nullableText(body.rawScanContent);
  if (!scanEventId && !rawScanContent) {
    throw makeError(400, "VALIDATION_ERROR", "请提供扫码流水或原始扫码内容");
  }

  return {
    workType,
    priority: validatePriority(body.priority),
    title: nullableText(body.title),
    description: nullableText(body.description),
    scanEventId,
    rawScanContent,
    internalQrCodeId: nullableText(body.internalQrCodeId),
    internalQrCode: nullableText(body.internalQrCode),
    matchedKeyword: nullableText(body.matchedKeyword),
    parseSummary: nullableText(body.parseSummary),
    manualId: nullableText(body.manualId),
    materialId: nullableText(body.materialId),
    productItemId: nullableText(body.productItemId),
    batchNo: nullableText(body.batchNo),
    quantity: parseOptionalQuantity(body.quantity),
    unit: nullableText(body.unit),
    warehouseLocation: nullableText(body.warehouseLocation),
    packageInfo: nullableText(body.packageInfo),
    importBatchId: nullableText(body.importBatchId),
    outsourcingOrderId: nullableText(body.outsourcingOrderId),
    outsourcingIssueItemId: nullableText(body.outsourcingIssueItemId),
    outsourcingReturnItemId: nullableText(body.outsourcingReturnItemId),
    productionRecordId: nullableText(body.productionRecordId),
    productionInputItemId: nullableText(body.productionInputItemId),
    productionOutputItemId: nullableText(body.productionOutputItemId),
    exportBatchId: nullableText(body.exportBatchId),
    exportBatchItemId: nullableText(body.exportBatchItemId),
    submittedDeviceCode: nullableText(body.submittedDeviceCode),
    submittedDeviceName: nullableText(body.submittedDeviceName),
    siteLocation: nullableText(body.siteLocation),
    siteRemark: nullableText(body.siteRemark),
    photoEvidenceJson: nullableText(body.photoEvidenceJson),
  };
}

function buildPdaWorkRequestCreateData({ requestCode, payload, user, scanEvent = null, qrCode = null, now = new Date() }) {
  return {
    requestCode,
    workType: payload.workType,
    status: "submitted",
    priority: payload.priority || "normal",
    title: payload.title || WORK_TYPE_NAMES[payload.workType] || "PDA 作业申请",
    description: payload.description,
    scanEventId: payload.scanEventId || scanEvent?.id || null,
    rawScanContent: payload.rawScanContent || scanEvent?.qrCode || qrCode?.qrCode || null,
    internalQrCodeId: payload.internalQrCodeId || scanEvent?.qrCodeId || qrCode?.id || null,
    internalQrCode: payload.internalQrCode || qrCode?.qrCode || scanEvent?.qrCode || null,
    matchedKeyword: payload.matchedKeyword,
    parseSummary: payload.parseSummary,
    manualId: payload.manualId || scanEvent?.manualId || qrCode?.manualId || null,
    materialId: payload.materialId || scanEvent?.materialId || qrCode?.materialId || null,
    productItemId: payload.productItemId || scanEvent?.productItemId || qrCode?.productItemId || null,
    batchNo: payload.batchNo || qrCode?.batchNoSnapshot || null,
    quantity: payload.quantity,
    unit: payload.unit,
    warehouseLocation: payload.warehouseLocation || qrCode?.currentLocation || null,
    packageInfo: payload.packageInfo,
    importBatchId: payload.importBatchId || scanEvent?.importBatchId || qrCode?.importBatchId || null,
    outsourcingOrderId: payload.outsourcingOrderId || scanEvent?.outsourcingOrderId || null,
    outsourcingIssueItemId: payload.outsourcingIssueItemId,
    outsourcingReturnItemId: payload.outsourcingReturnItemId,
    productionRecordId: payload.productionRecordId || scanEvent?.productionRecordId || null,
    productionInputItemId: payload.productionInputItemId,
    productionOutputItemId: payload.productionOutputItemId,
    exportBatchId: payload.exportBatchId || scanEvent?.exportBatchId || qrCode?.exportBatchId || null,
    exportBatchItemId: payload.exportBatchItemId,
    submittedByUserId: user?.id || null,
    submittedByName: user?.name || null,
    submittedByEmail: user?.email || null,
    submittedDeviceCode: payload.submittedDeviceCode,
    submittedDeviceName: payload.submittedDeviceName,
    submittedAt: now,
    siteLocation: payload.siteLocation,
    siteRemark: payload.siteRemark,
    photoEvidenceJson: payload.photoEvidenceJson,
  };
}

function buildPdaWorkRequestDuplicateOpenWhere(payload = {}) {
  const internalQrCode = nullableText(payload.internalQrCode);
  const rawScanContent = nullableText(payload.rawScanContent);
  const qrCandidates = [];
  if (internalQrCode) qrCandidates.push({ internalQrCode });
  if (rawScanContent) qrCandidates.push({ rawScanContent });

  return {
    scanEventId: nullableText(payload.scanEventId),
    workType: payload.workType,
    status: { in: OPEN_DUPLICATE_STATUSES },
    ...(qrCandidates.length ? { OR: qrCandidates } : {}),
  };
}

function buildPdaWorkRequestSqlWhere(url) {
  const clauses = [];
  const params = [];

  for (const [field, value] of [
    ["status", cleanText(url.searchParams.get("status"))],
    ["workType", normalizeWorkType(url.searchParams.get("workType"))],
    ["priority", cleanText(url.searchParams.get("priority"))],
    ["executionStatus", cleanText(url.searchParams.get("executionStatus"))],
    ["manualId", cleanText(url.searchParams.get("manualId"))],
    ["importBatchId", cleanText(url.searchParams.get("importBatchId"))],
    ["outsourcingOrderId", cleanText(url.searchParams.get("outsourcingOrderId"))],
    ["productionRecordId", cleanText(url.searchParams.get("productionRecordId"))],
    ["exportBatchId", cleanText(url.searchParams.get("exportBatchId"))],
  ]) {
    if (value) {
      clauses.push(`r."${field}" = ?`);
      params.push(value);
    }
  }

  for (const [field, value] of [
    ["submittedByName", cleanText(url.searchParams.get("submittedByName"))],
    ["submittedByEmail", cleanText(url.searchParams.get("submittedByEmail"))],
    ["internalQrCode", cleanText(url.searchParams.get("internalQrCode"))],
    ["requestCode", cleanText(url.searchParams.get("requestCode"))],
  ]) {
    if (value) {
      clauses.push(`r."${field}" LIKE ?`);
      params.push(`%${value}%`);
    }
  }

  const submittedAtFrom = parseOptionalDateTime(url.searchParams.get("submittedAtFrom"), "提交开始时间");
  const submittedAtTo = parseOptionalDateTime(url.searchParams.get("submittedAtTo"), "提交结束时间");
  if (submittedAtFrom) {
    clauses.push('r."submittedAt" >= ?');
    params.push(submittedAtFrom.toISOString());
  }
  if (submittedAtTo) {
    clauses.push('r."submittedAt" <= ?');
    params.push(submittedAtTo.toISOString());
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
    orderSql: `ORDER BY CASE WHEN r."status" = 'submitted' THEN 0 WHEN r."status" = 'supplement_required' THEN 1 WHEN r."status" = 'failed' THEN 2 ELSE 3 END, r."submittedAt" DESC, r."createdAt" DESC`,
  };
}

function formatDecimal(value) {
  if (value === undefined || value === null) return null;
  return String(value);
}

function serializePdaWorkRequest(record) {
  return {
    id: record.id,
    value: record.id,
    label: [record.requestCode, record.title || WORK_TYPE_NAMES[record.workType] || record.workType].filter(Boolean).join(" / "),
    requestCode: record.requestCode,
    workType: record.workType,
    workTypeName: WORK_TYPE_NAMES[record.workType] || record.workType,
    status: record.status,
    priority: record.priority,
    title: record.title,
    description: record.description,
    scanEventId: record.scanEventId,
    rawScanContent: record.rawScanContent,
    internalQrCodeId: record.internalQrCodeId,
    internalQrCode: record.internalQrCode,
    matchedKeyword: record.matchedKeyword,
    parseSummary: record.parseSummary,
    manualId: record.manualId,
    materialId: record.materialId,
    productItemId: record.productItemId,
    batchNo: record.batchNo,
    quantity: formatDecimal(record.quantity),
    unit: record.unit,
    warehouseLocation: record.warehouseLocation,
    packageInfo: record.packageInfo,
    importBatchId: record.importBatchId,
    outsourcingOrderId: record.outsourcingOrderId,
    outsourcingIssueItemId: record.outsourcingIssueItemId,
    outsourcingReturnItemId: record.outsourcingReturnItemId,
    productionRecordId: record.productionRecordId,
    productionInputItemId: record.productionInputItemId,
    productionOutputItemId: record.productionOutputItemId,
    exportBatchId: record.exportBatchId,
    exportBatchItemId: record.exportBatchItemId,
    submittedByUserId: record.submittedByUserId,
    submittedByName: record.submittedByName,
    submittedByEmail: record.submittedByEmail,
    submittedDeviceCode: record.submittedDeviceCode,
    submittedDeviceName: record.submittedDeviceName,
    submittedAt: toDateTimeIso(record.submittedAt),
    siteLocation: record.siteLocation,
    siteRemark: record.siteRemark,
    photoEvidenceJson: record.photoEvidenceJson,
    reviewedByUserId: record.reviewedByUserId,
    reviewedByName: record.reviewedByName,
    reviewedAt: toDateTimeIso(record.reviewedAt),
    reviewComment: record.reviewComment,
    rejectReason: record.rejectReason,
    supplementRequest: record.supplementRequest,
    executedAt: toDateTimeIso(record.executedAt),
    executionStatus: record.executionStatus,
    executionResult: record.executionResult,
    inventoryMovementId: record.inventoryMovementId,
    relatedInventoryMovementIdsJson: record.relatedInventoryMovementIdsJson,
    createdAt: toDateTimeIso(record.createdAt),
    updatedAt: toDateTimeIso(record.updatedAt),
    voidedAt: toDateTimeIso(record.voidedAt),
    voidReason: record.voidReason,
    boundaryNote: PDA_WORK_REQUEST_BOUNDARY_NOTE,
  };
}

function ensureNotTerminal(existing) {
  if (TERMINAL_STATUSES.includes(existing.status)) {
    throw makeError(409, "PDA_WORK_REQUEST_CLOSED", "作业申请已进入终态，不能再次处理");
  }
}

function ensureStatus(existing, allowedStatuses, message) {
  ensureNotTerminal(existing);
  if (!allowedStatuses.includes(existing.status)) {
    throw makeError(409, "PDA_WORK_REQUEST_STATUS_INVALID", message);
  }
}

function buildPdaWorkRequestSupplementUpdate(existing, body = {}) {
  ensureStatus(existing, SUPPLEMENT_EDITABLE_STATUSES, "当前状态不允许补充资料");
  const update = {
    status: existing.status === "supplement_required" ? "submitted" : "submitted",
  };

  for (const field of ["siteRemark", "photoEvidenceJson", "description"]) {
    if (body[field] !== undefined) {
      update[field] = nullableText(body[field]);
    }
  }

  if (existing.status === "supplement_required") {
    if (body.quantity !== undefined) update.quantity = parseOptionalQuantity(body.quantity);
    if (body.warehouseLocation !== undefined) update.warehouseLocation = nullableText(body.warehouseLocation);
  }

  return update;
}

function buildPdaWorkRequestReviewUpdate({ existing, action, body = {}, user, now = new Date() }) {
  const common = {
    reviewedByUserId: user?.id || null,
    reviewedByName: user?.name || null,
    reviewedAt: now,
    reviewComment: nullableText(body.reviewComment),
  };

  if (action === "require-supplement") {
    ensureStatus(existing, ["submitted"], "只能对待审核作业申请要求补充");
    return {
      ...common,
      status: "supplement_required",
      supplementRequest: requiredText(body, "supplementRequest", "请填写补充要求"),
    };
  }

  if (action === "reject") {
    ensureStatus(existing, ["submitted", "supplement_required"], "只能驳回待审核或待补充作业申请");
    return {
      ...common,
      status: "rejected",
      rejectReason: requiredText(body, "rejectReason", "请填写驳回原因"),
    };
  }

  throw makeError(400, "VALIDATION_ERROR", "不支持的审核动作");
}

function buildPdaWorkRequestVoidUpdate(existing, body = {}, now = new Date()) {
  ensureStatus(existing, VOIDABLE_STATUSES, "当前状态不允许作废");
  return {
    status: "voided",
    voidedAt: now,
    voidReason: requiredText(body, "voidReason", "请填写作废原因"),
  };
}

function getExecutionQuantity(existing, body = {}) {
  return requirePositiveQuantity(
    body.confirmedQuantity !== undefined ? body.confirmedQuantity : existing.quantity,
    "请确认作业数量，数量必须是大于 0 的数字",
  );
}

function getExecutionUnit(existing, body = {}) {
  const unit = nullableText(body.confirmedUnit) || nullableText(existing.unit);
  if (!unit) {
    throw makeError(400, "PDA_WORK_REQUEST_UNIT_REQUIRED", "请确认作业单位");
  }
  return unit;
}

function getExecutionWarehouseLocation(existing, body = {}) {
  return nullableText(body.confirmedWarehouseLocation) || nullableText(existing.warehouseLocation) || nullableText(existing.siteLocation);
}

function validatePdaWorkRequestExecutionAllowed(existing, body = {}) {
  if (!existing) {
    throw makeError(404, "NOT_FOUND", "PDA 作业申请不存在");
  }
  if (!EXECUTABLE_STATUSES.includes(existing.status)) {
    throw makeError(409, "PDA_WORK_REQUEST_EXECUTION_STATUS_INVALID", "当前状态不能执行库存联动");
  }
  if (existing.workType === "query") {
    throw makeError(400, "PDA_WORK_REQUEST_QUERY_NOT_EXECUTABLE", "查询动作不允许执行库存联动");
  }
  if (!STOCK_WORK_TYPES.includes(existing.workType)) {
    throw makeError(400, "PDA_WORK_REQUEST_WORK_TYPE_NOT_SUPPORTED", "当前作业类型暂不支持审核通过执行");
  }
  if (existing.inventoryMovementId || ["success", "executed"].includes(existing.executionStatus) || existing.status === "executed") {
    throw makeError(409, "PDA_WORK_REQUEST_ALREADY_EXECUTED", "该申请已执行或不可重复执行");
  }
  if (!nullableText(existing.scanEventId)) {
    throw makeError(400, "PDA_WORK_REQUEST_SCAN_EVENT_REQUIRED", "该作业申请未关联扫码流水，不能执行库存联动");
  }
  getExecutionQuantity(existing, body);
  getExecutionUnit(existing, body);
  return true;
}

function buildExecutionRemark(request, body = {}) {
  const remark = nullableText(body.executionRemark) || nullableText(body.reviewComment);
  return [`由 PDA 作业申请 ${request.requestCode || request.id} 审核通过执行库存联动。`, remark].filter(Boolean).join(" ");
}

function buildPdaWorkRequestExecutionLinkPayload({ request, body = {}, user = {} }) {
  const stockLocation = getExecutionWarehouseLocation(request, body);
  const common = {
    reviewDepartment: user.department || "系统",
    remark: buildExecutionRemark(request, body),
    stockLocation,
  };

  if (request.workType === "inbound") {
    return common;
  }
  if (request.workType === "outsource_issue") {
    return {
      ...common,
      outsourcingOrderId: request.outsourcingOrderId || null,
      issueItemId: request.outsourcingIssueItemId || null,
    };
  }
  if (request.workType === "outsource_return") {
    return {
      ...common,
      inboundLocation: stockLocation,
      outsourcingOrderId: request.outsourcingOrderId || null,
      returnItemId: request.outsourcingReturnItemId || null,
    };
  }
  if (request.workType === "production_issue") {
    return {
      ...common,
      sourceStockLocation: stockLocation,
      productionRecordId: request.productionRecordId || null,
      inputItemId: request.productionInputItemId || null,
    };
  }
  if (request.workType === "production_output") {
    return {
      ...common,
      inboundLocation: stockLocation,
      productionRecordId: request.productionRecordId || null,
      outputItemId: request.productionOutputItemId || null,
    };
  }
  if (request.workType === "export_outbound") {
    return {
      ...common,
      exportBatchId: request.exportBatchId || null,
      exportBatchItemId: request.exportBatchItemId || null,
    };
  }

  throw makeError(400, "PDA_WORK_REQUEST_WORK_TYPE_NOT_SUPPORTED", "当前作业类型暂不支持审核通过执行");
}

function extractInventoryMovements(result = {}) {
  const movements = [];
  if (result.inventoryMovement?.id) movements.push(result.inventoryMovement);
  for (const movement of result.inventoryMovements || []) {
    if (movement?.id && !movements.some((item) => item.id === movement.id)) movements.push(movement);
  }
  for (const movement of result.generatedMovements || []) {
    if (movement?.id && !movements.some((item) => item.id === movement.id)) movements.push(movement);
  }
  return movements;
}

function buildPdaWorkRequestExecutionSuccessUpdate({ request, user, body = {}, result = {}, now = new Date() }) {
  const movements = extractInventoryMovements(result);
  if (!movements.length) {
    throw makeError(409, "PDA_WORK_REQUEST_NO_INVENTORY_MOVEMENT", "库存联动未返回库存流水，不能标记为已执行");
  }
  const quantity = getExecutionQuantity(request, body);
  const unit = getExecutionUnit(request, body);
  const location = getExecutionWarehouseLocation(request, body);
  const movementLabels = movements.map((movement) => movement.movementNo || movement.id).join("、");
  return {
    status: "executed",
    reviewedByUserId: user?.id || null,
    reviewedByName: user?.name || null,
    reviewedAt: now,
    reviewComment: nullableText(body.reviewComment),
    executedAt: now,
    executionStatus: "success",
    executionResult: `审核通过并执行成功；数量 ${quantity} ${unit}；库位 ${location || "-"}；库存流水 ${movementLabels}。`,
    inventoryMovementId: movements[0].id,
    relatedInventoryMovementIdsJson: JSON.stringify(movements.map((movement) => movement.id)),
  };
}

function buildPdaWorkRequestExecutionFailureUpdate({ user, body = {}, error, now = new Date() }) {
  const message = cleanText(error?.message) || "审核通过并执行库存联动失败";
  return {
    status: "failed",
    reviewedByUserId: user?.id || null,
    reviewedByName: user?.name || null,
    reviewedAt: now,
    reviewComment: nullableText(body.reviewComment),
    executedAt: now,
    executionStatus: "failed",
    executionResult: message,
  };
}

function buildPdaWorkRequestValidationFailureUpdate({ user, body = {}, error, now = new Date() }) {
  const message = cleanText(error?.message) || "执行前校验未通过，暂不能执行库存联动";
  return {
    reviewedByUserId: user?.id || null,
    reviewedByName: user?.name || null,
    reviewedAt: now,
    reviewComment: nullableText(body.reviewComment),
    executionStatus: "validation_failed",
    executionResult: message,
  };
}

function isPdaWorkRequestValidationFailureError(error) {
  return EXECUTION_VALIDATION_FAILURE_CODES.has(error?.code);
}

async function executePdaWorkRequestStockLink({ tx, request, confirmationId, linkPayload, currentUserId }) {
  if (request.workType === "inbound") {
    return linkInboundScanConfirmation({ db: tx, confirmationId, body: linkPayload, currentUserId });
  }
  if (request.workType === "outsource_issue") {
    return linkOutsourceIssueScanConfirmation({ db: tx, confirmationId, body: linkPayload, currentUserId });
  }
  if (request.workType === "outsource_return") {
    return linkOutsourceReturnScanConfirmation({ db: tx, confirmationId, body: linkPayload, currentUserId });
  }
  if (request.workType === "production_issue") {
    return linkProductionInputScanConfirmation({ db: tx, confirmationId, body: linkPayload, currentUserId });
  }
  if (request.workType === "production_output") {
    return linkProductionOutputScanConfirmation({ db: tx, confirmationId, body: linkPayload, currentUserId });
  }
  if (request.workType === "export_outbound") {
    return linkExportOutboundScanConfirmation({ db: tx, confirmationId, body: linkPayload, currentUserId });
  }
  throw makeError(400, "PDA_WORK_REQUEST_WORK_TYPE_NOT_SUPPORTED", "当前作业类型暂不支持审核通过执行");
}

function matchPdaWorkRequestRoute(path, apiPrefix) {
  const basePath = `${apiPrefix}/pda-work-requests`;
  if (path === basePath) return { type: "collection" };

  const actionMatch = path.match(new RegExp(`^${basePath}/([^/]+)/(supplement|void|reject|require-supplement|approve-and-execute)$`));
  if (actionMatch) return { type: "action", id: actionMatch[1], action: actionMatch[2] };

  const detailMatch = path.match(new RegExp(`^${basePath}/([^/]+)$`));
  if (detailMatch) return { type: "detail", id: detailMatch[1] };

  return null;
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function getNextPdaWorkRequestSequenceNo(tx, submittedAt) {
  const key = toDateKey(submittedAt);
  const rows = await tx.$queryRawUnsafe(
    'SELECT MAX(CAST(substr("requestCode", -6) AS INTEGER)) AS "maxSequenceNo" FROM "pda_work_requests" WHERE "requestCode" LIKE ?',
    `PDAREQ-${key}-%`,
  );
  return Number(rows[0]?.maxSequenceNo || 0) + 1;
}

async function findScanEvent(id) {
  if (!id) return null;
  return prisma.scanEvent.findUnique({ where: { id } });
}

async function findQrCode(payload, scanEvent) {
  if (payload.internalQrCodeId) {
    const found = await prisma.internalQrCode.findUnique({ where: { id: payload.internalQrCodeId } });
    if (found) return found;
  }
  if (payload.internalQrCode) {
    const found = await prisma.internalQrCode.findUnique({ where: { qrCode: payload.internalQrCode } });
    if (found) return found;
  }
  if (scanEvent?.qrCodeId) {
    return prisma.internalQrCode.findUnique({ where: { id: scanEvent.qrCodeId } });
  }
  return null;
}

async function listPdaWorkRequests(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildPdaWorkRequestSqlWhere(url);
  const [items, totals] = await Promise.all([
    prisma.$queryRawUnsafe(
      `SELECT r.* FROM "pda_work_requests" r ${where.sql} ${where.orderSql} LIMIT ? OFFSET ?`,
      ...where.params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS "count" FROM "pda_work_requests" r ${where.sql}`,
      ...where.params,
    ),
  ]);
  ok(res, {
    items: items.map(serializePdaWorkRequest),
    page,
    pageSize,
    total: Number(totals[0]?.count || 0),
  });
}

async function getPdaWorkRequest(req, res, id) {
  await requireLogin(req);
  const item = await prisma.pdaWorkRequest.findUnique({ where: { id } });
  if (!item) return fail(res, 404, "NOT_FOUND", "PDA 作业申请不存在");
  ok(res, serializePdaWorkRequest(item));
}

async function createPdaWorkRequest(req, res, readJson) {
  const user = await requireLogin(req);
  const payload = validatePdaWorkRequestCreatePayload(await readJson(req));
  const scanEvent = await findScanEvent(payload.scanEventId);
  if (payload.scanEventId && !scanEvent) {
    return fail(res, 404, "NOT_FOUND", "关联扫码流水不存在");
  }
  if (payload.scanEventId) {
    const existingOpenRequest = await prisma.pdaWorkRequest.findFirst({
      where: buildPdaWorkRequestDuplicateOpenWhere(payload),
      orderBy: { createdAt: "desc" },
    });
    if (existingOpenRequest) {
      return fail(res, 409, "PDA_WORK_REQUEST_DUPLICATE_OPEN", "该扫码流水已存在待处理作业申请", {
        existingRequestCode: existingOpenRequest.requestCode,
        existingRequestId: existingOpenRequest.id,
      });
    }
  }
  const qrCode = await findQrCode(payload, scanEvent);
  const now = new Date();

  const item = await prisma.$transaction(async (tx) => {
    const sequenceNo = await getNextPdaWorkRequestSequenceNo(tx, now);
    const requestCode = buildPdaWorkRequestCode(now, sequenceNo);
    return tx.pdaWorkRequest.create({
      data: buildPdaWorkRequestCreateData({
        requestCode,
        payload,
        user,
        scanEvent,
        qrCode,
        now,
      }),
    });
  });

  ok(res, serializePdaWorkRequest(item), "PDA 作业申请已提交，等待管理员审核");
}

async function updateSupplement(req, res, id, readJson) {
  await requireLogin(req);
  const existing = await prisma.pdaWorkRequest.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "PDA 作业申请不存在");
  const update = buildPdaWorkRequestSupplementUpdate(existing, await readJson(req));
  const item = await prisma.pdaWorkRequest.update({ where: { id }, data: update });
  ok(res, serializePdaWorkRequest(item), "PDA 作业申请补充资料已保存");
}

async function updateReviewAction(req, res, id, action, readJson) {
  const user = await requireLogin(req);
  const existing = await prisma.pdaWorkRequest.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "PDA 作业申请不存在");
  const update = buildPdaWorkRequestReviewUpdate({
    existing,
    action,
    body: await readJson(req),
    user,
    now: new Date(),
  });
  const item = await prisma.pdaWorkRequest.update({ where: { id }, data: update });
  ok(res, serializePdaWorkRequest(item), action === "reject" ? "PDA 作业申请已驳回" : "PDA 作业申请已要求补充");
}

async function voidPdaWorkRequest(req, res, id, readJson) {
  await requireLogin(req);
  const existing = await prisma.pdaWorkRequest.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "PDA 作业申请不存在");
  const update = buildPdaWorkRequestVoidUpdate(existing, await readJson(req), new Date());
  const item = await prisma.pdaWorkRequest.update({ where: { id }, data: update });
  ok(res, serializePdaWorkRequest(item), "PDA 作业申请已作废");
}

async function recordPdaWorkRequestExecutionFailure(id, user, body, error) {
  await prisma.pdaWorkRequest.updateMany({
    where: {
      id,
      status: { in: EXECUTABLE_STATUSES },
      inventoryMovementId: null,
    },
    data: buildPdaWorkRequestExecutionFailureUpdate({
      user,
      body,
      error,
      now: new Date(),
    }),
  });
}

async function recordPdaWorkRequestValidationFailure(id, user, body, error) {
  await prisma.pdaWorkRequest.updateMany({
    where: {
      id,
      status: { in: EXECUTABLE_STATUSES },
      inventoryMovementId: null,
    },
    data: buildPdaWorkRequestValidationFailureUpdate({
      user,
      body,
      error,
      now: new Date(),
    }),
  });
}

async function approveAndExecutePdaWorkRequest(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  let result;

  try {
    result = await prisma.$transaction(async (tx) => {
      const existing = await tx.pdaWorkRequest.findUnique({ where: { id } });
      validatePdaWorkRequestExecutionAllowed(existing, body);

      const confirmationId = await findOrConfirmScanEventConfirmationForPdaWorkRequest({
        db: tx,
        scanEventId: existing.scanEventId,
        requestCode: existing.requestCode || existing.id,
        reviewDepartment: user.department || "系统",
        reviewComment: body.reviewComment,
        user,
      });
      const linkPayload = buildPdaWorkRequestExecutionLinkPayload({ request: existing, body, user });
      const linkResult = await executePdaWorkRequestStockLink({
        tx,
        request: existing,
        confirmationId,
        linkPayload,
        currentUserId: user.id,
      });
      const update = buildPdaWorkRequestExecutionSuccessUpdate({
        request: existing,
        user,
        body,
        result: linkResult,
        now: new Date(),
      });
      const item = await tx.pdaWorkRequest.update({ where: { id }, data: update });
      return {
        item,
        linkResult,
        inventoryMovements: extractInventoryMovements(linkResult),
      };
    });
  } catch (error) {
    if (isPdaWorkRequestValidationFailureError(error)) {
      await recordPdaWorkRequestValidationFailure(id, user, body, error);
    } else if (error.code !== "NOT_FOUND" && error.code !== "PDA_WORK_REQUEST_EXECUTION_STATUS_INVALID" && error.code !== "PDA_WORK_REQUEST_ALREADY_EXECUTED") {
      await recordPdaWorkRequestExecutionFailure(id, user, body, error);
    }
    return fail(
      res,
      error.statusCode || 500,
      error.code || "PDA_WORK_REQUEST_EXECUTION_FAILED",
      error.message || "审核通过并执行库存联动失败",
    );
  }

  ok(res, {
    request: serializePdaWorkRequest(result.item),
    inventoryMovement: result.inventoryMovements[0] ? serializeInventoryMovement(result.inventoryMovements[0]) : null,
    inventoryMovements: result.inventoryMovements.map(serializeInventoryMovement),
    executionStatus: result.item.executionStatus,
    executionResult: result.item.executionResult,
  }, "PDA 作业申请已审核通过并执行库存联动");
}

async function handlePdaWorkRequestApi(req, res, path, url, readJson, apiPrefix) {
  const route = matchPdaWorkRequestRoute(path, apiPrefix);
  if (!route) return false;

  if (route.type === "collection") {
    if (req.method === "GET") return listPdaWorkRequests(req, res, url);
    if (req.method === "POST") return createPdaWorkRequest(req, res, readJson);
    return false;
  }

  if (route.type === "detail" && req.method === "GET") {
    return getPdaWorkRequest(req, res, route.id);
  }

  if (route.type === "action" && req.method === "PATCH") {
    if (route.action === "supplement") return updateSupplement(req, res, route.id, readJson);
    if (route.action === "approve-and-execute") return approveAndExecutePdaWorkRequest(req, res, route.id, readJson);
    if (route.action === "require-supplement" || route.action === "reject") {
      return updateReviewAction(req, res, route.id, route.action, readJson);
    }
    if (route.action === "void") return voidPdaWorkRequest(req, res, route.id, readJson);
  }

  return false;
}

module.exports = {
  PDA_WORK_REQUEST_BOUNDARY_NOTE,
  STOCK_WORK_TYPES,
  buildPdaWorkRequestCode,
  buildPdaWorkRequestCreateData,
  buildPdaWorkRequestDuplicateOpenWhere,
  buildPdaWorkRequestSqlWhere,
  buildPdaWorkRequestSupplementUpdate,
  buildPdaWorkRequestReviewUpdate,
  buildPdaWorkRequestVoidUpdate,
  buildPdaWorkRequestExecutionFailureUpdate,
  buildPdaWorkRequestExecutionLinkPayload,
  buildPdaWorkRequestExecutionSuccessUpdate,
  buildPdaWorkRequestValidationFailureUpdate,
  handlePdaWorkRequestApi,
  isPdaWorkRequestValidationFailureError,
  matchPdaWorkRequestRoute,
  serializePdaWorkRequest,
  validatePdaWorkRequestCreatePayload,
  validatePdaWorkRequestExecutionAllowed,
};
