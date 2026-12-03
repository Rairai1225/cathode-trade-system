const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const {
  inventoryMovementInclude,
  parsePagination,
  serializeInventoryMovement,
  serializeUser,
} = require("./p1-quantity-utils");

const QR_STATUS_CHANGE_STATUSES = ["待确认", "已确认", "已驳回", "确认失败", "已取消"];
const QR_STATUS_CHANGE_RESULTS = ["pending", "confirmed", "rejected", "failed", "cancelled"];
const QR_STATUS_CHANGE_TYPES = ["状态纠正", "冻结", "解冻", "异常标记", "作废", "恢复", "其他"];
const REVIEW_DEPARTMENTS = ["仓库", "关务", "业务", "生产", "财务", "系统"];
const BUSINESS_MODULES = ["import", "outsourcing", "production", "export", "inventory", "manual", "other"];
const OBJECT_TYPE_CODES = ["YL", "QQT", "CP", "BHG", "FCP", "WFD", "FHD", "RKD", "CKD", "TP"];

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

function requiredText(body, field, label) {
  const value = cleanText(body[field]);
  if (!value) {
    throw makeError(400, "VALIDATION_ERROR", `请填写${label}`);
  }
  return value;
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

function toDateKey(value, label = "状态纠正日期") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw makeError(400, "VALIDATION_ERROR", `${label}格式不正确`);
  }
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function validateQrStatusChangeCreatePayload(body = {}) {
  const qrCodeId = nullableText(body.qrCodeId);
  const qrCode = nullableText(body.qrCode);
  if (!qrCodeId && !qrCode) {
    throw makeError(400, "VALIDATION_ERROR", "请填写二维码 ID 或二维码编号");
  }

  const fromStatus = requiredText(body, "fromStatus", "纠正前状态");
  const toStatus = requiredText(body, "toStatus", "纠正后状态");
  if (fromStatus === toStatus) {
    throw makeError(400, "VALIDATION_ERROR", "纠正前状态和纠正后状态不能相同");
  }

  return {
    qrCodeId,
    qrCode,
    fromStatus,
    toStatus,
    changeType: requiredText(body, "changeType", "变更类型"),
    changeReason: requiredText(body, "changeReason", "变更原因"),
    relatedInventoryReversalRecordId: nullableText(body.relatedInventoryReversalRecordId),
    relatedInventoryMovementId: nullableText(body.relatedInventoryMovementId),
    scanEventId: nullableText(body.scanEventId),
    scanEventConfirmationId: nullableText(body.scanEventConfirmationId),
    businessModule: nullableText(body.businessModule),
    businessRecordId: nullableText(body.businessRecordId),
    businessRecordNoSnapshot: nullableText(body.businessRecordNoSnapshot),
    reviewDepartment: nullableText(body.reviewDepartment),
    remark: nullableText(body.remark),
  };
}

function validateQrCodeForChangeCreate(qrCode, payload = {}) {
  if (!qrCode) {
    throw makeError(404, "NOT_FOUND", "二维码不存在");
  }
  if (qrCode.status !== payload.fromStatus) {
    throw makeError(
      409,
      "QR_STATUS_MISMATCH",
      `二维码当前状态为 ${qrCode.status}，不能按 ${payload.fromStatus} 创建状态纠正申请`,
    );
  }
  if (payload.fromStatus === payload.toStatus) {
    throw makeError(400, "VALIDATION_ERROR", "纠正前状态和纠正后状态不能相同");
  }
}

function buildQrStatusChangeCreateData({ changeCode, qrCode, payload, user, now = new Date() }) {
  return {
    changeCode,
    qrCodeId: qrCode.id,
    qrCode: qrCode.qrCode,
    objectTypeCode: qrCode.objectTypeCode,
    fromStatus: payload.fromStatus,
    toStatus: payload.toStatus,
    changeType: payload.changeType,
    changeReason: payload.changeReason,
    relatedInventoryReversalRecordId: payload.relatedInventoryReversalRecordId || null,
    relatedInventoryMovementId: payload.relatedInventoryMovementId || null,
    scanEventId: payload.scanEventId || null,
    scanEventConfirmationId: payload.scanEventConfirmationId || null,
    businessModule: payload.businessModule || null,
    businessRecordId: payload.businessRecordId || null,
    businessRecordNoSnapshot: payload.businessRecordNoSnapshot || null,
    reviewDepartment: payload.reviewDepartment || user.department || "系统",
    changedById: user.id || null,
    changedByNameSnapshot: user.name || null,
    changedAt: now,
    status: "待确认",
    result: "pending",
    confirmedById: null,
    confirmedByNameSnapshot: null,
    confirmedAt: null,
    rejectReason: null,
    failureReason: null,
    remark: payload.remark || null,
  };
}

function validateQrStatusChangeStatusPayload(action, body = {}) {
  const payload = {
    reviewDepartment: nullableText(body.reviewDepartment),
    remark: nullableText(body.remark),
  };
  if (action === "reject") {
    payload.rejectReason = requiredText(body, "rejectReason", "驳回原因");
  }
  if (action === "fail") {
    payload.failureReason = requiredText(body, "failureReason", "失败原因");
  }
  if (action === "cancel") {
    payload.cancelReason = nullableText(body.cancelReason) || nullableText(body.remark);
    if (!payload.cancelReason) {
      throw makeError(400, "VALIDATION_ERROR", "请填写取消原因");
    }
  }
  return payload;
}

function validateQrStatusChangeActionAllowed(existing, action) {
  if (!existing) {
    throw makeError(404, "NOT_FOUND", "二维码状态纠正记录不存在");
  }
  if (["已驳回", "确认失败", "已取消"].includes(existing.status)) {
    throw makeError(409, "QR_STATUS_CHANGE_ALREADY_CLOSED", "二维码状态纠正记录已进入终态，不能再次处理");
  }
  if (existing.status !== "待确认" || existing.result !== "pending") {
    throw makeError(409, "QR_STATUS_CHANGE_STATUS_INVALID", "只能处理待确认的二维码状态纠正记录");
  }
  if (action === "confirm" && existing.fromStatus === existing.toStatus) {
    throw makeError(400, "VALIDATION_ERROR", "纠正前状态和纠正后状态不能相同");
  }
}

function resolveReviewDepartment(existing, payload, user) {
  return payload.reviewDepartment || existing.reviewDepartment || user.department || "系统";
}

function buildQrStatusChangeStatusUpdate({ existing, action, body = {}, user, now = new Date() }) {
  validateQrStatusChangeActionAllowed(existing, action);
  const payload = validateQrStatusChangeStatusPayload(action, body);
  const common = {
    reviewDepartment: resolveReviewDepartment(existing, payload, user),
    confirmedById: user.id || null,
    confirmedByNameSnapshot: user.name || null,
    confirmedAt: now,
  };

  if (action === "reject") {
    return {
      ...common,
      status: "已驳回",
      result: "rejected",
      rejectReason: payload.rejectReason,
      ...(payload.remark ? { remark: payload.remark } : {}),
    };
  }
  if (action === "fail") {
    return {
      ...common,
      status: "确认失败",
      result: "failed",
      failureReason: payload.failureReason,
      ...(payload.remark ? { remark: payload.remark } : {}),
    };
  }
  if (action === "cancel") {
    return {
      ...common,
      status: "已取消",
      result: "cancelled",
      remark: payload.cancelReason,
    };
  }
  throw makeError(400, "VALIDATION_ERROR", "不支持的二维码状态纠正动作");
}

function buildQrStatusChangeWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const createdAtFrom = parseOptionalDateTime(url.searchParams.get("createdAtFrom"), "开始时间");
  const createdAtTo = parseOptionalDateTime(url.searchParams.get("createdAtTo"), "结束时间");
  const where = {};

  if (keyword) {
    where.OR = [
      { changeCode: { contains: keyword } },
      { qrCode: { contains: keyword } },
      { objectTypeCode: { contains: keyword } },
      { fromStatus: { contains: keyword } },
      { toStatus: { contains: keyword } },
      { changeType: { contains: keyword } },
      { changeReason: { contains: keyword } },
      { businessRecordNoSnapshot: { contains: keyword } },
      { rejectReason: { contains: keyword } },
      { failureReason: { contains: keyword } },
      { remark: { contains: keyword } },
    ];
  }

  for (const field of [
    "qrCodeId",
    "qrCode",
    "objectTypeCode",
    "fromStatus",
    "toStatus",
    "changeType",
    "status",
    "result",
    "relatedInventoryReversalRecordId",
    "relatedInventoryMovementId",
    "scanEventId",
    "scanEventConfirmationId",
    "businessModule",
    "businessRecordId",
    "reviewDepartment",
    "changedById",
    "confirmedById",
  ]) {
    const value = cleanText(url.searchParams.get(field));
    if (value) where[field] = value;
  }

  if (createdAtFrom || createdAtTo) {
    where.createdAt = {};
    if (createdAtFrom) where.createdAt.gte = createdAtFrom;
    if (createdAtTo) where.createdAt.lte = createdAtTo;
  }
  return where;
}

function qrStatusChangeInclude() {
  return {
    qrCodeLedger: true,
    relatedInventoryReversalRecord: true,
    relatedInventoryMovement: { include: inventoryMovementInclude() },
    scanEvent: true,
    scanEventConfirmation: true,
    changedBy: true,
    confirmedBy: true,
  };
}

function serializeQrCodeSummary(qrCodeLedger) {
  if (!qrCodeLedger) return null;
  return {
    id: qrCodeLedger.id,
    qrCode: qrCodeLedger.qrCode,
    objectTypeCode: qrCodeLedger.objectTypeCode,
    objectTypeName: qrCodeLedger.objectTypeName,
    objectCategory: qrCodeLedger.objectCategory,
    status: qrCodeLedger.status,
    currentLocation: qrCodeLedger.currentLocation,
  };
}

function serializeInventoryReversalSummary(reversal) {
  if (!reversal) return null;
  return {
    id: reversal.id,
    reversalCode: reversal.reversalCode,
    originalInventoryMovementId: reversal.originalInventoryMovementId,
    originalInventoryMovementNo: reversal.originalInventoryMovementNo,
    reversalInventoryMovementId: reversal.reversalInventoryMovementId,
    reversalInventoryMovementNo: reversal.reversalInventoryMovementNo,
    status: reversal.status,
    result: reversal.result,
  };
}

function serializeScanEventSummary(scanEvent) {
  if (!scanEvent) return null;
  return {
    id: scanEvent.id,
    eventCode: scanEvent.eventCode,
    qrCode: scanEvent.qrCode,
    actionCode: scanEvent.actionCode,
    actionName: scanEvent.actionName,
    resultStatus: scanEvent.resultStatus,
    confirmationStatus: scanEvent.confirmationStatus,
    inventoryMovementId: scanEvent.inventoryMovementId,
  };
}

function serializeConfirmationSummary(confirmation) {
  if (!confirmation) return null;
  return {
    id: confirmation.id,
    confirmationCode: confirmation.confirmationCode,
    qrCode: confirmation.qrCode,
    actionCode: confirmation.actionCode,
    actionName: confirmation.actionName,
    confirmationStatus: confirmation.confirmationStatus,
    confirmationResult: confirmation.confirmationResult,
    inventoryMovementId: confirmation.inventoryMovementId,
    inventoryMovementNo: confirmation.inventoryMovementNo,
  };
}

function serializeQrStatusChangeRecord(record) {
  return {
    id: record.id,
    value: record.id,
    label: [record.changeCode, record.qrCode].filter(Boolean).join(" / "),
    changeCode: record.changeCode,
    qrCodeId: record.qrCodeId,
    qrCode: record.qrCode,
    objectTypeCode: record.objectTypeCode,
    fromStatus: record.fromStatus,
    toStatus: record.toStatus,
    changeType: record.changeType,
    changeReason: record.changeReason,
    relatedInventoryReversalRecordId: record.relatedInventoryReversalRecordId,
    relatedInventoryMovementId: record.relatedInventoryMovementId,
    scanEventId: record.scanEventId,
    scanEventConfirmationId: record.scanEventConfirmationId,
    businessModule: record.businessModule,
    businessRecordId: record.businessRecordId,
    businessRecordNoSnapshot: record.businessRecordNoSnapshot,
    reviewDepartment: record.reviewDepartment,
    changedById: record.changedById,
    changedByNameSnapshot: record.changedByNameSnapshot,
    changedAt: toDateTimeIso(record.changedAt),
    status: record.status,
    result: record.result,
    confirmedById: record.confirmedById,
    confirmedByNameSnapshot: record.confirmedByNameSnapshot,
    confirmedAt: toDateTimeIso(record.confirmedAt),
    rejectReason: record.rejectReason,
    failureReason: record.failureReason,
    remark: record.remark,
    createdAt: toDateTimeIso(record.createdAt),
    updatedAt: toDateTimeIso(record.updatedAt),
    qrCodeLedger: serializeQrCodeSummary(record.qrCodeLedger),
    relatedInventoryReversalRecord: serializeInventoryReversalSummary(record.relatedInventoryReversalRecord),
    relatedInventoryMovement: record.relatedInventoryMovement ? serializeInventoryMovement(record.relatedInventoryMovement) : null,
    scanEvent: serializeScanEventSummary(record.scanEvent),
    scanEventConfirmation: serializeConfirmationSummary(record.scanEventConfirmation),
    changedBy: serializeUser(record.changedBy),
    confirmedBy: serializeUser(record.confirmedBy),
  };
}

function matchQrStatusChangeRoute(path, apiPrefix) {
  const basePath = `${apiPrefix}/qr-status-change-records`;
  const actionMatch = path.match(new RegExp(`^${basePath}/([^/]+)/(confirm|reject|fail|cancel)$`));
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

async function getNextQrStatusChangeCode(db, now = new Date()) {
  const key = toDateKey(now);
  const prefix = `QSC-${key}-`;
  const latest = await db.qrStatusChangeRecord.findFirst({
    where: { changeCode: { startsWith: prefix } },
    orderBy: { changeCode: "desc" },
    select: { changeCode: true },
  });
  const current = Number(latest?.changeCode?.slice(-6) || 0);
  return `${prefix}${String(current + 1).padStart(6, "0")}`;
}

async function findQrCodeByPayload(db, payload) {
  if (payload.qrCodeId) {
    return db.internalQrCode.findUnique({ where: { id: payload.qrCodeId } });
  }
  return db.internalQrCode.findUnique({ where: { qrCode: payload.qrCode } });
}

async function ensureNoPendingQrStatusChange(db, qrCodeId, currentId = null) {
  const existing = await db.qrStatusChangeRecord.findFirst({
    where: {
      qrCodeId,
      ...(currentId ? { id: { not: currentId } } : {}),
      OR: [
        { status: "待确认" },
        { result: "pending" },
      ],
    },
  });
  if (existing) {
    throw makeError(409, "QR_STATUS_CHANGE_PENDING_EXISTS", "该二维码已有待确认状态纠正申请，请先处理后再新建");
  }
}

async function listQrStatusChanges(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildQrStatusChangeWhere(url);
  const [items, total] = await Promise.all([
    prisma.qrStatusChangeRecord.findMany({
      where,
      include: qrStatusChangeInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.qrStatusChangeRecord.count({ where }),
  ]);
  ok(res, {
    items: items.map(serializeQrStatusChangeRecord),
    page,
    pageSize,
    total,
  });
}

async function listQrStatusChangeOptions(req, res) {
  await requireLogin(req);
  ok(res, {
    statuses: QR_STATUS_CHANGE_STATUSES,
    results: QR_STATUS_CHANGE_RESULTS,
    changeTypes: QR_STATUS_CHANGE_TYPES,
    reviewDepartments: REVIEW_DEPARTMENTS,
    objectTypeCodes: OBJECT_TYPE_CODES,
    businessModules: BUSINESS_MODULES,
  });
}

async function getQrStatusChange(req, res, id) {
  await requireLogin(req);
  const record = await prisma.qrStatusChangeRecord.findUnique({
    where: { id },
    include: qrStatusChangeInclude(),
  });
  if (!record) return fail(res, 404, "NOT_FOUND", "二维码状态纠正记录不存在");
  ok(res, serializeQrStatusChangeRecord(record));
}

async function createQrStatusChange(req, res, readJson) {
  const user = await requireLogin(req);
  const payload = validateQrStatusChangeCreatePayload(await readJson(req));
  const qrCode = await findQrCodeByPayload(prisma, payload);
  validateQrCodeForChangeCreate(qrCode, payload);
  await ensureNoPendingQrStatusChange(prisma, qrCode.id);

  const now = new Date();
  const changeCode = await getNextQrStatusChangeCode(prisma, now);
  const record = await prisma.qrStatusChangeRecord.create({
    data: buildQrStatusChangeCreateData({
      changeCode,
      qrCode,
      payload,
      user,
      now,
    }),
    include: qrStatusChangeInclude(),
  });
  ok(res, serializeQrStatusChangeRecord(record), "二维码状态纠正申请已创建");
}

async function confirmQrStatusChange({ db, changeId, body = {}, user, now = new Date() }) {
  const change = await db.qrStatusChangeRecord.findFirst({
    where: { id: changeId },
    include: qrStatusChangeInclude(),
  });
  validateQrStatusChangeActionAllowed(change, "confirm");
  const currentQrCode = await db.internalQrCode.findUnique({ where: { id: change.qrCodeId } });
  if (!currentQrCode) {
    throw makeError(404, "NOT_FOUND", "二维码不存在");
  }
  if (currentQrCode.status !== change.fromStatus) {
    throw makeError(
      409,
      "QR_STATUS_MISMATCH",
      `二维码当前状态为 ${currentQrCode.status}，不能按 ${change.fromStatus} 确认状态纠正`,
    );
  }

  const qrCode = await db.internalQrCode.update({
    where: { id: currentQrCode.id },
    data: { status: change.toStatus },
  });
  const payload = {
    reviewDepartment: nullableText(body.reviewDepartment),
    remark: nullableText(body.remark),
  };
  const updated = await db.qrStatusChangeRecord.update({
    where: { id: change.id },
    data: {
      reviewDepartment: resolveReviewDepartment(change, payload, user),
      confirmedById: user.id || null,
      confirmedByNameSnapshot: user.name || null,
      confirmedAt: now,
      status: "已确认",
      result: "confirmed",
      ...(payload.remark ? { remark: payload.remark } : {}),
    },
    include: qrStatusChangeInclude(),
  });
  return {
    change: updated,
    qrCode,
  };
}

async function confirmQrStatusChangeRequest(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  const result = await prisma.$transaction((tx) =>
    confirmQrStatusChange({
      db: tx,
      changeId: id,
      body,
      user,
    })
  );
  ok(res, {
    change: serializeQrStatusChangeRecord(result.change),
    qrCode: serializeQrCodeSummary(result.qrCode),
  }, "二维码状态纠正确认完成：已更新二维码状态并保留审计记录。");
}

async function updateQrStatusChangeStatus(req, res, id, action, readJson) {
  const user = await requireLogin(req);
  const existing = await prisma.qrStatusChangeRecord.findUnique({
    where: { id },
    include: qrStatusChangeInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "二维码状态纠正记录不存在");
  const update = buildQrStatusChangeStatusUpdate({
    existing,
    action,
    body: await readJson(req),
    user,
    now: new Date(),
  });
  const updated = await prisma.qrStatusChangeRecord.update({
    where: { id },
    data: update,
    include: qrStatusChangeInclude(),
  });
  ok(res, serializeQrStatusChangeRecord(updated), "二维码状态纠正记录已更新");
}

async function handleQrStatusChangeApi(req, res, path, url, readJson, apiPrefix) {
  const basePath = `${apiPrefix}/qr-status-change-records`;
  if (path === basePath && req.method === "GET") {
    return listQrStatusChanges(req, res, url);
  }
  if (path === `${basePath}/options` && req.method === "GET") {
    return listQrStatusChangeOptions(req, res);
  }
  if (path === basePath && req.method === "POST") {
    return createQrStatusChange(req, res, readJson);
  }

  const route = matchQrStatusChangeRoute(path, apiPrefix);
  if (route?.type === "detail" && req.method === "GET") {
    return getQrStatusChange(req, res, route.id);
  }
  if (route?.type === "action" && req.method === "POST") {
    if (route.action === "confirm") {
      return confirmQrStatusChangeRequest(req, res, route.id, readJson);
    }
    return updateQrStatusChangeStatus(req, res, route.id, route.action, readJson);
  }
  return false;
}

module.exports = {
  BUSINESS_MODULES,
  OBJECT_TYPE_CODES,
  QR_STATUS_CHANGE_RESULTS,
  QR_STATUS_CHANGE_STATUSES,
  QR_STATUS_CHANGE_TYPES,
  REVIEW_DEPARTMENTS,
  buildQrStatusChangeCreateData,
  buildQrStatusChangeStatusUpdate,
  buildQrStatusChangeWhere,
  confirmQrStatusChange,
  ensureNoPendingQrStatusChange,
  getNextQrStatusChangeCode,
  handleQrStatusChangeApi,
  matchQrStatusChangeRoute,
  qrStatusChangeInclude,
  serializeQrStatusChangeRecord,
  validateQrCodeForChangeCreate,
  validateQrStatusChangeActionAllowed,
  validateQrStatusChangeCreatePayload,
  validateQrStatusChangeStatusPayload,
};
