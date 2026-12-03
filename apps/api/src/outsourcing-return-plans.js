const { Prisma } = require("@prisma/client");
const { balanceAmount } = require("./p1-quantity-utils");

const returnPlanInclude = {
  include: { productItem: { select: { id: true, code: true, name: true } } },
  orderBy: { createdAt: "asc" },
};
// The original stock row stays confirmed after an official full or partial reversal.
const returnReversals = {
  originalReversalRecords: {
    select: { status: true, result: true, reversalInventoryMovementId: true },
  },
};
const closedStatuses = new Set(["异常关闭", "作废", "已取消", "取消"]);

function reconciliation(order, now = new Date()) {
  const plans = order.returnPlans || [];
  const due = order.expectedReturnDate && new Date(order.expectedReturnDate);
  const isDue = Boolean(
    due &&
    Number.isFinite(due.getTime()) &&
    due.toISOString().slice(0, 10) <= now.toISOString().slice(0, 10),
  );
  if (order.deletedAt || closedStatuses.has(order.status))
    return { status: "closed", isDue, rows: [], issues: [] };
  if (!plans.length)
    return {
      status: "missing_plan",
      isDue,
      rows: [],
      issues: ["缺少约定应返品及数量，请核对委外约定。"],
    };

  const issues = new Set();
  const byProduct = new Map(
    plans.map((plan) => [
      plan.productItemId,
      { plan, total: new Prisma.Decimal(0), count: 0, needsReview: false },
    ]),
  );
  const seen = new Set();
  let unknownProduct = false;
  for (const item of order.returnItems || []) {
    if (item.deletedAt || !item.inventoryMovementId) continue;
    const movement = item.inventoryMovement;
    if (
      movement &&
      (movement.deletedAt ||
        ["作废", "取消", "已取消"].includes(movement.status))
    )
      continue;
    const group = byProduct.get(item.productItemId);
    if (!group) {
      unknownProduct = true;
      issues.add("存在应返计划之外的实返品，请核对品项归属。");
      continue;
    }
    if (
      !movement ||
      movement.id !== item.inventoryMovementId ||
      seen.has(movement.id) ||
      movement.status !== "已确认" ||
      movement.sourceId !== order.id ||
      movement.manualId !== order.manualId ||
      movement.sourceModule !== "outsourcing_orders" ||
      movement.productItemId !== item.productItemId ||
      movement.movementType !== "外发返还入库" ||
      movement.direction !== "增加" ||
      movement.itemKind !== "product_item" ||
      movement.materialId ||
      !movement.affectsManualBalance
    ) {
      group.needsReview = true;
      issues.add("返还入库流水的确认状态、来源或品项待核。");
      continue;
    }
    seen.add(movement.id);
    if (
      movement.originalReversalRecords?.some(
        (record) =>
          record.reversalInventoryMovementId ||
          record.status === "已确认" ||
          record.result === "confirmed",
      )
    ) {
      group.needsReview = true;
      issues.add(
        `${movement.movementNo || movement.id} 有库存冲正，原返还量及净额需核对。`,
      );
      continue;
    }
    try {
      const actual = balanceAmount(
        movement.quantity,
        movement.unit,
        group.plan.unit,
        "返还入库流水",
      );
      const registered = balanceAmount(
        item.returnQuantity,
        item.unit,
        group.plan.unit,
        "返还明细",
      );
      if (!actual.gt(0) || !actual.eq(registered)) {
        group.needsReview = true;
        issues.add("返还明细和对应入库流水数量不一致。");
        continue;
      }
      group.total = group.total.plus(actual);
      group.count++;
      if (
        !balanceAmount(
          item.pendingDifferenceQuantity,
          item.unit,
          item.unit,
          "待核差异",
        ).eq(0)
      ) {
        group.needsReview = true;
        issues.add("返还明细仍有待核差异。");
      }
    } catch (error) {
      if (error.code !== "BALANCE_RECONCILIATION_REQUIRED") throw error;
      group.needsReview = true;
      issues.add(error.message);
    }
  }
  const rows = [...byProduct.values()].map(
    ({ plan, total, count, needsReview }) => {
      let expected = null;
      try {
        expected = balanceAmount(
          plan.expectedQuantity,
          plan.unit,
          plan.unit,
          "约定应返数量",
        );
        if (!expected.gt(0)) {
          needsReview = true;
          issues.add("约定应返数量必须大于零。");
        }
      } catch (error) {
        if (error.code !== "BALANCE_RECONCILIATION_REQUIRED") throw error;
        issues.add(error.message);
        needsReview = true;
      }
      const row = {
        id: plan.id,
        productItemId: plan.productItemId,
        productItem: plan.productItem,
        expectedQuantity: expected?.toString() ?? null,
        unit: plan.unit,
        receivedQuantity: needsReview ? null : total.toString(),
        receiptCount: count,
        pendingQuantity: null,
        excessQuantity: null,
        status: "review",
      };
      if (!needsReview && !unknownProduct) {
        row.pendingQuantity = Prisma.Decimal.max(
          expected.minus(total),
          0,
        ).toString();
        row.excessQuantity = Prisma.Decimal.max(
          total.minus(expected),
          0,
        ).toString();
        row.status = total.lt(expected) ? "pending" : "complete";
        if (total.gt(expected)) {
          row.status = "review";
          issues.add("实返超过该品项的应返约定，请核对超收原因。");
        }
      }
      return row;
    },
  );
  const status = issues.size
    ? "review"
    : rows.some((row) => row.status === "pending")
      ? "pending"
      : "complete";
  return { status, isDue, rows, issues: [...issues] };
}
module.exports = {
  reconciliation,
  returnPlanInclude,
  returnReversals,
  closedStatuses,
};
