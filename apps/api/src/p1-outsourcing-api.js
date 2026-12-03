const { prisma } = require("./db");
const { ok, fail } = require("./response");
const {
  balanceAmount,
  decimalToNumber,
  ensureManualExists,
  ensureMaterialExists,
  ensureProductItemExists,
  ensureRouteTemplateExists,
  ensureUserExists,
  getDateRangeFilter,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  parseNonNegativeNumber,
  parsePagination,
  parsePositiveNumber,
  requireLogin,
  requiredString,
  serializeInventoryMovement,
  serializeManual,
  serializeMaterial,
  serializeProductItem,
  serializeRouteTemplate,
  serializeUser,
} = require("./p1-quantity-utils");
const {
  buildOutsourcingMovementNo,
  confirmOutsourcingIssueWithInventory,
} = require("./p1-outsourcing-issue-service");
const { confirmOutsourcingReturnWithInventory } = require("./p1-outsourcing-return-service");
const { requirePermission, getRoleWithPermissions } = require("./access-control-service");
const { getIssueOrigins } = require("./outsourcing-import-origin");
const { safeRecordBusinessLog } = require("./audit-log-service");

const { reconciliation, returnPlanInclude, returnReversals, closedStatuses } = require("./outsourcing-return-plans");
const TERMINAL_STATUSES = [...closedStatuses];
const RETURN_FINAL_STATUSES = ["已返还", "异常关闭", "作废"];

function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function getKeywordWhere(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return undefined;
  return {
    OR: [
      { outsourcingNo: { contains: value } },
      { outsourcingCompanyName: { contains: value } },
      { outsourcingFilingStatus: { contains: value } },
      { status: { contains: value } },
      { lossReason: { contains: value } },
      { remark: { contains: value } },
    ],
  };
}

function getNamedDateRangeFilter(url, field, fromName, toName, label) {
  const dateFrom = url.searchParams.get(fromName);
  const dateTo = url.searchParams.get(toName);
  if (!dateFrom && !dateTo) return {};

  const range = {};
  if (dateFrom) {
    const from = new Date(dateFrom);
    if (Number.isNaN(from.getTime())) businessError(`${label}开始日期不是有效日期`);
    range.gte = from;
  }
  if (dateTo) {
    const to = new Date(dateTo);
    if (Number.isNaN(to.getTime())) businessError(`${label}结束日期不是有效日期`);
    range.lte = to;
  }
  return { [field]: range };
}

function getOptionalAliasId(body, ...fields) {
  for (const field of fields) {
    if (body[field] !== undefined) return optionalString(body, field);
  }
  return undefined;
}

function getRequiredAliasId(body, ...fields) {
  for (const field of fields) {
    if (body[field] !== undefined) {
      const value = optionalString(body, field);
      if (!value) businessError("请选择确认人");
      return value;
    }
  }
  return undefined;
}

function activeItems(items = []) {
  return items.filter((item) => !item.deletedAt);
}

function sumComparableItems(items, kind, field) {
  if (!items.length) return 0;
  const first = items[0];
  if (!first[kind] || items.some(item => item[kind] !== first[kind])) return null;
  try {
    let total = balanceAmount(0, first.unit, first.unit, "委外汇总");
    for (const item of items) total = total.plus(balanceAmount(item[field], item.unit, first.unit, "委外汇总"));
    return Number(total);
  } catch (error) {
    if (error.code !== "BALANCE_RECONCILIATION_REQUIRED") throw error;
    return null;
  }
}

function calculateOutsourcingSummary(order) {
  const issueItems = activeItems(order.issueItems || []);
  const returnItems = activeItems(order.returnItems || []);
  const summary = {
    issueItemCount: issueItems.length,
    returnItemCount: returnItems.length,
    totalIssueQuantity: sumComparableItems(issueItems, "materialId", "issueQuantity"),
    totalReturnQuantity: sumComparableItems(returnItems, "productItemId", "returnQuantity"),
    totalConfirmedLossQuantity: sumComparableItems(returnItems, "productItemId", "confirmedLossQuantity"),
    totalPendingDifferenceQuantity: sumComparableItems(returnItems, "productItemId", "pendingDifferenceQuantity"),
  };
  summary.totalIssueUnit = summary.totalIssueQuantity == null ? null : issueItems[0]?.unit ?? null;
  summary.totalReturnUnit = summary.totalReturnQuantity == null ? null : returnItems[0]?.unit ?? null;
  summary.returnReconciliation = reconciliation(order);
  summary.pendingReturnQuantity = getPendingReturnQuantity(summary);
  return summary;
}

function getPendingReturnQuantity(summary) {
  const { rows, status } = summary.returnReconciliation;
  if (rows.length !== 1 || !["pending", "complete"].includes(status)) return null;
  return Number(rows[0].pendingQuantity);
}

function outsourcingOrderInclude() {
  return {
    returnPlans: returnPlanInclude,
    manual: true,
    routeTemplate: true,
    processConfirmedBy: true,
    customsConfirmedBy: true,
    issueItems: {
      where: { deletedAt: null },
      include: {
        material: true,
        inventoryMovement: { include: inventoryMovementInclude() },
      },
      orderBy: { createdAt: "asc" },
    },
    returnItems: {
      where: { deletedAt: null },
      include: {
        productItem: true,
        inventoryMovement: { include: {...inventoryMovementInclude(), ...returnReversals} },
      },
      orderBy: { createdAt: "asc" },
    },
  };
}

function issueItemInclude() {
  return {
    outsourcingOrder: true,
    material: true,
    inventoryMovement: { include: inventoryMovementInclude() },
  };
}

function returnItemInclude() {
  return {
    outsourcingOrder: true,
    productItem: true,
    inventoryMovement: { include: inventoryMovementInclude() },
  };
}

function serializeIssueItem(item) {
  return {
    id: item.id,
    outsourcingOrderId: item.outsourcingOrderId,
    materialId: item.materialId,
    material: serializeMaterial(item.material),
    issueQuantity: decimalToNumber(item.issueQuantity),
    unit: item.unit,
    stockLocation: item.stockLocation,
    inventoryMovementId: item.inventoryMovementId,
    inventoryMovement: item.inventoryMovement ? serializeInventoryMovement(item.inventoryMovement) : null,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeReturnItem(item) {
  return {
    id: item.id,
    outsourcingOrderId: item.outsourcingOrderId,
    productItemId: item.productItemId,
    productItem: serializeProductItem(item.productItem),
    returnQuantity: decimalToNumber(item.returnQuantity),
    confirmedLossQuantity: decimalToNumber(item.confirmedLossQuantity),
    pendingDifferenceQuantity: decimalToNumber(item.pendingDifferenceQuantity),
    unit: item.unit,
    returnDate: item.returnDate,
    inboundLocation: item.inboundLocation,
    inventoryMovementId: item.inventoryMovementId,
    inventoryMovement: item.inventoryMovement ? serializeInventoryMovement(item.inventoryMovement) : null,
    remark: item.remark,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function serializeOutsourcingOrder(order, detail = false) {
  const summary = calculateOutsourcingSummary(order);
  return {
    id: order.id,
    outsourcingNo: order.outsourcingNo,
    manualId: order.manualId,
    manual: serializeManual(order.manual),
    routeTemplateId: order.routeTemplateId,
    routeTemplate: serializeRouteTemplate(order.routeTemplate),
    outsourcingCompanyName: order.outsourcingCompanyName,
    outsourcingFilingStatus: order.outsourcingFilingStatus,
    issueDate: order.issueDate,
    expectedReturnDate: order.expectedReturnDate,
    status: order.status,
    lossReason: order.lossReason,
    processConfirmStatus: order.processConfirmStatus,
    customsConfirmStatus: order.customsConfirmStatus,
    processConfirmedById: order.processConfirmedById,
    processConfirmedBy: serializeUser(order.processConfirmedBy),
    customsConfirmedById: order.customsConfirmedById,
    customsConfirmedBy: serializeUser(order.customsConfirmedBy),
    processConfirmedAt: order.processConfirmedAt,
    customsConfirmedAt: order.customsConfirmedAt,
    ...summary,
    remark: order.remark,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    ...(detail
      ? {
          issueItems: (order.issueItems || []).map(serializeIssueItem),
          returnItems: (order.returnItems || []).map(serializeReturnItem),
        }
      : {}),
  };
}

async function findOutsourcingOrder(id) {
  return prisma.outsourcingOrder.findFirst({
    where: { id, deletedAt: null },
    include: outsourcingOrderInclude(),
  });
}

async function ensureUniqueOutsourcingNo(outsourcingNo, currentId) {
  const existing = await prisma.outsourcingOrder.findUnique({ where: { outsourcingNo } });
  if (existing && existing.id !== currentId) {
    businessError("外发单号已存在", 409, "DUPLICATE_OUTSOURCING_NO");
  }
}

function hasLinkedInventoryMovement(order) {
  return [
    ...(order.issueItems || []),
    ...(order.returnItems || []),
  ].some((item) => item.inventoryMovementId);
}

function assertOrderCanAcceptIssueItem(order) {
  if (TERMINAL_STATUSES.includes(order.status)) businessError("外发单已关闭或作废，不能维护外发料件明细", 409, "ORDER_CLOSED");
  if (order.status === "已外发" || order.status === "部分返还" || order.status === "已返还") {
    businessError("外发单已确认外发出库，不能新增或修改外发料件明细", 409, "ISSUE_ITEMS_LOCKED");
  }
}

function assertOrderCanAcceptReturnItem(order) {
  if (TERMINAL_STATUSES.includes(order.status)) businessError("外发单已关闭或作废，不能维护返还明细", 409, "ORDER_CLOSED");
}

async function buildCreateOrderData(body) {
  const outsourcingNo = requiredString(body, "outsourcingNo", "外发单号");
  const manualId = requiredString(body, "manualId", "所属手册");
  const routeTemplateId = optionalString(body, "routeTemplateId");
  const data = {
    outsourcingNo,
    manualId,
    routeTemplateId,
    outsourcingCompanyName: optionalString(body, "outsourcingCompanyName") || "委外工厂",
    outsourcingFilingStatus: requiredString(body, "outsourcingFilingStatus", "外发备案状态"),
    issueDate: optionalDate(body, "issueDate", "外发日期"),
    expectedReturnDate: optionalDate(body, "expectedReturnDate", "预计返还日期"),
    status: optionalString(body, "status") || "草稿",
    lossReason: optionalString(body, "lossReason"),
    processConfirmStatus: optionalString(body, "processConfirmStatus") || "待确认",
    customsConfirmStatus: optionalString(body, "customsConfirmStatus") || "待确认",
    processConfirmedById: getOptionalAliasId(body, "processConfirmedById", "processConfirmedBy"),
    customsConfirmedById: getOptionalAliasId(body, "customsConfirmedById", "customsConfirmedBy"),
    processConfirmedAt: optionalDate(body, "processConfirmedAt", "工艺确认时间"),
    customsConfirmedAt: optionalDate(body, "customsConfirmedAt", "关务确认时间"),
    remark: optionalString(body, "remark"),
  };

  await ensureUniqueOutsourcingNo(outsourcingNo);
  await ensureManualExists(manualId);
  await ensureRouteTemplateExists(routeTemplateId);
  await ensureUserExists(data.processConfirmedById, "工艺确认人");
  await ensureUserExists(data.customsConfirmedById, "关务确认人");
  return data;
}

async function buildUpdateOrderData(body, existing) {
  const locked = hasLinkedInventoryMovement(existing);
  const lockedFields = ["outsourcingCompanyName", "issueDate", "routeTemplateId", "status", "manualId", "outsourcingNo"];
  if (locked && lockedFields.some((field) => body[field] !== undefined)) {
    businessError("外发单已有关联库存流水，不允许修改外发单位、外发日期、路径模板或手动变更状态", 409, "OUTSOURCING_ORDER_LOCKED");
  }

  const data = {};
  if (!locked && body.routeTemplateId !== undefined) {
    data.routeTemplateId = optionalString(body, "routeTemplateId");
    await ensureRouteTemplateExists(data.routeTemplateId);
  }
  if (!locked && body.outsourcingCompanyName !== undefined) {
    data.outsourcingCompanyName = requiredString(body, "outsourcingCompanyName", "外发单位");
  }
  if (!locked && body.issueDate !== undefined) data.issueDate = optionalDate(body, "issueDate", "外发日期");
  if (!locked && body.status !== undefined) data.status = requiredString(body, "status", "外发加工单状态");

  if (body.outsourcingFilingStatus !== undefined) {
    data.outsourcingFilingStatus = requiredString(body, "outsourcingFilingStatus", "外发备案状态");
  }
  if (body.expectedReturnDate !== undefined) {
    data.expectedReturnDate = optionalDate(body, "expectedReturnDate", "预计返还日期");
  }
  if (body.lossReason !== undefined) data.lossReason = optionalString(body, "lossReason");
  if (body.processConfirmStatus !== undefined) data.processConfirmStatus = requiredString(body, "processConfirmStatus", "工艺确认状态");
  if (body.customsConfirmStatus !== undefined) data.customsConfirmStatus = requiredString(body, "customsConfirmStatus", "关务确认状态");
  const processConfirmedById = getOptionalAliasId(body, "processConfirmedById", "processConfirmedBy");
  if (processConfirmedById !== undefined) {
    data.processConfirmedById = processConfirmedById;
    await ensureUserExists(data.processConfirmedById, "工艺确认人");
  }
  const customsConfirmedById = getOptionalAliasId(body, "customsConfirmedById", "customsConfirmedBy");
  if (customsConfirmedById !== undefined) {
    data.customsConfirmedById = customsConfirmedById;
    await ensureUserExists(data.customsConfirmedById, "关务确认人");
  }
  if (body.processConfirmedAt !== undefined) data.processConfirmedAt = optionalDate(body, "processConfirmedAt", "工艺确认时间");
  if (body.customsConfirmedAt !== undefined) data.customsConfirmedAt = optionalDate(body, "customsConfirmedAt", "关务确认时间");
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  return data;
}

function buildIssueItemData(body, requireAll = true) {
  const data = {};
  if (requireAll || body.materialId !== undefined) data.materialId = requiredString(body, "materialId", "外发料件");
  if (requireAll || body.issueQuantity !== undefined) data.issueQuantity = parsePositiveNumber(body.issueQuantity, "外发数量");
  if (requireAll || body.unit !== undefined) data.unit = requiredString(body, "unit", "单位");
  if (body.stockLocation !== undefined) data.stockLocation = optionalString(body, "stockLocation");
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  return data;
}

function buildReturnItemData(body, requireAll = true) {
  const data = {};
  if (requireAll || body.productItemId !== undefined) data.productItemId = requiredString(body, "productItemId", "返还物料");
  if (requireAll || body.returnQuantity !== undefined) {
    data.returnQuantity = parseNonNegativeNumber(body.returnQuantity, "返还数量", false) ?? 0;
  }
  if (body.confirmedLossQuantity !== undefined || requireAll) {
    data.confirmedLossQuantity = parseNonNegativeNumber(body.confirmedLossQuantity, "已确认损耗数量", false) ?? 0;
  }
  if (body.pendingDifferenceQuantity !== undefined || requireAll) {
    data.pendingDifferenceQuantity = parseNonNegativeNumber(body.pendingDifferenceQuantity, "待核对差异数量", false) ?? 0;
  }
  if (requireAll || body.unit !== undefined) data.unit = requiredString(body, "unit", "单位");
  if (body.returnDate !== undefined) data.returnDate = optionalDate(body, "returnDate", "返还日期");
  if (body.inboundLocation !== undefined) data.inboundLocation = optionalString(body, "inboundLocation");
  if (body.remark !== undefined) data.remark = optionalString(body, "remark");
  return data;
}

async function listOutsourcingOrders(req, res, url) {
  await requireLogin(req);
  const { page, pageSize, skip, take } = parsePagination(url);
  const where = {
    deletedAt: null,
    ...(getKeywordWhere(url.searchParams.get("keyword")) || {}),
    ...getNamedDateRangeFilter(url, "issueDate", "issueDateFrom", "issueDateTo", "外发日期"),
    ...getNamedDateRangeFilter(url, "expectedReturnDate", "expectedReturnDateFrom", "expectedReturnDateTo", "预计返还日期"),
    ...(url.searchParams.get("manualId") ? { manualId: url.searchParams.get("manualId") } : {}),
    ...(url.searchParams.get("outsourcingCompanyName")
      ? { outsourcingCompanyName: { contains: url.searchParams.get("outsourcingCompanyName") } }
      : {}),
    ...(url.searchParams.get("outsourcingFilingStatus")
      ? { outsourcingFilingStatus: url.searchParams.get("outsourcingFilingStatus") }
      : {}),
    ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
    ...(url.searchParams.get("processConfirmStatus")
      ? { processConfirmStatus: url.searchParams.get("processConfirmStatus") }
      : {}),
    ...(url.searchParams.get("customsConfirmStatus")
      ? { customsConfirmStatus: url.searchParams.get("customsConfirmStatus") }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.outsourcingOrder.findMany({
      where,
      include: outsourcingOrderInclude(),
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.outsourcingOrder.count({ where }),
  ]);

  ok(res, {
    items: items.map((item) => serializeOutsourcingOrder(item)),
    page,
    pageSize,
    total,
  });
}

async function createOutsourcingOrder(req, res, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const item = await prisma.outsourcingOrder.create({
    data: await buildCreateOrderData(body),
    include: outsourcingOrderInclude(),
  });
  ok(res, serializeOutsourcingOrder(item, true), "外发加工单已创建");
}

async function getOutsourcingOrder(req, res, id) {
  const user = await requireLogin(req);
  const item = await findOutsourcingOrder(id);
  if (!item) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  const { permissions } = await getRoleWithPermissions(user);
  const origins = await getIssueOrigins(prisma, item, permissions);
  const detail = serializeOutsourcingOrder(item, true);
  for (const row of detail.issueItems) row.importOrigin = origins.get(row.id);
  ok(res, detail);
}

async function updateOutsourcingOrder(req, res, id, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await findOutsourcingOrder(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");

  const item = await prisma.outsourcingOrder.update({
    where: { id },
    data: await buildUpdateOrderData(body, existing),
    include: outsourcingOrderInclude(),
  });
  ok(res, serializeOutsourcingOrder(item, true), "外发加工单已更新");
}

async function deleteOutsourcingOrder(req, res, id) {
  await requireLogin(req);
  const existing = await findOutsourcingOrder(id);
  if (!existing) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  if (hasLinkedInventoryMovement(existing)) {
    return fail(res, 409, "OUTSOURCING_ORDER_HAS_MOVEMENTS", "外发单已生成库存流水，不能直接删除，请使用异常关闭或作废");
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.outsourcingIssueItem.updateMany({ where: { outsourcingOrderId: id, deletedAt: null }, data: { deletedAt: now } }),
    prisma.outsourcingReturnItem.updateMany({ where: { outsourcingOrderId: id, deletedAt: null }, data: { deletedAt: now } }),
    prisma.outsourcingOrder.update({ where: { id }, data: { deletedAt: now } }),
  ]);
  ok(res, { id, deletedAt: now }, "外发加工单已停用");
}

async function maintainReturnPlan(req, res, orderId, planId, readJson) {
  const user = await requireLogin(req);
  const action = {POST: "create", PATCH: "edit", DELETE: "disable"}[req.method];
  await requirePermission(user, `action.common.${action}`);
  const body = req.method === "DELETE" ? {} : await readJson(req);
  let result;
  try {
    result = await prisma.$transaction(async tx => {
      const order = await tx.outsourcingOrder.findFirst({where: {id: orderId, deletedAt: null}, include: outsourcingOrderInclude()});
      if (!order) businessError("外发单不存在", 404, "NOT_FOUND");
      if (closedStatuses.has(order.status)) businessError("终止的外发单不能维护应返约定", 409, "ORDER_CLOSED");
      const previous = planId && order.returnPlans.find(plan => plan.id === planId);
      if (planId && !previous) businessError("当前外发单没有该应返约定", 404, "NOT_FOUND");
      if (previous && hasLinkedInventoryMovement(order)) businessError("已过账，应返约定不能改写或移除", 409, "RETURN_PLAN_LOCKED");
      if (req.method === "DELETE") {
        await tx.outsourcingReturnPlan.delete({where: {id: planId}});
      } else {
        const values = {...previous, ...body};
        const productItemId = requiredString(values, "productItemId", "约定应返品");
        const unit = requiredString(values, "unit", "应返单位");
        let expectedQuantity;
        try {
          expectedQuantity = balanceAmount(values.expectedQuantity, unit, unit, "约定应返数量");
        } catch (error) {
          if (error.code !== "BALANCE_RECONCILIATION_REQUIRED") throw error;
          businessError(error.message);
        }
        if (!expectedQuantity.gt(0) || !Number.isFinite(Number(expectedQuantity))) businessError("约定应返数量必须是有效的正数");
        const product = await tx.productItem.findFirst({where: {id: productItemId, deletedAt: null, status: "启用"}});
        if (!product) businessError("请选择启用的中间品或成品");
        if (order.returnPlans.some(plan => plan.productItemId === productItemId && plan.id !== planId)) businessError("该品项已有应返约定", 409, "DUPLICATE_RETURN_PLAN");
        const data = {productItemId, unit, expectedQuantity};
        if (previous) await tx.outsourcingReturnPlan.update({where: {id: planId}, data});
        else await tx.outsourcingReturnPlan.create({data: {...data, outsourcingOrderId: orderId}});
      }
      const fresh = await tx.outsourcingOrder.findUnique({where: {id: orderId}, include: outsourcingOrderInclude()});
      if (fresh.returnItems.some(item => item.inventoryMovementId)) {
        const status = reconciliation(fresh).status === "complete" ? "已返还" : "部分返还";
        if (fresh.status !== status) {
          await tx.outsourcingOrder.update({where: {id: orderId}, data: {status}});
          fresh.status = status;
        }
      }
      return serializeOutsourcingOrder(fresh, true);
    });
  } catch (error) {
    if (error.code === "P2002" || error.code === "P2034") businessError("应返约定已被其他操作更新，请刷新核对", 409, "RETURN_PLAN_CONFLICT");
    throw error;
  }
  await safeRecordBusinessLog({req, user, module: "outsourcing", businessEventType: "业务操作", actionCode: `action.common.${action}`,
    actionName: "维护应返约定", targetType: "outsourcingOrder", targetId: orderId, targetCode: result.outsourcingNo,
    result: "成功", afterSnapshot: result.returnReconciliation});
  ok(res, result, "应返约定已更新");
}

async function listIssueItems(req, res, orderId) {
  await requireLogin(req);
  const order = await prisma.outsourcingOrder.findFirst({ where: { id: orderId, deletedAt: null } });
  if (!order) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  const items = await prisma.outsourcingIssueItem.findMany({
    where: { outsourcingOrderId: orderId, deletedAt: null },
    include: issueItemInclude(),
    orderBy: { createdAt: "asc" },
  });
  ok(res, items.map(serializeIssueItem));
}

async function createIssueItem(req, res, orderId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const order = await prisma.outsourcingOrder.findFirst({
    where: { id: orderId, deletedAt: null },
    include: { issueItems: { where: { deletedAt: null } } },
  });
  if (!order) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  assertOrderCanAcceptIssueItem(order);
  const data = buildIssueItemData(body);
  await ensureMaterialExists(data.materialId);

  const item = await prisma.outsourcingIssueItem.create({
    data: { outsourcingOrderId: orderId, ...data },
    include: issueItemInclude(),
  });
  ok(res, serializeIssueItem(item), "外发料件明细已创建");
}

async function updateIssueItem(req, res, itemId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.outsourcingIssueItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: issueItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "外发料件明细不存在");
  if (existing.inventoryMovementId) {
    const unsafeFields = ["materialId", "issueQuantity", "unit", "stockLocation"];
    if (unsafeFields.some((field) => body[field] !== undefined)) {
      return fail(res, 409, "ISSUE_ITEM_HAS_MOVEMENT", "外发料件明细已生成库存流水，只能修改备注");
    }
    const item = await prisma.outsourcingIssueItem.update({
      where: { id: itemId },
      data: { remark: body.remark !== undefined ? optionalString(body, "remark") : existing.remark },
      include: issueItemInclude(),
    });
    return ok(res, serializeIssueItem(item), "外发料件明细备注已更新");
  }
  assertOrderCanAcceptIssueItem(existing.outsourcingOrder);
  const data = buildIssueItemData(body, false);
  if (data.materialId) await ensureMaterialExists(data.materialId);

  const item = await prisma.outsourcingIssueItem.update({
    where: { id: itemId },
    data,
    include: issueItemInclude(),
  });
  ok(res, serializeIssueItem(item), "外发料件明细已更新");
}

async function deleteIssueItem(req, res, itemId) {
  await requireLogin(req);
  const existing = await prisma.outsourcingIssueItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: issueItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "外发料件明细不存在");
  if (existing.inventoryMovementId) {
    return fail(res, 409, "ISSUE_ITEM_HAS_MOVEMENT", "外发料件明细已生成库存流水，不能删除");
  }
  const item = await prisma.outsourcingIssueItem.update({
    where: { id: itemId },
    data: { deletedAt: new Date() },
    include: issueItemInclude(),
  });
  ok(res, serializeIssueItem(item), "外发料件明细已停用");
}

async function listReturnItems(req, res, orderId) {
  await requireLogin(req);
  const order = await prisma.outsourcingOrder.findFirst({ where: { id: orderId, deletedAt: null } });
  if (!order) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  const items = await prisma.outsourcingReturnItem.findMany({
    where: { outsourcingOrderId: orderId, deletedAt: null },
    include: returnItemInclude(),
    orderBy: { createdAt: "asc" },
  });
  ok(res, items.map(serializeReturnItem));
}

async function createReturnItem(req, res, orderId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const order = await prisma.outsourcingOrder.findFirst({ where: { id: orderId, deletedAt: null } });
  if (!order) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  assertOrderCanAcceptReturnItem(order);
  const data = buildReturnItemData(body);
  await ensureProductItemExists(data.productItemId);

  const item = await prisma.outsourcingReturnItem.create({
    data: { outsourcingOrderId: orderId, ...data },
    include: returnItemInclude(),
  });
  ok(res, serializeReturnItem(item), "返还物料明细已创建");
}

async function updateReturnItem(req, res, itemId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const existing = await prisma.outsourcingReturnItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: returnItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "返还物料明细不存在");
  if (existing.inventoryMovementId) {
    const unsafeFields = ["productItemId", "returnQuantity", "unit", "returnDate", "inboundLocation"];
    if (unsafeFields.some((field) => body[field] !== undefined)) {
      return fail(res, 409, "RETURN_ITEM_HAS_MOVEMENT", "返还物料明细已生成库存流水，不能修改物料、数量或入库信息");
    }
    const data = {};
    if (body.confirmedLossQuantity !== undefined) {
      data.confirmedLossQuantity = parseNonNegativeNumber(body.confirmedLossQuantity, "已确认损耗数量", true);
    }
    if (body.pendingDifferenceQuantity !== undefined) {
      data.pendingDifferenceQuantity = parseNonNegativeNumber(body.pendingDifferenceQuantity, "待核对差异数量", true);
    }
    if (body.remark !== undefined) data.remark = optionalString(body, "remark");
    const item = await prisma.outsourcingReturnItem.update({
      where: { id: itemId },
      data,
      include: returnItemInclude(),
    });
    return ok(res, serializeReturnItem(item), "返还物料明细已更新");
  }
  assertOrderCanAcceptReturnItem(existing.outsourcingOrder);
  const data = buildReturnItemData(body, false);
  if (data.productItemId) await ensureProductItemExists(data.productItemId);

  const item = await prisma.outsourcingReturnItem.update({
    where: { id: itemId },
    data,
    include: returnItemInclude(),
  });
  ok(res, serializeReturnItem(item), "返还物料明细已更新");
}

async function deleteReturnItem(req, res, itemId) {
  await requireLogin(req);
  const existing = await prisma.outsourcingReturnItem.findFirst({
    where: { id: itemId, deletedAt: null },
    include: returnItemInclude(),
  });
  if (!existing) return fail(res, 404, "NOT_FOUND", "返还物料明细不存在");
  if (existing.inventoryMovementId) {
    return fail(res, 409, "RETURN_ITEM_HAS_MOVEMENT", "返还物料明细已生成库存流水，不能删除");
  }
  const item = await prisma.outsourcingReturnItem.update({
    where: { id: itemId },
    data: { deletedAt: new Date() },
    include: returnItemInclude(),
  });
  ok(res, serializeReturnItem(item), "返还物料明细已停用");
}

async function confirmIssue(req, res, orderId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.outsourcing.confirmIssue");
  const body = await readJson(req);
  const confirmedById = getRequiredAliasId(body, "confirmedById", "confirmedBy") || user.id;
  await ensureUserExists(confirmedById, "确认人");

  let result;
  try {
    result = await prisma.$transaction((tx) =>
      confirmOutsourcingIssueWithInventory({
        db: tx,
        outsourcingOrderId: orderId,
        body: { ...body, confirmedById },
        currentUserId: user.id,
      }),
    );
  } catch (error) {
    const target = Array.isArray(error?.meta?.target) ? error.meta.target : [];
    if (error?.code === "P2002" && (!target.length || target.includes("movementNo"))) {
      businessError("库存流水编号重复，请稍后重试或联系管理员检查编号生成规则。", 409, "INVENTORY_MOVEMENT_NO_DUPLICATED");
    }
    throw error;
  }

  await safeRecordBusinessLog({
    req,
    user,
    module: "outsourcing",
    businessEventType: "库存动作",
    actionCode: "action.outsourcing.confirmIssue",
    actionName: "确认外发出库并生成库存流水",
    targetType: "outsourcingOrder",
    targetId: result.outsourcingOrder.id,
    targetCode: result.outsourcingOrder.outsourcingNo,
    result: "成功",
    afterSnapshot: {
      outsourcingOrder: serializeOutsourcingOrder(result.outsourcingOrder, true),
      generatedMovements: result.generatedMovements.map(serializeInventoryMovement),
    },
  });
  ok(res, {
    outsourcingOrder: serializeOutsourcingOrder(result.outsourcingOrder, true),
    generatedMovements: result.generatedMovements.map(serializeInventoryMovement),
  }, result.generatedMovements.length ? "外发出库已确认" : "已确认外发出库，无需重复生成");
}

async function registerReturn(req, res, orderId, readJson) {
  await requireLogin(req);
  const body = await readJson(req);
  const order = await findOutsourcingOrder(orderId);
  if (!order) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  assertOrderCanAcceptReturnItem(order);
  const returnItems = Array.isArray(body.returnItems) ? body.returnItems : [];
  if (!returnItems.length) return fail(res, 400, "VALIDATION_ERROR", "请提供返还明细");

  await prisma.$transaction(async (tx) => {
    for (const rawItem of returnItems) {
      if (rawItem.id) {
        const existing = await tx.outsourcingReturnItem.findFirst({
          where: { id: rawItem.id, outsourcingOrderId: order.id, deletedAt: null },
        });
        if (!existing) businessError("返还明细不存在或不属于当前外发单", 404, "RETURN_ITEM_NOT_FOUND");
        if (existing.inventoryMovementId) {
          const nextProductItemId = rawItem.productItemId !== undefined ? String(rawItem.productItemId || "").trim() : existing.productItemId;
          const nextReturnQuantity =
            rawItem.returnQuantity !== undefined
              ? parseNonNegativeNumber(rawItem.returnQuantity, "返还数量", true)
              : decimalToNumber(existing.returnQuantity);
          if (nextProductItemId !== existing.productItemId || nextReturnQuantity !== decimalToNumber(existing.returnQuantity)) {
            businessError("返还明细已生成库存流水，不能修改返还物料或返还数量", 409, "RETURN_ITEM_HAS_MOVEMENT");
          }
        }
        const data = buildReturnItemData(rawItem, false);
        if (data.productItemId) await ensureProductItemExists(data.productItemId);
        await tx.outsourcingReturnItem.update({ where: { id: existing.id }, data });
      } else {
        const data = buildReturnItemData(rawItem);
        await ensureProductItemExists(data.productItemId);
        await tx.outsourcingReturnItem.create({ data: { outsourcingOrderId: order.id, ...data } });
      }
    }

    if (!RETURN_FINAL_STATUSES.includes(order.status)) {
      const hasReturnQuantity = returnItems.some((item) => Number(item.returnQuantity || 0) > 0);
      if (hasReturnQuantity) {
        await tx.outsourcingOrder.update({ where: { id: order.id }, data: { status: "部分返还" } });
      }
    }
  });

  const updatedOrder = await findOutsourcingOrder(order.id);
  ok(res, serializeOutsourcingOrder(updatedOrder, true), "返还明细已登记");
}

function parseReturnItemIds(body) {
  if (body.returnItemIds === undefined || body.returnItemIds === null) return null;
  if (!Array.isArray(body.returnItemIds)) businessError("returnItemIds 必须是数组");
  return body.returnItemIds.map((id) => String(id || "").trim()).filter(Boolean);
}

async function confirmReturn(req, res, orderId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.outsourcing.confirmReturn");
  const body = await readJson(req);
  const targetIds = parseReturnItemIds(body);
  const confirmedById = getRequiredAliasId(body, "confirmedById", "confirmedBy") || user.id;
  await ensureUserExists(confirmedById, "确认人");

  let result;
  try {
    result = await prisma.$transaction((tx) =>
      confirmOutsourcingReturnWithInventory({
        db: tx,
        outsourcingOrderId: orderId,
        body: { ...body, confirmedById },
        currentUserId: user.id,
        targetReturnItemIds: targetIds,
      }),
    );
  } catch (error) {
    const target = Array.isArray(error?.meta?.target) ? error.meta.target : [];
    if (error?.code === "P2002" && (!target.length || target.includes("movementNo"))) {
      businessError("库存流水编号重复，请稍后重试或联系管理员检查编号生成规则。", 409, "INVENTORY_MOVEMENT_NO_DUPLICATED");
    }
    throw error;
  }

  await safeRecordBusinessLog({
    req,
    user,
    module: "outsourcing",
    businessEventType: "库存动作",
    actionCode: "action.outsourcing.confirmReturn",
    actionName: "确认返还入库并生成库存流水",
    targetType: "outsourcingOrder",
    targetId: result.outsourcingOrder.id,
    targetCode: result.outsourcingOrder.outsourcingNo,
    result: "成功",
    afterSnapshot: {
      outsourcingOrder: serializeOutsourcingOrder(result.outsourcingOrder, true),
      generatedMovements: result.generatedMovements.map(serializeInventoryMovement),
    },
  });
  ok(res, {
    outsourcingOrder: serializeOutsourcingOrder(result.outsourcingOrder, true),
    generatedMovements: result.generatedMovements.map(serializeInventoryMovement),
  }, result.generatedMovements.length ? "返还入库已确认" : "已确认返还入库，无需重复生成");
}

async function confirmLoss(req, res, orderId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.outsourcing.confirmLoss");
  const body = await readJson(req);
  const order = await findOutsourcingOrder(orderId);
  if (!order) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  const lossReason = requiredString(body, "lossReason", "损耗或差异原因");
  const processConfirmStatus = optionalString(body, "processConfirmStatus");
  const customsConfirmStatus = optionalString(body, "customsConfirmStatus");
  const processConfirmedById = getOptionalAliasId(body, "processConfirmedById", "processConfirmedBy");
  const customsConfirmedById = getOptionalAliasId(body, "customsConfirmedById", "customsConfirmedBy");
  await ensureUserExists(processConfirmedById, "工艺确认人");
  await ensureUserExists(customsConfirmedById, "关务确认人");

  await prisma.$transaction(async (tx) => {
    const adjustments = Array.isArray(body.returnItemAdjustments) ? body.returnItemAdjustments : [];
    for (const adjustment of adjustments) {
      const returnItemId = requiredString(adjustment, "returnItemId", "返还明细");
      const existing = await tx.outsourcingReturnItem.findFirst({
        where: { id: returnItemId, outsourcingOrderId: order.id, deletedAt: null },
      });
      if (!existing) businessError("返还明细不存在或不属于当前外发单", 404, "RETURN_ITEM_NOT_FOUND");
      const data = {};
      if (adjustment.confirmedLossQuantity !== undefined) {
        data.confirmedLossQuantity = parseNonNegativeNumber(adjustment.confirmedLossQuantity, "已确认损耗数量", true);
      }
      if (adjustment.pendingDifferenceQuantity !== undefined) {
        data.pendingDifferenceQuantity = parseNonNegativeNumber(adjustment.pendingDifferenceQuantity, "待核对差异数量", true);
      }
      if (adjustment.remark !== undefined) data.remark = optionalString(adjustment, "remark");
      await tx.outsourcingReturnItem.update({ where: { id: existing.id }, data });
    }

    const data = { lossReason };
    if (processConfirmStatus) data.processConfirmStatus = processConfirmStatus;
    if (customsConfirmStatus) data.customsConfirmStatus = customsConfirmStatus;
    if (processConfirmedById !== undefined) data.processConfirmedById = processConfirmedById;
    if (customsConfirmedById !== undefined) data.customsConfirmedById = customsConfirmedById;
    if (processConfirmStatus === "已确认") data.processConfirmedAt = optionalDate(body, "processConfirmedAt", "工艺确认时间") || new Date();
    if (customsConfirmStatus === "已确认") data.customsConfirmedAt = optionalDate(body, "customsConfirmedAt", "关务确认时间") || new Date();
    if (body.remark !== undefined) data.remark = optionalString(body, "remark");
    await tx.outsourcingOrder.update({ where: { id: order.id }, data });
  });

  const updatedOrder = await findOutsourcingOrder(order.id);
  await safeRecordBusinessLog({
    req,
    user,
    module: "outsourcing",
    businessEventType: "状态确认",
    actionCode: "action.outsourcing.confirmLoss",
    actionName: "确认外发损耗 / 差异",
    targetType: "outsourcingOrder",
    targetId: updatedOrder.id,
    targetCode: updatedOrder.outsourcingNo,
    result: "成功",
    afterSnapshot: serializeOutsourcingOrder(updatedOrder, true),
  });
  ok(res, serializeOutsourcingOrder(updatedOrder, true), "损耗和差异已确认");
}

async function abnormalClose(req, res, orderId, readJson) {
  const user = await requireLogin(req);
  await requirePermission(user, "action.outsourcing.abnormalClose");
  const body = await readJson(req);
  const order = await findOutsourcingOrder(orderId);
  if (!order) return fail(res, 404, "NOT_FOUND", "外发加工单不存在");
  const reason = requiredString(body, "reason", "异常关闭原因");
  const closedById = getOptionalAliasId(body, "closedById", "closedBy") || user.id;
  const closedBy = await ensureUserExists(closedById, "异常关闭人");
  const remark = optionalString(body, "remark") || order.remark || "";
  const closeRemark = `异常关闭人：${closedBy.name}。${remark}`.trim();

  const updated = await prisma.outsourcingOrder.update({
    where: { id: order.id },
    data: {
      status: "异常关闭",
      lossReason: reason,
      remark: closeRemark,
    },
    include: outsourcingOrderInclude(),
  });
  await safeRecordBusinessLog({
    req,
    user,
    module: "outsourcing",
    businessEventType: "危险动作",
    actionCode: "action.outsourcing.abnormalClose",
    actionName: "外发异常关闭",
    targetType: "outsourcingOrder",
    targetId: updated.id,
    targetCode: updated.outsourcingNo,
    result: "成功",
    afterSnapshot: serializeOutsourcingOrder(updated, true),
  });
  ok(res, serializeOutsourcingOrder(updated, true), "外发加工单已异常关闭");
}

async function handleP1OutsourcingApi(req, res, path, url, readJson, apiPrefix) {
  const base = `${apiPrefix}/p1/outsourcing-orders`;
  const issueItemBase = `${apiPrefix}/p1/outsourcing-issue-items`;
  const returnItemBase = `${apiPrefix}/p1/outsourcing-return-items`;

  if (path === base) {
    if (req.method === "GET") return listOutsourcingOrders(req, res, url);
    if (req.method === "POST") return createOutsourcingOrder(req, res, readJson);
  }

  const planMatch = path.match(new RegExp(`^${base}/([^/]+)/return-plans(?:/([^/]+))?$`));
  if (planMatch && (planMatch[2] ? ["PATCH", "DELETE"].includes(req.method) : req.method === "POST")) {
    return maintainReturnPlan(req, res, planMatch[1], planMatch[2], readJson);
  }

  const issueItemsMatch = path.match(new RegExp(`^${base}/([^/]+)/issue-items$`));
  if (issueItemsMatch) {
    if (req.method === "GET") return listIssueItems(req, res, issueItemsMatch[1]);
    if (req.method === "POST") return createIssueItem(req, res, issueItemsMatch[1], readJson);
  }

  const returnItemsMatch = path.match(new RegExp(`^${base}/([^/]+)/return-items$`));
  if (returnItemsMatch) {
    if (req.method === "GET") return listReturnItems(req, res, returnItemsMatch[1]);
    if (req.method === "POST") return createReturnItem(req, res, returnItemsMatch[1], readJson);
  }

  for (const [action, handler] of [
    ["confirm-issue", confirmIssue],
    ["register-return", registerReturn],
    ["confirm-return", confirmReturn],
    ["confirm-loss", confirmLoss],
    ["abnormal-close", abnormalClose],
  ]) {
    const match = path.match(new RegExp(`^${base}/([^/]+)/${action}$`));
    if (match && req.method === "POST") return handler(req, res, match[1], readJson);
  }

  const issueItemMatch = path.match(new RegExp(`^${issueItemBase}/([^/]+)$`));
  if (issueItemMatch) {
    if (req.method === "PATCH") return updateIssueItem(req, res, issueItemMatch[1], readJson);
    if (req.method === "DELETE") return deleteIssueItem(req, res, issueItemMatch[1]);
  }

  const returnItemMatch = path.match(new RegExp(`^${returnItemBase}/([^/]+)$`));
  if (returnItemMatch) {
    if (req.method === "PATCH") return updateReturnItem(req, res, returnItemMatch[1], readJson);
    if (req.method === "DELETE") return deleteReturnItem(req, res, returnItemMatch[1]);
  }

  const orderMatch = path.match(new RegExp(`^${base}/([^/]+)$`));
  if (orderMatch) {
    if (req.method === "GET") return getOutsourcingOrder(req, res, orderMatch[1]);
    if (req.method === "PATCH") return updateOutsourcingOrder(req, res, orderMatch[1], readJson);
    if (req.method === "DELETE") return deleteOutsourcingOrder(req, res, orderMatch[1]);
  }

  return false;
}

module.exports = {
  buildOutsourcingMovementNo,
  calculateOutsourcingSummary,
  getPendingReturnQuantity,
  handleP1OutsourcingApi,
};
