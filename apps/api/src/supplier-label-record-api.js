const { randomUUID } = require("node:crypto");
const { prisma } = require("./db");
const { ok, fail } = require("./response");
const { USER_ROLES, getAuthenticatedUser, ensureRole } = require("./auth");
const { SUPPLIER_LABEL_RECORD_SEED_ITEMS } = require("./supplier-label-record-data");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const RECORD_CODE_PATTERN = /^SPL-\d{6}-\d{6}$/;

const SUPPLIER_LABEL_RECORD_SELECT = `
  SELECT
    s."id", s."recordCode", s."importBatchId", s."materialId", s."packageRuleId",
    s."supplierName", s."supplierMaterialName", s."supplierBatchNo", s."supplierPackageNo",
    s."supplierQrContent", s."netWeight", s."grossWeight", s."weightUnit", s."packageType",
    s."originCountry", s."productionDate", s."arrivalDate", s."coaNo", s."invoiceNo",
    s."packingListNo", s."customsDeclarationNo", s."originalLabelPhotoPath",
    s."packagePhotoPath", s."relabeledPhotoPath", s."internalQrCode", s."internalQrCodeId",
    s."manualNoSnapshot", s."bondedFlag", s."checkStatus", s."relabelStatus",
    s."exceptionFlag", s."exceptionNote", s."isActive", s."remark", s."createdAt", s."updatedAt",
    i."importBatchNo" AS "importBatchNo",
    m."code" AS "materialCode", m."name" AS "materialName",
    p."ruleCode" AS "packageRuleCode", p."packageType" AS "packageRulePackageType"
  FROM "supplier_label_records" s
  LEFT JOIN "import_batches" i ON i."id" = s."importBatchId"
  LEFT JOIN "materials" m ON m."id" = s."materialId"
  LEFT JOIN "package_rules" p ON p."id" = s."packageRuleId"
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

function optionalBoolean(body, field, label, defaultValue) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return defaultValue;
  return parseBooleanValue(body[field], label);
}

function optionalNumber(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return null;
  const value = Number(body[field]);
  if (!Number.isFinite(value) || value < 0) {
    const error = new Error(`${label}必须是大于等于 0 的数字`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return value;
}

function optionalDate(body, field, label) {
  if (body[field] === undefined || body[field] === null || body[field] === "") return null;
  if (body[field] instanceof Date) return body[field];
  const raw = cleanText(body[field]);
  const parsed = new Date(raw.includes("T") ? raw : `${raw.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    const error = new Error(`${label}不是有效日期`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return parsed;
}

function getDateParam(url, name, label, endOfDay = false) {
  const value = cleanText(url.searchParams.get(name));
  if (!value) return null;
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    const error = new Error(`${label}不是有效日期`);
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  if (endOfDay) parsed.setUTCHours(23, 59, 59, 999);
  return parsed;
}

function getActiveParam(url, defaultValue) {
  const value = url.searchParams.get("active") ?? url.searchParams.get("isActive") ?? url.searchParams.get("status");
  if (value === null || value === "") return defaultValue;
  if (value === "all") return undefined;
  if (value === "启用") return true;
  if (value === "停用") return false;
  return parseBooleanValue(value, "active");
}

async function requireLogin(req) {
  const user = await getAuthenticatedUser(req);
  ensureRole(user, USER_ROLES);
  return user;
}

function normalizeRecordCode(value) {
  return cleanText(value).toUpperCase();
}

function validateRecordCode(recordCode) {
  if (!recordCode) return null;
  if (!RECORD_CODE_PATTERN.test(recordCode)) {
    const error = new Error("留存记录编号格式应为 SPL-YYYYMM-000001");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return recordCode;
}

function validateSupplierLabelRecordPayload(body = {}) {
  const exceptionFlag = optionalBoolean(body, "exceptionFlag", "是否异常", false);
  const exceptionNote = nullableText(body.exceptionNote);
  if (exceptionFlag && !exceptionNote) {
    const error = new Error("异常记录请填写异常说明");
    error.statusCode = 400;
    error.code = "VALIDATION_ERROR";
    throw error;
  }

  return {
    recordCode: validateRecordCode(normalizeRecordCode(body.recordCode)),
    importBatchId: nullableText(body.importBatchId),
    materialId: nullableText(body.materialId),
    packageRuleId: nullableText(body.packageRuleId),
    supplierName: requiredString(body, "supplierName", "供应商名称"),
    supplierMaterialName: requiredString(body, "supplierMaterialName", "供应商标签品名"),
    supplierBatchNo: requiredString(body, "supplierBatchNo", "供应商批号"),
    supplierPackageNo: requiredString(body, "supplierPackageNo", "包装号"),
    supplierQrContent: nullableText(body.supplierQrContent),
    netWeight: optionalNumber(body, "netWeight", "净重"),
    grossWeight: optionalNumber(body, "grossWeight", "毛重"),
    weightUnit: cleanText(body.weightUnit) || "kg",
    packageType: nullableText(body.packageType),
    originCountry: nullableText(body.originCountry),
    productionDate: optionalDate(body, "productionDate", "生产日期"),
    arrivalDate: optionalDate(body, "arrivalDate", "到货日期"),
    coaNo: nullableText(body.coaNo),
    invoiceNo: nullableText(body.invoiceNo),
    packingListNo: nullableText(body.packingListNo),
    customsDeclarationNo: nullableText(body.customsDeclarationNo),
    originalLabelPhotoPath: nullableText(body.originalLabelPhotoPath),
    packagePhotoPath: nullableText(body.packagePhotoPath),
    relabeledPhotoPath: nullableText(body.relabeledPhotoPath),
    internalQrCode: nullableText(body.internalQrCode),
    internalQrCodeId: nullableText(body.internalQrCodeId),
    manualNoSnapshot: nullableText(body.manualNoSnapshot),
    bondedFlag: optionalBoolean(body, "bondedFlag", "是否保税相关", true),
    checkStatus: cleanText(body.checkStatus) || "待核对",
    relabelStatus: cleanText(body.relabelStatus) || "未换标",
    exceptionFlag,
    exceptionNote,
    isActive: optionalBoolean(body, "isActive", "是否启用", true),
    remark: nullableText(body.remark),
  };
}

function validateSupplierLabelRecordPatchPayload(body = {}, existing) {
  return validateSupplierLabelRecordPayload({
    recordCode: existing.recordCode,
    importBatchId: existing.importBatchId,
    materialId: existing.materialId,
    packageRuleId: existing.packageRuleId,
    supplierName: existing.supplierName,
    supplierMaterialName: existing.supplierMaterialName,
    supplierBatchNo: existing.supplierBatchNo,
    supplierPackageNo: existing.supplierPackageNo,
    supplierQrContent: existing.supplierQrContent,
    netWeight: existing.netWeight,
    grossWeight: existing.grossWeight,
    weightUnit: existing.weightUnit,
    packageType: existing.packageType,
    originCountry: existing.originCountry,
    productionDate: existing.productionDate,
    arrivalDate: existing.arrivalDate,
    coaNo: existing.coaNo,
    invoiceNo: existing.invoiceNo,
    packingListNo: existing.packingListNo,
    customsDeclarationNo: existing.customsDeclarationNo,
    originalLabelPhotoPath: existing.originalLabelPhotoPath,
    packagePhotoPath: existing.packagePhotoPath,
    relabeledPhotoPath: existing.relabeledPhotoPath,
    internalQrCode: existing.internalQrCode,
    internalQrCodeId: existing.internalQrCodeId,
    manualNoSnapshot: existing.manualNoSnapshot,
    bondedFlag: Boolean(existing.bondedFlag),
    checkStatus: existing.checkStatus,
    relabelStatus: existing.relabelStatus,
    exceptionFlag: Boolean(existing.exceptionFlag),
    exceptionNote: existing.exceptionNote,
    isActive: Boolean(existing.isActive),
    remark: existing.remark,
    ...body,
  });
}

function buildSupplierLabelRecordSqlWhere(url) {
  const keyword = cleanText(url.searchParams.get("keyword"));
  const importBatchId = cleanText(url.searchParams.get("importBatchId"));
  const materialId = cleanText(url.searchParams.get("materialId"));
  const supplierName = cleanText(url.searchParams.get("supplierName"));
  const supplierBatchNo = cleanText(url.searchParams.get("supplierBatchNo"));
  const supplierPackageNo = cleanText(url.searchParams.get("supplierPackageNo"));
  const checkStatus = cleanText(url.searchParams.get("checkStatus"));
  const relabelStatus = cleanText(url.searchParams.get("relabelStatus"));
  const exceptionFlagParam = url.searchParams.get("exceptionFlag");
  const arrivalDateFrom = getDateParam(url, "arrivalDateFrom", "到货日期起始");
  const arrivalDateTo = getDateParam(url, "arrivalDateTo", "到货日期截止", true);
  const active = getActiveParam(url, undefined);
  const clauses = [];
  const params = [];

  if (keyword) {
    clauses.push(
      '(s."recordCode" LIKE ? OR s."supplierName" LIKE ? OR s."supplierMaterialName" LIKE ? OR s."supplierBatchNo" LIKE ? OR s."supplierPackageNo" LIKE ? OR s."supplierQrContent" LIKE ? OR s."manualNoSnapshot" LIKE ?)',
    );
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (importBatchId) {
    clauses.push('s."importBatchId" = ?');
    params.push(importBatchId);
  }
  if (materialId) {
    clauses.push('s."materialId" = ?');
    params.push(materialId);
  }
  if (supplierName) {
    clauses.push('s."supplierName" LIKE ?');
    params.push(`%${supplierName}%`);
  }
  if (supplierBatchNo) {
    clauses.push('s."supplierBatchNo" LIKE ?');
    params.push(`%${supplierBatchNo}%`);
  }
  if (supplierPackageNo) {
    clauses.push('s."supplierPackageNo" LIKE ?');
    params.push(`%${supplierPackageNo}%`);
  }
  if (checkStatus) {
    clauses.push('s."checkStatus" = ?');
    params.push(checkStatus);
  }
  if (relabelStatus) {
    clauses.push('s."relabelStatus" = ?');
    params.push(relabelStatus);
  }
  if (exceptionFlagParam !== null && exceptionFlagParam !== "") {
    clauses.push('s."exceptionFlag" = ?');
    params.push(parseBooleanValue(exceptionFlagParam, "exceptionFlag") ? 1 : 0);
  }
  if (active !== undefined) {
    clauses.push('s."isActive" = ?');
    params.push(active ? 1 : 0);
  }
  if (arrivalDateFrom) {
    clauses.push('s."arrivalDate" >= ?');
    params.push(arrivalDateFrom);
  }
  if (arrivalDateTo) {
    clauses.push('s."arrivalDate" <= ?');
    params.push(arrivalDateTo);
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

function numberOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function weightLabel(value, unit) {
  const numberValue = numberOrNull(value);
  return numberValue === null ? "待确认" : `${numberValue} ${unit || ""}`.trim();
}

function serializeSupplierLabelRecord(row) {
  if (!row) return null;
  const importBatch =
    row.importBatchId && row.importBatchNo
      ? {
          id: row.importBatchId,
          importBatchNo: row.importBatchNo,
        }
      : null;
  const material =
    row.materialId && row.materialCode
      ? {
          id: row.materialId,
          code: row.materialCode,
          name: row.materialName,
        }
      : null;
  const packageRule =
    row.packageRuleId && row.packageRuleCode
      ? {
          id: row.packageRuleId,
          ruleCode: row.packageRuleCode,
          packageType: row.packageRulePackageType,
        }
      : null;

  return {
    id: row.id,
    value: row.id,
    label: `${row.recordCode} - ${row.supplierName} / ${row.supplierBatchNo} / ${row.supplierPackageNo}`,
    recordCode: row.recordCode,
    importBatchId: row.importBatchId,
    importBatch,
    materialId: row.materialId,
    material,
    packageRuleId: row.packageRuleId,
    packageRule,
    supplierName: row.supplierName,
    supplierMaterialName: row.supplierMaterialName,
    supplierBatchNo: row.supplierBatchNo,
    supplierPackageNo: row.supplierPackageNo,
    supplierQrContent: row.supplierQrContent,
    netWeight: numberOrNull(row.netWeight),
    grossWeight: numberOrNull(row.grossWeight),
    weightUnit: row.weightUnit,
    netWeightLabel: weightLabel(row.netWeight, row.weightUnit),
    grossWeightLabel: weightLabel(row.grossWeight, row.weightUnit),
    packageType: row.packageType,
    originCountry: row.originCountry,
    productionDate: row.productionDate,
    arrivalDate: row.arrivalDate,
    coaNo: row.coaNo,
    invoiceNo: row.invoiceNo,
    packingListNo: row.packingListNo,
    customsDeclarationNo: row.customsDeclarationNo,
    originalLabelPhotoPath: row.originalLabelPhotoPath,
    packagePhotoPath: row.packagePhotoPath,
    relabeledPhotoPath: row.relabeledPhotoPath,
    internalQrCode: row.internalQrCode,
    internalQrCodeId: row.internalQrCodeId,
    manualNoSnapshot: row.manualNoSnapshot,
    bondedFlag: Boolean(row.bondedFlag),
    checkStatus: row.checkStatus,
    relabelStatus: row.relabelStatus,
    exceptionFlag: Boolean(row.exceptionFlag),
    exceptionNote: row.exceptionNote,
    isActive: Boolean(row.isActive),
    remark: row.remark,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function ensureReferenceExists(tableName, id, label) {
  if (!id) return;
  const safeTables = new Set(["import_batches", "materials", "package_rules"]);
  if (!safeTables.has(tableName)) return;
  const rows = await prisma.$queryRawUnsafe(`SELECT "id" FROM "${tableName}" WHERE "id" = ? LIMIT 1`, id);
  if (!rows.length) {
    const error = new Error(`${label}不存在`);
    error.statusCode = 400;
    error.code = "INVALID_REFERENCE";
    throw error;
  }
}

async function ensureUniqueRecordCode(recordCode, currentId) {
  if (!recordCode) return;
  const rows = await prisma.$queryRawUnsafe('SELECT "id" FROM "supplier_label_records" WHERE "recordCode" = ? LIMIT 1', recordCode);
  if (rows[0] && rows[0].id !== currentId) {
    const error = new Error("留存记录编号已存在");
    error.statusCode = 409;
    error.code = "DUPLICATE_RECORD_CODE";
    throw error;
  }
}

async function generateRecordCode(date = new Date()) {
  const yearMonth = `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  const prefix = `SPL-${yearMonth}-`;
  const rows = await prisma.$queryRawUnsafe(
    'SELECT "recordCode" FROM "supplier_label_records" WHERE "recordCode" LIKE ? ORDER BY "recordCode" DESC LIMIT 1',
    `${prefix}%`,
  );
  const lastCode = rows[0]?.recordCode || "";
  const lastNumber = Number(lastCode.slice(prefix.length)) || 0;
  return `${prefix}${String(lastNumber + 1).padStart(6, "0")}`;
}

function payloadToParams(payload, updatedAt) {
  return [
    payload.recordCode,
    payload.importBatchId,
    payload.materialId,
    payload.packageRuleId,
    payload.supplierName,
    payload.supplierMaterialName,
    payload.supplierBatchNo,
    payload.supplierPackageNo,
    payload.supplierQrContent,
    payload.netWeight,
    payload.grossWeight,
    payload.weightUnit,
    payload.packageType,
    payload.originCountry,
    payload.productionDate,
    payload.arrivalDate,
    payload.coaNo,
    payload.invoiceNo,
    payload.packingListNo,
    payload.customsDeclarationNo,
    payload.originalLabelPhotoPath,
    payload.packagePhotoPath,
    payload.relabeledPhotoPath,
    payload.internalQrCode,
    payload.internalQrCodeId,
    payload.manualNoSnapshot,
    payload.bondedFlag ? 1 : 0,
    payload.checkStatus,
    payload.relabelStatus,
    payload.exceptionFlag ? 1 : 0,
    payload.exceptionNote,
    payload.isActive ? 1 : 0,
    payload.remark,
    updatedAt,
  ];
}

async function validateReferences(payload) {
  await ensureReferenceExists("import_batches", payload.importBatchId, "进口批次");
  await ensureReferenceExists("materials", payload.materialId, "料件");
  await ensureReferenceExists("package_rules", payload.packageRuleId, "包装规则");
}

async function findSupplierLabelRecordById(id) {
  const rows = await prisma.$queryRawUnsafe(`${SUPPLIER_LABEL_RECORD_SELECT} WHERE s."id" = ? LIMIT 1`, id);
  return rows[0] || null;
}

async function listSupplierLabelRecords(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = buildSupplierLabelRecordSqlWhere(url);
  const [items, totals] = await Promise.all([
    prisma.$queryRawUnsafe(
      `${SUPPLIER_LABEL_RECORD_SELECT} ${where.sql} ORDER BY s."createdAt" DESC LIMIT ? OFFSET ?`,
      ...where.params,
      take,
      skip,
    ),
    prisma.$queryRawUnsafe(`SELECT COUNT(*) AS "count" FROM "supplier_label_records" s ${where.sql}`, ...where.params),
  ]);

  ok(res, {
    items: items.map(serializeSupplierLabelRecord),
    page,
    pageSize,
    total: Number(totals[0]?.count || 0),
  });
}

async function listSupplierLabelRecordOptions(req, res) {
  await requireLogin(req);
  const items = await prisma.$queryRawUnsafe(
    `${SUPPLIER_LABEL_RECORD_SELECT} WHERE s."isActive" = 1 ORDER BY s."createdAt" DESC LIMIT 200`,
  );
  ok(res, { items: items.map(serializeSupplierLabelRecord) });
}

async function getSupplierLabelRecord(req, res, id) {
  await requireLogin(req);
  const item = await findSupplierLabelRecordById(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "供应商原标签留存记录不存在");
  ok(res, serializeSupplierLabelRecord(item));
}

async function createSupplierLabelRecord(req, res, readJson) {
  await requireLogin(req);
  const payload = validateSupplierLabelRecordPayload(await readJson(req));
  payload.recordCode = payload.recordCode || (await generateRecordCode(payload.arrivalDate || new Date()));
  await ensureUniqueRecordCode(payload.recordCode);
  await validateReferences(payload);
  const updatedAt = new Date().toISOString();
  const params = payloadToParams(payload, updatedAt);
  const id = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "supplier_label_records" (
      "id", "recordCode", "importBatchId", "materialId", "packageRuleId", "supplierName", "supplierMaterialName",
      "supplierBatchNo", "supplierPackageNo", "supplierQrContent", "netWeight", "grossWeight", "weightUnit",
      "packageType", "originCountry", "productionDate", "arrivalDate", "coaNo", "invoiceNo", "packingListNo",
      "customsDeclarationNo", "originalLabelPhotoPath", "packagePhotoPath", "relabeledPhotoPath", "internalQrCode",
      "internalQrCodeId", "manualNoSnapshot", "bondedFlag", "checkStatus", "relabelStatus", "exceptionFlag",
      "exceptionNote", "isActive", "remark", "updatedAt"
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ...params,
  );
  const item = await findSupplierLabelRecordById(id);
  ok(res, serializeSupplierLabelRecord(item), "供应商原标签留存记录已创建");
}

async function updateSupplierLabelRecord(req, res, id, readJson) {
  await requireLogin(req);
  const existing = await findSupplierLabelRecordById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "供应商原标签留存记录不存在");
  const payload = validateSupplierLabelRecordPatchPayload(await readJson(req), existing);
  await ensureUniqueRecordCode(payload.recordCode, id);
  await validateReferences(payload);
  const params = payloadToParams(payload, new Date().toISOString());
  await prisma.$executeRawUnsafe(
    `UPDATE "supplier_label_records" SET
      "recordCode" = ?, "importBatchId" = ?, "materialId" = ?, "packageRuleId" = ?, "supplierName" = ?,
      "supplierMaterialName" = ?, "supplierBatchNo" = ?, "supplierPackageNo" = ?, "supplierQrContent" = ?,
      "netWeight" = ?, "grossWeight" = ?, "weightUnit" = ?, "packageType" = ?, "originCountry" = ?,
      "productionDate" = ?, "arrivalDate" = ?, "coaNo" = ?, "invoiceNo" = ?, "packingListNo" = ?,
      "customsDeclarationNo" = ?, "originalLabelPhotoPath" = ?, "packagePhotoPath" = ?, "relabeledPhotoPath" = ?,
      "internalQrCode" = ?, "internalQrCodeId" = ?, "manualNoSnapshot" = ?, "bondedFlag" = ?, "checkStatus" = ?,
      "relabelStatus" = ?, "exceptionFlag" = ?, "exceptionNote" = ?, "isActive" = ?, "remark" = ?, "updatedAt" = ?
    WHERE "id" = ?`,
    ...params,
    id,
  );
  const item = await findSupplierLabelRecordById(id);
  ok(res, serializeSupplierLabelRecord(item), "供应商原标签留存记录已更新");
}

async function disableSupplierLabelRecord(req, res, id) {
  await requireLogin(req);
  const existing = await findSupplierLabelRecordById(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "供应商原标签留存记录不存在");
  await prisma.$executeRawUnsafe('UPDATE "supplier_label_records" SET "isActive" = 0, "updatedAt" = ? WHERE "id" = ?', new Date().toISOString(), id);
  const item = await findSupplierLabelRecordById(id);
  ok(res, serializeSupplierLabelRecord(item), "供应商原标签留存记录已停用");
}

async function handleSupplierLabelRecordApi(req, res, path, url, readJson, apiPrefix) {
  const basePath = `${apiPrefix}/supplier-label-records`;
  if (path === basePath && req.method === "GET") {
    return listSupplierLabelRecords(req, res, url);
  }
  if (path === `${basePath}/options` && req.method === "GET") {
    return listSupplierLabelRecordOptions(req, res);
  }
  if (path === basePath && req.method === "POST") {
    return createSupplierLabelRecord(req, res, readJson);
  }

  const detailMatch = path.match(new RegExp(`^${basePath}/([^/]+)$`));
  if (detailMatch && req.method === "GET") {
    return getSupplierLabelRecord(req, res, detailMatch[1]);
  }
  if (detailMatch && req.method === "PATCH") {
    return updateSupplierLabelRecord(req, res, detailMatch[1], readJson);
  }
  if (detailMatch && req.method === "DELETE") {
    return disableSupplierLabelRecord(req, res, detailMatch[1]);
  }

  return false;
}

module.exports = {
  SUPPLIER_LABEL_RECORD_SEED_ITEMS,
  buildSupplierLabelRecordSqlWhere,
  handleSupplierLabelRecordApi,
  serializeSupplierLabelRecord,
  validateSupplierLabelRecordPayload,
};
