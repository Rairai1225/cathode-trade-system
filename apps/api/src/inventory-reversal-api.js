const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const {
  decimalToNumber,
  inventoryMovementInclude,
  parsePagination,
  recalculateManualBalances,
  serializeInventoryMovement,
  serializeUser,
} = require("./p1-quantity-utils");

const REVERSAL_STATUSES = ["待确认", "已确认", "已驳回", "确认失败", "已取消"];
const REVERSAL_RESULTS = ["pending", "confirmed", "rejected", "failed", "cancelled"];
const REVERSAL_TYPES = ["全额冲正", "部分冲正"];
const REVIEW_DEPARTMENTS = ["仓库", "关务", "业务", "生产", "财务", "系统"];
const BUSINESS_MODULES = ["import", "outsourcing", "production", "export", "inventory", "manual", "other"];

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

function toDateKey(value, label = "冲正日期") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw makeError(400, "VALIDATION_ERROR", `${label}格式不正确`);
  }
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function parsePositiveNumber(value, label) {
  if (value === undefined || value === null || value === "") {
    throw makeError(400, "VALIDATION_ERROR", `请填写${label}`);
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw makeError(400, "VALIDATION_ERROR", `${label}必须大于 0`);
  }
  return number;
}

function validateReversalType(value) {
  const reversalType = cleanText(value) || "全额冲正";
  if (!REVERSAL_TYPES.includes(reversalType)) {
    throw makeError(400, "VALIDATION_ERROR", `冲正类型必须是 ${REVERSAL_TYPES.join(" / ")}`);
  }
  return reversalType;
}

function validateReversalCreatePayload(body = {}) {
  const reversalType = validateReversalType(body.reversalType);
  const payload = {
    originalInventoryMovementId: requiredText(body, "originalInventoryMovementId", "原库存流水"),
    reversalReason: requiredText(body, "reversalReason", "冲正原因"),
    reversalType,
    reversalQuantity: null,
    reviewDepartment: nullableText(body.reviewDepartment) || "系统",
    remark: nullableText(body.remark),
    scanEventId: nullableText(body.scanEventId),
    scanEventConfirmationId: nullableText(body.scanEventConfirmationId),
    qrCodeId: nullableText(body.qrCodeId),
    qrCode: nullableText(body.qrCode),
    businessModule: nullableText(body.businessModule),
    businessRecordId: nullableText(body.businessRecordId),
    businessRecordNoSnapshot: nullableText(body.businessRecordNoSnapshot),
  };

  if (reversalType === "部分冲正") {
    payload.reversalQuantity = parsePositiveNumber(body.reversalQuantity, "冲正数量");
  }
  return payload;
}

function validateOriginalMovementForReversal(originalMovement, payload = {}) {
  if (!originalMovement || originalMovement.deletedAt) {
    throw makeError(404, "NOT_FOUND", "原库存流水不存在或已删除");
  }
  if (originalMovement.status !== "已确认") {
    throw makeError(409, "ORIGINAL_MOVEMENT_NOT_CONFIRMED", "只有已确认的库存流水可以发起冲正");
  }
  if (!originalMovement.affectsManualBalance) {
    throw makeError(409, "ORIGINAL_MOVEMENT_NO_BALANCE_IMPACT", "原库存流水未影响手册余额，暂不进入正式冲正流程");
  }
  const quantity = decimalToNumber(originalMovement.quantity);
  if (quantity <= 0) {
    throw makeError(409, "ORIGINAL_MOVEMENT_QUANTITY_INVALID", "原库存流水数量必须大于 0");
  }
  if (!["增加", "减少"].includes(originalMovement.direction)) {
    throw makeError(409, "ORIGINAL_MOVEMENT_DIRECTION_INVALID", "原库存流水方向必须是 增加 或 减少");
  }
  if (payload.reversalType === "部分冲正" && Number(payload.reversalQuantity) > quantity) {
    throw makeError(409, "REVERSAL_QUANTITY_TOO_LARGE", "部分冲正数量不能大于原流水数量");
  }
}

function resolveBusinessModule(sourceModule, override) {
  if (override) return override;
  if (sourceModule === "import_batches") return "import";
  if (sourceModule === "outsourcing_orders") return "outsourcing";
  if (sourceModule === "production_records") return "production";
  if (sourceModule === "export_batches") return "export";
  if (sourceModule === "manual_adjustment" || sourceModule === "inventory_reversals") return "inventory";
  if (sourceModule === "manual_balances") return "manual";
  return "other";
}

function buildReversalCreateData({ reversalCode, originalMovement, payload, user, now = new Date() }) {
  const quantity = decimalToNumber(originalMovement.quantity);
  const reversalQuantity = payload.reversalType === "部分冲正" ? payload.reversalQuantity : quantity;
  const businessModule = resolveBusinessModule(originalMovement.sourceModule, payload.businessModule);
  return {
    reversalCode,
    originalInventoryMovementId: originalMovement.id,
    originalInventoryMovementNo: originalMovement.movementNo,
    reversalInventoryMovementId: null,
    reversalInventoryMovementNo: null,
    scanEventId: payload.scanEventId || null,
    scanEventConfirmationId: payload.scanEventConfirmationId || null,
    qrCodeId: payload.qrCodeId || null,
    qrCode: payload.qrCode || null,
    businessModule,
    businessRecordId: payload.businessRecordId || originalMovement.sourceId || null,
    businessRecordNoSnapshot: payload.businessRecordNoSnapshot || originalMovement.sourceNo || null,
    reversalReason: payload.reversalReason,
    reversalType: payload.reversalType,
    reversalQuantity,
    quantityUnit: originalMovement.unit,
    reviewDepartment: payload.reviewDepartment || user.department || "系统",
    requestedById: user.id || null,
    requestedByNameSnapshot: user.name || null,
    requestedAt: now,
    confirmedById: null,
    confirmedByNameSnapshot: null,
    confirmedAt: null,
    status: "待确认",
    result: "pending",
    failureReason: null,
    rejectReason: null,
    remark: payload.remark || null,
  };
}

function buildReversalMovementNo(reversalCode) {
  return `MOV-REV-${cleanText(reversalCode)}`;
}

function getOppositeDirection(direction) {
  if (direction === "增加") return "减少";
  if (direction === "减少") return "增加";
  throw makeError(409, "ORIGINAL_MOVEMENT_DIRECTION_INVALID", "原库存流水方向必须是 增加 或 减少");
}

function buildReversalMovementData({ reversal, originalMovement, user, now = new Date() }) {
  const quantity =
    reversal.reversalType === "部分冲正"
      ? decimalToNumber(reversal.reversalQuantity)
      : decimalToNumber(originalMovement.quantity);
  if (quantity <= 0) {
    throw makeError(409, "REVERSAL_QUANTITY_INVALID", "冲正数量必须大于 0");
  }
  const note = `冲正原流水 ${originalMovement.movementNo}`;
  return {
    movementNo: buildReversalMovementNo(reversal.reversalCode),
    manualId: originalMovement.manualId,
    itemKind: originalMovement.itemKind,
    materialId: originalMovement.materialId,
    productItemId: originalMovement.productItemId,
    movementType: "库存冲正",
    direction: getOppositeDirection(originalMovement.direction),
    quantity,
    unit: originalMovement.unit,
    stockLocation: originalMovement.stockLocation,
    sourceModule: "inventory_reversals",
    sourceId: reversal.id,
    sourceNo: reversal.reversalCode,
    movementAt: now,
    confirmedById: user.id || null,
    confirmedAt: now,
    affectsManualBalance: originalMovement.affectsManualBalance,
    status: "已确认",
    adjustmentReason: reversal.reversalReason ? `${note}：${reversal.reversalReason}` : note,
    remark: reversal.remark ? `${note}；${reversal.remark}` : note,
  };
}

function validateReversalStatusPayload(action, body = {}) {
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

function validateReversalActionAllowed(existing, action) {
  if (!existing) {
    throw makeError(404, "NOT_FOUND", "库存冲正记录不存在");
  }
  if (action === "fail" && existing.reversalInventoryMovementId) {
    throw makeError(409, "REVERSAL_MOVEMENT_EXISTS", "已生成反向库存流水的冲正记录不能标记失败，请走新的冲正或异常处理");
  }
  if (["已驳回", "确认失败", "已取消"].includes(existing.status)) {
    throw makeError(409, "REVERSAL_ALREADY_CLOSED", "库存冲正记录已进入终态，不能再次处理");
  }
  if (existing.status !== "待确认" || existing.result !== "pending") {
    throw makeError(409, "REVERSAL_STATUS_INVALID", "只能处理待确认的库存冲正记录");
  }
}

function resolveReviewDepartment(existing, payload, user) {
  return payload.reviewDepartment || existing.reviewDepartment || user.department || "系统";
}

function buildReversalStatusUpdate({ existing, action, body = {}, user, now = new Date() }) {
  validateReversalActionAllowed(existing, action);
  const payload = validateReversalStatusPayload(action, body);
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
  throw makeError(400, "VALIDATION_ERROR", "不支持的库存冲正动作");
}

function buildInventoryReversalWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const createdAtFrom = parseOptionalDateTime(url.searchParams.get("createdAtFrom"), "开始时间");
  const createdAtTo = parseOptionalDateTime(url.searchParams.get("createdAtTo"), "结束时间");
  const where = {};

  if (keyword) {
    where.OR = [
      { reversalCode: { contains: keyword } },
      { originalInventoryMovementNo: { contains: keyword } },
      { reversalInventoryMovementNo: { contains: keyword } },
      { qrCode: { contains: keyword } },
      { businessRecordNoSnapshot: { contains: keyword } },
      { reversalReason: { contains: keyword } },
      { failureReason: { contains: keyword } },
      { rejectReason: { contains: keyword } },
      { remark: { contains: keyword } },
    ];
  }

  for (const field of [
    "originalInventoryMovementId",
    "reversalInventoryMovementId",
    "scanEventId",
    "scanEventConfirmationId",
    "qrCodeId",
    "qrCode",
    "businessModule",
    "businessRecordId",
    "status",
    "result",
    "reviewDepartment",
    "requestedById",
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

function inventoryReversalInclude() {
  return {
    originalInventoryMovement: { include: inventoryMovementInclude() },
    reversalInventoryMovement: { include: inventoryMovementInclude() },
    scanEvent: true,
    scanEventConfirmation: true,
    qrCodeLedger: true,
    requestedBy: true,
    confirmedBy: true,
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

function serializeQrCodeSummary(qrCodeLedger) {
  if (!qrCodeLedger) return null;
  return {
    id: qrCodeLedger.id,
    qrCode: qrCodeLedger.qrCode,
    objectTypeCode: qrCodeLedger.objectTypeCode,
    objectTypeName: qrCodeLedger.objectTypeName,
    status: qrCodeLedger.status,
  };
}

function serializeInventoryReversalRecord(record) {
  return {
    id: record.id,
    value: record.id,
    label: [record.reversalCode, record.originalInventoryMovementNo].filter(Boolean).join(" / "),
    reversalCode: record.reversalCode,
    originalInventoryMovementId: record.originalInventoryMovementId,
    originalInventoryMovementNo: record.originalInventoryMovementNo,
    reversalInventoryMovementId: record.reversalInventoryMovementId,
    reversalInventoryMovementNo: record.reversalInventoryMovementNo,
    scanEventId: record.scanEventId,
    scanEventConfirmationId: record.scanEventConfirmationId,
    qrCodeId: record.qrCodeId,
    qrCode: record.qrCode,
    businessModule: record.businessModule,
    businessRecordId: record.businessRecordId,
    businessRecordNoSnapshot: record.businessRecordNoSnapshot,
    reversalReason: record.reversalReason,
    reversalType: record.reversalType,
    reversalQuantity: record.reversalQuantity === null || record.reversalQuantity === undefined ? null : decimalToNumber(record.reversalQuantity),
    quantityUnit: record.quantityUnit,
    reviewDepartment: record.reviewDepartment,
    requestedById: record.requestedById,
    requestedByNameSnapshot: record.requestedByNameSnapshot,
    requestedAt: toDateTimeIso(record.requestedAt),
    confirmedById: record.confirmedById,
    confirmedByNameSnapshot: record.confirmedByNameSnapshot,
    confirmedAt: toDateTimeIso(record.confirmedAt),
    status: record.status,
    result: record.result,
    failureReason: record.failureReason,
    rejectReason: record.rejectReason,
    remark: record.remark,
    createdAt: toDateTimeIso(record.createdAt),
    updatedAt: toDateTimeIso(record.updatedAt),
    originalInventoryMovement: record.originalInventoryMovement ? serializeInventoryMovement(record.originalInventoryMovement) : null,
    reversalInventoryMovement: record.reversalInventoryMovement ? serializeInventoryMovement(record.reversalInventoryMovement) : null,
    scanEvent: serializeScanEventSummary(record.scanEvent),
    scanEventConfirmation: serializeConfirmationSummary(record.scanEventConfirmation),
    qrCodeLedger: serializeQrCodeSummary(record.qrCodeLedger),
    requestedBy: serializeUser(record.requestedBy),
    confirmedBy: serializeUser(record.confirmedBy),
  };
}

function matchInventoryReversalRoute(path, apiPrefix) {
  const basePath = `${apiPrefix}/inventory-reversal-records`;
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

async function getNextReversalCode(db, now = new Date()) {
  const key = toDateKey(now);
  const prefix = `REV-${key}-`;
  const latest = await db.inventoryReversalRecord.findFirst({
    where: { reversalCode: { startsWith: prefix } },
    orderBy: { reversalCode: "desc" },
    select: { reversalCode: true },
  });
  const current = Number(latest?.reversalCode?.slice(-6) || 0);
  return `${prefix}${String(current + 1).padStart(6, "0")}`;
}

async function ensureNoOpenOrConfirmedReversal(db, originalInventoryMovementId, currentId = null) {
  const existing = await db.inventoryReversalRecord.findFirst({
    where: {
      originalInventoryMovementId,
      ...(currentId ? { id: { not: currentId } } : {}),
      OR: [
        { status: "待确认" },
        { result: "pending" },
        { status: "已确认" },
        { result: "confirmed" },
      ],
    },
  });
  if (!existing) return;
  if (existing.status === "已确认" || existing.result === "confirmed") {
    throw makeError(409, "REVERSAL_ALREADY_CONFIRMED", "该原库存流水已有已确认冲正记录，第一版不允许再次冲正");
  }
  throw makeError(409, "REVERSAL_PENDING_EXISTS", "该原库存流水已有待确认冲正申请，请先处理后再新建");
}

async function listInventoryReversals(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildInventoryReversalWhere(url);
  const [items, total] = await Promise.all([
    prisma.inventoryReversalRecord.findMany({
      where,
      include: inventoryReversalInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.inventoryReversalRecord.count({ where }),
  ]);
  ok(res, {
    items: items.map(serializeInventoryReversalRecord),
    page,
    pageSize,
    total,
  });
}

async function listInventoryReversalOptions(req, res) {
  await requireLogin(req);
  ok(res, {
    statuses: REVERSAL_STATUSES,
    results: REVERSAL_RESULTS,
    reversalTypes: REVERSAL_TYPES,
    reviewDepartments: REVIEW_DEPARTMENTS,
    businessModules: BUSINESS_MODULES,
  });
}

async function getInventoryReversal(req, res, id) {
  await requireLogin(req);
  const record = await prisma.inventoryReversalRecord.findUnique({
    where: { id },
    include: inventoryReversalInclude(),
  });
  if (!record) return fail(res, 404, "NOT_FOUND", "库存冲正记录不存在");
  ok(res, serializeInventoryReversalRecord(record));
}

async function createInventoryReversal(req, res, readJson) {
  const user = await requireLogin(req);
  const payload = validateReversalCreatePayload(await readJson(req));
  const originalMovement = await prisma.inventoryMovement.findFirst({
    where: { id: payload.originalInventoryMovementId, deletedAt: null },
    include: inventoryMovementInclude(),
  });
  validateOriginalMovementForReversal(originalMovement, payload);
  await ensureNoOpenOrConfirmedReversal(prisma, originalMovement.id);

  const now = new Date();
  const reversalCode = await getNextReversalCode(prisma, now);
  const record = await prisma.inventoryReversalRecord.create({
    data: buildReversalCreateData({
      reversalCode,
      originalMovement,
      payload,
      user,
      now,
    }),
    include: inventoryReversalInclude(),
  });
  ok(res, serializeInventoryReversalRecord(record), "库存冲正申请已创建");
}

async function confirmInventoryReversal({
  db,
  reversalId,
  body = {},
  user,
  now = new Date(),
  recalculateManualBalancesFn = recalculateManualBalances,
}) {
  const reversal = await db.inventoryReversalRecord.findFirst({
    where: { id: reversalId },
    include: inventoryReversalInclude(),
  });
  validateReversalActionAllowed(reversal, "confirm");
  const originalMovement = reversal.originalInventoryMovement;
  validateOriginalMovementForReversal(originalMovement, reversal);
  await ensureNoOpenOrConfirmedReversal(db, reversal.originalInventoryMovementId, reversal.id);

  const movementNo = buildReversalMovementNo(reversal.reversalCode);
  const existingMovement = await db.inventoryMovement.findUnique({ where: { movementNo } });
  if (existingMovement) {
    throw makeError(409, "REVERSAL_MOVEMENT_NO_EXISTS", "反向库存流水号已存在，不能重复确认冲正");
  }

  const inventoryMovement = await db.inventoryMovement.create({
    data: buildReversalMovementData({ reversal, originalMovement, user, now }),
    include: inventoryMovementInclude(),
  });
  const payload = {
    reviewDepartment: nullableText(body.reviewDepartment) || reversal.reviewDepartment || user.department || "系统",
    remark: nullableText(body.remark),
  };
  const updated = await db.inventoryReversalRecord.update({
    where: { id: reversal.id },
    data: {
      reversalInventoryMovementId: inventoryMovement.id,
      reversalInventoryMovementNo: inventoryMovement.movementNo,
      reviewDepartment: payload.reviewDepartment,
      confirmedById: user.id || null,
      confirmedByNameSnapshot: user.name || null,
      confirmedAt: now,
      status: "已确认",
      result: "confirmed",
      ...(payload.remark ? { remark: payload.remark } : {}),
    },
    include: inventoryReversalInclude(),
  });
  const balance = await recalculateManualBalancesFn(originalMovement.manualId, db);
  return {
    reversal: updated,
    inventoryMovement,
    balance,
  };
}

async function confirmInventoryReversalRequest(req, res, id, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  const result = await prisma.$transaction((tx) =>
    confirmInventoryReversal({
      db: tx,
      reversalId: id,
      body,
      user,
    })
  );
  ok(res, {
    reversal: serializeInventoryReversalRecord(result.reversal),
    inventoryMovement: serializeInventoryMovement(result.inventoryMovement),
    balance: result.balance,
  }, "库存冲正确认完成：已生成反向库存流水并重算手册余额。");
}

async function updateInventoryReversalStatus(req, res, id, action, readJson) {
  const user = await requireLogin(req);
  const existing = await prisma.inventoryReversalRecord.findUnique({
    where: { id },
    include: inventoryReversalInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "库存冲正记录不存在");
  const update = buildReversalStatusUpdate({
    existing,
    action,
    body: await readJson(req),
    user,
    now: new Date(),
  });
  const updated = await prisma.inventoryReversalRecord.update({
    where: { id },
    data: update,
    include: inventoryReversalInclude(),
  });
  ok(res, serializeInventoryReversalRecord(updated), "库存冲正记录已更新");
}

async function handleInventoryReversalApi(req, res, path, url, readJson, apiPrefix) {
  const basePath = `${apiPrefix}/inventory-reversal-records`;
  if (path === basePath && req.method === "GET") {
    return listInventoryReversals(req, res, url);
  }
  if (path === `${basePath}/options` && req.method === "GET") {
    return listInventoryReversalOptions(req, res);
  }
  if (path === basePath && req.method === "POST") {
    return createInventoryReversal(req, res, readJson);
  }

  const route = matchInventoryReversalRoute(path, apiPrefix);
  if (route?.type === "detail" && req.method === "GET") {
    return getInventoryReversal(req, res, route.id);
  }
  if (route?.type === "action" && req.method === "POST") {
    if (route.action === "confirm") {
      return confirmInventoryReversalRequest(req, res, route.id, readJson);
    }
    return updateInventoryReversalStatus(req, res, route.id, route.action, readJson);
  }
  return false;
}

module.exports = {
  BUSINESS_MODULES,
  REVIEW_DEPARTMENTS,
  REVERSAL_RESULTS,
  REVERSAL_STATUSES,
  REVERSAL_TYPES,
  buildInventoryReversalWhere,
  buildReversalCreateData,
  buildReversalMovementData,
  buildReversalMovementNo,
  buildReversalStatusUpdate,
  confirmInventoryReversal,
  getOppositeDirection,
  handleInventoryReversalApi,
  inventoryReversalInclude,
  matchInventoryReversalRoute,
  serializeInventoryReversalRecord,
  validateOriginalMovementForReversal,
  validateReversalActionAllowed,
  validateReversalCreatePayload,
  validateReversalStatusPayload,
};
