import assert from "node:assert/strict";
import { test } from "node:test";

import { confirmOutsourcingReturnWithInventory } from "./p1-outsourcing-return-service.js";

function createReturnItem(overrides = {}) {
  return {
    id: overrides.id || "return-1",
    outsourcingOrderId: "order-1",
    productItemId: overrides.productItemId || "product-1",
    returnQuantity: overrides.returnQuantity ?? 100,
    confirmedLossQuantity: overrides.confirmedLossQuantity ?? 0,
    pendingDifferenceQuantity: overrides.pendingDifferenceQuantity ?? 0,
    unit: overrides.unit || "千克",
    returnDate: overrides.returnDate ?? null,
    inboundLocation: overrides.inboundLocation ?? null,
    inventoryMovementId: overrides.inventoryMovementId || null,
    inventoryMovement: overrides.inventoryMovement || null,
    deletedAt: null,
    ...overrides,
  };
}

function createOrder(overrides = {}) {
  return {
    id: "order-1",
    outsourcingNo: "OUT-202606-RETURN",
    manualId: "manual-1",
    status: "已外发",
    remark: "原备注",
    deletedAt: null,
    issueItems: [],
    returnItems: [
      createReturnItem({ id: "return-1", returnQuantity: 1200 }),
      createReturnItem({ id: "return-2", returnQuantity: 300 }),
    ],
    ...overrides,
  };
}

function createMockDb(order) {
  const state = {
    order,
    movements: [],
    returnUpdates: [],
    orderUpdates: [],
  };

  const db = {
    state,
    outsourcingOrder: {
      async findFirst() {
        return state.order;
      },
      async update({ data }) {
        Object.assign(state.order, data);
        state.orderUpdates.push(data);
        return state.order;
      },
    },
    outsourcingReturnItem: {
      async update({ where, data }) {
        const item = state.order.returnItems.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing return item ${where.id}`);
        Object.assign(item, data);
        item.inventoryMovement =
          state.movements.find((movement) => movement.id === data.inventoryMovementId) || item.inventoryMovement;
        state.returnUpdates.push({ where, data });
        return item;
      },
    },
    inventoryMovement: {
      async create({ data }) {
        const movement = {
          id: `movement-${state.movements.length + 1}`,
          ...data,
        };
        state.movements.push(movement);
        return movement;
      },
    },
  };

  return db;
}

test("confirmOutsourcingReturnWithInventory confirms multiple return items in one transaction client", async () => {
  const order = createOrder();
  const db = createMockDb(order);
  let recalculateArgs = null;

  const result = await confirmOutsourcingReturnWithInventory({
    db,
    outsourcingOrderId: order.id,
    body: {
      inboundLocation: "返还仓 A 区",
      returnDate: "2026-06-22",
      confirmedById: "user-1",
      remark: "返还入库确认",
    },
    currentUserId: "current-user",
    recalculateManualBalancesFn: async (manualId, tx) => {
      recalculateArgs = { manualId, tx };
      return { recalculated: true };
    },
  });

  assert.equal(result.generatedMovements.length, 2);
  assert.deepEqual(
    result.generatedMovements.map((movement) => movement.movementNo),
    [
      "MOV-RETURN-OUT-202606-RETURN-return-1",
      "MOV-RETURN-OUT-202606-RETURN-return-2",
    ],
  );
  assert.deepEqual(
    result.generatedMovements.map((movement) => movement.quantity),
    [1200, 300],
  );
  assert.equal(result.outsourcingOrder.status, "已返还");
  assert.equal(db.state.returnUpdates.length, 2);
  assert.ok(db.state.returnUpdates.every((update) => update.data.inboundLocation === "返还仓 A 区"));
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
  assert.deepEqual(result.balanceRecalculation, { recalculated: true });
});

test("confirmOutsourcingReturnWithInventory only confirms targeted return items", async () => {
  const order = createOrder();
  const db = createMockDb(order);

  const result = await confirmOutsourcingReturnWithInventory({
    db,
    outsourcingOrderId: order.id,
    body: { inboundLocation: "返还仓 A 区" },
    currentUserId: "current-user",
    targetReturnItemIds: ["return-2"],
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.generatedMovements.length, 1);
  assert.equal(result.generatedMovements[0].movementNo, "MOV-RETURN-OUT-202606-RETURN-return-2");
  assert.equal(order.returnItems.find((item) => item.id === "return-1").inventoryMovementId, null);
  assert.equal(order.returnItems.find((item) => item.id === "return-2").inventoryMovementId, "movement-1");
  assert.equal(result.outsourcingOrder.status, "部分返还");
});

test("confirmOutsourcingReturnWithInventory does not duplicate movements for confirmed return items", async () => {
  const order = createOrder({
    returnItems: [
      createReturnItem({ id: "return-1", inventoryMovementId: "movement-1" }),
      createReturnItem({ id: "return-2", inventoryMovementId: "movement-2" }),
    ],
  });
  const db = createMockDb(order);
  let recalculateCalled = false;

  const result = await confirmOutsourcingReturnWithInventory({
    db,
    outsourcingOrderId: order.id,
    body: { inboundLocation: "返还仓 A 区" },
    currentUserId: "current-user",
    recalculateManualBalancesFn: async () => {
      recalculateCalled = true;
    },
  });

  assert.deepEqual(result.generatedMovements, []);
  assert.equal(db.state.movements.length, 0);
  assert.equal(recalculateCalled, false);
});

test("confirmOutsourcingReturnWithInventory keeps order partially returned when differences remain", async () => {
  const order = createOrder({
    returnItems: [
      createReturnItem({ id: "return-1", returnQuantity: 1200, pendingDifferenceQuantity: 20 }),
    ],
  });
  const db = createMockDb(order);

  const result = await confirmOutsourcingReturnWithInventory({
    db,
    outsourcingOrderId: order.id,
    body: { inboundLocation: "返还仓 A 区" },
    currentUserId: "current-user",
    recalculateManualBalancesFn: async () => ({ recalculated: true }),
  });

  assert.equal(result.generatedMovements.length, 1);
  assert.equal(result.outsourcingOrder.status, "部分返还");
});

test("confirmOutsourcingReturnWithInventory returns friendly validation errors", async () => {
  await assert.rejects(
    () =>
      confirmOutsourcingReturnWithInventory({
        db: createMockDb(null),
        outsourcingOrderId: "missing",
        body: {},
        currentUserId: "current-user",
      }),
    /外发加工单不存在/,
  );

  await assert.rejects(
    () =>
      confirmOutsourcingReturnWithInventory({
        db: createMockDb(createOrder({ status: "作废" })),
        outsourcingOrderId: "order-1",
        body: {},
        currentUserId: "current-user",
      }),
    /外发单已异常关闭或作废/,
  );

  await assert.rejects(
    () =>
      confirmOutsourcingReturnWithInventory({
        db: createMockDb(createOrder({ returnItems: [] })),
        outsourcingOrderId: "order-1",
        body: {},
        currentUserId: "current-user",
      }),
    /没有可确认返还入库的明细/,
  );

  await assert.rejects(
    () =>
      confirmOutsourcingReturnWithInventory({
        db: createMockDb(createOrder({ returnItems: [createReturnItem({ returnQuantity: 0 })] })),
        outsourcingOrderId: "order-1",
        body: { inboundLocation: "返还仓 A 区" },
        currentUserId: "current-user",
      }),
    /没有可确认返还入库的明细/,
  );

  await assert.rejects(
    () =>
      confirmOutsourcingReturnWithInventory({
        db: createMockDb(createOrder({ returnItems: [createReturnItem({ inboundLocation: null })] })),
        outsourcingOrderId: "order-1",
        body: {},
        currentUserId: "current-user",
      }),
    /确认返还入库前，请填写每条返还明细的入库地点或在请求中提供入库地点/,
  );
});

test("confirmOutsourcingReturnWithInventory propagates manual balance recalculation failure", async () => {
  const db = createMockDb(createOrder());

  await assert.rejects(
    () =>
      confirmOutsourcingReturnWithInventory({
        db,
        outsourcingOrderId: "order-1",
        body: { inboundLocation: "返还仓 A 区" },
        currentUserId: "current-user",
        recalculateManualBalancesFn: async () => {
          throw new Error("手册余额重算失败");
        },
      }),
    /手册余额重算失败/,
  );
});
