import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildOutsourcingMovementNo,
  confirmOutsourcingIssueWithInventory,
} from "./p1-outsourcing-issue-service.js";

function createIssueItem(overrides = {}) {
  return {
    id: overrides.id || "issue-1",
    outsourcingOrderId: "order-1",
    materialId: overrides.materialId || "mat-1",
    issueQuantity: overrides.issueQuantity ?? 100,
    unit: overrides.unit || "千克",
    stockLocation: overrides.stockLocation ?? null,
    inventoryMovementId: overrides.inventoryMovementId || null,
    inventoryMovement: overrides.inventoryMovement || null,
    deletedAt: null,
    ...overrides,
  };
}

function createOrder(overrides = {}) {
  return {
    id: "order-1",
    outsourcingNo: "OUT-202606-TEST",
    manualId: "manual-1",
    status: "待外发",
    issueDate: null,
    remark: "原备注",
    deletedAt: null,
    issueItems: [
      createIssueItem({ id: "issue-1", issueQuantity: 2000 }),
      createIssueItem({ id: "issue-2", issueQuantity: 500 }),
    ],
    returnItems: [],
    ...overrides,
  };
}

function createMockDb(order) {
  const state = {
    order,
    movements: [],
    issueUpdates: [],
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
    outsourcingIssueItem: {
      async update({ where, data }) {
        const item = state.order.issueItems.find((candidate) => candidate.id === where.id);
        assert.ok(item, `missing issue item ${where.id}`);
        Object.assign(item, data);
        item.inventoryMovement =
          state.movements.find((movement) => movement.id === data.inventoryMovementId) || item.inventoryMovement;
        state.issueUpdates.push({ where, data });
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

test("buildOutsourcingMovementNo keeps issue item id in movement number", () => {
  assert.equal(buildOutsourcingMovementNo("issue", "OUT-202606-001", "item-a"), "MOV-ISSUE-OUT-202606-001-item-a");
  assert.equal(buildOutsourcingMovementNo("return", "OUT-202606-001", "item-b"), "MOV-RETURN-OUT-202606-001-item-b");
});

test("confirmOutsourcingIssueWithInventory confirms multiple issue items in one transaction client", async () => {
  const order = createOrder();
  const db = createMockDb(order);
  let recalculateArgs = null;

  const result = await confirmOutsourcingIssueWithInventory({
    db,
    outsourcingOrderId: order.id,
    body: {
      stockLocation: "保税仓 A 区",
      issueDate: "2026-06-21",
      confirmedById: "user-1",
      remark: "外发出库确认",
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
      "MOV-ISSUE-OUT-202606-TEST-issue-1",
      "MOV-ISSUE-OUT-202606-TEST-issue-2",
    ],
  );
  assert.deepEqual(
    result.generatedMovements.map((movement) => movement.quantity),
    [2000, 500],
  );
  assert.equal(result.outsourcingOrder.status, "已外发");
  assert.equal(db.state.issueUpdates.length, 2);
  assert.ok(db.state.issueUpdates.every((update) => update.data.stockLocation === "保税仓 A 区"));
  assert.equal(recalculateArgs.manualId, "manual-1");
  assert.equal(recalculateArgs.tx, db);
  assert.deepEqual(result.balanceRecalculation, { recalculated: true });
});

test("confirmOutsourcingIssueWithInventory does not duplicate movements for confirmed issue items", async () => {
  const order = createOrder({
    issueItems: [
      createIssueItem({ id: "issue-1", inventoryMovementId: "movement-1" }),
      createIssueItem({ id: "issue-2", inventoryMovementId: "movement-2" }),
    ],
  });
  const db = createMockDb(order);
  let recalculateCalled = false;

  const result = await confirmOutsourcingIssueWithInventory({
    db,
    outsourcingOrderId: order.id,
    body: { stockLocation: "保税仓 A 区" },
    currentUserId: "current-user",
    recalculateManualBalancesFn: async () => {
      recalculateCalled = true;
    },
  });

  assert.deepEqual(result.generatedMovements, []);
  assert.equal(db.state.movements.length, 0);
  assert.equal(recalculateCalled, false);
});

test("confirmOutsourcingIssueWithInventory returns friendly validation errors", async () => {
  await assert.rejects(
    () =>
      confirmOutsourcingIssueWithInventory({
        db: createMockDb(null),
        outsourcingOrderId: "missing",
        body: {},
        currentUserId: "current-user",
      }),
    /外发加工单不存在/,
  );

  await assert.rejects(
    () =>
      confirmOutsourcingIssueWithInventory({
        db: createMockDb(createOrder({ status: "作废" })),
        outsourcingOrderId: "order-1",
        body: {},
        currentUserId: "current-user",
      }),
    /外发单已异常关闭或作废/,
  );

  await assert.rejects(
    () =>
      confirmOutsourcingIssueWithInventory({
        db: createMockDb(createOrder({ issueItems: [] })),
        outsourcingOrderId: "order-1",
        body: {},
        currentUserId: "current-user",
      }),
    /请先维护外发料件明细/,
  );

  await assert.rejects(
    () =>
      confirmOutsourcingIssueWithInventory({
        db: createMockDb(createOrder({ issueItems: [createIssueItem({ issueQuantity: 0 })] })),
        outsourcingOrderId: "order-1",
        body: { stockLocation: "保税仓 A 区" },
        currentUserId: "current-user",
      }),
    /外发料件明细数量必须大于 0/,
  );

  await assert.rejects(
    () =>
      confirmOutsourcingIssueWithInventory({
        db: createMockDb(createOrder({ issueItems: [createIssueItem({ stockLocation: null })] })),
        outsourcingOrderId: "order-1",
        body: {},
        currentUserId: "current-user",
      }),
    /确认外发出库前，请填写每条明细的外发前库存地点或在请求中提供库存地点/,
  );
});

test("confirmOutsourcingIssueWithInventory propagates manual balance recalculation failure", async () => {
  const db = createMockDb(createOrder());

  await assert.rejects(
    () =>
      confirmOutsourcingIssueWithInventory({
        db,
        outsourcingOrderId: "order-1",
        body: { stockLocation: "保税仓 A 区" },
        currentUserId: "current-user",
        recalculateManualBalancesFn: async () => {
          throw new Error("手册余额重算失败");
        },
      }),
    /手册余额重算失败/,
  );
});
