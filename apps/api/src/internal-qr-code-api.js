const { randomUUID } = require("node:crypto");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { INTERNAL_QR_CODE_SEED_ITEMS } = require("./internal-qr-code-data");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const INTERNAL_QR_CODE_PREFIX = "SIM";
const INTERNAL_QR_DEFAULT_STATUS = "已生成";
const INTERNAL_QR_VOID_STATUS = "已作废";
const INTERNAL_QR_DEFAULT_PRINT_STATUS = "未打印";
const INTERNAL_QR_BOUNDARY_NOTE =
  "二维码台账只生成运营工厂内部二维码编号和台账记录，不生成二维码图片，不打印标签，不执行 PDA 扫码，不改变库存，不生成库存流水，也不代表货物已入库。";

const INTERNAL_QR_CODE_SELECT = `
SELECT
  q.*,
  pr."ruleCode" AS "packageRuleCode",
  slr."recordCode" AS "supplierRecordCode",
  ib."importBatchNo" AS "importBatchNo",
  m."code" AS "materialCode",
  m."name" AS "materialName",
  pi."code" AS "productItemCode",
  pi."name" AS "productItemName",
  pm."manualNo" AS "manualNo",
  eb."exportBatchNo" AS "exportBatchNo"
FROM "internal_qr_codes" q
LEFT JOIN "package_rules" pr ON pr."id" = q."packageRuleId"
LEFT JOIN "supplier_label_records" slr ON slr."id" = q."supplierLabelRecordId"
LEFT JOIN "import_batches" ib ON ib."id" = q."importBatchId"
LEFT JOIN "materials" m ON m."id" = q."materialId"
LEFT JOIN "product_items" pi ON pi."id" = q."productItemId"
LEFT JOIN "processing_manuals" pm ON pm."id" = q."manualId"
LEFT JOIN "export_batches" eb ON eb."id" = q."exportBatchId"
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

function requiredString(body, field, label) {
  const value = cleanText(body[field]);
  if (!value) {
    const error = new Error(`请填写${label}`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function parseBooleanValue(value, label) {
  if (typeof value === "boolean") return value;
  if (["true", "1", "是"].includes(String(value))) return true;
  if (["false", "0", "否"].includes(String(value))) return false;
  const error = new Error(`${label}必须是 true 或 false`);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  throw error;
}

function parseOptionalBoolean(value, label) {
  if (value === undefined || value === null || value === "") return undefined;
  return parseBooleanValue(value, label);
}

function getBooleanFilter(url, paramNames, label) {
  for (const name of paramNames) {
    const value = url.searchParams.get(name);
    if (value === null || value === "" || value === "all") continue;
    return parseBooleanValue(value, label);
  }
  return undefined;
}

function parseOptionalNumber(value, label) {
  if (value === undefined || value === null || value === "") return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    const error = new Error(`${label}必须是大于等于 0 的数字`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return number;
}

function parseNullableNumber(value, label) {
  const number = parseOptionalNumber(value, label);
  return number === undefined ? null : number;
}

function normalizeObjectTypeCode(value) {
  return cleanText(value).toUpperCase();
}

function normalizeDateOnly(value, label = "日期") {
  const raw = value instanceof Date ? value : new Date(`${cleanText(value).slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(raw.getTime())) {
    const error = new Error(`${label}格式不正确`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return new Date(Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate()));
}

function parseOptionalDateOnly(value, label) {
  if (value === undefined || value === null || value === "") return undefined;
  return normalizeDateOnly(value, label);
}

function toDateInputValue(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function toDateTimeIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function toSequenceDateParam(value) {
  return normalizeDateOnly(value, "生成日期");
}

function toSequenceDateKey(value) {
  return normalizeDateOnly(value, "生成日期").toISOString().slice(0, 10).replaceAll("-", "");
}

function buildInternalQrCodeFromSequence(objectTypeCode, sequenceDate, sequenceNo) {
  const code = normalizeObjectTypeCode(objectTypeCode);
  if (!code) {
    const error = new Error("请填写对象类型编码");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  const sequence = Number(sequenceNo);
  if (!Number.isInteger(sequence) || sequence < 1) {
    const error = new Error("流水号必须是大于 0 的整数");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return `${INTERNAL_QR_CODE_PREFIX}-${code}-${toSequenceDateKey(sequenceDate)}-${String(sequence).padStart(6, "0")}`;
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

function validateCommonLedgerPayload(body = {}) {
  const objectTypeCode = normalizeObjectTypeCode(body.objectTypeCode);
  if (!objectTypeCode) {
    const error = new Error("请选择对象类型");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  const materialId = nullableText(body.materialId);
  const productItemId = nullableText(body.productItemId);
  if (materialId && productItemId) {
    const error = new Error("不能同时关联料件和成品");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  return {
    objectTypeCode,
    packageRuleId: nullableText(body.packageRuleId),
    supplierLabelRecordId: nullableText(body.supplierLabelRecordId),
    importBatchId: nullableText(body.importBatchId),
    materialId,
    productItemId,
    manualId: nullableText(body.manualId),
    exportBatchId: nullableText(body.exportBatchId),
    itemNameSnapshot: nullableText(body.itemNameSnapshot),
    batchNoSnapshot: nullableText(body.batchNoSnapshot),
    supplierBatchNoSnapshot: nullableText(body.supplierBatchNoSnapshot),
    supplierPackageNoSnapshot: nullableText(body.supplierPackageNoSnapshot),
    packageType: nullableText(body.packageType),
    packageUnit: nullableText(body.packageUnit),
    netWeight: parseNullableNumber(body.netWeight, "净重"),
    grossWeight: parseNullableNumber(body.grossWeight, "毛重"),
    weightUnit: nullableText(body.weightUnit) || "kg",
    currentLocation: nullableText(body.currentLocation),
    bondedFlag: body.bondedFlag === undefined ? true : parseBooleanValue(body.bondedFlag, "bondedFlag"),
    sequenceDate: parseOptionalDateOnly(body.sequenceDate, "生成日期") || normalizeDateOnly(new Date(), "生成日期"),
    status: nullableText(body.status) || INTERNAL_QR_DEFAULT_STATUS,
    remark: nullableText(body.remark),
  };
}

function validateInternalQrCodeGeneratePayload(body = {}) {
  return validateCommonLedgerPayload(body);
}

function validateInternalQrCodeBatchGeneratePayload(body = {}) {
  const quantity = Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    const error = new Error("生成数量必须是 1-100 的整数");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  if (nullableText(body.supplierLabelRecordId)) {
    const error = new Error("批量生成不支持绑定单条供应商原标签");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return {
    ...validateCommonLedgerPayload({ ...body, supplierLabelRecordId: null }),
    quantity,
  };
}

function validateInternalQrCodePatchPayload(body = {}) {
  const forbiddenFields = [
    ["qrCode", "不允许修改二维码编号"],
    ["qrPrefix", "不允许修改二维码编号前缀"],
    ["objectTypeCode", "不允许修改对象类型"],
    ["objectTypeName", "不允许修改对象类型"],
    ["objectCategory", "不允许修改对象类型"],
    ["sequenceDate", "不允许修改二维码流水日期"],
    ["sequenceNo", "不允许修改二维码流水号"],
    ["printStatus", "不允许在二维码台账维护中修改打印状态"],
    ["printCount", "不允许在二维码台账维护中修改打印次数"],
    ["lastPrintedAt", "不允许在二维码台账维护中修改打印时间"],
    ["status", "不允许直接修改二维码状态，请使用作废或后续扫码动作"],
  ];
  for (const [field, message] of forbiddenFields) {
    if (body[field] !== undefined) {
      const error = new Error(message);
      error.statusCode = 400;
      error.code = "VALIDATION_ERROR";
      throw error;
    }
  }

  return {
    itemNameSnapshot: body.itemNameSnapshot === undefined ? undefined : nullableText(body.itemNameSnapshot),
    batchNoSnapshot: body.batchNoSnapshot === undefined ? undefined : nullableText(body.batchNoSnapshot),
    supplierBatchNoSnapshot: body.supplierBatchNoSnapshot === undefined ? undefined : nullableText(body.supplierBatchNoSnapshot),
    supplierPackageNoSnapshot: body.supplierPackageNoSnapshot === undefined ? undefined : nullableText(body.supplierPackageNoSnapshot),
    packageType: body.packageType === undefined ? undefined : nullableText(body.packageType),
    packageUnit: body.packageUnit === undefined ? undefined : nullableText(body.packageUnit),
    netWeight: body.netWeight === undefined ? undefined : parseNullableNumber(body.netWeight, "净重"),
    grossWeight: body.grossWeight === undefined ? undefined : parseNullableNumber(body.grossWeight, "毛重"),
    weightUnit: body.weightUnit === undefined ? undefined : nullableText(body.weightUnit) || "kg",
    currentLocation: body.currentLocation === undefined ? undefined : nullableText(body.currentLocation),
    bondedFlag: parseOptionalBoolean(body.bondedFlag, "bondedFlag"),
    remark: body.remark === undefined ? undefined : nullableText(body.remark),
  };
}

function validateInternalQrCodeVoidPayload(body = {}) {
  return {
    voidReason: requiredString(body, "voidReason", "作废原因"),
  };
}

function buildInternalQrCodeSqlWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const objectTypeCode = normalizeObjectTypeCode(url.searchParams.get("objectTypeCode"));
  const objectCategory = cleanText(url.searchParams.get("objectCategory"));
  const status = cleanText(url.searchParams.get("status"));
  const printStatus = cleanText(url.searchParams.get("printStatus"));
  const packageRuleId = cleanText(url.searchParams.get("packageRuleId"));
  const supplierLabelRecordId = cleanText(url.searchParams.get("supplierLabelRecordId"));
  const importBatchId = cleanText(url.searchParams.get("importBatchId"));
  const materialId = cleanText(url.searchParams.get("materialId"));
  const productItemId = cleanText(url.searchParams.get("productItemId"));
  const manualId = cleanText(url.searchParams.get("manualId"));
  const exportBatchId = cleanText(url.searchParams.get("exportBatchId"));
  const bondedFlag = getBooleanFilter(url, ["bondedFlag", "isBondedRelated"], "bondedFlag");
  const createdAtFrom = parseOptionalDateOnly(url.searchParams.get("createdAtFrom"), "开始日期");
  const createdAtTo = parseOptionalDateOnly(url.searchParams.get("createdAtTo"), "结束日期");
  const clauses = [];
  const params = [];

  if (keyword) {
    clauses.push(`(
      q."qrCode" LIKE ? OR q."objectTypeCode" LIKE ? OR q."objectTypeName" LIKE ? OR q."itemNameSnapshot" LIKE ?
      OR q."batchNoSnapshot" LIKE ? OR q."supplierBatchNoSnapshot" LIKE ? OR q."supplierPackageNoSnapshot" LIKE ?
      OR pr."ruleCode" LIKE ? OR slr."recordCode" LIKE ? OR ib."importBatchNo" LIKE ?
    )`);
    params.push(...Array(10).fill(`%${keyword}%`));
  }
  if (objectTypeCode) {
    clauses.push('q."objectTypeCode" = ?');
    params.push(objectTypeCode);
  }
  if (objectCategory) {
    clauses.push('q."objectCategory" = ?');
    params.push(objectCategory);
  }
  if (status) {
    clauses.push('q."status" = ?');
    params.push(status);
  }
  if (printStatus) {
    clauses.push('q."printStatus" = ?');
    params.push(printStatus);
  }
  for (const [field, value] of [
    ["packageRuleId", packageRuleId],
    ["supplierLabelRecordId", supplierLabelRecordId],
    ["importBatchId", importBatchId],
    ["materialId", materialId],
    ["productItemId", productItemId],
    ["manualId", manualId],
    ["exportBatchId", exportBatchId],
  ]) {
    if (value) {
      clauses.push(`q."${field}" = ?`);
      params.push(value);
    }
  }
  if (bondedFlag !== undefined) {
    clauses.push('q."bondedFlag" = ?');
    params.push(bondedFlag ? 1 : 0);
  }
  if (createdAtFrom) {
    clauses.push('q."createdAt" >= ?');
    params.push(createdAtFrom.toISOString());
  }
  if (createdAtTo) {
    clauses.push('q."createdAt" <= ?');
    params.push(new Date(createdAtTo.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString());
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

function formatWeight(value, unit) {
  if (value === undefined || value === null || value === "") return "待确认";
  return `${Number(value)} ${unit || "kg"}`;
}

function serializeInternalQrCode(item) {
  const labelParts = [item.qrCode, item.objectTypeName, item.itemNameSnapshot].filter(Boolean);
  return {
    id: item.id,
    value: item.id,
    label: labelParts.join(" / "),
    qrCode: item.qrCode,
    qrPrefix: item.qrPrefix,
    qrObjectCodeId: item.qrObjectCodeId,
    objectTypeCode: item.objectTypeCode,
    objectTypeName: item.objectTypeName,
    objectCategory: item.objectCategory,
    sequenceDate: toDateInputValue(item.sequenceDate),
    sequenceNo: Number(item.sequenceNo || 0),
    status: item.status,
    packageRuleId: item.packageRuleId,
    supplierLabelRecordId: item.supplierLabelRecordId,
    importBatchId: item.importBatchId,
    materialId: item.materialId,
    productItemId: item.productItemId,
    manualId: item.manualId,
    exportBatchId: item.exportBatchId,
    itemNameSnapshot: item.itemNameSnapshot,
    batchNoSnapshot: item.batchNoSnapshot,
    supplierBatchNoSnapshot: item.supplierBatchNoSnapshot,
    supplierPackageNoSnapshot: item.supplierPackageNoSnapshot,
    packageType: item.packageType,
    packageUnit: item.packageUnit,
    netWeight: item.netWeight === null || item.netWeight === undefined ? null : Number(item.netWeight),
    grossWeight: item.grossWeight === null || item.grossWeight === undefined ? null : Number(item.grossWeight),
    weightUnit: item.weightUnit || "kg",
    netWeightLabel: formatWeight(item.netWeight, item.weightUnit),
    grossWeightLabel: formatWeight(item.grossWeight, item.weightUnit),
    currentLocation: item.currentLocation,
    bondedFlag: Boolean(item.bondedFlag),
    printStatus: item.printStatus,
    printCount: Number(item.printCount || 0),
    lastPrintedAt: toDateTimeIso(item.lastPrintedAt),
    voidReason: item.voidReason,
    voidedAt: toDateTimeIso(item.voidedAt),
    remark: item.remark,
    createdAt: toDateTimeIso(item.createdAt),
    updatedAt: toDateTimeIso(item.updatedAt),
    packageRule: item.packageRuleId ? { id: item.packageRuleId, ruleCode: item.packageRuleCode } : null,
    supplierLabelRecord: item.supplierLabelRecordId ? { id: item.supplierLabelRecordId, recordCode: item.supplierRecordCode } : null,
    importBatch: item.importBatchId ? { id: item.importBatchId, importBatchNo: item.importBatchNo } : null,
    material: item.materialId ? { id: item.materialId, code: item.materialCode, name: item.materialName } : null,
    productItem: item.productItemId ? { id: item.productItemId, code: item.productItemCode, name: item.productItemName } : null,
    manual: item.manualId ? { id: item.manualId, manualNo: item.manualNo } : null,
    exportBatch: item.exportBatchId ? { id: item.exportBatchId, exportBatchNo: item.exportBatchNo } : null,
    boundaryNote: INTERNAL_QR_BOUNDARY_NOTE,
  };
}

async function findOne(tx, tableName, id) {
  const safeTables = new Set([
    "qr_object_codes",
    "package_rules",
    "supplier_label_records",
    "import_batches",
    "materials",
    "product_items",
    "processing_manuals",
    "export_batches",
  ]);
  if (!id) return null;
  if (!safeTables.has(tableName)) throw new Error(`不允许查询表：${tableName}`);
  const rows = await tx.$queryRawUnsafe(`SELECT * FROM "${tableName}" WHERE "id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function findQrObjectCodeByCode(tx, objectTypeCode) {
  const rows = await tx.$queryRawUnsafe('SELECT * FROM "qr_object_codes" WHERE "code" = ? LIMIT 1', objectTypeCode);
  return rows[0] || null;
}

function applyIfBlank(target, field, value) {
  if ((target[field] === undefined || target[field] === null || target[field] === "") && value !== undefined && value !== null && value !== "") {
    target[field] = value;
  }
}

async function ensureNoActiveSupplierLabelDuplicate(tx, supplierLabelRecordId) {
  if (!supplierLabelRecordId) return;
  const rows = await tx.$queryRawUnsafe(
    'SELECT "id", "qrCode" FROM "internal_qr_codes" WHERE "supplierLabelRecordId" = ? AND "status" <> ? LIMIT 1',
    supplierLabelRecordId,
    INTERNAL_QR_VOID_STATUS,
  );
  if (rows.length) {
    const error = new Error(`该供应商原标签已生成内部二维码：${rows[0].qrCode}`);
    error.statusCode = 409;
    error.code = "DUPLICATE_SUPPLIER_LABEL_QR";
    throw error;
  }
}

async function resolveInternalQrCodePayload(tx, payload, options = {}) {
  const qrObjectCode = await findQrObjectCodeByCode(tx, payload.objectTypeCode);
  if (!qrObjectCode || !qrObjectCode.isActive) {
    const error = new Error("对象类型编码不存在或已停用");
    error.statusCode = 400;
    error.code = "INVALID_OBJECT_TYPE";
    throw error;
  }
  const resolved = {
    ...payload,
    qrObjectCodeId: qrObjectCode.id,
    objectTypeCode: qrObjectCode.code,
    objectTypeName: qrObjectCode.name,
    objectCategory: qrObjectCode.category,
  };

  let supplierLabelRecord = null;
  if (resolved.supplierLabelRecordId) {
    if (options.skipSupplierDuplicateCheck !== true) {
      await ensureNoActiveSupplierLabelDuplicate(tx, resolved.supplierLabelRecordId);
    }
    supplierLabelRecord = await findOne(tx, "supplier_label_records", resolved.supplierLabelRecordId);
    if (!supplierLabelRecord || !supplierLabelRecord.isActive) {
      const error = new Error("供应商原标签留存记录不存在或已停用");
      error.statusCode = 400;
      error.code = "INVALID_SUPPLIER_LABEL";
      throw error;
    }
    applyIfBlank(resolved, "importBatchId", supplierLabelRecord.importBatchId);
    applyIfBlank(resolved, "materialId", supplierLabelRecord.materialId);
    applyIfBlank(resolved, "packageRuleId", supplierLabelRecord.packageRuleId);
    applyIfBlank(resolved, "supplierBatchNoSnapshot", supplierLabelRecord.supplierBatchNo);
    applyIfBlank(resolved, "supplierPackageNoSnapshot", supplierLabelRecord.supplierPackageNo);
    applyIfBlank(resolved, "netWeight", supplierLabelRecord.netWeight);
    applyIfBlank(resolved, "grossWeight", supplierLabelRecord.grossWeight);
    applyIfBlank(resolved, "weightUnit", supplierLabelRecord.weightUnit);
    applyIfBlank(resolved, "packageType", supplierLabelRecord.packageType);
    applyIfBlank(resolved, "batchNoSnapshot", supplierLabelRecord.supplierBatchNo);
  }

  let packageRule = null;
  if (resolved.packageRuleId) {
    packageRule = await findOne(tx, "package_rules", resolved.packageRuleId);
    if (!packageRule || !packageRule.isActive) {
      const error = new Error("包装规则不存在或已停用");
      error.statusCode = 400;
      error.code = "INVALID_PACKAGE_RULE";
      throw error;
    }
    if (packageRule.objectTypeCode !== resolved.objectTypeCode) {
      const error = new Error("包装规则对象类型与二维码对象类型不一致");
      error.statusCode = 400;
      error.code = "PACKAGE_RULE_OBJECT_MISMATCH";
      throw error;
    }
    if (resolved.materialId && packageRule.materialId && resolved.materialId !== packageRule.materialId) {
      const error = new Error("包装规则关联料件与当前料件不一致");
      error.statusCode = 400;
      error.code = "PACKAGE_RULE_ITEM_MISMATCH";
      throw error;
    }
    if (resolved.productItemId && packageRule.productItemId && resolved.productItemId !== packageRule.productItemId) {
      const error = new Error("包装规则关联成品与当前成品不一致");
      error.statusCode = 400;
      error.code = "PACKAGE_RULE_ITEM_MISMATCH";
      throw error;
    }
    applyIfBlank(resolved, "materialId", packageRule.materialId);
    applyIfBlank(resolved, "productItemId", packageRule.productItemId);
    applyIfBlank(resolved, "itemNameSnapshot", packageRule.itemNameSnapshot);
    applyIfBlank(resolved, "packageType", packageRule.packageType);
    applyIfBlank(resolved, "packageUnit", packageRule.packageUnit);
    applyIfBlank(resolved, "netWeight", packageRule.defaultNetWeight);
    applyIfBlank(resolved, "grossWeight", packageRule.defaultGrossWeight);
    applyIfBlank(resolved, "weightUnit", packageRule.weightUnit);
  }

  const importBatch = await findOne(tx, "import_batches", resolved.importBatchId);
  if (resolved.importBatchId && !importBatch) {
    const error = new Error("进口批次不存在");
    error.statusCode = 400;
    error.code = "INVALID_IMPORT_BATCH";
    throw error;
  }
  if (importBatch) {
    applyIfBlank(resolved, "manualId", importBatch.manualId);
    applyIfBlank(resolved, "materialId", importBatch.materialId);
    applyIfBlank(resolved, "batchNoSnapshot", importBatch.importBatchNo);
  }

  const material = await findOne(tx, "materials", resolved.materialId);
  if (resolved.materialId && !material) {
    const error = new Error("料件不存在");
    error.statusCode = 400;
    error.code = "INVALID_MATERIAL";
    throw error;
  }
  const productItem = await findOne(tx, "product_items", resolved.productItemId);
  if (resolved.productItemId && !productItem) {
    const error = new Error("成品/中间品不存在");
    error.statusCode = 400;
    error.code = "INVALID_PRODUCT_ITEM";
    throw error;
  }
  if (resolved.materialId && resolved.productItemId) {
    const error = new Error("不能同时关联料件和成品");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  if (resolved.manualId && !(await findOne(tx, "processing_manuals", resolved.manualId))) {
    const error = new Error("进料加工手册不存在");
    error.statusCode = 400;
    error.code = "INVALID_MANUAL";
    throw error;
  }
  if (resolved.exportBatchId && !(await findOne(tx, "export_batches", resolved.exportBatchId))) {
    const error = new Error("出口批次不存在");
    error.statusCode = 400;
    error.code = "INVALID_EXPORT_BATCH";
    throw error;
  }

  if (material) applyIfBlank(resolved, "itemNameSnapshot", material.name);
  if (productItem) applyIfBlank(resolved, "itemNameSnapshot", productItem.name);

  return {
    ...resolved,
    itemNameSnapshot: resolved.itemNameSnapshot || null,
    batchNoSnapshot: resolved.batchNoSnapshot || null,
    supplierBatchNoSnapshot: resolved.supplierBatchNoSnapshot || null,
    supplierPackageNoSnapshot: resolved.supplierPackageNoSnapshot || null,
    packageType: resolved.packageType || null,
    packageUnit: resolved.packageUnit || null,
    weightUnit: resolved.weightUnit || "kg",
    currentLocation: resolved.currentLocation || null,
    remark: resolved.remark || null,
  };
}

async function getNextSequenceNo(tx, objectTypeCode, sequenceDate) {
  const rows = await tx.$queryRawUnsafe(
    'SELECT MAX("sequenceNo") AS "maxSequenceNo" FROM "internal_qr_codes" WHERE "objectTypeCode" = ? AND "sequenceDate" = ?',
    objectTypeCode,
    toSequenceDateParam(sequenceDate),
  );
  return Number(rows[0]?.maxSequenceNo || 0) + 1;
}

function insertParamsFromPayload(payload, qrCode, sequenceNo, updatedAt) {
  return [
    qrCode,
    INTERNAL_QR_CODE_PREFIX,
    payload.qrObjectCodeId,
    payload.objectTypeCode,
    payload.objectTypeName,
    payload.objectCategory,
    toSequenceDateParam(payload.sequenceDate),
    sequenceNo,
    payload.status,
    payload.packageRuleId,
    payload.supplierLabelRecordId,
    payload.importBatchId,
    payload.materialId,
    payload.productItemId,
    payload.manualId,
    payload.exportBatchId,
    payload.itemNameSnapshot,
    payload.batchNoSnapshot,
    payload.supplierBatchNoSnapshot,
    payload.supplierPackageNoSnapshot,
    payload.packageType,
    payload.packageUnit,
    payload.netWeight,
    payload.grossWeight,
    payload.weightUnit,
    payload.currentLocation,
    payload.bondedFlag ? 1 : 0,
    INTERNAL_QR_DEFAULT_PRINT_STATUS,
    0,
    null,
    null,
    null,
    payload.remark,
    updatedAt,
  ];
}

async function insertInternalQrCode(tx, payload, sequenceNo) {
  const id = randomUUID();
  const qrCode = buildInternalQrCodeFromSequence(payload.objectTypeCode, payload.sequenceDate, sequenceNo);
  const updatedAt = new Date().toISOString();
  await tx.$executeRawUnsafe(
    `INSERT INTO "internal_qr_codes" (
      "id", "qrCode", "qrPrefix", "qrObjectCodeId", "objectTypeCode", "objectTypeName", "objectCategory",
      "sequenceDate", "sequenceNo", "status", "packageRuleId", "supplierLabelRecordId", "importBatchId",
      "materialId", "productItemId", "manualId", "exportBatchId", "itemNameSnapshot", "batchNoSnapshot",
      "supplierBatchNoSnapshot", "supplierPackageNoSnapshot", "packageType", "packageUnit", "netWeight",
      "grossWeight", "weightUnit", "currentLocation", "bondedFlag", "printStatus", "printCount", "lastPrintedAt",
      "voidReason", "voidedAt", "remark", "updatedAt"
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ...insertParamsFromPayload(payload, qrCode, sequenceNo, updatedAt),
  );
  return id;
}

async function findInternalQrCodeById(id) {
  const rows = await prisma.$queryRawUnsafe(`${INTERNAL_QR_CODE_SELECT} WHERE q."id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function listInternalQrCodes(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildInternalQrCodeSqlWhere(url);
  const [items, totals] = await Promise.all([
    prisma.$queryRawUnsafe(
      `${INTERNAL_QR_CODE_SELECT} ${where.sql} ORDER BY q."createdAt" DESC LIMIT ? OFFSET ?`,
      ...where.params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS "count" FROM "internal_qr_codes" q
       LEFT JOIN "package_rules" pr ON pr."id" = q."packageRuleId"
       LEFT JOIN "supplier_label_records" slr ON slr."id" = q."supplierLabelRecordId"
       LEFT JOIN "import_batches" ib ON ib."id" = q."importBatchId"
       ${where.sql}`,
      ...where.params,
    ),
  ]);

  ok(res, {
    items: items.map(serializeInternalQrCode),
    page,
    pageSize,
    total: Number(totals[0]?.count || 0),
  });
}

async function listInternalQrCodeOptions(req, res) {
  await requireLogin(req);
  const items = await prisma.$queryRawUnsafe(
    `${INTERNAL_QR_CODE_SELECT} WHERE q."status" <> ? ORDER BY q."createdAt" DESC LIMIT 200`,
    INTERNAL_QR_VOID_STATUS,
  );
  ok(res, { items: items.map(serializeInternalQrCode) });
}

async function getInternalQrCode(req, res, id) {
  await requireLogin(req);
  const item = await findInternalQrCodeById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "二维码台账记录不存在");
  ok(res, serializeInternalQrCode(item));
}

async function createInternalQrCode(req, res, readJson) {
  await requireLogin(req);
  const payload = validateInternalQrCodeGeneratePayload(await readJson(req));
  const ids = await prisma.$transaction(async (tx) => {
    const resolved = await resolveInternalQrCodePayload(tx, payload);
    const sequenceNo = await getNextSequenceNo(tx, resolved.objectTypeCode, resolved.sequenceDate);
    return [await insertInternalQrCode(tx, resolved, sequenceNo)];
  });
  const item = await findInternalQrCodeById(ids[0]);
  ok(res, serializeInternalQrCode(item), "内部二维码台账已生成");
}

async function batchGenerateInternalQrCodes(req, res, readJson) {
  await requireLogin(req);
  const payload = validateInternalQrCodeBatchGeneratePayload(await readJson(req));
  const ids = await prisma.$transaction(async (tx) => {
    const resolved = await resolveInternalQrCodePayload(tx, payload);
    const firstSequenceNo = await getNextSequenceNo(tx, resolved.objectTypeCode, resolved.sequenceDate);
    const createdIds = [];
    for (let index = 0; index < payload.quantity; index += 1) {
      createdIds.push(await insertInternalQrCode(tx, resolved, firstSequenceNo + index));
    }
    return createdIds;
  });
  const placeholders = ids.map(() => "?").join(", ");
  const items = await prisma.$queryRawUnsafe(
    `${INTERNAL_QR_CODE_SELECT} WHERE q."id" IN (${placeholders}) ORDER BY q."sequenceNo" ASC`,
    ...ids,
  );
  ok(res, { items: items.map(serializeInternalQrCode), total: items.length }, "内部二维码台账已批量生成");
}

async function updateInternalQrCode(req, res, id, readJson) {
  await requireLogin(req);
  const existing = await findInternalQrCodeById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "二维码台账记录不存在");
  if (existing.status === INTERNAL_QR_VOID_STATUS) return fail(res, 400, "VOIDED_RECORD", "已作废二维码台账不能编辑");
  const payload = validateInternalQrCodePatchPayload(await readJson(req));
  const allowedFields = [
    "itemNameSnapshot",
    "batchNoSnapshot",
    "supplierBatchNoSnapshot",
    "supplierPackageNoSnapshot",
    "packageType",
    "packageUnit",
    "netWeight",
    "grossWeight",
    "weightUnit",
    "currentLocation",
    "bondedFlag",
    "remark",
  ];
  const fields = allowedFields.filter((field) => payload[field] !== undefined);
  if (!fields.length) return fail(res, 400, "VALIDATION_ERROR", "没有可更新的二维码台账字段");
  const params = fields.map((field) => (field === "bondedFlag" ? (payload[field] ? 1 : 0) : payload[field]));
  params.push(new Date().toISOString(), id);
  await prisma.$executeRawUnsafe(
    `UPDATE "internal_qr_codes" SET ${fields.map((field) => `"${field}" = ?`).join(", ")}, "updatedAt" = ? WHERE "id" = ?`,
    ...params,
  );
  const item = await findInternalQrCodeById(id);
  ok(res, serializeInternalQrCode(item), "二维码台账已更新");
}

async function voidInternalQrCode(req, res, id, readJson) {
  await requireLogin(req);
  const existing = await findInternalQrCodeById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "二维码台账记录不存在");
  if (existing.status === INTERNAL_QR_VOID_STATUS) return fail(res, 400, "VOIDED_RECORD", "二维码台账已作废");
  const payload = validateInternalQrCodeVoidPayload(await readJson(req));
  const now = new Date().toISOString();
  await prisma.$executeRawUnsafe(
    'UPDATE "internal_qr_codes" SET "status" = ?, "voidReason" = ?, "voidedAt" = ?, "updatedAt" = ? WHERE "id" = ?',
    INTERNAL_QR_VOID_STATUS,
    payload.voidReason,
    now,
    now,
    id,
  );
  const item = await findInternalQrCodeById(id);
  ok(res, serializeInternalQrCode(item), "二维码台账已作废");
}

async function handleInternalQrCodeApi(req, res, path, url, readJson, apiPrefix) {
  const basePath = `${apiPrefix}/internal-qr-codes`;
  if (path === basePath && req.method === "GET") {
    return listInternalQrCodes(req, res, url);
  }
  if (path === `${basePath}/options` && req.method === "GET") {
    return listInternalQrCodeOptions(req, res);
  }
  if (path === basePath && req.method === "POST") {
    return createInternalQrCode(req, res, readJson);
  }
  if (path === `${basePath}/batch-generate` && req.method === "POST") {
    return batchGenerateInternalQrCodes(req, res, readJson);
  }

  const voidMatch = path.match(new RegExp(`^${basePath}/([^/]+)/void$`));
  if (voidMatch && req.method === "POST") {
    return voidInternalQrCode(req, res, voidMatch[1], readJson);
  }

  const detailMatch = path.match(new RegExp(`^${basePath}/([^/]+)$`));
  if (detailMatch && req.method === "GET") {
    return getInternalQrCode(req, res, detailMatch[1]);
  }
  if (detailMatch && req.method === "PATCH") {
    return updateInternalQrCode(req, res, detailMatch[1], readJson);
  }

  return false;
}

module.exports = {
  INTERNAL_QR_CODE_PREFIX,
  INTERNAL_QR_CODE_SEED_ITEMS,
  buildInternalQrCodeFromSequence,
  buildInternalQrCodeSqlWhere,
  handleInternalQrCodeApi,
  serializeInternalQrCode,
  validateInternalQrCodeBatchGeneratePayload,
  validateInternalQrCodeGeneratePayload,
  validateInternalQrCodePatchPayload,
  validateInternalQrCodeVoidPayload,
};
