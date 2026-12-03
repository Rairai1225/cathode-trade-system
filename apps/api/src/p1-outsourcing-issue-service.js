const { closedStatuses, returnPlanInclude, returnReversals } = require("./outsourcing-return-plans");
const {
  decimalToNumber,
  buildWarehouseLocationData,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  recalculateManualBalances,
} = require("./p1-quantity-utils");

const SOURCE_MODULE = "outsourcing_orders";


function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function buildOutsourcingMovementNo(kind, outsourcingNo, itemId) {
  const prefix = kind === "return" ? "MOV-RETURN" : "MOV-ISSUE";
  return `${prefix}-${outsourcingNo}-${String(itemId)}`;
}

function outsourcingOrderForIssueInclude() {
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
        inventoryMovement: {
          include: inventoryMovementInclude(),
        },
      },
      orderBy: { createdAt: "asc" },
    },
    returnItems: {
      where: { deletedAt: null },
      include: {
        productItem: true,
        inventoryMovement: {
          include: {...inventoryMovementInclude(), ...returnReversals},
        },
      },
      orderBy: { createdAt: "asc" },
    },
  };
}

async function findOutsourcingOrderForIssue(db, outsourcingOrderId) {
  return db.outsourcingOrder.findFirst({
    where: { id: outsourcingOrderId, deletedAt: null },
    include: outsourcingOrderForIssueInclude(),
  });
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

function assertOrderCanConfirmIssue(order) {
  if (closedStatuses.has(order.status)) {
    businessError("外发单已异常关闭或作废，不能继续确认库存动作", 409, "ORDER_CLOSED");
  }
}

function getIssueItemsToConfirm(order, targetIssueItemIds) {
  const targetSet = Array.isArray(targetIssueItemIds) && targetIssueItemIds.length
    ? new Set(targetIssueItemIds.map(String))
    : null;

  return (order.issueItems || []).filter((item) => {
    if (item.inventoryMovementId) return false;
    if (!targetSet) return true;
    return targetSet.has(String(item.id));
  });
}

function validateIssueItemForConfirmation(item, fallbackStockLocation) {
  if (decimalToNumber(item.issueQuantity) <= 0) {
    businessError("外发料件明细数量必须大于 0");
  }
  const stockLocation = item.stockLocation || fallbackStockLocation;
  if (!stockLocation) {
    businessError("确认外发出库前，请填写每条明细的外发前库存地点或在请求中提供库存地点");
  }
  return stockLocation;
}

async function confirmOutsourcingIssueWithInventory({
  db,
  outsourcingOrderId,
  body = {},
  currentUserId,
  targetIssueItemIds,
  recalculateManualBalancesFn = recalculateManualBalances,
}) {
  const order = await findOutsourcingOrderForIssue(db, outsourcingOrderId);
  if (!order) businessError("外发加工单不存在", 404, "NOT_FOUND");
  assertOrderCanConfirmIssue(order);
  if (!order.issueItems.length) businessError("请先维护外发料件明细", 400, "NO_ISSUE_ITEMS");

  const issueDate = optionalDate(body, "issueDate", "外发日期") || order.issueDate || new Date();
  const fallbackStockLocation = optionalString(body, "stockLocation");
  const warehouseLocationData = await buildWarehouseLocationData(body, db);
  const confirmedById = getRequiredAliasId(body, "confirmedById", "confirmedBy") || currentUserId;
  const itemsToConfirm = getIssueItemsToConfirm(order, targetIssueItemIds);

  if (!itemsToConfirm.length) {
    return {
      outsourcingOrder: order,
      generatedMovements: [],
      balanceRecalculation: null,
    };
  }

  const itemStockLocations = new Map();
  for (const item of itemsToConfirm) {
    itemStockLocations.set(item.id, validateIssueItemForConfirmation(item, fallbackStockLocation));
  }

  const generatedMovements = [];
  for (const item of itemsToConfirm) {
    const stockLocation = itemStockLocations.get(item.id);
    const movement = await db.inventoryMovement.create({
      data: {
        movementNo: buildOutsourcingMovementNo("issue", order.outsourcingNo, item.id),
        manualId: order.manualId,
        itemKind: "material",
        materialId: item.materialId,
        productItemId: null,
        movementType: "外发出库",
        direction: "减少",
        quantity: item.issueQuantity,
        unit: item.unit,
        stockLocation,
        ...warehouseLocationData,
        sourceModule: SOURCE_MODULE,
        sourceId: order.id,
        sourceNo: order.outsourcingNo,
        movementAt: issueDate,
        confirmedById,
        confirmedAt: new Date(),
        affectsManualBalance: true,
        status: "已确认",
        remark: optionalString(body, "remark") || "外发加工确认出库生成。",
      },
      include: inventoryMovementInclude(),
    });
    await db.outsourcingIssueItem.update({
      where: { id: item.id },
      data: { inventoryMovementId: movement.id, stockLocation },
    });
    generatedMovements.push(movement);
  }

  await db.outsourcingOrder.update({
    where: { id: order.id },
    data: {
      issueDate,
      status: "已外发",
      remark: body.remark !== undefined ? optionalString(body, "remark") : order.remark,
    },
    include: outsourcingOrderForIssueInclude(),
  });

  const balanceRecalculation = await recalculateManualBalancesFn(order.manualId, db);
  const updatedOrder = await findOutsourcingOrderForIssue(db, order.id);

  return {
    outsourcingOrder: updatedOrder || order,
    generatedMovements,
    balanceRecalculation,
  };
}

module.exports = {
  buildOutsourcingMovementNo,
  confirmOutsourcingIssueWithInventory,
  findOutsourcingOrderForIssue,
  outsourcingOrderForIssueInclude,
};
