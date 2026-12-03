const { prisma } = require("./db");
const { ok, fail } = require("./response");
const {
  parsePagination,
  requireLogin,
  serializeUser,
} = require("./p1-quantity-utils");
const { requirePermission } = require("./access-control-service");
const { safeRecordOperationLog } = require("./audit-log-service");

const SHIPPING_NODE_BOUNDARY_NOTE =
  "船务节点只是内部计划和执行台账；节点完成不等于出口批次已出库、已报关或已出口，不生成库存流水，不修改手册余额。";
const NODE_TYPES = [
  "booking_requested",
  "booking_confirmed",
  "container_released",
  "container_picked_up",
  "stuffing_completed",
  "document_cutoff",
  "customs_cutoff",
  "gate_in",
  "customs_declared",
  "customs_released",
  "vessel_departed",
  "transshipment",
  "arrived",
  "bill_of_lading_issued",
  "cargo_released",
  "destination_delivered",
  "other",
];
const LEG_TYPES = ["domestic_precarriage", "international_main_carriage", "destination_delivery", "other"];
const NODE_STATUSES = ["未开始", "待确认", "进行中", "已完成", "已延期", "已取消", "异常"];
const CLOSED_ROUTE_STATUSES = ["取消", "异常关闭"];
const CLOSED_EXPORT_STATUSES = ["异常", "作废"];
const COMPLETED_NODE_STATUSES = ["已完成", "已取消"];
const STATUS_ENABLED = "启用";
const STATUS_DISABLED = "停用";
const DEFAULT_UPCOMING_DAYS = 3;

const SHIPPING_NODE_INCLUDE = {
  salesOrderExportRoute: true,
  exportBatch: true,
  carrier: true,
  responsibleUser: true,
  creator: true,
  updater: true,
};

const SHIPPING_NODE_PERMISSIONS = {
  view: "page.shipping-nodes",
  create: "action.shippingNodes.create",
  edit: "action.shippingNodes.edit",
  disable: "action.shippingNodes.disable",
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

function parseDateValue(value, label, required = false) {
  if (value === null || value === undefined || value === "") {
    if (required) businessError(`请填写${label}`);
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) businessError(`${label}不是有效日期时间`);
  return date;
}

function parsePositiveInteger(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) businessError(`${label}必须是正整数`);
  return number;
}

function parseBoolean(value, label) {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0) return false;
  businessError(`${label}必须是布尔值`);
}

function parseUpcomingDays(value, fallback = DEFAULT_UPCOMING_DAYS) {
  if (value === null || value === undefined || value === "") return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 90) businessError("临近天数必须是 0 至 90 的整数");
  return number;
}

function getShippingNodePermission(action) {
  return SHIPPING_NODE_PERMISSIONS[action] || SHIPPING_NODE_PERMISSIONS.edit;
}

function validateShippingNodePayload(body, { mode = "create", existing = null } = {}) {
  const create = mode === "create";
  const data = {};
  const textFields = [
    ["shipmentRefNo", "船务归组编号"],
    ["salesOrderExportRouteId", "销售订单出口路径"],
    ["nodeType", "节点类型"],
    ["nodeName", "节点名称"],
    ["legType", "运输段类型"],
    ["nodeStatus", "节点状态"],
    ["responsibleDepartment", "责任部门"],
  ];

  if (create || body.nodeNo !== undefined) {
    const nodeNo = requiredText(body, "nodeNo", "节点编号");
    if (!create && existing && nodeNo !== existing.nodeNo) businessError("节点编号创建后不可修改");
    data.nodeNo = nodeNo;
  }
  for (const [field, label] of textFields) {
    if (create || body[field] !== undefined) data[field] = requiredText(body, field, label);
  }
  if (create || body.sequence !== undefined) data.sequence = parsePositiveInteger(body.sequence, "节点顺序");
  if (create || body.plannedAt !== undefined) data.plannedAt = parseDateValue(body.plannedAt, "计划时间", true);

  const optionalTextFields = [
    "exportBatchId",
    "carrierId",
    "responsibleUserId",
    "responsibleParty",
    "transportMode",
    "originPort",
    "destinationPort",
    "transitPort",
    "location",
    "bookingNo",
    "vesselName",
    "voyageNo",
    "billOfLadingNo",
    "containerNo",
    "sealNo",
    "logisticsNo",
    "documentStatus",
    "documentRequirement",
    "riskLevel",
    "riskNote",
    "delayReason",
    "exceptionNote",
    "remark",
  ];
  for (const field of optionalTextFields) {
    if (body[field] !== undefined) data[field] = optionalText(body[field]);
  }
  if (body.actualAt !== undefined) data.actualAt = parseDateValue(body.actualAt, "实际时间");
  if (body.timeZone !== undefined) data.timeZone = optionalText(body.timeZone) || "Asia/Shanghai";
  if (body.isCritical !== undefined) data.isCritical = parseBoolean(body.isCritical, "是否关键节点");

  if (create) {
    data.legType = data.legType || "international_main_carriage";
    data.nodeStatus = data.nodeStatus || "未开始";
    data.status = STATUS_ENABLED;
    data.timeZone = data.timeZone || "Asia/Shanghai";
    data.riskLevel = data.riskLevel || "低";
    data.isCritical = data.isCritical ?? false;
  }
  if (data.nodeType && !NODE_TYPES.includes(data.nodeType)) businessError("节点类型不在允许范围内");
  if (data.legType && !LEG_TYPES.includes(data.legType)) businessError("运输段类型不在允许范围内");
  if (data.nodeStatus && !NODE_STATUSES.includes(data.nodeStatus)) businessError("节点状态不在允许范围内");
  return data;
}

function mergedValue(data, existing, field) {
  return Object.prototype.hasOwnProperty.call(data, field) ? data[field] : existing?.[field];
}

function validateMergedShippingNode(data, existing = null) {
  const nodeStatus = mergedValue(data, existing, "nodeStatus");
  const actualAt = mergedValue(data, existing, "actualAt");
  const delayReason = mergedValue(data, existing, "delayReason");
  const responsibleUserId = mergedValue(data, existing, "responsibleUserId");
  const responsibleParty = mergedValue(data, existing, "responsibleParty");
  if (nodeStatus === "已完成" && !actualAt) businessError("节点状态为已完成时必须填写实际时间");
  if (nodeStatus === "已延期" && !cleanText(delayReason)) businessError("节点状态为已延期时必须填写延期原因");
  if (!cleanText(responsibleUserId) && !cleanText(responsibleParty)) businessError("责任人和责任主体至少填写一项");
}

async function buildReferenceData(data, existing = null) {
  const routeId = mergedValue(data, existing, "salesOrderExportRouteId");
  const route = await prisma.salesOrderExportRoute.findFirst({
    where: { id: routeId, deletedAt: null, status: { not: STATUS_DISABLED } },
  });
  if (!route) businessError("销售订单出口路径不存在或已停用", 400, "INVALID_EXPORT_ROUTE");
  if (CLOSED_ROUTE_STATUSES.includes(route.routeStatus)) {
    businessError("销售订单出口路径已取消或异常关闭，不能维护船务节点", 409, "EXPORT_ROUTE_CLOSED");
  }

  const exportBatchId = mergedValue(data, existing, "exportBatchId");
  let exportBatch = null;
  if (exportBatchId) {
    exportBatch = await prisma.exportBatch.findFirst({ where: { id: exportBatchId, deletedAt: null } });
    if (!exportBatch) businessError("出口批次不存在或已停用", 400, "INVALID_EXPORT_BATCH");
    if (CLOSED_EXPORT_STATUSES.includes(exportBatch.exportStatus)) {
      businessError("出口批次已异常或作废，不能维护船务节点", 409, "EXPORT_BATCH_CLOSED");
    }
    if (!exportBatch.salesOrderExportRouteId) {
      businessError("请先在出口批次中选择来源出口路径，再维护该批次船务节点。", 400, "EXPORT_BATCH_ROUTE_REQUIRED");
    }
    if (exportBatch.salesOrderExportRouteId !== route.id) {
      businessError("出口批次来源路径与船务节点路径不一致", 400, "EXPORT_BATCH_ROUTE_MISMATCH");
    }
  }

  const carrierId = mergedValue(data, existing, "carrierId");
  let carrier = null;
  if (carrierId) {
    carrier = await prisma.carrier.findFirst({ where: { id: carrierId, deletedAt: null, status: { not: STATUS_DISABLED } } });
    if (!carrier) businessError("承运商不存在或已停用", 400, "INVALID_CARRIER");
  }

  const responsibleUserId = mergedValue(data, existing, "responsibleUserId");
  if (responsibleUserId) {
    const responsibleUser = await prisma.user.findFirst({ where: { id: responsibleUserId, status: { not: STATUS_DISABLED } } });
    if (!responsibleUser) businessError("责任人不存在或已停用", 400, "INVALID_RESPONSIBLE_USER");
  }

  return {
    salesOrderExportRouteNoSnapshot: route.routeNo,
    exportBatchNoSnapshot: exportBatch?.exportBatchNo || null,
    carrierNameSnapshot: carrier?.carrierName || null,
  };
}

async function ensureUniqueNodeNo(nodeNo, excludeId = null) {
  const existing = await prisma.shippingNode.findFirst({
    where: { nodeNo, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (existing) businessError("节点编号已存在", 409, "DUPLICATE_NODE_NO");
}

async function ensureUniqueActiveSequence(shipmentRefNo, sequence, excludeId = null) {
  const existing = await prisma.shippingNode.findFirst({
    where: {
      shipmentRefNo,
      sequence,
      status: STATUS_ENABLED,
      deletedAt: null,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (existing) businessError("同一船务归组下的启用节点顺序不能重复", 409, "DUPLICATE_ACTIVE_SEQUENCE");
}

function calculateShippingNodeState(item, { now = new Date(), upcomingDays = DEFAULT_UPCOMING_DAYS } = {}) {
  const plannedAt = item.plannedAt ? new Date(item.plannedAt) : null;
  const actualAt = item.actualAt ? new Date(item.actualAt) : null;
  const active = item.status === STATUS_ENABLED && !item.deletedAt;
  const open = !COMPLETED_NODE_STATUSES.includes(item.nodeStatus);
  const isOverdue = Boolean(active && open && plannedAt && plannedAt.getTime() < now.getTime());
  const upcomingLimit = now.getTime() + upcomingDays * 24 * 60 * 60 * 1000;
  const isUpcoming = Boolean(
    active && open && plannedAt && plannedAt.getTime() >= now.getTime() && plannedAt.getTime() <= upcomingLimit,
  );
  let delayMinutesCalculated = 0;
  if (plannedAt && actualAt) delayMinutesCalculated = (actualAt.getTime() - plannedAt.getTime()) / 60000;
  else if (plannedAt && isOverdue) delayMinutesCalculated = (now.getTime() - plannedAt.getTime()) / 60000;
  delayMinutesCalculated = Math.round(delayMinutesCalculated);
  const delayDaysCalculated = Number((delayMinutesCalculated / 1440).toFixed(2));
  return { isOverdue, isUpcoming, delayMinutesCalculated, delayDaysCalculated };
}

function buildRiskFlags(item, state) {
  const flags = [];
  if (state.isOverdue) flags.push("节点已逾期");
  if (state.isUpcoming && item.isCritical) flags.push("关键节点将在三天内到期");
  if (!item.exportBatchId) flags.push("未选择出口批次，当前为路径级船务计划");
  if (["草稿", "待确认"].includes(item.salesOrderExportRoute?.routeStatus)) flags.push("出口路径尚未确认");
  if (item.riskLevel === "高") flags.push("高风险节点需内部复核");
  if (item.nodeType === "booking_confirmed" && !item.bookingNo) flags.push("订舱确认节点未填订舱号");
  if (["stuffing_completed", "gate_in"].includes(item.nodeType) && !item.containerNo) flags.push("装柜或进港节点未填集装箱号");
  if (item.nodeType === "vessel_departed" && (!item.vesselName || !item.voyageNo)) flags.push("开船节点未完整填写船名航次");
  if (item.nodeType === "bill_of_lading_issued" && !item.billOfLadingNo) flags.push("提单签发节点未填提单号");
  if (item.nodeType === "arrived" && !item.destinationPort) flags.push("到港节点未填目的港");
  if (item.nodeStatus === "异常" && !item.exceptionNote) flags.push("异常节点未填异常说明");
  if (item.nodeStatus === "已取消" && !item.remark) flags.push("已取消节点未填取消说明");
  if (state.delayMinutesCalculated > 0 && item.actualAt) flags.push("节点实际完成时间晚于计划时间");
  return flags;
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

function serializeCarrier(carrier) {
  if (!carrier) return null;
  return { id: carrier.id, code: carrier.carrierCode, name: carrier.carrierName, transportMode: carrier.transportMode };
}

function serializeShippingNode(item, options = {}) {
  const {
    salesOrderExportRoute,
    exportBatch,
    carrier,
    responsibleUser,
    creator,
    updater,
    timeline,
    ...fields
  } = item;
  const state = calculateShippingNodeState(item, options);
  return {
    ...fields,
    salesOrderExportRoute: serializeRoute(salesOrderExportRoute),
    exportBatch: serializeExportBatch(exportBatch),
    carrier: serializeCarrier(carrier),
    responsibleUser: serializeUser(responsibleUser),
    creator: serializeUser(creator),
    updater: serializeUser(updater),
    ...state,
    riskFlags: buildRiskFlags(item, state),
    boundaryNote: SHIPPING_NODE_BOUNDARY_NOTE,
    ...(timeline ? { timeline } : {}),
  };
}

function buildShippingNodeListWhere(url, now = new Date()) {
  const conditions = [];
  const value = (name) => cleanText(url.searchParams.get(name));
  const status = value("status");
  if (status) conditions.push({ status });
  else conditions.push({ status: STATUS_ENABLED, deletedAt: null });

  for (const field of [
    "shipmentRefNo",
    "salesOrderExportRouteId",
    "exportBatchId",
    "nodeType",
    "legType",
    "nodeStatus",
    "responsibleDepartment",
    "responsibleUserId",
    "carrierId",
    "riskLevel",
  ]) {
    if (value(field)) conditions.push({ [field]: value(field) });
  }
  if (value("isCritical")) conditions.push({ isCritical: parseBoolean(value("isCritical"), "关键节点筛选") });
  const keyword = value("keyword");
  if (keyword) {
    conditions.push({
      OR: [
        { nodeNo: { contains: keyword } },
        { shipmentRefNo: { contains: keyword } },
        { nodeName: { contains: keyword } },
        { responsibleDepartment: { contains: keyword } },
        { responsibleParty: { contains: keyword } },
        { bookingNo: { contains: keyword } },
        { vesselName: { contains: keyword } },
        { voyageNo: { contains: keyword } },
        { billOfLadingNo: { contains: keyword } },
        { containerNo: { contains: keyword } },
        { salesOrderExportRoute: { is: { routeNo: { contains: keyword } } } },
        { salesOrderExportRoute: { is: { routeName: { contains: keyword } } } },
        { exportBatch: { is: { exportBatchNo: { contains: keyword } } } },
      ],
    });
  }
  const from = value("plannedAtFrom");
  const to = value("plannedAtTo");
  if (from || to) {
    const range = {};
    if (from) range.gte = parseDateValue(from, "计划时间开始");
    if (to) range.lte = parseDateValue(to, "计划时间结束");
    conditions.push({ plannedAt: range });
  }
  const overdue = value("overdue");
  if (overdue) {
    const wantsOverdue = parseBoolean(overdue, "逾期筛选");
    conditions.push(
      wantsOverdue
        ? { plannedAt: { lt: now }, nodeStatus: { notIn: COMPLETED_NODE_STATUSES }, status: STATUS_ENABLED, deletedAt: null }
        : { OR: [{ plannedAt: { gte: now } }, { nodeStatus: { in: COMPLETED_NODE_STATUSES } }, { status: STATUS_DISABLED }] },
    );
  }
  if (value("upcomingDays")) {
    const days = parseUpcomingDays(value("upcomingDays"));
    conditions.push({
      plannedAt: { gte: now, lte: new Date(now.getTime() + days * 24 * 60 * 60 * 1000) },
      nodeStatus: { notIn: COMPLETED_NODE_STATUSES },
      status: STATUS_ENABLED,
      deletedAt: null,
    });
  }
  return conditions.length === 1 ? conditions[0] : { AND: conditions };
}

function buildShippingNodeSummary(items, now = new Date()) {
  const active = items.filter((item) => item.status === STATUS_ENABLED && !item.deletedAt);
  const serialized = active.map((item) => serializeShippingNode(item, { now }));
  const group = (field) =>
    active.reduce((result, item) => {
      const key = item[field] || "未填写";
      result[key] = (result[key] || 0) + 1;
      return result;
    }, {});
  const nextCriticalNodes = serialized
    .filter((item) => item.isCritical && !COMPLETED_NODE_STATUSES.includes(item.nodeStatus))
    .sort((a, b) => new Date(a.plannedAt) - new Date(b.plannedAt))
    .slice(0, 10);
  const recentCompletedNodes = serialized
    .filter((item) => item.nodeStatus === "已完成")
    .sort((a, b) => new Date(b.actualAt || b.updatedAt) - new Date(a.actualAt || a.updatedAt))
    .slice(0, 10);
  return {
    total: items.length,
    activeCount: active.length,
    completedCount: active.filter((item) => item.nodeStatus === "已完成").length,
    overdueCount: serialized.filter((item) => item.isOverdue).length,
    upcoming3DaysCount: serialized.filter((item) => item.isUpcoming).length,
    delayedCount: active.filter((item) => item.nodeStatus === "已延期").length,
    highRiskCount: active.filter((item) => item.riskLevel === "高").length,
    withoutResponsibleUserCount: active.filter((item) => !item.responsibleUserId).length,
    byNodeType: group("nodeType"),
    byNodeStatus: group("nodeStatus"),
    byLegType: group("legType"),
    nextCriticalNodes,
    recentCompletedNodes,
    shipmentRefNos: Array.from(new Set(active.map((item) => item.shipmentRefNo))).sort(),
    boundaryNote: SHIPPING_NODE_BOUNDARY_NOTE,
  };
}

async function listItems(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getShippingNodePermission("view"));
  const { page, pageSize, skip, take } = parsePagination(url);
  const upcomingDays = parseUpcomingDays(url.searchParams.get("upcomingDays"));
  const where = buildShippingNodeListWhere(url);
  const [items, total] = await Promise.all([
    prisma.shippingNode.findMany({
      where,
      include: SHIPPING_NODE_INCLUDE,
      orderBy: [{ plannedAt: "asc" }, { sequence: "asc" }, { createdAt: "asc" }],
      skip,
      take,
    }),
    prisma.shippingNode.count({ where }),
  ]);
  ok(res, { items: items.map((item) => serializeShippingNode(item, { upcomingDays })), total, page, pageSize });
}

async function getItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getShippingNodePermission("view"));
  const item = await prisma.shippingNode.findUnique({ where: { id }, include: SHIPPING_NODE_INCLUDE });
  if (!item) return fail(res, 404, "NOT_FOUND", "船务节点不存在");
  const timelineItems = await prisma.shippingNode.findMany({
    where: { shipmentRefNo: item.shipmentRefNo, status: STATUS_ENABLED, deletedAt: null },
    include: { responsibleUser: true },
    orderBy: [{ sequence: "asc" }, { plannedAt: "asc" }],
    take: 50,
  });
  const timeline = timelineItems.map((node) => {
    const state = calculateShippingNodeState(node);
    return {
      id: node.id,
      nodeNo: node.nodeNo,
      nodeName: node.nodeName,
      sequence: node.sequence,
      nodeStatus: node.nodeStatus,
      plannedAt: node.plannedAt,
      actualAt: node.actualAt,
      responsibleUser: serializeUser(node.responsibleUser),
      responsibleParty: node.responsibleParty,
      riskLevel: node.riskLevel,
      ...state,
    };
  });
  ok(res, serializeShippingNode({ ...item, timeline }, { timeline }));
}

async function createItem(req, res, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getShippingNodePermission("create"));
  const data = validateShippingNodePayload(await readJson(req), { mode: "create" });
  validateMergedShippingNode(data);
  await ensureUniqueNodeNo(data.nodeNo);
  await ensureUniqueActiveSequence(data.shipmentRefNo, data.sequence);
  Object.assign(data, await buildReferenceData(data));
  data.createdById = user.id;
  data.updatedById = user.id;
  const item = await prisma.shippingNode.create({ data, include: SHIPPING_NODE_INCLUDE });
  await safeRecordOperationLog({
    req,
    user,
    module: "shipping-nodes",
    operationType: "新增",
    actionCode: getShippingNodePermission("create"),
    actionName: "新增船务节点",
    targetType: "shippingNode",
    targetId: item.id,
    targetCode: item.nodeNo,
    result: "成功",
  });
  ok(res, serializeShippingNode(item), "船务节点已创建");
}

async function updateItem(req, res, id, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, getShippingNodePermission("edit"));
  const existing = await prisma.shippingNode.findUnique({ where: { id }, include: SHIPPING_NODE_INCLUDE });
  if (!existing) return fail(res, 404, "NOT_FOUND", "船务节点不存在");
  const data = validateShippingNodePayload(await readJson(req), { mode: "update", existing });
  validateMergedShippingNode(data, existing);
  await ensureUniqueNodeNo(existing.nodeNo, id);
  await ensureUniqueActiveSequence(
    mergedValue(data, existing, "shipmentRefNo"),
    mergedValue(data, existing, "sequence"),
    id,
  );
  Object.assign(data, await buildReferenceData(data, existing));
  data.updatedById = user.id;
  const item = await prisma.shippingNode.update({ where: { id }, data, include: SHIPPING_NODE_INCLUDE });
  await safeRecordOperationLog({
    req,
    user,
    module: "shipping-nodes",
    operationType: "编辑",
    actionCode: getShippingNodePermission("edit"),
    actionName: "编辑船务节点",
    targetType: "shippingNode",
    targetId: item.id,
    targetCode: item.nodeNo,
    result: "成功",
  });
  ok(res, serializeShippingNode(item), "船务节点已更新");
}

async function disableItem(req, res, id) {
  const user = await requireLogin(req);
  await requirePermission(user, getShippingNodePermission("disable"));
  const existing = await prisma.shippingNode.findUnique({ where: { id } });
  if (!existing) return fail(res, 404, "NOT_FOUND", "船务节点不存在");
  const item = await prisma.shippingNode.update({
    where: { id },
    data: { status: STATUS_DISABLED, deletedAt: new Date(), updatedById: user.id },
    include: SHIPPING_NODE_INCLUDE,
  });
  await safeRecordOperationLog({
    req,
    user,
    module: "shipping-nodes",
    operationType: "停用",
    actionCode: getShippingNodePermission("disable"),
    actionName: "停用船务节点",
    targetType: "shippingNode",
    targetId: item.id,
    targetCode: item.nodeNo,
    result: "成功",
  });
  ok(res, serializeShippingNode(item), "船务节点已停用");
}

async function summary(req, res, url) {
  const user = await requireLogin(req);
  await requirePermission(user, getShippingNodePermission("view"));
  const where = {};
  for (const field of ["salesOrderExportRouteId", "exportBatchId", "shipmentRefNo"]) {
    const value = cleanText(url.searchParams.get(field));
    if (value) where[field] = value;
  }
  const items = await prisma.shippingNode.findMany({ where, include: SHIPPING_NODE_INCLUDE, take: 2000 });
  ok(res, buildShippingNodeSummary(items));
}

async function handleShippingNodeApi(req, res, path, url, readJson, apiPrefix = "/api/v1") {
  const base = `${apiPrefix}/shipping-nodes`;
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
  LEG_TYPES,
  NODE_STATUSES,
  NODE_TYPES,
  SHIPPING_NODE_BOUNDARY_NOTE,
  buildRiskFlags,
  buildShippingNodeListWhere,
  buildShippingNodeSummary,
  calculateShippingNodeState,
  getShippingNodePermission,
  handleShippingNodeApi,
  serializeShippingNode,
  validateMergedShippingNode,
  validateShippingNodePayload,
};
