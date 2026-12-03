const { randomUUID } = require("node:crypto");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { SCAN_EVENT_SEED_ITEMS } = require("./scan-event-data");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const SCAN_EVENT_BOUNDARY_NOTE =
  "扫码流水只记录扫码事实，不生成库存流水，不改变二维码状态，不执行入库、外发、生产、出口或报关动作。";

const ACTION_NAMES = {
  query: "查询",
  inbound: "入库",
  outbound: "出库",
  outsource_issue: "外发出库",
  outsource_return: "返还入库",
  production_issue: "生产领用",
  production_output: "成品入库",
  export_outbound: "出口出库",
  freeze: "冻结",
  unfreeze: "解冻",
  void: "作废",
};

const SCAN_EVENT_SELECT = `
SELECT
  s.*,
  q."qrCode" AS "linkedQrCode",
  r."ruleCode" AS "linkedRuleCode",
  ib."importBatchNo" AS "importBatchNo",
  oo."outsourcingNo" AS "outsourcingNo",
  pr."productionNo" AS "productionNo",
  eb."exportBatchNo" AS "exportBatchNo",
  m."code" AS "materialCode",
  m."name" AS "materialName",
  pi."code" AS "productItemCode",
  pi."name" AS "productItemName",
  pm."manualNo" AS "manualNo",
  u."name" AS "operatorName"
FROM "scan_events" s
LEFT JOIN "internal_qr_codes" q ON q."id" = s."qrCodeId"
LEFT JOIN "object_state_rules" r ON r."id" = s."ruleId"
LEFT JOIN "import_batches" ib ON ib."id" = s."importBatchId"
LEFT JOIN "outsourcing_orders" oo ON oo."id" = s."outsourcingOrderId"
LEFT JOIN "production_records" pr ON pr."id" = s."productionRecordId"
LEFT JOIN "export_batches" eb ON eb."id" = s."exportBatchId"
LEFT JOIN "materials" m ON m."id" = s."materialId"
LEFT JOIN "product_items" pi ON pi."id" = s."productItemId"
LEFT JOIN "processing_manuals" pm ON pm."id" = s."manualId"
LEFT JOIN "users" u ON u."id" = s."operatorId"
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

function parseBooleanValue(value, label) {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true" || value === "是") return true;
  if (value === 0 || value === "0" || value === "false" || value === "否") return false;
  const error = new Error(`${label}必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

function parseOptionalBoolean(value, label) {
  if (value === undefined || value === null || value === "" || value === "all") return undefined;
  return parseBooleanValue(value, label);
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

function toDateKey(value, label = "扫码日期") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    const error = new Error(`${label}格式不正确`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function buildScanEventCode(scannedAt, sequenceNo) {
  const sequence = Number(sequenceNo);
  if (!Number.isInteger(sequence) || sequence < 1) {
    const error = new Error("流水号必须是大于 0 的整数");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return `SCAN-${toDateKey(scannedAt)}-${String(sequence).padStart(6, "0")}`;
}

function normalizeQrCode(value) {
  return cleanText(value).toUpperCase();
}

function normalizeActionCode(value) {
  return cleanText(value).toLowerCase();
}

function normalizeObjectTypeCode(value) {
  return cleanText(value).toUpperCase();
}

function validateScanEventRequestPayload(body = {}) {
  const qrCode = normalizeQrCode(requiredString(body, "qrCode", "请填写扫码内容"));
  const actionCode = normalizeActionCode(requiredString(body, "actionCode", "请选择扫码动作"));
  return {
    qrCode,
    actionCode,
    sourceModule: nullableText(body.sourceModule) || "web",
    businessNode: nullableText(body.businessNode),
    location: nullableText(body.location),
    deviceCode: nullableText(body.deviceCode),
    deviceName: nullableText(body.deviceName),
    appVersion: nullableText(body.appVersion),
    remark: nullableText(body.remark),
    scannedAt: parseOptionalDateTime(body.scannedAt, "扫码时间"),
  };
}

function extractScanEventBusinessLinks(body = {}) {
  return {
    importBatchId: nullableText(body.importBatchId),
    outsourcingOrderId: nullableText(body.outsourcingOrderId),
    productionRecordId: nullableText(body.productionRecordId),
    exportBatchId: nullableText(body.exportBatchId),
    materialId: nullableText(body.materialId),
    productItemId: nullableText(body.productItemId),
    manualId: nullableText(body.manualId),
  };
}

function validateResultStatus(value) {
  const resultStatus = cleanText(value);
  const allowed = new Set(["success", "failed", "warning", "pending_confirmation"]);
  if (!allowed.has(resultStatus)) {
    const error = new Error("扫码结果必须是 success / failed / warning / pending_confirmation");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return resultStatus;
}

function validateConfirmationStatus(value) {
  const confirmationStatus = cleanText(value) || "无需确认";
  const allowed = new Set(["待确认", "已确认", "已驳回", "无需确认"]);
  if (!allowed.has(confirmationStatus)) {
    const error = new Error("确认状态必须是 待确认 / 已确认 / 已驳回 / 无需确认");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return confirmationStatus;
}

function validateScanEventPayload(body = {}) {
  const eventCode = cleanText(requiredString(body, "eventCode", "请填写扫码流水编号")).toUpperCase();
  const qrCode = normalizeQrCode(requiredString(body, "qrCode", "请填写扫码内容"));
  const actionCode = normalizeActionCode(requiredString(body, "actionCode", "请选择扫码动作"));
  const actionName = requiredString(body, "actionName", "请填写扫码动作名称");
  const resultStatus = validateResultStatus(requiredString(body, "resultStatus", "请填写扫码结果"));
  const resultMessage = requiredString(body, "resultMessage", "请填写扫码结果说明");
  const ruleMatched = body.ruleMatched === undefined ? false : parseBooleanValue(body.ruleMatched, "ruleMatched");
  const isInventoryImpact = body.isInventoryImpact === undefined ? false : parseBooleanValue(body.isInventoryImpact, "isInventoryImpact");
  const requiresConfirmation = body.requiresConfirmation === undefined
    ? resultStatus === "pending_confirmation"
    : parseBooleanValue(body.requiresConfirmation, "requiresConfirmation");
  const confirmationStatus = validateConfirmationStatus(
    body.confirmationStatus || (requiresConfirmation ? "待确认" : "无需确认"),
  );

  return {
    eventCode,
    qrCodeId: nullableText(body.qrCodeId),
    qrCode,
    objectTypeCode: normalizeObjectTypeCode(body.objectTypeCode) || null,
    objectTypeName: nullableText(body.objectTypeName),
    objectCategory: nullableText(body.objectCategory),
    actionCode,
    actionName,
    beforeStatus: nullableText(body.beforeStatus),
    afterStatus: nullableText(body.afterStatus),
    ruleId: nullableText(body.ruleId),
    ruleCode: nullableText(body.ruleCode)?.toUpperCase() || null,
    ruleMatched,
    resultStatus,
    resultMessage,
    isInventoryImpact,
    inventoryMovementId: null,
    requiresConfirmation,
    confirmationStatus,
    sourceModule: nullableText(body.sourceModule) || "web",
    businessNode: nullableText(body.businessNode),
    importBatchId: nullableText(body.importBatchId),
    outsourcingOrderId: nullableText(body.outsourcingOrderId),
    productionRecordId: nullableText(body.productionRecordId),
    exportBatchId: nullableText(body.exportBatchId),
    materialId: nullableText(body.materialId),
    productItemId: nullableText(body.productItemId),
    manualId: nullableText(body.manualId),
    location: nullableText(body.location),
    deviceCode: nullableText(body.deviceCode),
    deviceName: nullableText(body.deviceName),
    appVersion: nullableText(body.appVersion),
    operatorId: nullableText(body.operatorId),
    operatorNameSnapshot: nullableText(body.operatorNameSnapshot),
    scannedAt: parseOptionalDateTime(body.scannedAt, "扫码时间") || new Date(),
    remark: nullableText(body.remark),
  };
}

function getRuleBoolean(rule, field) {
  return Boolean(rule?.[field]);
}

function buildRuleResultMessage({ qrRecord, rule, sourceModule, resultStatus }) {
  if (resultStatus === "warning") {
    return `扫码规则 ${rule.ruleCode} 匹配，但该动作不建议在 PDA 直接执行，需要人工或后台复核；本接口只记录扫码流水。`;
  }
  if (resultStatus === "pending_confirmation") {
    return `扫码规则 ${rule.ruleCode} 匹配，理论目标状态为 ${rule.toStatus}；本任务只记录扫码流水，不改变库存，不生成库存流水，等待后续确认。`;
  }
  return `扫码规则 ${rule.ruleCode} 匹配，${sourceModule || "web"} 来源只记录扫码事实，不改变库存或业务状态。`;
}

function evaluateScanEventResult({ qrRecord, rule, request }) {
  const actionCode = normalizeActionCode(request.actionCode);
  const actionName = rule?.actionName || ACTION_NAMES[actionCode] || actionCode;

  if (!qrRecord) {
    return {
      qrCodeId: null,
      qrCode: normalizeQrCode(request.qrCode),
      objectTypeCode: null,
      objectTypeName: null,
      objectCategory: null,
      actionCode,
      actionName,
      beforeStatus: null,
      afterStatus: null,
      ruleId: null,
      ruleCode: null,
      ruleMatched: false,
      resultStatus: "failed",
      resultMessage: "未找到内部二维码，扫码事实已记录但不会执行任何业务动作。",
      isInventoryImpact: false,
      inventoryMovementId: null,
      requiresConfirmation: false,
      confirmationStatus: "无需确认",
      importBatchId: null,
      outsourcingOrderId: null,
      productionRecordId: null,
      exportBatchId: null,
      materialId: null,
      productItemId: null,
      manualId: null,
    };
  }

  const base = {
    qrCodeId: qrRecord.id,
    qrCode: qrRecord.qrCode,
    objectTypeCode: qrRecord.objectTypeCode,
    objectTypeName: qrRecord.objectTypeName,
    objectCategory: qrRecord.objectCategory,
    actionCode,
    actionName,
    beforeStatus: qrRecord.status,
    afterStatus: rule?.toStatus === "状态不变" ? qrRecord.status : rule?.toStatus || null,
    ruleId: rule?.id || null,
    ruleCode: rule?.ruleCode || null,
    ruleMatched: Boolean(rule),
    isInventoryImpact: getRuleBoolean(rule, "isInventoryImpact"),
    inventoryMovementId: null,
    requiresConfirmation: getRuleBoolean(rule, "requiresConfirmation"),
    importBatchId: qrRecord.importBatchId || null,
    outsourcingOrderId: null,
    productionRecordId: null,
    exportBatchId: qrRecord.exportBatchId || null,
    materialId: qrRecord.materialId || null,
    productItemId: qrRecord.productItemId || null,
    manualId: qrRecord.manualId || null,
  };

  if (!rule) {
    return {
      ...base,
      resultStatus: "failed",
      resultMessage: `当前状态「${qrRecord.status || "未知"}」未匹配「${actionName}」状态流转规则，扫码事实已记录但不会执行库存或业务动作。`,
      isInventoryImpact: false,
      requiresConfirmation: false,
      confirmationStatus: "无需确认",
    };
  }

  if (request.sourceModule === "pda" && !getRuleBoolean(rule, "isPdaEnabled")) {
    return {
      ...base,
      resultStatus: "warning",
      confirmationStatus: "待确认",
      requiresConfirmation: true,
      resultMessage: buildRuleResultMessage({ qrRecord, rule, sourceModule: request.sourceModule, resultStatus: "warning" }),
    };
  }

  if (getRuleBoolean(rule, "isReadOnly")) {
    return {
      ...base,
      resultStatus: "success",
      isInventoryImpact: false,
      requiresConfirmation: false,
      confirmationStatus: "无需确认",
      resultMessage: buildRuleResultMessage({ qrRecord, rule, sourceModule: request.sourceModule, resultStatus: "success" }),
    };
  }

  if (getRuleBoolean(rule, "isInventoryImpact") || getRuleBoolean(rule, "requiresConfirmation")) {
    return {
      ...base,
      resultStatus: "pending_confirmation",
      confirmationStatus: "待确认",
      resultMessage: buildRuleResultMessage({ qrRecord, rule, sourceModule: request.sourceModule, resultStatus: "pending_confirmation" }),
    };
  }

  return {
    ...base,
    resultStatus: "success",
    confirmationStatus: "无需确认",
    resultMessage: buildRuleResultMessage({ qrRecord, rule, sourceModule: request.sourceModule, resultStatus: "success" }),
  };
}

function buildScanEventSqlWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const qrCode = normalizeQrCode(url.searchParams.get("qrCode"));
  const objectTypeCode = normalizeObjectTypeCode(url.searchParams.get("objectTypeCode"));
  const actionCode = normalizeActionCode(url.searchParams.get("actionCode"));
  const resultStatus = cleanText(url.searchParams.get("resultStatus"));
  const confirmationStatus = cleanText(url.searchParams.get("confirmationStatus"));
  const sourceModule = cleanText(url.searchParams.get("sourceModule"));
  const businessNode = cleanText(url.searchParams.get("businessNode"));
  const location = cleanText(url.searchParams.get("location"));
  const deviceCode = cleanText(url.searchParams.get("deviceCode"));
  const operatorId = cleanText(url.searchParams.get("operatorId"));
  const ruleMatched = parseOptionalBoolean(url.searchParams.get("ruleMatched"), "ruleMatched");
  const isInventoryImpact = parseOptionalBoolean(url.searchParams.get("isInventoryImpact"), "isInventoryImpact");
  const scannedAtFrom = parseOptionalDateTime(url.searchParams.get("scannedAtFrom"), "开始时间");
  const scannedAtTo = parseOptionalDateTime(url.searchParams.get("scannedAtTo"), "结束时间");
  const clauses = [];
  const params = [];

  if (keyword) {
    clauses.push(`(
      s."eventCode" LIKE ? OR s."qrCode" LIKE ? OR s."objectTypeCode" LIKE ? OR s."objectTypeName" LIKE ?
      OR s."actionCode" LIKE ? OR s."actionName" LIKE ? OR s."resultMessage" LIKE ? OR s."location" LIKE ?
      OR s."deviceCode" LIKE ? OR s."operatorNameSnapshot" LIKE ?
    )`);
    params.push(...Array(10).fill(`%${keyword}%`));
  }
  if (qrCode) {
    clauses.push('s."qrCode" = ?');
    params.push(qrCode);
  }
  if (objectTypeCode) {
    clauses.push('s."objectTypeCode" = ?');
    params.push(objectTypeCode);
  }
  if (actionCode) {
    clauses.push('s."actionCode" = ?');
    params.push(actionCode);
  }
  if (resultStatus) {
    clauses.push('s."resultStatus" = ?');
    params.push(resultStatus);
  }
  if (confirmationStatus) {
    clauses.push('s."confirmationStatus" = ?');
    params.push(confirmationStatus);
  }
  if (ruleMatched !== undefined) {
    clauses.push('s."ruleMatched" = ?');
    params.push(ruleMatched ? 1 : 0);
  }
  if (isInventoryImpact !== undefined) {
    clauses.push('s."isInventoryImpact" = ?');
    params.push(isInventoryImpact ? 1 : 0);
  }
  for (const [field, value] of [
    ["sourceModule", sourceModule],
    ["businessNode", businessNode],
    ["importBatchId", cleanText(url.searchParams.get("importBatchId"))],
    ["outsourcingOrderId", cleanText(url.searchParams.get("outsourcingOrderId"))],
    ["productionRecordId", cleanText(url.searchParams.get("productionRecordId"))],
    ["exportBatchId", cleanText(url.searchParams.get("exportBatchId"))],
    ["materialId", cleanText(url.searchParams.get("materialId"))],
    ["productItemId", cleanText(url.searchParams.get("productItemId"))],
    ["manualId", cleanText(url.searchParams.get("manualId"))],
    ["location", location],
    ["deviceCode", deviceCode],
    ["operatorId", operatorId],
  ]) {
    if (value) {
      clauses.push(`s."${field}" = ?`);
      params.push(value);
    }
  }
  if (scannedAtFrom) {
    clauses.push('s."scannedAt" >= ?');
    params.push(scannedAtFrom.toISOString());
  }
  if (scannedAtTo) {
    clauses.push('s."scannedAt" <= ?');
    params.push(scannedAtTo.toISOString());
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

function serializeScanEvent(item) {
  return {
    id: item.id,
    value: item.id,
    label: [item.eventCode, item.qrCode, item.actionName].filter(Boolean).join(" / "),
    eventCode: item.eventCode,
    qrCodeId: item.qrCodeId,
    qrCode: item.qrCode,
    objectTypeCode: item.objectTypeCode,
    objectTypeName: item.objectTypeName,
    objectCategory: item.objectCategory,
    actionCode: item.actionCode,
    actionName: item.actionName,
    beforeStatus: item.beforeStatus,
    afterStatus: item.afterStatus,
    ruleId: item.ruleId,
    ruleCode: item.ruleCode,
    ruleMatched: Boolean(item.ruleMatched),
    resultStatus: item.resultStatus,
    resultMessage: item.resultMessage,
    isInventoryImpact: Boolean(item.isInventoryImpact),
    inventoryMovementId: item.inventoryMovementId,
    requiresConfirmation: Boolean(item.requiresConfirmation),
    confirmationStatus: item.confirmationStatus,
    sourceModule: item.sourceModule,
    businessNode: item.businessNode,
    importBatchId: item.importBatchId,
    outsourcingOrderId: item.outsourcingOrderId,
    productionRecordId: item.productionRecordId,
    exportBatchId: item.exportBatchId,
    materialId: item.materialId,
    productItemId: item.productItemId,
    manualId: item.manualId,
    location: item.location,
    deviceCode: item.deviceCode,
    deviceName: item.deviceName,
    appVersion: item.appVersion,
    operatorId: item.operatorId,
    operatorNameSnapshot: item.operatorNameSnapshot,
    scannedAt: toDateTimeIso(item.scannedAt),
    remark: item.remark,
    createdAt: toDateTimeIso(item.createdAt),
    updatedAt: toDateTimeIso(item.updatedAt),
    qrCodeLedger: item.qrCodeId ? { id: item.qrCodeId, qrCode: item.linkedQrCode || item.qrCode } : null,
    rule: item.ruleId ? { id: item.ruleId, ruleCode: item.linkedRuleCode || item.ruleCode } : null,
    importBatch: item.importBatchId ? { id: item.importBatchId, importBatchNo: item.importBatchNo } : null,
    outsourcingOrder: item.outsourcingOrderId ? { id: item.outsourcingOrderId, outsourcingNo: item.outsourcingNo } : null,
    productionRecord: item.productionRecordId ? { id: item.productionRecordId, productionNo: item.productionNo } : null,
    exportBatch: item.exportBatchId ? { id: item.exportBatchId, exportBatchNo: item.exportBatchNo } : null,
    material: item.materialId ? { id: item.materialId, code: item.materialCode, name: item.materialName } : null,
    productItem: item.productItemId ? { id: item.productItemId, code: item.productItemCode, name: item.productItemName } : null,
    manual: item.manualId ? { id: item.manualId, manualNo: item.manualNo } : null,
    operator: item.operatorId ? { id: item.operatorId, name: item.operatorName || item.operatorNameSnapshot } : null,
    boundaryNote: SCAN_EVENT_BOUNDARY_NOTE,
  };
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

async function findQrRecordByCode(qrCode) {
  const rows = await prisma.$queryRawUnsafe(
    'SELECT * FROM "internal_qr_codes" WHERE "qrCode" = ? LIMIT 1',
    normalizeQrCode(qrCode),
  );
  return rows[0] || null;
}

async function findMatchingRule(qrRecord, actionCode) {
  if (!qrRecord) return null;
  const rows = await prisma.$queryRawUnsafe(
    `SELECT * FROM "object_state_rules"
     WHERE "objectTypeCode" = ? AND "actionCode" = ? AND "isActive" = 1
       AND ("fromStatus" = ? OR "fromStatus" = ?)
     ORDER BY CASE WHEN "fromStatus" = ? THEN 0 ELSE 1 END, "sortOrder" ASC
     LIMIT 1`,
    qrRecord.objectTypeCode,
    actionCode,
    qrRecord.status,
    "任意状态",
    qrRecord.status,
  );
  return rows[0] || null;
}

async function evaluateScanEventRequest(request) {
  const qrRecord = await findQrRecordByCode(request.qrCode);
  const rule = await findMatchingRule(qrRecord, request.actionCode);
  return evaluateScanEventResult({ qrRecord, rule, request });
}

async function getNextScanEventSequenceNo(tx, scannedAt) {
  const key = toDateKey(scannedAt);
  const rows = await tx.$queryRawUnsafe(
    'SELECT MAX(CAST(substr("eventCode", -6) AS INTEGER)) AS "maxSequenceNo" FROM "scan_events" WHERE "eventCode" LIKE ?',
    `SCAN-${key}-%`,
  );
  return Number(rows[0]?.maxSequenceNo || 0) + 1;
}

function insertFieldsFromPayload(payload) {
  return [
    "id",
    "eventCode",
    "qrCodeId",
    "qrCode",
    "objectTypeCode",
    "objectTypeName",
    "objectCategory",
    "actionCode",
    "actionName",
    "beforeStatus",
    "afterStatus",
    "ruleId",
    "ruleCode",
    "ruleMatched",
    "resultStatus",
    "resultMessage",
    "isInventoryImpact",
    "inventoryMovementId",
    "requiresConfirmation",
    "confirmationStatus",
    "sourceModule",
    "businessNode",
    "importBatchId",
    "outsourcingOrderId",
    "productionRecordId",
    "exportBatchId",
    "materialId",
    "productItemId",
    "manualId",
    "location",
    "deviceCode",
    "deviceName",
    "appVersion",
    "operatorId",
    "operatorNameSnapshot",
    "scannedAt",
    "remark",
    "updatedAt",
  ].map((field) => {
    if (field === "id") return randomUUID();
    if (field === "ruleMatched" || field === "isInventoryImpact" || field === "requiresConfirmation") {
      return payload[field] ? 1 : 0;
    }
    if (field === "updatedAt") return new Date().toISOString();
    return payload[field];
  });
}

async function insertScanEvent(tx, payload) {
  const fields = [
    "id",
    "eventCode",
    "qrCodeId",
    "qrCode",
    "objectTypeCode",
    "objectTypeName",
    "objectCategory",
    "actionCode",
    "actionName",
    "beforeStatus",
    "afterStatus",
    "ruleId",
    "ruleCode",
    "ruleMatched",
    "resultStatus",
    "resultMessage",
    "isInventoryImpact",
    "inventoryMovementId",
    "requiresConfirmation",
    "confirmationStatus",
    "sourceModule",
    "businessNode",
    "importBatchId",
    "outsourcingOrderId",
    "productionRecordId",
    "exportBatchId",
    "materialId",
    "productItemId",
    "manualId",
    "location",
    "deviceCode",
    "deviceName",
    "appVersion",
    "operatorId",
    "operatorNameSnapshot",
    "scannedAt",
    "remark",
    "updatedAt",
  ];
  const params = insertFieldsFromPayload(payload);
  const placeholders = fields.map(() => "?").join(", ");
  await tx.$executeRawUnsafe(
    `INSERT INTO "scan_events" (${fields.map((field) => `"${field}"`).join(", ")}) VALUES (${placeholders})`,
    ...params,
  );
  return params[0];
}

async function findScanEventById(id) {
  const rows = await prisma.$queryRawUnsafe(`${SCAN_EVENT_SELECT} WHERE s."id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function listScanEvents(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildScanEventSqlWhere(url);
  const [items, totals] = await Promise.all([
    prisma.$queryRawUnsafe(
      `${SCAN_EVENT_SELECT} ${where.sql} ORDER BY s."scannedAt" DESC, s."createdAt" DESC LIMIT ? OFFSET ?`,
      ...where.params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS "count" FROM "scan_events" s ${where.sql}`,
      ...where.params,
    ),
  ]);

  ok(res, {
    items: items.map(serializeScanEvent),
    page,
    pageSize,
    total: Number(totals[0]?.count || 0),
  });
}

async function listScanEventOptions(req, res) {
  await requireLogin(req);
  const items = await prisma.$queryRawUnsafe(
    `${SCAN_EVENT_SELECT} ORDER BY s."scannedAt" DESC, s."createdAt" DESC LIMIT 200`,
  );
  ok(res, { items: items.map(serializeScanEvent) });
}

async function getScanEvent(req, res, id) {
  await requireLogin(req);
  const item = await findScanEventById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "扫码流水不存在");
  ok(res, serializeScanEvent(item));
}

async function validateScanEvent(req, res, readJson) {
  await requireLogin(req);
  const request = validateScanEventRequestPayload(await readJson(req));
  const evaluated = await evaluateScanEventRequest(request);
  ok(res, {
    ...evaluated,
    sourceModule: request.sourceModule,
    businessNode: request.businessNode,
    location: request.location,
    deviceCode: request.deviceCode,
    deviceName: request.deviceName,
    appVersion: request.appVersion,
    scannedAt: toDateTimeIso(request.scannedAt),
    boundaryNote: SCAN_EVENT_BOUNDARY_NOTE,
  });
}

async function createScanEvent(req, res, readJson) {
  const user = await requireLogin(req);
  const body = await readJson(req);
  const request = validateScanEventRequestPayload(body);
  const businessLinks = extractScanEventBusinessLinks(body);
  const evaluated = await evaluateScanEventRequest(request);
  const scannedAt = request.scannedAt || new Date();
  const id = await prisma.$transaction(async (tx) => {
    const sequenceNo = await getNextScanEventSequenceNo(tx, scannedAt);
    const eventCode = buildScanEventCode(scannedAt, sequenceNo);
    const payload = validateScanEventPayload({
      ...evaluated,
      eventCode,
      sourceModule: request.sourceModule,
      businessNode: request.businessNode || evaluated.businessNode,
      location: request.location,
      deviceCode: request.deviceCode,
      deviceName: request.deviceName,
      appVersion: request.appVersion,
      importBatchId: businessLinks.importBatchId || evaluated.importBatchId,
      outsourcingOrderId: businessLinks.outsourcingOrderId || evaluated.outsourcingOrderId,
      productionRecordId: businessLinks.productionRecordId || evaluated.productionRecordId,
      exportBatchId: businessLinks.exportBatchId || evaluated.exportBatchId,
      materialId: businessLinks.materialId || evaluated.materialId,
      productItemId: businessLinks.productItemId || evaluated.productItemId,
      manualId: businessLinks.manualId || evaluated.manualId,
      operatorId: user.id,
      operatorNameSnapshot: user.name,
      scannedAt,
      remark: request.remark,
    });
    return insertScanEvent(tx, payload);
  });
  const item = await findScanEventById(id);
  ok(res, serializeScanEvent(item), "扫码流水已记录");
}

async function handleScanEventApi(req, res, path, url, readJson, apiPrefix) {
  const basePath = `${apiPrefix}/scan-events`;
  if (path === basePath && req.method === "GET") {
    return listScanEvents(req, res, url);
  }
  if (path === `${basePath}/options` && req.method === "GET") {
    return listScanEventOptions(req, res);
  }
  if (path === `${basePath}/validate` && req.method === "POST") {
    return validateScanEvent(req, res, readJson);
  }
  if (path === basePath && req.method === "POST") {
    return createScanEvent(req, res, readJson);
  }

  const detailMatch = path.match(new RegExp(`^${basePath}/([^/]+)$`));
  if (detailMatch && req.method === "GET") {
    return getScanEvent(req, res, detailMatch[1]);
  }

  return false;
}

module.exports = {
  SCAN_EVENT_BOUNDARY_NOTE,
  SCAN_EVENT_SEED_ITEMS,
  buildScanEventCode,
  buildScanEventSqlWhere,
  evaluateScanEventResult,
  handleScanEventApi,
  serializeScanEvent,
  validateScanEventPayload,
  validateScanEventRequestPayload,
};
