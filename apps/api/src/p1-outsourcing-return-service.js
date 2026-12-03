const { closedStatuses, returnPlanInclude, reconciliation, returnReversals } = require("./outsourcing-return-plans");
const {
  decimalToNumber,
  buildWarehouseLocationData,
  inventoryMovementInclude,
  optionalDate,
  optionalString,
  recalculateManualBalances,
} = require("./p1-quantity-utils");
const { buildOutsourcingMovementNo } = require("./p1-outsourcing-issue-service");

const SOURCE_MODULE = "outsourcing_orders";


function businessError(message, statusCode = 400, code = "VALIDATION_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}

function outsourcingOrderForReturnInclude() {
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

async function findOutsourcingOrderForReturn(db, outsourcingOrderId) {
  return db.outsourcingOrder.findFirst({
    where: { id: outsourcingOrderId, deletedAt: null },
    include: outsourcingOrderForReturnInclude(),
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

function assertOrderCanConfirmReturn(order) {
  if (closedStatuses.has(order.status)) {
    businessError("外发单已异常关闭或作废，不能继续确认库存动作", 409, "ORDER_CLOSED");
  }
}

function getTargetSet(targetReturnItemIds) {
  if (!Array.isArray(targetReturnItemIds) || !targetReturnItemIds.length) return null;
  return new Set(targetReturnItemIds.map(String));
}

function returnItemMatchesTarget(item, targetSet) {
  return !targetSet || targetSet.has(String(item.id));
}

function getReturnItemsToConfirm(order, targetReturnItemIds) {
  const targetSet = getTargetSet(targetReturnItemIds);
  return (order.returnItems || []).filter((item) => {
    if (item.inventoryMovementId) return false;
    if (!returnItemMatchesTarget(item, targetSet)) return false;
    return decimalToNumber(item.returnQuantity) > 0;
  });
}

function hasAlreadyConfirmedReturnItems(order, targetReturnItemIds) {
  const targetSet = getTargetSet(targetReturnItemIds);
  return (order.returnItems || []).some((item) => {
    if (!returnItemMatchesTarget(item, targetSet)) return false;
    return item.inventoryMovementId && decimalToNumber(item.returnQuantity) > 0;
  });
}

function validateReturnItemForConfirmation(item, fallbackInboundLocation) {
  const inboundLocation = item.inboundLocation || fallbackInboundLocation;
  if (!inboundLocation) {
    businessError("确认返还入库前，请填写每条返还明细的入库地点或在请求中提供入库地点");
  }
  return inboundLocation;
}

function getReturnStatusAfterConfirmation(order) {
  if (order.returnPlans?.length) return reconciliation(order).status === "complete" ? "已返还" : "部分返还";
  const returnItems = order.returnItems || [];
  const returnItemsWithQuantity = returnItems.filter((item) => decimalToNumber(item.returnQuantity) > 0);
  const allReturnMovementsGenerated =
    returnItemsWithQuantity.length > 0 && returnItemsWithQuantity.every((item) => item.inventoryMovementId);
  const hasPendingDifference = returnItems.some((item) => decimalToNumber(item.pendingDifferenceQuantity) > 0);
  return allReturnMovementsGenerated && !hasPendingDifference ? "已返还" : "部分返还";
}

async function confirmOutsourcingReturnWithInventory({
  db,
  outsourcingOrderId,
  body = {},
  currentUserId,
  targetReturnItemIds,
  recalculateManualBalancesFn = recalculateManualBalances,
}) {
  const order = await findOutsourcingOrderForReturn(db, outsourcingOrderId);
  if (!order) businessError("外发加工单不存在", 404, "NOT_FOUND");
  assertOrderCanConfirmReturn(order);

  const fallbackInboundLocation = optionalString(body, "inboundLocation");
  const warehouseLocationData = await buildWarehouseLocationData(body, db);
  const fallbackReturnDate = optionalDate(body, "returnDate", "返还日期");
  const confirmedById = getRequiredAliasId(body, "confirmedById", "confirmedBy") || currentUserId;
  const itemsToConfirm = getReturnItemsToConfirm(order, targetReturnItemIds);

  if (!itemsToConfirm.length) {
    if (hasAlreadyConfirmedReturnItems(order, targetReturnItemIds)) {
      return {
        outsourcingOrder: order,
        generatedMovements: [],
        balanceRecalculation: null,
      };
    }
    businessError("没有可确认返还入库的明细", 400, "NO_RETURN_ITEMS");
  }

  const itemInboundLocations = new Map();
  for (const item of itemsToConfirm) {
    itemInboundLocations.set(item.id, validateReturnItemForConfirmation(item, fallbackInboundLocation));
  }

  const generatedMovements = [];
  for (const item of itemsToConfirm) {
    const inboundLocation = itemInboundLocations.get(item.id);
    const returnDate = fallbackReturnDate || item.returnDate || new Date();
    const movement = await db.inventoryMovement.create({
      data: {
        movementNo: buildOutsourcingMovementNo("return", order.outsourcingNo, item.id),
        manualId: order.manualId,
        itemKind: "product_item",
        materialId: null,
        productItemId: item.productItemId,
        movementType: "外发返还入库",
        direction: "增加",
        quantity: item.returnQuantity,
        unit: item.unit,
        stockLocation: inboundLocation,
        ...warehouseLocationData,
        sourceModule: SOURCE_MODULE,
        sourceId: order.id,
        sourceNo: order.outsourcingNo,
        movementAt: returnDate,
        confirmedById,
        confirmedAt: new Date(),
        affectsManualBalance: true,
        status: "已确认",
        remark: optionalString(body, "remark") || "外发加工返还入库生成。",
      },
      include: inventoryMovementInclude(),
    });
    await db.outsourcingReturnItem.update({
      where: { id: item.id },
      data: { inventoryMovementId: movement.id, inboundLocation, returnDate },
    });
    generatedMovements.push(movement);
  }

  const orderAfterReturnItems = await findOutsourcingOrderForReturn(db, order.id);
  const returnStatus = getReturnStatusAfterConfirmation(orderAfterReturnItems || order);
  await db.outsourcingOrder.update({
    where: { id: order.id },
    data: {
      status: returnStatus,
      remark: body.remark !== undefined ? optionalString(body, "remark") : order.remark,
    },
    include: outsourcingOrderForReturnInclude(),
  });

  const balanceRecalculation = await recalculateManualBalancesFn(order.manualId, db);
  const updatedOrder = await findOutsourcingOrderForReturn(db, order.id);

  return {
    outsourcingOrder: updatedOrder || order,
    generatedMovements,
    balanceRecalculation,
  };
}

module.exports = {
  confirmOutsourcingReturnWithInventory,
  findOutsourcingOrderForReturn,
  getReturnStatusAfterConfirmation,
  outsourcingOrderForReturnInclude,
};
