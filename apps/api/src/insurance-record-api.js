const { prisma } = require("./db");
const { ok, fail } = require("./response");
const {
  decimalToNumber,
  parsePagination,
  requireLogin,
  serializeUser,
} = require("./p1-quantity-utils");
const { requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");

const INSURANCE_RECORD_BOUNDARY_NOTE =
  "保险记录只作为内部保险准备和资料台账，不代表保险公司确认、正式保单生成、保费支付、财务入账或理赔结论；记录写入不影响库存流水、手册余额、出口路径、出口批次或船务节点状态。";
const INSURANCE_TYPES = ["marine_cargo", "domestic_transit", "air_cargo", "multimodal", "other"];
const INSURANCE_STATUSES = ["草稿", "待确认", "待投保", "已投保", "保单已出", "已生效", "已到期", "已取消", "异常"];
const DOCUMENT_STATUSES = ["未准备", "准备中", "待核对", "已齐全", "已归档"];
const CLAIM_STATUSES = ["无索赔", "待评估", "索赔中", "已结案"];
const CLOSED_ROUTE_STATUSES = ["取消", "异常关闭"];
const CLOSED_EXPORT_STATUSES = ["异常", "异常关闭", "作废", "取消", "已取消"];
const STATUS_ENABLED = "启用";
const STATUS_DISABLED = "停用";
const EXPIRING_SOON_DAYS = 7;

const INSURANCE_RECORD_INCLUDE = {
  salesOrderExportRoute: true,
  exportBatch: true,
  shippingNode: true,
  responsibleUser: true,
  creator: true,
  updater: true,
};

const INSURANCE_RECORD_PERMISSIONS = {
  view: "page.insurance-records",
  create: "action.insuranceRecords.create",
  edit: "action.insuranceRecords.edit",
  disable: "action.insuranceRecords.disable",
};

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function cleanText(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function requiredText(body, field, label) {
  const value = cleanText(body[field]);
  if (!value) businessError(`请填写${label}`);
  return value;
}

function optionalText(value) {
  const text = cleanText(value);
  return text || null;
}

function parseDateValue(value, label) {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) businessError(`${label}不是有效日期时间`);
  return date;
}

function parseBoolean(value, label) {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0) return false;
  businessError(`${label}必须是布尔值`);
}

function parseNumberValue(value, label, { positive = false } = {}) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number)) businessError(`${label}必须是有效数字`);
  if (positive ? number <= 0 : number < 0) {
    businessError(positive ? `${label}必须大于 0` : `${label}不能小于 0`);
  }
  return number;
}

function decimalOrNull(value) {
  return value === null || value === undefined ? null : decimalToNumber(value);
}

function getInsuranceRecordPermission(action) {
  return INSURANCE_RECORD_PERMISSIONS[action] || INSURANCE_RECORD_PERMISSIONS.edit;
}

function validateInsuranceRecordPayload(body, { mode = "create", existing = null } = {}) {
  const create = mode === "create";
  const data = {};
  if (create || body.insuranceRecordNo !== undefined) {
    const recordNo = requiredText(body, "insuranceRecordNo", "保险台账编号");
    if (!create && existing && recordNo !== existing.insuranceRecordNo) businessError("保险台账编号创建后不可修改");
    data.insuranceRecordNo = recordNo;
  }

  const requiredFields = [
    ["salesOrderExportRouteId", "销售订单出口路径"],
    ["insuranceType", "保险类型"],
    ["insuranceStatus", "保险状态"],
    ["documentStatus", "资料状态"],
    ["claimStatus", "索赔状态"],
    ["responsibleDepartment", "责任部门"],
  ];
  for (const [field, label] of requiredFields) {
    if (create || body[field] !== undefined) data[field] = requiredText(body, field, label);
  }

  const optionalTextFields = [
    "exportBatchId",
    "shippingNodeId",
    "shipmentRefNoSnapshot",
    "responsibleUserId",
    "insurerName",
    "brokerName",
    "applicantParty",
    "insuredParty",
    "beneficiaryParty",
    "insuranceResponsibleParty",
    "policyNo",
    "certificateNo",
    "insuredCurrency",
    "premiumCurrency",
    "deductibleNote",
    "coverageClause",
    "coverageScope",
    "additionalCoverage",
    "originPlace",
    "destinationPlace",
    "transportMode",
    "vesselName",
    "voyageNo",
    "billOfLadingNo",
    "containerNo",
    "policyDocumentRef",
    "certificateDocumentRef",
    "invoiceDocumentRef",
    "claimDocumentRef",
    "documentRequirement",
    "claimCurrency",
    "claimNote",
    "riskLevel",
    "riskNote",
    "exceptionNote",
    "remark",
  ];
  for (const field of optionalTextFields) {
    if (body[field] !== undefined) data[field] = optionalText(body[field]);
  }

  for (const [field, label] of [
    ["policyIssuedAt", "保单签发时间"],
    ["policyEffectiveAt", "保单生效时间"],
    ["coverageStartAt", "保险起始时间"],
    ["coverageEndAt", "保险终止时间"],
  ]) {
    if (body[field] !== undefined) data[field] = parseDateValue(body[field], label);
  }
  for (const [field, label, positive] of [
    ["insuredAmount", "保险金额", true],
    ["coverageRate", "承保比例", true],
    ["premiumAmount", "参考保费", false],
    ["claimAmount", "索赔金额", false],
  ]) {
    if (body[field] !== undefined) data[field] = parseNumberValue(body[field], label, { positive });
  }
  if (body.isCritical !== undefined) data.isCritical = parseBoolean(body.isCritical, "是否关键保险记录");

  if (create) {
    data.status = STATUS_ENABLED;
    data.riskLevel = data.riskLevel || "低";
    data.isCritical = data.isCritical ?? false;
  }
  if (data.insuranceType && !INSURANCE_TYPES.includes(data.insuranceType)) businessError("保险类型不在允许范围内");
  if (data.insuranceStatus && !INSURANCE_STATUSES.includes(data.insuranceStatus)) businessError("保险状态不在允许范围内");
  if (data.documentStatus && !DOCUMENT_STATUSES.includes(data.documentStatus)) businessError("资料状态不在允许范围内");
  if (data.claimStatus && !CLAIM_STATUSES.includes(data.claimStatus)) businessError("索赔状态不在允许范围内");
  return data;
}

function mergedValue(data, existing, field) {
  return Object.prototype.hasOwnProperty.call(data, field) ? data[field] : existing?.[field];
}

function requireMergedText(data, existing, field, label) {
  if (!cleanText(mergedValue(data, existing, field))) businessError(`保险状态要求填写${label}`);
}

function validateAmountCurrencyPair(data, existing, amountField, currencyField, amountLabel) {
  const amount = mergedValue(data, existing, amountField);
  const currency = mergedValue(data, existing, currencyField);
  if ((amount === null || amount === undefined) !== !cleanText(currency)) {
    businessError(`${amountLabel}和币种必须同时填写或同时留空`);
  }
}

function validateMergedInsuranceRecord(data, existing = null) {
  const responsibleUserId = mergedValue(data, existing, "responsibleUserId");
  const responsibleParty = mergedValue(data, existing, "insuranceResponsibleParty");
  if (!cleanText(responsibleUserId) && !cleanText(responsibleParty)) businessError("责任人和保险责任主体至少填写一项");

  validateAmountCurrencyPair(data, existing, "insuredAmount", "insuredCurrency", "保险金额");
  validateAmountCurrencyPair(data, existing, "premiumAmount", "premiumCurrency", "参考保费");
  validateAmountCurrencyPair(data, existing, "claimAmount", "claimCurrency", "索赔金额");

  const coverageStartAt = mergedValue(data, existing, "coverageStartAt");
  const coverageEndAt = mergedValue(data, existing, "coverageEndAt");
  if (coverageStartAt && coverageEndAt && new Date(coverageStartAt) > new Date(coverageEndAt)) {
    businessError("保险起始时间不能晚于保险终止时间");
  }

  const insuranceStatus = mergedValue(data, existing, "insuranceStatus");
  const statusesRequiringInsured = ["已投保", "保单已出", "已生效"];
  if (statusesRequiringInsured.includes(insuranceStatus)) {
    requireMergedText(data, existing, "insurerName", "保险公司");
    if (mergedValue(data, existing, "insuredAmount") === null || mergedValue(data, existing, "insuredAmount") === undefined) {
      businessError("保险状态要求填写保险金额和币种");
    }
    requireMergedText(data, existing, "insuredCurrency", "保险金额币种");
    requireMergedText(data, existing, "applicantParty", "投保人");
    requireMergedText(data, existing, "insuredParty", "被保险人");
  }
  if (["保单已出", "已生效"].includes(insuranceStatus)) {
    requireMergedText(data, existing, "policyNo", "保单号");
    if (!mergedValue(data, existing, "policyIssuedAt")) businessError("保险状态要求填写保单签发时间");
  }
  if (insuranceStatus === "已生效") {
    if (!coverageStartAt || !coverageEndAt) businessError("保险状态为已生效时必须填写保险起止时间");
  }
  if (insuranceStatus === "已到期" && !coverageEndAt) businessError("保险状态为已到期时必须填写保险终止时间");

  const claimStatus = mergedValue(data, existing, "claimStatus");
  if (claimStatus && claimStatus !== "无索赔" && !cleanText(mergedValue(data, existing, "claimNote"))) {
    businessError("存在索赔状态时必须填写索赔说明");
  }
}

async function ensureUniqueRecordNo(insuranceRecordNo, excludeId = null) {
  const existing = await prisma.insuranceRecord.findFirst({
    where: { insuranceRecordNo, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (existing) businessError("保险台账编号已存在", 409, "DUPLICATE_INSURANCE_RECORD_NO");
}

async function buildReferenceData(data, existing = null, db = prisma) {
  const routeId = mergedValue(data, existing, "salesOrderExportRouteId");
  const route = await db.salesOrderExportRoute.findFirst({
    where: { id: routeId, deletedAt: null, status: { not: STATUS_DISABLED } },
  });
  if (!route) businessError("销售订单出口路径不存在或已停用", 400, "INVALID_EXPORT_ROUTE");
  if (CLOSED_ROUTE_STATUSES.includes(route.routeStatus)) {
    businessError("销售订单出口路径已取消或异常关闭，不能维护保险记录", 409, "EXPORT_ROUTE_CLOSED");
  }

  const exportBatchId = mergedValue(data, existing, "exportBatchId");
  let exportBatch = null;
  if (exportBatchId) {
    exportBatch = await db.exportBatch.findFirst({ where: { id: exportBatchId, deletedAt: null } });
    if (!exportBatch) businessError("出口批次不存在或已停用", 400, "INVALID_EXPORT_BATCH");
    if (CLOSED_EXPORT_STATUSES.includes(exportBatch.exportStatus)) {
      businessError("出口批次已异常、取消或作废，不能关联保险记录", 409, "EXPORT_BATCH_CLOSED");
    }
    if (!exportBatch.salesOrderExportRouteId) {
      businessError("请先在出口批次中选择来源出口路径，再关联保险记录。", 400, "EXPORT_BATCH_ROUTE_REQUIRED");
    }
    if (exportBatch.salesOrderExportRouteId !== route.id) {
      businessError("出口批次来源路径与保险记录路径不一致", 400, "EXPORT_BATCH_ROUTE_MISMATCH");
    }
  }

  const shippingNodeId = mergedValue(data, existing, "shippingNodeId");
  let shippingNode = null;
  if (shippingNodeId) {
    shippingNode = await db.shippingNode.findFirst({
      where: { id: shippingNodeId, deletedAt: null, status: { not: STATUS_DISABLED } },
    });
    if (!shippingNode) businessError("船务节点不存在或已停用", 400, "INVALID_SHIPPING_NODE");
    if (shippingNode.salesOrderExportRouteId !== route.id) {
      businessError("船务节点路径与保险记录路径不一致", 400, "SHIPPING_NODE_ROUTE_MISMATCH");
    }
    if (exportBatch && shippingNode.exportBatchId && shippingNode.exportBatchId !== exportBatch.id) {
      businessError("船务节点关联批次与保险记录出口批次不一致", 400, "SHIPPING_NODE_BATCH_MISMATCH");
    }
  }

  const responsibleUserId = mergedValue(data, existing, "responsibleUserId");
  if (responsibleUserId) {
    const user = await db.user.findFirst({ where: { id: responsibleUserId, status: { not: STATUS_DISABLED } } });
    if (!user) businessError("责任人不存在或已停用", 400, "INVALID_RESPONSIBLE_USER");
  }

  return {
    salesOrderExportRouteNoSnapshot: route.routeNo,
    exportBatchNoSnapshot: exportBatch?.exportBatchNo || null,
    shippingNodeNoSnapshot: shippingNode?.nodeNo || null,
    shipmentRefNoSnapshot: shippingNode?.shipmentRefNo || mergedValue(data, existing, "shipmentRefNoSnapshot") || null,
  };
}

function serializeRoute(route) {
  if (!route) return null;
  return {
    id: route.id,
    routeNo: route.routeNo,
    routeName: route.routeName,
    routeType: route.routeType,
    routeStatus: route.routeStatus,
    destinationCountry: route.destinationCountry,
    tradeTerm: route.tradeTerm,
  };
}

function serializeExportBatch(batch) {
  if (!batch) return null;
  return {
    id: batch.id,
    exportBatchNo: batch.exportBatchNo,
    exportStatus: batch.exportStatus,
    customsDeclarationStatus: batch.customsDeclarationStatus,
    documentStatus: batch.documentStatus,
    plannedExportDate: batch.plannedExportDate,
    actualExportDate: batch.actualExportDate,
  };
}

function serializeShippingNode(node) {
  if (!node) return null;
  return {
    id: node.id,
    nodeNo: node.nodeNo,
    shipmentRefNo: node.shipmentRefNo,
    nodeType: node.nodeType,
    nodeName: node.nodeName,
    nodeStatus: node.nodeStatus,
    plannedAt: node.plannedAt,
    actualAt: node.actualAt,
  };
}

function coverageScopeKey(routeId, shipmentRefNo) {
  return routeId && shipmentRefNo ? `${routeId}::${shipmentRefNo}` : null;
}

async function loadCoverageWindows(items) {
  const scopes = Array.from(
    new Map(
      items
        .map((item) => [coverageScopeKey(item.salesOrderExportRouteId, item.shipmentRefNoSnapshot), item])
        .filter(([key]) => key),
    ).values(),
  ).map((item) => ({
    salesOrderExportRouteId: item.salesOrderExportRouteId,
    shipmentRefNo: item.shipmentRefNoSnapshot,
  }));
  if (!scopes.length) return new Map();
  const nodes = await prisma.shippingNode.findMany({
    where: {
      status: STATUS_ENABLED,
      deletedAt: null,
      OR: scopes,
      nodeType: { in: ["vessel_departed", "arrived"] },
    },
    select: { salesOrderExportRouteId: true, shipmentRefNo: true, nodeType: true, plannedAt: true },
  });
  const windows = new Map();
  for (const node of nodes) {
    const key = coverageScopeKey(node.salesOrderExportRouteId, node.shipmentRefNo);
    const window = windows.get(key) || { plannedDepartureAt: null, plannedArrivalAt: null };
    if (node.nodeType === "vessel_departed" && (!window.plannedDepartureAt || node.plannedAt < window.plannedDepartureAt)) {
      window.plannedDepartureAt = node.plannedAt;
    }
    if (node.nodeType === "arrived" && (!window.plannedArrivalAt || node.plannedAt > window.plannedArrivalAt)) {
      window.plannedArrivalAt = node.plannedAt;
    }
    windows.set(key, window);
  }
  return windows;
}

function calculateInsuranceRecordState(item, { now = new Date(), coverageWindow = null } = {}) {
  const coverageEndAt = item.coverageEndAt ? new Date(item.coverageEndAt) : null;
  const active = item.status === STATUS_ENABLED && !item.deletedAt;
  const notCancelled = item.insuranceStatus !== "已取消";
  const isExpired = Boolean(active && notCancelled && coverageEndAt && coverageEndAt.getTime() < now.getTime());
  const expiringLimit = now.getTime() + EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000;
  const isExpiringSoon = Boolean(
    active && notCancelled && coverageEndAt && coverageEndAt.getTime() >= now.getTime() && coverageEndAt.getTime() <= expiringLimit,
  );
  const daysUntilExpiry = coverageEndAt
    ? Number(((coverageEndAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)).toFixed(2))
    : null;
  const coveragePeriodRisk = [];
  if (coverageWindow?.plannedDepartureAt && item.coverageStartAt && new Date(item.coverageStartAt) > coverageWindow.plannedDepartureAt) {
    coveragePeriodRisk.push("保险起始时间晚于计划开船时间，保险期间可能存在缺口");
  }
  if (coverageWindow?.plannedArrivalAt && item.coverageEndAt && new Date(item.coverageEndAt) < coverageWindow.plannedArrivalAt) {
    coveragePeriodRisk.push("保险终止时间早于预计到港时间，保险期间可能不足");
  }
  return { isExpired, isExpiringSoon, daysUntilExpiry, coveragePeriodRisk };
}

function buildMissingDocumentFlags(item) {
  const flags = [];
  if (["保单已出", "已生效", "已到期"].includes(item.insuranceStatus) && !item.policyNo) flags.push("缺少保单号");
  if (["保单已出", "已生效", "已到期"].includes(item.insuranceStatus) && !item.policyDocumentRef) flags.push("缺少保单资料引用");
  if (["保单已出", "已生效"].includes(item.insuranceStatus) && !["已齐全", "已归档"].includes(item.documentStatus)) {
    flags.push("保单已出但资料尚未齐全");
  }
  return flags;
}

function buildTradeTermInsuranceHint(item) {
  const tradeTerm = cleanText(item.salesOrderExportRoute?.tradeTerm).toUpperCase();
  if (["CIF", "CIP"].includes(tradeTerm) && ["草稿", "待确认", "待投保"].includes(item.insuranceStatus)) {
    return "CIF/CIP 路径的保险记录仍处于准备状态，请内部复核；该提示不代表合同责任、法律判断或保险专业意见。";
  }
  return null;
}

function buildRiskFlags(item, state, missingDocumentFlags, tradeTermInsuranceHint) {
  const flags = [];
  if (["草稿", "待确认"].includes(item.salesOrderExportRoute?.routeStatus)) flags.push("出口路径尚未确认");
  if (!item.exportBatchId) flags.push("未关联出口批次，当前为路径级保险准备");
  if (!item.shippingNodeId) flags.push("未关联船务节点");
  if (item.shippingNode?.exportBatchId && !item.exportBatchId) flags.push("船务节点已有出口批次，保险记录尚未关联批次");
  if (state.isExpired) flags.push("保险期间已经过期");
  if (state.isExpiringSoon) flags.push("保险将在七天内到期");
  if (item.policyIssuedAt && item.coverageStartAt && new Date(item.policyIssuedAt) > new Date(item.coverageStartAt)) {
    flags.push("保单签发时间晚于保险起始时间");
  }
  if (item.riskLevel === "高") flags.push("高风险保险记录需内部复核");
  if (item.claimStatus !== "无索赔") flags.push("存在索赔摘要");
  flags.push(...state.coveragePeriodRisk, ...missingDocumentFlags);
  if (tradeTermInsuranceHint) flags.push(tradeTermInsuranceHint);
  return Array.from(new Set(flags));
}

function serializeInsuranceRecord(item, { now = new Date(), coverageWindow = null } = {}) {
  const {
    salesOrderExportRoute,
    exportBatch,
    shippingNode,
    responsibleUser,
    creator,
    updater,
    ...fields
  } = item;
  const itemWithRelations = { ...item, salesOrderExportRoute, exportBatch, shippingNode };
  const state = calculateInsuranceRecordState(itemWithRelations, { now, coverageWindow });
  const missingDocumentFlags = buildMissingDocumentFlags(itemWithRelations);
  const tradeTermInsuranceHint = buildTradeTermInsuranceHint(itemWithRelations);
  return {
    ...fields,
    insuredAmount: decimalOrNull(item.insuredAmount),
    coverageRate: decimalOrNull(item.coverageRate),
    premiumAmount: decimalOrNull(item.premiumAmount),
    claimAmount: decimalOrNull(item.claimAmount),
    salesOrderExportRoute: serializeRoute(salesOrderExportRoute),
    exportBatch: serializeExportBatch(exportBatch),
    shippingNode: serializeShippingNode(shippingNode),
    responsibleUser: serializeUser(responsibleUser),
    creator: serializeUser(creator),
    updater: serializeUser(updater),
    ...state,
    tradeTermInsuranceHint,
    missingDocumentFlags,
    riskFlags: buildRiskFlags(itemWithRelations, state, missingDocumentFlags, tradeTermInsuranceHint),
    boundaryNote: INSURANCE_RECORD_BOUNDARY_NOTE,
  };
}

function serializeInsuranceRecordSummary(item) {
  return {
    id: item.id,
    insuranceRecordNo: item.insuranceRecordNo,
    insuranceType: item.insuranceType,
    insuranceStatus: item.insuranceStatus,
    documentStatus: item.documentStatus,
    claimStatus: item.claimStatus,
    policyNo: item.policyNo,
    insurerName: item.insurerName,
    insuredAmount: decimalOrNull(item.insuredAmount),
    insuredCurrency: item.insuredCurrency,
    coverageStartAt: item.coverageStartAt,
    coverageEndAt: item.coverageEndAt,
    riskLevel: item.riskLevel,
    shipmentRefNoSnapshot: item.shipmentRefNoSnapshot,
    updatedAt: item.updatedAt,
  };
}

function buildInsuranceRecordListWhere(url, now = new Date()) {
  const conditions = [];
  const value = (name) => cleanText(url.searchParams.get(name));
  const status = value("status");
  if (status) conditions.push({ status });
  else conditions.push({ status: STATUS_ENABLED, deletedAt: null });

  for (const field of [
    "insuranceRecordNo",
    "policyNo",
    "salesOrderExportRouteId",
    "exportBatchId",
    "shippingNodeId",
    "insuranceType",
    "insuranceStatus",
    "documentStatus",
    "claimStatus",
    "responsibleUserId",
    "riskLevel",
  ]) {
    if (value(field)) conditions.push({ [field]: value(field) });
  }
  for (const field of ["insurerName", "applicantParty", "insuredParty", "beneficiaryParty", "responsibleDepartment"]) {
    if (value(field)) conditions.push({ [field]: { contains: value(field) } });
  }
  if (value("shipmentRefNo")) conditions.push({ shipmentRefNoSnapshot: value("shipmentRefNo") });
  if (value("isCritical")) conditions.push({ isCritical: parseBoolean(value("isCritical"), "关键保险记录筛选") });

  const keyword = value("keyword");
  if (keyword) {
    conditions.push({
      OR: [
        { insuranceRecordNo: { contains: keyword } },
        { policyNo: { contains: keyword } },
        { certificateNo: { contains: keyword } },
        { shipmentRefNoSnapshot: { contains: keyword } },
        { insurerName: { contains: keyword } },
        { applicantParty: { contains: keyword } },
        { insuredParty: { contains: keyword } },
        { beneficiaryParty: { contains: keyword } },
        { insuranceResponsibleParty: { contains: keyword } },
        { salesOrderExportRoute: { is: { routeNo: { contains: keyword } } } },
        { salesOrderExportRoute: { is: { routeName: { contains: keyword } } } },
        { exportBatch: { is: { exportBatchNo: { contains: keyword } } } },
        { shippingNode: { is: { nodeNo: { contains: keyword } } } },
      ],
    });
  }

  const coverageFrom = value("coverageEndAtFrom");
  const coverageTo = value("coverageEndAtTo");
  if (coverageFrom || coverageTo) {
    const range = {};
    if (coverageFrom) range.gte = parseDateValue(coverageFrom, "保险终止时间开始");
    if (coverageTo) range.lte = parseDateValue(coverageTo, "保险终止时间结束");
    conditions.push({ coverageEndAt: range });
  }
  if (value("expired")) {
    const expired = parseBoolean(value("expired"), "过期筛选");
    conditions.push(
      expired
        ? { coverageEndAt: { lt: now }, insuranceStatus: { not: "已取消" }, status: STATUS_ENABLED, deletedAt: null }
        : { OR: [{ coverageEndAt: null }, { coverageEndAt: { gte: now } }, { insuranceStatus: "已取消" }] },
    );
  }
  if (value("expiringDays")) {
    const days = Number(value("expiringDays"));
    if (!Number.isInteger(days) || days < 0 || days > 365) businessError("到期天数必须是 0 至 365 的整数");
    conditions.push({
      coverageEndAt: { gte: now, lte: new Date(now.getTime() + days * 24 * 60 * 60 * 1000) },
      insuranceStatus: { not: "已取消" },
      status: STATUS_ENABLED,
      deletedAt: null,
    });
  }
  return conditions.length === 1 ? conditions[0] : { AND: conditions };
}

function sumAmountsByCurrency(items, amountField, currencyField) {
  return items.reduce((result, item) => {
    const amount = decimalOrNull(item[amountField]);
    const currency = cleanText(item[currencyField]);
    if (amount === null || !currency) return result;
    result[currency] = Number(((result[currency] || 0) + amount).toFixed(6));
    return result;
  }, {});
}

async function serializeItems(items, now = new Date()) {
  const windows = await loadCoverageWindows(items);
  return items.map((item) =>
    serializeInsuranceRecord(item, {
      now,
      coverageWindow: windows.get(coverageScopeKey(item.salesOrderExportRouteId, item.shipmentRefNoSnapshot)) || null,
    }),
  );
}

function buildInsuranceRecordSummary(items, serializedItems, now = new Date()) {
  const active = items.filter((item) => item.status === STATUS_ENABLED && !item.deletedAt);
  const activeSerialized = serializedItems.filter((item) => item.status === STATUS_ENABLED && !item.deletedAt);
  const byId = new Map(serializedItems.map((item) => [item.id, item]));
  const compactSummary = (item) => ({
    ...serializeInsuranceRecordSummary(item),
    isExpired: item.isExpired,
    isExpiringSoon: item.isExpiringSoon,
    daysUntilExpiry: item.daysUntilExpiry,
    salesOrderExportRoute: item.salesOrderExportRoute,
    exportBatch: item.exportBatch,
    shippingNode: item.shippingNode,
  });
  const nextExpiringRecords = activeSerialized
    .filter((item) => item.coverageEndAt && !item.isExpired && item.insuranceStatus !== "已取消")
    .sort((a, b) => new Date(a.coverageEndAt) - new Date(b.coverageEndAt))
    .slice(0, 10)
    .map(compactSummary);
  const recentIssuedRecords = active
    .filter((item) => ["保单已出", "已生效"].includes(item.insuranceStatus) && item.policyIssuedAt)
    .sort((a, b) => new Date(b.policyIssuedAt) - new Date(a.policyIssuedAt))
    .slice(0, 10)
    .map((item) => compactSummary(byId.get(item.id)));
  return {
    total: items.length,
    activeCount: active.length,
    draftCount: active.filter((item) => item.insuranceStatus === "草稿").length,
    pendingInsuranceCount: active.filter((item) => ["待确认", "待投保"].includes(item.insuranceStatus)).length,
    insuredCount: active.filter((item) => item.insuranceStatus === "已投保").length,
    policyIssuedCount: active.filter((item) => item.insuranceStatus === "保单已出").length,
    inForceCount: active.filter((item) => item.insuranceStatus === "已生效").length,
    expiredCount: activeSerialized.filter((item) => item.isExpired || item.insuranceStatus === "已到期").length,
    expiring7DaysCount: activeSerialized.filter((item) => item.isExpiringSoon).length,
    highRiskCount: active.filter((item) => item.riskLevel === "高").length,
    missingPolicyNoCount: active.filter((item) => !item.policyNo).length,
    missingDocumentCount: active.filter((item) => !["已齐全", "已归档"].includes(item.documentStatus)).length,
    openClaimCount: active.filter((item) => !["无索赔", "已结案"].includes(item.claimStatus)).length,
    insuredAmountByCurrency: sumAmountsByCurrency(active, "insuredAmount", "insuredCurrency"),
    premiumAmountByCurrency: sumAmountsByCurrency(active, "premiumAmount", "premiumCurrency"),
    nextExpiringRecords,
    recentIssuedRecords,
    calculatedAt: now,
    boundaryNote: INSURANCE_RECORD_BOUNDARY_NOTE,
  };
}

async function listItems(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getInsuranceRecordPermission("view"));
  const { page, pageSize, skip, take } = parsePagination(url);
  const now = new Date();
  const where = buildInsuranceRecordListWhere(url, now);
  const [items, total] = await Promise.all([
    prisma.insuranceRecord.findMany({
      where,
      include: INSURANCE_RECORD_INCLUDE,
      orderBy: [
        { coverageEndAt: { sort: "asc", nulls: "last" } },
        { updatedAt: "desc" },
        { createdAt: "desc" },
      ],
      skip,
      take,
    }),
    prisma.insuranceRecord.count({ where }),
  ]);
  ok(res, { items: await serializeItems(items, now), total, page, pageSize });
}

async function getItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getInsuranceRecordPermission("view"));
  const item = await prisma.insuranceRecord.findUnique({ where: { id }, include: INSURANCE_RECORD_INCLUDE });
  if (!item) return fail(res, 404, "NOT_FOUND", "保险记录不存在");
  const [recentRouteRecords, shipmentRecords, serialized] = await Promise.all([
    prisma.insuranceRecord.findMany({
      where: { salesOrderExportRouteId: item.salesOrderExportRouteId, status: STATUS_ENABLED, deletedAt: null },
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      take: 10,
    }),
    item.shipmentRefNoSnapshot
      ? prisma.insuranceRecord.findMany({
          where: { shipmentRefNoSnapshot: item.shipmentRefNoSnapshot, status: STATUS_ENABLED, deletedAt: null },
          orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
          take: 20,
        })
      : Promise.resolve([]),
    serializeItems([item]),
  ]);
  ok(res, {
    ...serialized[0],
    recentRouteRecords: recentRouteRecords.map(serializeInsuranceRecordSummary),
    shipmentInsuranceRecords: shipmentRecords.map(serializeInsuranceRecordSummary),
  });
}

async function createItem(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getInsuranceRecordPermission("create"));
  const data = validateInsuranceRecordPayload(await readJson(req), { mode: "create" });
  validateMergedInsuranceRecord(data);
  await ensureUniqueRecordNo(data.insuranceRecordNo);
  Object.assign(data, await buildReferenceData(data));
  data.createdById = user.id;
  data.updatedById = user.id;
  const item = await prisma.insuranceRecord.create({ data, include: INSURANCE_RECORD_INCLUDE });
  await safeRecordOperationLog({
    req,
    user,
    module: "insurance-records",
    operationType: "新增",
    actionCode: getInsuranceRecordPermission("create"),
    actionName: "新增保险记录",
    targetType: "insuranceRecord",
    targetId: item.id,
    targetCode: item.insuranceRecordNo,
    result: "成功",
  });
  ok(res, (await serializeItems([item]))[0], "保险记录已创建");
}

async function updateItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getInsuranceRecordPermission("edit"));
  const existing = await prisma.insuranceRecord.findUnique({ where: { id }, include: INSURANCE_RECORD_INCLUDE });
  if (!existing) return fail(res, 404, "NOT_FOUND", "保险记录不存在");
  const data = validateInsuranceRecordPayload(await readJson(req), { mode: "update", existing });
  validateMergedInsuranceRecord(data, existing);
  await ensureUniqueRecordNo(existing.insuranceRecordNo, id);
  Object.assign(data, await buildReferenceData(data, existing));
  data.updatedById = user.id;
  const item = await prisma.insuranceRecord.update({ where: { id }, data, include: INSURANCE_RECORD_INCLUDE });
  await safeRecordOperationLog({
    req,
    user,
    module: "insurance-records",
    operationType: "编辑",
    actionCode: getInsuranceRecordPermission("edit"),
    actionName: "编辑保险记录",
    targetType: "insuranceRecord",
    targetId: item.id,
    targetCode: item.insuranceRecordNo,
    result: "成功",
  });
  ok(res, (await serializeItems([item]))[0], "保险记录已更新");
}

async function disableItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getInsuranceRecordPermission("disable"));
  const existing = await prisma.insuranceRecord.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "保险记录不存在");
  const item = await prisma.insuranceRecord.update({
    where: { id },
    data: { status: STATUS_DISABLED, deletedAt: new Date(), updatedById: user.id },
    include: INSURANCE_RECORD_INCLUDE,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "insurance-records",
    operationType: "停用",
    actionCode: getInsuranceRecordPermission("disable"),
    actionName: "停用保险记录",
    targetType: "insuranceRecord",
    targetId: item.id,
    targetCode: item.insuranceRecordNo,
    result: "成功",
  });
  ok(res, (await serializeItems([item]))[0], "保险记录已停用");
}

async function summary(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getInsuranceRecordPermission("view"));
  const where = {};
  for (const field of ["salesOrderExportRouteId", "exportBatchId", "shippingNodeId"]) {
    const value = cleanText(url.searchParams.get(field));
    if (value) where[field] = value;
  }
  const shipmentRefNo = cleanText(url.searchParams.get("shipmentRefNo"));
  if (shipmentRefNo) where.shipmentRefNoSnapshot = shipmentRefNo;
  const now = new Date();
  const items = await prisma.insuranceRecord.findMany({ where, include: INSURANCE_RECORD_INCLUDE, take: 5000 });
  const serialized = await serializeItems(items, now);
  ok(res, buildInsuranceRecordSummary(items, serialized, now));
}

async function handleInsuranceRecordApi(req, res, path, url, readJson, apiPrefix = "/api/v1") {
  const base = `${apiPrefix}/insurance-records`;
  if (path === base) {
    if (req.method === "GET") return listItems(req, res, url);
    if (req.method === "POST") return createItem(req, res, readJson);
  }
  if (path === `${base}/summary` && req.method === "GET") return summary(req, res, url);
  const match = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (match) {
    if (req.method === "GET") return getItem(req, res, match[1]);
    if (req.method === "PATCH") return updateItem(req, res, match[1], readJson);
    if (req.method === "DELETE") return disableItem(req, res, match[1]);
  }
  return false;
}

module.exports = {
  CLAIM_STATUSES,
  DOCUMENT_STATUSES,
  INSURANCE_RECORD_BOUNDARY_NOTE,
  INSURANCE_STATUSES,
  INSURANCE_TYPES,
  buildReferenceData,
  buildInsuranceRecordListWhere,
  buildInsuranceRecordSummary,
  buildMissingDocumentFlags,
  buildRiskFlags,
  buildTradeTermInsuranceHint,
  calculateInsuranceRecordState,
  getInsuranceRecordPermission,
  handleInsuranceRecordApi,
  serializeInsuranceRecord,
  validateInsuranceRecordPayload,
  validateMergedInsuranceRecord,
};
