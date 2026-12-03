import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  buildOutsourcingMovementNo,
  calculateOutsourcingSummary,
  getPendingReturnQuantity,
} = require("./p1-outsourcing-api.js");

test("buildOutsourcingMovementNo creates stable issue and return movement numbers", () => {
  assert.equal(buildOutsourcingMovementNo("issue", "OUT-202606-001", "clx123456789"), "MOV-ISSUE-OUT-202606-001-clx123456789");
  assert.equal(buildOutsourcingMovementNo("return", "OUT-202606-001", "clxabcdef987"), "MOV-RETURN-OUT-202606-001-clxabcdef987");
});

test("buildOutsourcingMovementNo keeps issue movement numbers unique when item ids share a prefix", () => {
  const first = buildOutsourcingMovementNo("issue", "OUT-202606-001", "cfa53a5ca4f1455d7b8d13545");
  const second = buildOutsourcingMovementNo("issue", "OUT-202606-001", "c51138a809f9f6c812a099af9");

  assert.notEqual(first, second);
  assert.equal(first, "MOV-ISSUE-OUT-202606-001-cfa53a5ca4f1455d7b8d13545");
  assert.equal(second, "MOV-ISSUE-OUT-202606-001-c51138a809f9f6c812a099af9");
});

test("calculateOutsourcingSummary totals active issue and return quantities", () => {
  const summary = calculateOutsourcingSummary({
    issueItems: [
      { materialId:"M",unit:"kg",issueQuantity: 2000, deletedAt: null },
      { materialId:"M",unit:"kg",issueQuantity: "500.5", deletedAt: null },
      { materialId:"M",unit:"kg",issueQuantity: 99, deletedAt: new Date() },
    ],
    returnItems: [
      { productItemId:"P",unit:"kg",returnQuantity: 1200, confirmedLossQuantity: 20, pendingDifferenceQuantity: 5, deletedAt: null },
      { productItemId:"P",unit:"kg",returnQuantity: "300.25", confirmedLossQuantity: "10.75", pendingDifferenceQuantity: 0, deletedAt: null },
      { productItemId:"P",unit:"kg",returnQuantity: 99, confirmedLossQuantity: 99, pendingDifferenceQuantity: 99, deletedAt: new Date() },
    ],
  });

  assert.equal(summary.issueItemCount, 2);
  assert.equal(summary.returnItemCount, 2);
  assert.equal(summary.totalIssueQuantity, 2500.5);
  assert.equal(summary.totalReturnQuantity, 1500.25);
  assert.equal(summary.totalConfirmedLossQuantity, 30.75);
  assert.equal(summary.totalPendingDifferenceQuantity, 5);
  assert.equal(getPendingReturnQuantity(summary), null);
  assert.equal(summary.returnReconciliation.status, "missing_plan");
});

test("outsourcing legacy quantity totals include a unit and stay empty across different objects or dimensions", () => {
  const a = {productItemId:"P", returnQuantity:25, unit:"kg"};
  const b = {productItemId:"P", returnQuantity:"0.035", unit:"t"};
  const totals = returnItems => calculateOutsourcingSummary({returnItems});
  assert.equal(totals([a,b]).totalReturnQuantity,60);
  assert.equal(totals([a,b]).totalReturnUnit,"kg");
  for (const row of [{...b,productItemId:"other"},{...b,unit:"箱"},{...b,unit:""}]) {
    assert.equal(totals([a,row]).totalReturnQuantity,null);
    assert.equal(totals([a,row]).totalReturnUnit,null);
  }
});
