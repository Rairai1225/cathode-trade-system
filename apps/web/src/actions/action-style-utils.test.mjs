import assert from "node:assert/strict";
import test from "node:test";

import {
  ACTION_LEVELS,
  createsInventoryMovement,
  getActionButtonClassName,
  getActionConfirmText,
  getActionLevel,
  getActionTag,
  isDangerAction,
  isDraftAction,
  isReadonlyAction,
  isStateOnlyAction,
  recalculatesManualBalance,
  requiresSecondConfirm,
} from "./action-style-utils.mjs";

test("inventory actions are classified as stock-impacting actions", () => {
  for (const actionKey of [
    "confirmImportInbound",
    "confirmOutsourcingIssue",
    "confirmOutsourcingReturn",
    "confirmProductionCustoms",
    "confirmExportOutbound",
  ]) {
    assert.equal(getActionLevel(actionKey), ACTION_LEVELS.inventory);
    assert.equal(createsInventoryMovement(actionKey), true);
    assert.equal(recalculatesManualBalance(actionKey), true);
    assert.equal(requiresSecondConfirm(actionKey), true);
    assert.match(getActionButtonClassName(actionKey), /action-button-inventory/);
  }
});

test("state actions do not generate inventory movements", () => {
  for (const actionKey of ["confirmProductionProcess", "confirmExportDeclared", "updateExportDocuments"]) {
    assert.equal(getActionLevel(actionKey), ACTION_LEVELS.state);
    assert.equal(isStateOnlyAction(actionKey), true);
    assert.equal(createsInventoryMovement(actionKey), false);
    assert.equal(recalculatesManualBalance(actionKey), false);
  }
});

test("draft actions are auxiliary and do not auto-save", () => {
  assert.equal(getActionLevel("copyPreviousBatch"), ACTION_LEVELS.draft);
  assert.equal(isDraftAction("copyPreviousBatch"), true);
  assert.equal(getActionTag("copyPreviousBatch"), "草稿");
  assert.match(getActionConfirmText("copyPreviousBatch"), /不会自动保存/);
});

test("manual balance recalculation has a separate level from inventory actions", () => {
  assert.equal(getActionLevel("manualBalanceRecalculate"), ACTION_LEVELS.recalculate);
  assert.equal(createsInventoryMovement("manualBalanceRecalculate"), false);
  assert.equal(recalculatesManualBalance("manualBalanceRecalculate"), true);
  assert.equal(getActionTag("manualBalanceRecalculate"), "重算动作");
});

test("danger actions require manual confirmation", () => {
  for (const actionKey of ["abnormalClose", "disableRecord"]) {
    assert.equal(getActionLevel(actionKey), ACTION_LEVELS.danger);
    assert.equal(isDangerAction(actionKey), true);
    assert.equal(requiresSecondConfirm(actionKey), true);
    assert.match(getActionButtonClassName(actionKey), /action-button-danger/);
  }
});

test("readonly actions are low-impact view or navigation actions", () => {
  assert.equal(getActionLevel("viewDetail"), ACTION_LEVELS.readonly);
  assert.equal(isReadonlyAction("viewDetail"), true);
  assert.equal(requiresSecondConfirm("viewDetail"), false);
  assert.equal(getActionTag("viewDetail"), "只读");
});

test("action confirmation text uses consistent business impact wording", () => {
  assert.match(getActionConfirmText("confirmImportInbound"), /生成库存流水并重算手册余额/);
  assert.match(getActionConfirmText("confirmProductionProcess"), /不生成库存流水/);
  assert.match(getActionConfirmText("abnormalClose"), /需人工确认/);
  assert.match(getActionConfirmText("confirmProductionCustoms"), /生产领用出库和生产产出入库/);
});
