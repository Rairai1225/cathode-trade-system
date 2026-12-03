const { randomUUID } = require("node:crypto");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { serializeInventoryMovement } = require("./p1-quantity-utils");
const { linkInboundScanConfirmation, markInboundLinkFailure } = require("./scan-inbound-link-service");
const {
  linkOutsourceIssueScanConfirmation,
  markOutsourceIssueLinkFailure,
} = require("./scan-outsource-issue-link-service");
const {
  linkOutsourceReturnScanConfirmation,
  markOutsourceReturnLinkFailure,
} = require("./scan-outsource-return-link-service");
const {
  linkProductionInputScanConfirmation,
  markProductionInputLinkFailure,
} = require("./scan-production-input-link-service");
const {
  linkProductionOutputScanConfirmation,
  markProductionOutputLinkFailure,
} = require("./scan-production-output-link-service");
const {
  linkExportOutboundScanConfirmation,
  markExportOutboundLinkFailure,
} = require("./scan-export-outbound-link-service");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const SCAN_EVENT_CONFIRMATION_BOUNDARY_NOTE =
  "扫码确认记录只记录人工复核过程，不生成库存流水，不更新二维码状态，不调用进口、外发、生产或出口确认接口。";

const CONFIRMATION_STATUSES = ["待确认", "已确认", "已驳回", "确认失败", "已取消"];
const CONFIRMATION_RESULTS = ["pending", "confirmed", "rejected", "failed", "cancelled"];
const REVIEW_DEPARTMENTS = ["仓库", "关务", "业务", "生产", "系统"];
const BUSINESS_MODULES = ["import", "outsourcing", "production", "export", "qr_state", "none"];

const SCAN_EVENT_CONFIRMATION_SELECT = `
SELECT
  c.*,
  s."eventCode" AS "eventCode",
  s."resultStatus" AS "scanResultStatus",
  s."confirmationStatus" AS "scanConfirmationStatus",
  q."qrCode" AS "linkedQrCode",
  u."name" AS "confirmedByName"
FROM "scan_event_confirmations" c
LEFT JOIN "scan_events" s ON s."id" = c."scanEventId"
LEFT JOIN "internal_qr_codes" q ON q."id" = c."qrCodeId"
LEFT JOIN "users" u ON u."id" = c."confirmedById"
`;

const SCAN_EVENT_FOR_CONFIRMATION_SELECT = `
SELECT
  s.*,
  q."status" AS "currentQrStatus"
FROM "scan_events" s
LEFT JOIN "internal_qr_codes" q ON q."id" = s."qrCodeId"
`;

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

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function nullableText(value) {
  const text = cleanText(value);
  return text || null;
}

function requiredString(body, field, message) {
  const value = cleanText(body[field]);
  if (!value) {
    const error = new Error(message);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function makeError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function parseOptionalDateTime(value, label) {
  if (value === undefined || value === null || value === "") return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    const error = new Error(`${label}格式不正确`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return date;
}

function toDateTimeIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function toDateKey(value, label = "确认日期") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    const error = new Error(`${label}格式不正确`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function buildScanEventConfirmationCode(confirmedAt, sequenceNo) {
  const sequence = Number(sequenceNo);
  if (!Number.isInteger(sequence) || sequence < 1) {
    const error = new Error("流水号必须是大于 0 的整数");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return `SECONF-${toDateKey(confirmedAt)}-${String(sequence).padStart(6, "0")}`;
}

function normalizeQrCode(value) {
  return cleanText(value).toUpperCase();
}

function normalizeActionCode(value) {
  return cleanText(value).toLowerCase();
}

function validateStatus(value, allowed, label) {
  const text = cleanText(value);
  if (!allowed.includes(text)) {
    const error = new Error(`${label}必须是 ${allowed.join(" / ")}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return text;
}

function validateScanEventConfirmationCreatePayload(body = {}) {
  return {
    scanEventId: requiredString(body, "scanEventId", "请选择扫码事件"),
    reviewDepartment: nullableText(body.reviewDepartment) || "系统",
    businessModule: nullableText(body.businessModule),
    businessRecordId: nullableText(body.businessRecordId),
    businessRecordNoSnapshot: nullableText(body.businessRecordNoSnapshot),
    afterQrStatus: nullableText(body.afterQrStatus),
    remark: nullableText(body.remark),
  };
}

function validateConfirmationActionPayload(action, body = {}) {
  const payload = {
    reviewDepartment: nullableText(body.reviewDepartment),
    remark: nullableText(body.remark),
  };
  if (action === "reject") {
    payload.rejectReason = requiredString(body, "rejectReason", "请填写驳回原因");
  }
  if (action === "fail") {
    payload.failureReason = requiredString(body, "failureReason", "请填写确认失败原因");
  }
  if (action === "cancel") {
    payload.cancelReason = nullableText(body.cancelReason) || nullableText(body.remark);
    if (!payload.cancelReason) {
      const error = new Error("请填写取消原因");
      error.statusCode = 400;
      error.code = "VALIDATION_ERROR";
      throw error;
    }
  }
  return payload;
}

function resolveBusinessModule(scanEvent, override) {
  if (override) return override;
  if (scanEvent.importBatchId) return "import";
  if (scanEvent.outsourcingOrderId) return "outsourcing";
  if (scanEvent.productionRecordId) return "production";
  if (scanEvent.exportBatchId) return "export";
  if (["freeze", "unfreeze", "void"].includes(scanEvent.actionCode)) return "qr_state";
  return "none";
}

function resolveBusinessRecordId(scanEvent, businessModule, override) {
  if (override) return override;
  if (businessModule === "import") return scanEvent.importBatchId || null;
  if (businessModule === "outsourcing") return scanEvent.outsourcingOrderId || null;
  if (businessModule === "production") return scanEvent.productionRecordId || null;
  if (businessModule === "export") return scanEvent.exportBatchId || null;
  return null;
}

function buildScanEventConfirmationSnapshot(scanEvent, payload) {
  const businessModule = resolveBusinessModule(scanEvent, payload.businessModule);
  return {
    scanEventId: scanEvent.id,
    qrCodeId: scanEvent.qrCodeId || null,
    qrCode: scanEvent.qrCode,
    actionCode: scanEvent.actionCode,
    actionName: scanEvent.actionName,
    confirmationStatus: "待确认",
    confirmationResult: "pending",
    reviewDepartment: payload.reviewDepartment || "系统",
    confirmedById: null,
    confirmedByNameSnapshot: null,
    confirmedAt: null,
    beforeQrStatus: scanEvent.beforeStatus || scanEvent.currentQrStatus || null,
    afterQrStatus: payload.afterQrStatus || scanEvent.afterStatus || null,
    inventoryMovementId: null,
    inventoryMovementNo: null,
    businessModule,
    businessRecordId: resolveBusinessRecordId(scanEvent, businessModule, payload.businessRecordId),
    businessRecordNoSnapshot: payload.businessRecordNoSnapshot || null,
    failureReason: null,
    rejectReason: null,
    rollbackNote: null,
    remark: payload.remark || null,
  };
}

function buildScanEventConfirmationSqlWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const qrCode = normalizeQrCode(url.searchParams.get("qrCode"));
  const actionCode = normalizeActionCode(url.searchParams.get("actionCode"));
  const createdAtFrom = parseOptionalDateTime(url.searchParams.get("createdAtFrom"), "开始时间");
  const createdAtTo = parseOptionalDateTime(url.searchParams.get("createdAtTo"), "结束时间");
  const clauses = [];
  const params = [];

  if (keyword) {
    clauses.push(`(
      c."confirmationCode" LIKE ? OR c."qrCode" LIKE ? OR c."actionCode" LIKE ? OR c."actionName" LIKE ?
      OR c."reviewDepartment" LIKE ? OR c."businessModule" LIKE ? OR c."businessRecordNoSnapshot" LIKE ?
      OR c."rejectReason" LIKE ? OR c."failureReason" LIKE ? OR c."remark" LIKE ?
    )`);
    params.push(...Array(10).fill(`%${keyword}%`));
  }
  for (const [field, value] of [
    ["scanEventId", cleanText(url.searchParams.get("scanEventId"))],
    ["qrCode", qrCode],
    ["qrCodeId", cleanText(url.searchParams.get("qrCodeId"))],
    ["actionCode", actionCode],
    ["confirmationStatus", cleanText(url.searchParams.get("confirmationStatus"))],
    ["confirmationResult", cleanText(url.searchParams.get("confirmationResult"))],
    ["reviewDepartment", cleanText(url.searchParams.get("reviewDepartment"))],
    ["confirmedById", cleanText(url.searchParams.get("confirmedById"))],
    ["businessModule", cleanText(url.searchParams.get("businessModule"))],
    ["businessRecordId", cleanText(url.searchParams.get("businessRecordId"))],
  ]) {
    if (value) {
      clauses.push(`c."${field}" = ?`);
      params.push(value);
    }
  }
  if (createdAtFrom) {
    clauses.push('c."createdAt" >= ?');
    params.push(createdAtFrom.toISOString());
  }
  if (createdAtTo) {
    clauses.push('c."createdAt" <= ?');
    params.push(createdAtTo.toISOString());
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

function matchScanEventConfirmationRoute(path, apiPrefix) {
  const basePath = `${apiPrefix}/scan-event-confirmations`;
  const linkInboundMatch = path.match(new RegExp(`^${basePath}/([^/]+)/link-inbound$`));
  if (linkInboundMatch) return { type: "link-inbound", id: linkInboundMatch[1] };
  const linkOutsourceIssueMatch = path.match(new RegExp(`^${basePath}/([^/]+)/link-outsource-issue$`));
  if (linkOutsourceIssueMatch) return { type: "link-outsource-issue", id: linkOutsourceIssueMatch[1] };
  const linkOutsourceReturnMatch = path.match(new RegExp(`^${basePath}/([^/]+)/link-outsource-return$`));
  if (linkOutsourceReturnMatch) return { type: "link-outsource-return", id: linkOutsourceReturnMatch[1] };
  const linkProductionInputMatch = path.match(new RegExp(`^${basePath}/([^/]+)/link-production-input$`));
  if (linkProductionInputMatch) return { type: "link-production-input", id: linkProductionInputMatch[1] };
  const linkProductionOutputMatch = path.match(new RegExp(`^${basePath}/([^/]+)/link-production-output$`));
  if (linkProductionOutputMatch) return { type: "link-production-output", id: linkProductionOutputMatch[1] };
  const linkExportOutboundMatch = path.match(new RegExp(`^${basePath}/([^/]+)/link-export-outbound$`));
  if (linkExportOutboundMatch) return { type: "link-export-outbound", id: linkExportOutboundMatch[1] };

  const actionMatch = path.match(new RegExp(`^${basePath}/([^/]+)/(confirm|reject|fail|cancel)$`));
  if (actionMatch) return { type: "action", id: actionMatch[1], action: actionMatch[2] };

  const detailMatch = path.match(new RegExp(`^${basePath}/([^/]+)$`));
  if (detailMatch) return { type: "detail", id: detailMatch[1] };

  return null;
}

function serializeScanEventConfirmation(row) {
  return {
    id: row.id,
    value: row.id,
    label: [row.confirmationCode, row.qrCode, row.actionName].filter(Boolean).join(" / "),
    confirmationCode: row.confirmationCode,
    scanEventId: row.scanEventId,
    qrCodeId: row.qrCodeId,
    qrCode: row.qrCode,
    actionCode: row.actionCode,
    actionName: row.actionName,
    confirmationStatus: row.confirmationStatus,
    confirmationResult: row.confirmationResult,
    reviewDepartment: row.reviewDepartment,
    confirmedById: row.confirmedById,
    confirmedByNameSnapshot: row.confirmedByNameSnapshot,
    confirmedAt: toDateTimeIso(row.confirmedAt),
    beforeQrStatus: row.beforeQrStatus,
    afterQrStatus: row.afterQrStatus,
    inventoryMovementId: row.inventoryMovementId,
    inventoryMovementNo: row.inventoryMovementNo,
    businessModule: row.businessModule,
    businessRecordId: row.businessRecordId,
    businessRecordNoSnapshot: row.businessRecordNoSnapshot,
    failureReason: row.failureReason,
    rejectReason: row.rejectReason,
    rollbackNote: row.rollbackNote,
    remark: row.remark,
    createdAt: toDateTimeIso(row.createdAt),
    updatedAt: toDateTimeIso(row.updatedAt),
    scanEvent: row.scanEventId
      ? {
          id: row.scanEventId,
          eventCode: row.eventCode,
          resultStatus: row.scanResultStatus,
          confirmationStatus: row.scanConfirmationStatus,
        }
      : null,
    qrCodeLedger: row.qrCodeId ? { id: row.qrCodeId, qrCode: row.linkedQrCode || row.qrCode } : null,
    confirmedBy: row.confirmedById ? { id: row.confirmedById, name: row.confirmedByName || row.confirmedByNameSnapshot } : null,
    boundaryNote: SCAN_EVENT_CONFIRMATION_BOUNDARY_NOTE,
  };
}

function validateConfirmationActionAllowed(existing, action) {
  if (["已驳回", "确认失败", "已取消"].includes(existing.confirmationStatus)) {
    const error = new Error("确认记录已进入终态，不能再次处理");
    error.statusCode = 409;
    error.code = "CONFIRMATION_ALREADY_CLOSED";
    throw error;
  }
  if (action === "fail" && existing.confirmationStatus === "已确认") {
    return;
  }
  if (existing.confirmationStatus !== "待确认") {
    const error = new Error("只能处理待确认的扫码确认记录");
    error.statusCode = 409;
    error.code = "CONFIRMATION_STATUS_INVALID";
    throw error;
  }
}

function resolveReviewDepartment(existing, payload, user) {
  return payload.reviewDepartment || existing.reviewDepartment || user.department || "系统";
}

function buildConfirmationActionUpdate({ existing, action, body = {}, user, now = new Date() }) {
  validateConfirmationActionAllowed(existing, action);
  const payload = validateConfirmationActionPayload(action, body);
  const common = {
    reviewDepartment: resolveReviewDepartment(existing, payload, user),
    confirmedById: user.id,
    confirmedByNameSnapshot: user.name,
    confirmedAt: now,
  };

  if (action === "confirm") {
    return {
      ...common,
      confirmationStatus: "已确认",
      confirmationResult: "confirmed",
      scanEventConfirmationStatus: "已确认",
      ...(payload.remark ? { remark: payload.remark } : {}),
    };
  }
  if (action === "reject") {
    return {
      ...common,
      confirmationStatus: "已驳回",
      confirmationResult: "rejected",
      scanEventConfirmationStatus: "已驳回",
      rejectReason: payload.rejectReason,
      ...(payload.remark ? { remark: payload.remark } : {}),
    };
  }
  if (action === "fail") {
    return {
      ...common,
      confirmationStatus: "确认失败",
      confirmationResult: "failed",
      scanEventConfirmationStatus: "确认失败",
      failureReason: payload.failureReason,
      ...(payload.remark ? { remark: payload.remark } : {}),
    };
  }
  if (action === "cancel") {
    return {
      ...common,
      confirmationStatus: "已取消",
      confirmationResult: "cancelled",
      scanEventConfirmationStatus: "已取消",
      remark: payload.cancelReason,
    };
  }
  const error = new Error("不支持的确认动作");
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function getNextConfirmationSequenceNo(tx, confirmedAt) {
  const key = toDateKey(confirmedAt);
  const rows = await tx.$queryRawUnsafe(
    'SELECT MAX(CAST(substr("confirmationCode", -6) AS INTEGER)) AS "maxSequenceNo" FROM "scan_event_confirmations" WHERE "confirmationCode" LIKE ?',
    `SECONF-${key}-%`,
  );
  return Number(rows[0]?.maxSequenceNo || 0) + 1;
}

async function findScanEventForConfirmation(id) {
  const rows = await prisma.$queryRawUnsafe(`${SCAN_EVENT_FOR_CONFIRMATION_SELECT} WHERE s."id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function findScanEventForConfirmationWithDb(db, id) {
  const rows = await db.$queryRawUnsafe(`${SCAN_EVENT_FOR_CONFIRMATION_SELECT} WHERE s."id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function findConfirmationById(id) {
  const rows = await prisma.$queryRawUnsafe(`${SCAN_EVENT_CONFIRMATION_SELECT} WHERE c."id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function findConfirmationByScanEventId(scanEventId) {
  const rows = await prisma.$queryRawUnsafe('SELECT "id" FROM "scan_event_confirmations" WHERE "scanEventId" = ? LIMIT 1', scanEventId);
  return rows[0] || null;
}

async function findConfirmationByScanEventIdWithDb(db, scanEventId) {
  const rows = await db.$queryRawUnsafe(
    'SELECT "id", "scanEventId", "confirmationStatus", "confirmationResult", "reviewDepartment" FROM "scan_event_confirmations" WHERE "scanEventId" = ? LIMIT 1',
    scanEventId,
  );
  return rows[0] || null;
}

async function listScanEventConfirmations(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildScanEventConfirmationSqlWhere(url);
  const [items, totals] = await Promise.all([
    prisma.$queryRawUnsafe(
      `${SCAN_EVENT_CONFIRMATION_SELECT} ${where.sql} ORDER BY c."createdAt" DESC LIMIT ? OFFSET ?`,
      ...where.params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS "count" FROM "scan_event_confirmations" c ${where.sql}`,
      ...where.params,
    ),
  ]);
  ok(res, {
    items: items.map(serializeScanEventConfirmation),
    page,
    pageSize,
    total: Number(totals[0]?.count || 0),
  });
}

async function listScanEventConfirmationOptions(req, res) {
  await requireLogin(req);
  ok(res, {
    confirmationStatuses: CONFIRMATION_STATUSES,
    confirmationResults: CONFIRMATION_RESULTS,
    reviewDepartments: REVIEW_DEPARTMENTS,
    businessModules: BUSINESS_MODULES,
  });
}

async function getScanEventConfirmation(req, res, id) {
  await requireLogin(req);
  const item = await findConfirmationById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "扫码确认记录不存在");
  ok(res, serializeScanEventConfirmation(item));
}

async function insertConfirmation(tx, confirmationCode, snapshot) {
  const fields = [
    "id",
    "confirmationCode",
    "scanEventId",
    "qrCodeId",
    "qrCode",
    "actionCode",
    "actionName",
    "confirmationStatus",
    "confirmationResult",
    "reviewDepartment",
    "confirmedById",
    "confirmedByNameSnapshot",
    "confirmedAt",
    "beforeQrStatus",
    "afterQrStatus",
    "inventoryMovementId",
    "inventoryMovementNo",
    "businessModule",
    "businessRecordId",
    "businessRecordNoSnapshot",
    "failureReason",
    "rejectReason",
    "rollbackNote",
    "remark",
    "updatedAt",
  ];
  const params = [
    randomUUID(),
    confirmationCode,
    snapshot.scanEventId,
    snapshot.qrCodeId,
    snapshot.qrCode,
    snapshot.actionCode,
    snapshot.actionName,
    snapshot.confirmationStatus,
    snapshot.confirmationResult,
    snapshot.reviewDepartment,
    snapshot.confirmedById,
    snapshot.confirmedByNameSnapshot,
    toDateTimeIso(snapshot.confirmedAt),
    snapshot.beforeQrStatus,
    snapshot.afterQrStatus,
    snapshot.inventoryMovementId,
    snapshot.inventoryMovementNo,
    snapshot.businessModule,
    snapshot.businessRecordId,
    snapshot.businessRecordNoSnapshot,
    snapshot.failureReason,
    snapshot.rejectReason,
    snapshot.rollbackNote,
    snapshot.remark,
    new Date().toISOString(),
  ];
  await tx.$executeRawUnsafe(
    `INSERT INTO "scan_event_confirmations" (${fields.map((field) => `"${field}"`).join(", ")}) VALUES (${fields.map(() => "?").join(", ")})`,
    ...params,
  );
  return params[0];
}

async function findOrCreateScanEventConfirmationForScanEvent({
  db,
  scanEventId,
  reviewDepartment = "系统",
  remark = null,
  now = new Date(),
}) {
  const existing = await findConfirmationByScanEventIdWithDb(db, scanEventId);
  if (existing?.id) return existing.id;

  const scanEvent = await findScanEventForConfirmationWithDb(db, scanEventId);
  if (!scanEvent) {
    throw makeError(404, "SCAN_EVENT_NOT_FOUND", "关联扫码流水不存在，不能执行库存联动");
  }

  const snapshot = buildScanEventConfirmationSnapshot(scanEvent, {
    reviewDepartment,
    remark,
  });
  const sequenceNo = await getNextConfirmationSequenceNo(db, now);
  const confirmationCode = buildScanEventConfirmationCode(now, sequenceNo);
  const insertedId = await insertConfirmation(db, confirmationCode, snapshot);
  await db.$executeRawUnsafe(
    'UPDATE "scan_events" SET "confirmationStatus" = ?, "updatedAt" = ? WHERE "id" = ?',
    "待确认",
    now.toISOString(),
    snapshot.scanEventId,
  );
  return insertedId;
}

function buildPdaApprovalConfirmationRemark({ requestCode, reviewComment }) {
  const source = `由 PDA 作业申请 ${requestCode || "-"} 审核通过并执行时自动确认。`;
  const comment = nullableText(reviewComment);
  return comment ? `${source}${comment}` : source;
}

function isConfirmedScanEventConfirmation(record) {
  if (!record) return false;
  return record.confirmationStatus === "已确认" && record.confirmationResult === "confirmed";
}

function isPendingScanEventConfirmation(record) {
  if (!record) return false;
  return record.confirmationStatus === "待确认" && record.confirmationResult === "pending";
}

async function confirmExistingScanEventConfirmationForPdaWorkRequest({
  db,
  existing,
  requestCode,
  reviewDepartment = "系统",
  reviewComment = null,
  user,
  now = new Date(),
}) {
  const update = buildConfirmationActionUpdate({
    existing: {
      ...existing,
      reviewDepartment: existing.reviewDepartment || reviewDepartment,
    },
    action: "confirm",
    body: {
      remark: buildPdaApprovalConfirmationRemark({ requestCode, reviewComment }),
    },
    user,
    now,
  });
  const fields = buildActionUpdateFields(update);
  await db.$executeRawUnsafe(
    `UPDATE "scan_event_confirmations" SET ${fields.fieldNames.map((field) => `"${field}" = ?`).join(", ")} WHERE "id" = ?`,
    ...fields.values,
    existing.id,
  );
  await db.$executeRawUnsafe(
    'UPDATE "scan_events" SET "confirmationStatus" = ?, "updatedAt" = ? WHERE "id" = ?',
    update.scanEventConfirmationStatus,
    now.toISOString(),
    existing.scanEventId,
  );
  return existing.id;
}

async function createConfirmedScanEventConfirmationForPdaWorkRequest({
  db,
  scanEvent,
  requestCode,
  reviewDepartment = "系统",
  reviewComment = null,
  user,
  now = new Date(),
}) {
  const snapshot = {
    ...buildScanEventConfirmationSnapshot(scanEvent, {
      reviewDepartment,
      remark: buildPdaApprovalConfirmationRemark({ requestCode, reviewComment }),
    }),
    confirmationStatus: "已确认",
    confirmationResult: "confirmed",
    confirmedById: user?.id || null,
    confirmedByNameSnapshot: user?.name || null,
    confirmedAt: now,
  };
  const sequenceNo = await getNextConfirmationSequenceNo(db, now);
  const confirmationCode = buildScanEventConfirmationCode(now, sequenceNo);
  const insertedId = await insertConfirmation(db, confirmationCode, snapshot);
  await db.$executeRawUnsafe(
    'UPDATE "scan_events" SET "confirmationStatus" = ?, "updatedAt" = ? WHERE "id" = ?',
    "已确认",
    now.toISOString(),
    snapshot.scanEventId,
  );
  return insertedId;
}

async function findOrConfirmScanEventConfirmationForPdaWorkRequest({
  db,
  scanEventId,
  requestCode,
  reviewDepartment = "系统",
  reviewComment = null,
  user,
  now = new Date(),
}) {
  const existing = await findConfirmationByScanEventIdWithDb(db, scanEventId);
  if (isConfirmedScanEventConfirmation(existing)) return existing.id;
  if (isPendingScanEventConfirmation(existing)) {
    return confirmExistingScanEventConfirmationForPdaWorkRequest({
      db,
      existing,
      requestCode,
      reviewDepartment,
      reviewComment,
      user,
      now,
    });
  }
  if (existing?.id) {
    throw makeError(409, "PDA_WORK_REQUEST_CONFIRMATION_NOT_CONFIRMABLE", "扫码确认记录已驳回或不可确认，不能执行库存联动");
  }

  const scanEvent = await findScanEventForConfirmationWithDb(db, scanEventId);
  if (!scanEvent) {
    throw makeError(404, "SCAN_EVENT_NOT_FOUND", "关联扫码流水不存在，不能执行库存联动");
  }
  return createConfirmedScanEventConfirmationForPdaWorkRequest({
    db,
    scanEvent,
    requestCode,
    reviewDepartment,
    reviewComment,
    user,
    now,
  });
}

async function createScanEventConfirmation(req, res, readJson) {
  await requireLogin(req);
  const payload = validateScanEventConfirmationCreatePayload(await readJson(req));
  const scanEvent = await findScanEventForConfirmation(payload.scanEventId);
  if (!scanEvent) return fail(res, 404, "NOT_FOUND", "扫码事件不存在");
  const existing = await findConfirmationByScanEventId(payload.scanEventId);
  if (existing) {
    return fail(res, 409, "CONFIRMATION_EXISTS", "该扫码事件已有确认记录");
  }
  const snapshot = buildScanEventConfirmationSnapshot(scanEvent, payload);
  const id = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const sequenceNo = await getNextConfirmationSequenceNo(tx, now);
    const confirmationCode = buildScanEventConfirmationCode(now, sequenceNo);
    const insertedId = await insertConfirmation(tx, confirmationCode, snapshot);
    await tx.$executeRawUnsafe(
      'UPDATE "scan_events" SET "confirmationStatus" = ?, "updatedAt" = ? WHERE "id" = ?',
      "待确认",
      new Date().toISOString(),
      snapshot.scanEventId,
    );
    return insertedId;
  });
  const item = await findConfirmationById(id);
  ok(res, serializeScanEventConfirmation(item), "扫码确认记录已创建");
}

function buildActionUpdateFields(update) {
  const fieldNames = [
    "confirmationStatus",
    "confirmationResult",
    "reviewDepartment",
    "confirmedById",
    "confirmedByNameSnapshot",
    "confirmedAt",
  ];
  for (const optionalField of ["remark", "rejectReason", "failureReason"]) {
    if (Object.hasOwn(update, optionalField)) {
      fieldNames.push(optionalField);
    }
  }
  fieldNames.push("updatedAt");
  const values = fieldNames.map((field) => {
    if (field === "confirmedAt") return toDateTimeIso(update.confirmedAt);
    if (field === "updatedAt") return new Date().toISOString();
    return update[field];
  });
  return { fieldNames, values };
}

async function updateConfirmationAction(req, res, id, action, readJson) {
  const user = await requireLogin(req);
  const existing = await findConfirmationById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "扫码确认记录不存在");
  const update = buildConfirmationActionUpdate({
    existing,
    action,
    body: await readJson(req),
    user,
    now: new Date(),
  });
  await prisma.$transaction(async (tx) => {
    const fields = buildActionUpdateFields(update);
    await tx.$executeRawUnsafe(
      `UPDATE "scan_event_confirmations" SET ${fields.fieldNames.map((field) => `"${field}" = ?`).join(", ")} WHERE "id" = ?`,
      ...fields.values,
      id,
    );
    await tx.$executeRawUnsafe(
      'UPDATE "scan_events" SET "confirmationStatus" = ?, "updatedAt" = ? WHERE "id" = ?',
      update.scanEventConfirmationStatus,
      new Date().toISOString(),
      existing.scanEventId,
    );
  });
  const item = await findConfirmationById(id);
  ok(res, serializeScanEventConfirmation(item), "扫码确认记录已更新");
}

async function linkInboundScanEventConfirmation(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  let result;
  try {
    result = await prisma.$transaction((tx) =>
      linkInboundScanConfirmation({
        db: tx,
        confirmationId: id,
        body,
        currentUserId: user.id,
      })
    );
  } catch (error) {
    if (!error.statusCode) {
      await markInboundLinkFailure(prisma, id, error.message || "原料入库联动失败");
    }
    throw error;
  }

  const confirmation = await findConfirmationById(id);
  ok(res, {
    confirmation: serializeScanEventConfirmation(confirmation),
    inventoryMovement: serializeInventoryMovement(result.inventoryMovement),
    qrCode: {
      id: result.qrCode.id,
      qrCode: result.qrCode.qrCode,
      objectTypeCode: result.qrCode.objectTypeCode,
      objectTypeName: result.qrCode.objectTypeName,
      status: result.qrCode.status,
      importBatchId: result.qrCode.importBatchId,
      materialId: result.qrCode.materialId,
      manualId: result.qrCode.manualId,
    },
  }, "原料入库联动完成：已生成库存流水并更新二维码状态。");
}

async function linkOutsourceIssueScanEventConfirmation(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  let result;
  try {
    result = await prisma.$transaction((tx) =>
      linkOutsourceIssueScanConfirmation({
        db: tx,
        confirmationId: id,
        body,
        currentUserId: user.id,
      })
    );
  } catch (error) {
    if (!error.statusCode) {
      await markOutsourceIssueLinkFailure(prisma, id, error.message || "外发出库联动失败");
    }
    throw error;
  }

  const confirmation = await findConfirmationById(id);
  ok(res, {
    confirmation: serializeScanEventConfirmation(confirmation),
    inventoryMovement: serializeInventoryMovement(result.inventoryMovement),
    qrCode: {
      id: result.qrCode.id,
      qrCode: result.qrCode.qrCode,
      objectTypeCode: result.qrCode.objectTypeCode,
      objectTypeName: result.qrCode.objectTypeName,
      status: result.qrCode.status,
      materialId: result.qrCode.materialId,
      manualId: result.qrCode.manualId,
    },
    outsourcingOrder: {
      id: result.outsourcingOrder.id,
      outsourcingNo: result.outsourcingOrder.outsourcingNo,
      status: result.outsourcingOrder.status,
    },
    issueItem: {
      id: result.issueItem.id,
      materialId: result.issueItem.materialId,
      issueQuantity: result.issueItem.issueQuantity,
      unit: result.issueItem.unit,
    },
  }, "外发出库联动完成：已生成库存流水并更新二维码状态。");
}

async function linkOutsourceReturnScanEventConfirmation(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  let result;
  try {
    result = await prisma.$transaction((tx) =>
      linkOutsourceReturnScanConfirmation({
        db: tx,
        confirmationId: id,
        body,
        currentUserId: user.id,
      })
    );
  } catch (error) {
    if (!error.statusCode) {
      await markOutsourceReturnLinkFailure(prisma, id, error.message || "返还入库联动失败");
    }
    throw error;
  }

  const confirmation = await findConfirmationById(id);
  ok(res, {
    confirmation: serializeScanEventConfirmation(confirmation),
    inventoryMovement: serializeInventoryMovement(result.inventoryMovement),
    qrCode: {
      id: result.qrCode.id,
      qrCode: result.qrCode.qrCode,
      objectTypeCode: result.qrCode.objectTypeCode,
      objectTypeName: result.qrCode.objectTypeName,
      status: result.qrCode.status,
      productItemId: result.qrCode.productItemId,
      manualId: result.qrCode.manualId,
    },
    outsourcingOrder: {
      id: result.outsourcingOrder.id,
      outsourcingNo: result.outsourcingOrder.outsourcingNo,
      status: result.outsourcingOrder.status,
    },
    returnItem: {
      id: result.returnItem.id,
      productItemId: result.returnItem.productItemId,
      returnQuantity: result.returnItem.returnQuantity,
      unit: result.returnItem.unit,
    },
  }, "返还入库联动完成：已生成库存流水并更新二维码状态。");
}

async function linkProductionInputScanEventConfirmation(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  let result;
  try {
    result = await prisma.$transaction((tx) =>
      linkProductionInputScanConfirmation({
        db: tx,
        confirmationId: id,
        body,
        currentUserId: user.id,
      })
    );
  } catch (error) {
    if (!error.statusCode) {
      await markProductionInputLinkFailure(prisma, id, error.message || "生产领用联动失败");
    }
    throw error;
  }

  const confirmation = await findConfirmationById(id);
  ok(res, {
    confirmation: serializeScanEventConfirmation(confirmation),
    inventoryMovement: serializeInventoryMovement(result.inventoryMovement),
    qrCode: {
      id: result.qrCode.id,
      qrCode: result.qrCode.qrCode,
      objectTypeCode: result.qrCode.objectTypeCode,
      objectTypeName: result.qrCode.objectTypeName,
      status: result.qrCode.status,
      materialId: result.qrCode.materialId,
      productItemId: result.qrCode.productItemId,
      manualId: result.qrCode.manualId,
    },
    productionRecord: {
      id: result.productionRecord.id,
      productionNo: result.productionRecord.productionNo,
      status: result.productionRecord.status,
    },
    inputItem: {
      id: result.inputItem.id,
      itemKind: result.inputItem.itemKind,
      materialId: result.inputItem.materialId,
      productItemId: result.inputItem.productItemId,
      inputQuantity: result.inputItem.inputQuantity,
      unit: result.inputItem.unit,
    },
  }, "生产领用联动完成：已生成库存流水并更新二维码状态。");
}

async function linkProductionOutputScanEventConfirmation(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  let result;
  try {
    result = await prisma.$transaction((tx) =>
      linkProductionOutputScanConfirmation({
        db: tx,
        confirmationId: id,
        body,
        currentUserId: user.id,
      })
    );
  } catch (error) {
    if (!error.statusCode) {
      await markProductionOutputLinkFailure(prisma, id, error.message || "生产产出联动失败");
    }
    throw error;
  }

  const confirmation = await findConfirmationById(id);
  ok(res, {
    confirmation: serializeScanEventConfirmation(confirmation),
    inventoryMovement: serializeInventoryMovement(result.inventoryMovement),
    qrCode: {
      id: result.qrCode.id,
      qrCode: result.qrCode.qrCode,
      objectTypeCode: result.qrCode.objectTypeCode,
      objectTypeName: result.qrCode.objectTypeName,
      status: result.qrCode.status,
      productItemId: result.qrCode.productItemId,
      manualId: result.qrCode.manualId,
    },
    productionRecord: {
      id: result.productionRecord.id,
      productionNo: result.productionRecord.productionNo,
      status: result.productionRecord.status,
    },
    outputItem: {
      id: result.outputItem.id,
      productItemId: result.outputItem.productItemId,
      outputQuantity: result.outputItem.outputQuantity,
      unit: result.outputItem.unit,
    },
  }, "生产产出联动完成：已生成库存流水并更新二维码状态。");
}

async function linkExportOutboundScanEventConfirmation(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  let result;
  try {
    result = await prisma.$transaction((tx) =>
      linkExportOutboundScanConfirmation({
        db: tx,
        confirmationId: id,
        body,
        currentUserId: user.id,
      })
    );
  } catch (error) {
    if (!error.statusCode) {
      await markExportOutboundLinkFailure(prisma, id, error.message || "出口出库联动失败");
    }
    throw error;
  }

  const confirmation = await findConfirmationById(id);
  ok(res, {
    confirmation: serializeScanEventConfirmation(confirmation),
    inventoryMovement: serializeInventoryMovement(result.inventoryMovement),
    qrCode: {
      id: result.qrCode.id,
      qrCode: result.qrCode.qrCode,
      objectTypeCode: result.qrCode.objectTypeCode,
      objectTypeName: result.qrCode.objectTypeName,
      status: result.qrCode.status,
      productItemId: result.qrCode.productItemId,
      manualId: result.qrCode.manualId,
    },
    exportBatch: {
      id: result.exportBatch.id,
      exportBatchNo: result.exportBatch.exportBatchNo,
      exportStatus: result.exportBatch.exportStatus,
    },
    exportBatchItem: {
      id: result.exportBatchItem.id,
      productItemId: result.exportBatchItem.productItemId,
      exportQuantity: result.exportBatchItem.exportQuantity,
      unit: result.exportBatchItem.unit,
    },
  }, "出口出库联动完成：已生成库存流水并更新二维码状态。");
}

async function handleScanEventConfirmationApi(req, res, path, url, readJson, apiPrefix) {
  const basePath = `${apiPrefix}/scan-event-confirmations`;
  if (path === basePath && req.method === "GET") {
    return listScanEventConfirmations(req, res, url);
  }
  if (path === `${basePath}/options` && req.method === "GET") {
    return listScanEventConfirmationOptions(req, res);
  }
  if (path === basePath && req.method === "POST") {
    return createScanEventConfirmation(req, res, readJson);
  }

  const route = matchScanEventConfirmationRoute(path, apiPrefix);
  if (route?.type === "link-inbound" && req.method === "POST") {
    return linkInboundScanEventConfirmation(req, res, route.id, readJson);
  }
  if (route?.type === "link-outsource-issue" && req.method === "POST") {
    return linkOutsourceIssueScanEventConfirmation(req, res, route.id, readJson);
  }
  if (route?.type === "link-outsource-return" && req.method === "POST") {
    return linkOutsourceReturnScanEventConfirmation(req, res, route.id, readJson);
  }
  if (route?.type === "link-production-input" && req.method === "POST") {
    return linkProductionInputScanEventConfirmation(req, res, route.id, readJson);
  }
  if (route?.type === "link-production-output" && req.method === "POST") {
    return linkProductionOutputScanEventConfirmation(req, res, route.id, readJson);
  }
  if (route?.type === "link-export-outbound" && req.method === "POST") {
    return linkExportOutboundScanEventConfirmation(req, res, route.id, readJson);
  }
  if (route?.type === "action" && req.method === "POST") {
    return updateConfirmationAction(req, res, route.id, route.action, readJson);
  }
  if (route?.type === "detail" && req.method === "GET") {
    return getScanEventConfirmation(req, res, route.id);
  }

  return false;
}

module.exports = {
  BUSINESS_MODULES,
  CONFIRMATION_RESULTS,
  CONFIRMATION_STATUSES,
  REVIEW_DEPARTMENTS,
  SCAN_EVENT_CONFIRMATION_BOUNDARY_NOTE,
  buildPdaApprovalConfirmationRemark,
  buildConfirmationActionUpdate,
  buildScanEventConfirmationCode,
  buildScanEventConfirmationSnapshot,
  buildScanEventConfirmationSqlWhere,
  findOrConfirmScanEventConfirmationForPdaWorkRequest,
  findOrCreateScanEventConfirmationForScanEvent,
  handleScanEventConfirmationApi,
  matchScanEventConfirmationRoute,
  serializeScanEventConfirmation,
  validateConfirmationActionAllowed,
  validateConfirmationActionPayload,
  validateScanEventConfirmationCreatePayload,
};
