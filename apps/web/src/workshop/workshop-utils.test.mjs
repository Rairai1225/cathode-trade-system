import assert from "node:assert/strict";
import test from "node:test";

import {
  WORKSHOP_BOUNDARY_NOTE,
  WORKSHOP_SEARCH_PLACEHOLDER,
  buildWorkshopActionCards,
  getWorkshopActionConfig,
  getWorkshopActionTypes,
  isWorkshopInventoryAction,
  isWorkshopSimplifiedConfirmAllowed,
  workshopActionCreatesRisk,
  workshopQuantityText,
  getWorkshopTarget,
} from "./workshop-utils.mjs";

test("workshop action types cover simplified site operations", () => {
  assert.deepEqual(getWorkshopActionTypes(), [
    "importInbound",
    "outsourcingIssue",
    "outsourcingReturn",
    "productionConfirm",
    "exportOutbound",
    "exceptionFeedback",
  ]);
});

test("inventory actions are identified without treating production as simplified submit", () => {
  assert.equal(isWorkshopInventoryAction("importInbound"), true);
  assert.equal(isWorkshopInventoryAction("outsourcingIssue"), true);
  assert.equal(isWorkshopInventoryAction("outsourcingReturn"), true);
  assert.equal(isWorkshopInventoryAction("exportOutbound"), true);
  assert.equal(isWorkshopInventoryAction("productionConfirm"), false);
  assert.equal(isWorkshopInventoryAction("exceptionFeedback"), false);

  assert.equal(isWorkshopSimplifiedConfirmAllowed("importInbound"), false);
  assert.equal(isWorkshopSimplifiedConfirmAllowed("outsourcingIssue"), false);
  assert.equal(isWorkshopSimplifiedConfirmAllowed("outsourcingReturn"), false);
  assert.equal(isWorkshopSimplifiedConfirmAllowed("exportOutbound"), false);
  assert.equal(isWorkshopSimplifiedConfirmAllowed("productionConfirm"), false);
  assert.equal(isWorkshopSimplifiedConfirmAllowed("exceptionFeedback"), false);
  assert.equal(workshopActionCreatesRisk("exceptionFeedback"), false);
});

test("workshop entry text and boundary explain read-only handoff", () => {
  assert.match(getWorkshopActionConfig("importInbound").primaryActionLabel, /跳转进口批次复核/);
  assert.match(getWorkshopActionConfig("exportOutbound").primaryActionLabel, /跳转出口批次复核/);
  assert.match(getWorkshopActionConfig("importInbound").boundaryNote, /正式确认入库需在进口批次完整页面完成/);
  assert.match(getWorkshopActionConfig("exportOutbound").boundaryNote, /正式确认出口出库需在出口批次完整页面完成/);
  assert.match(getWorkshopActionConfig("productionConfirm").boundaryNote, /请跳转完整页面处理/);
  assert.match(WORKSHOP_BOUNDARY_NOTE, /不直接提交业务确认/);
  assert.match(WORKSHOP_BOUNDARY_NOTE, /不直接生成库存流水/);
  assert.match(WORKSHOP_BOUNDARY_NOTE, /不重算手册余额/);
  assert.match(WORKSHOP_BOUNDARY_NOTE, /不接扫码枪 \/ PDA/);
  assert.match(WORKSHOP_BOUNDARY_NOTE, /不做二维码识别/);
  assert.match(WORKSHOP_SEARCH_PLACEHOLDER, /批次号、外发单号、生产记录号、出口批次号/);
});

test("workshop action cards use summary counts and stable routes", () => {
  const cards = buildWorkshopActionCards({
    importInboundCount: 2,
    outsourcingIssueCount: 1,
    outsourcingReturnCount: 3,
    productionConfirmCount: 4,
    exportOutboundCount: 5,
    exceptionFeedbackCount: 0,
  });

  assert.deepEqual(cards.map((card) => card.count), [2, 1, 3, 4, 5, 0]);
  assert.equal(cards.find((card) => card.type === "importInbound").primaryActionLabel, "跳转进口批次复核");
  assert.equal(cards.find((card) => card.type === "productionConfirm").primaryActionLabel, "跳转完整页面");
  assert.equal(cards.find((card) => card.type === "exportOutbound").allowSimplifiedConfirm, false);
  assert.equal(cards.find((card) => card.type === "exceptionFeedback").createsRisk, false);
});

test("workshop distinguishes a missing quantity, a measured zero and an unknown unit", () => {
  assert.equal(workshopQuantityText({ quantity: 0, unit: "kg" }), "0 kg");
  assert.equal(workshopQuantityText({ quantity: null, unit: "kg" }), "数量待核");
  assert.equal(workshopQuantityText({ quantity: 1.02, unit: "t" }), "1.02 t");
  assert.equal(workshopQuantityText({ quantity: 12 }), "12 （单位待核）");
});

test("workshop hands an explicit source to supported business pages", () => {
  assert.equal(getWorkshopTarget("p1-import-batches", "SIM-I"), "p1-import-batches?importBatchId=SIM-I");
  assert.equal(getWorkshopTarget("p1-outsourcing-orders", "SIM-O"), "p1-outsourcing-orders?outsourcingOrderId=SIM-O");
  assert.equal(getWorkshopTarget("p1-export-batches", "SIM/A"), "p1-export-batches?exportBatchId=SIM%2FA");
  assert.equal(getWorkshopTarget("p1-production-records", "SIM-P"), "p1-production-records?productionId=SIM-P");
  assert.equal(getWorkshopTarget("p1-export-batches", ""), "p1-export-batches");
  assert.equal(getWorkshopTarget("risks", "exception-feedback"), "risks");
});
