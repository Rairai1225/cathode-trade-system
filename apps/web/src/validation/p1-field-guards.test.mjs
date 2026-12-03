import assert from "node:assert/strict";
import test from "node:test";

import {
  buildGuardResult,
  getAttachmentGuardTips,
  getConsumptionGuardTips,
  getExportProductGuardTips,
  getInventorySecondConfirmText,
  getManualStatusWarnings,
  guardMessagesToText,
  isInventoryGeneratingAction,
  requiresSecondConfirmation,
  validateDateRequired,
  validatePositiveQuantity,
  validateQuantityWithinPending,
  validateStockLocationRequired,
} from "./p1-field-guards.mjs";

test("quantity and required field guards return blocking messages", () => {
  assert.deepEqual(validatePositiveQuantity("0", "本次数量"), ["本次数量必须大于 0"]);
  assert.deepEqual(validatePositiveQuantity("-1", "本次数量"), ["本次数量必须大于 0"]);
  assert.deepEqual(validateQuantityWithinPending("12", "10", "本次数量", "待处理数量"), [
    "本次数量不能超过待处理数量",
  ]);
  assert.deepEqual(validateStockLocationRequired("", "库存地点"), ["请填写库存地点"]);
  assert.deepEqual(validateDateRequired("", "操作日期"), ["请选择操作日期"]);
});

test("inventory action guards distinguish inventory and state-only actions", () => {
  assert.equal(isInventoryGeneratingAction("importInbound"), true);
  assert.equal(isInventoryGeneratingAction("confirm-inbound"), true);
  assert.equal(isInventoryGeneratingAction("confirmCustoms"), true);
  assert.equal(isInventoryGeneratingAction("exportOutbound"), true);
  assert.equal(isInventoryGeneratingAction("confirmDeclared"), false);
  assert.equal(isInventoryGeneratingAction("confirmExported"), false);
  assert.equal(isInventoryGeneratingAction("updateDocuments"), false);
  assert.equal(isInventoryGeneratingAction("confirmProcess"), false);
  assert.equal(requiresSecondConfirmation("exportOutbound"), true);
  assert.equal(requiresSecondConfirmation("confirmDeclared"), false);
});

test("inventory second confirmation text explains stock movement and balance impact", () => {
  const text = getInventorySecondConfirmText("confirm-outbound");
  assert.match(text, /生成库存流水并重算手册余额/);
  assert.match(text, /数量、日期和库存地点/);
});

test("manual, attachment, consumption and export product guards produce review or blocking tips", () => {
  assert.deepEqual(getManualStatusWarnings({ status: "停用", validTo: "2026-01-01" }, new Date("2026-06-14")), [
    "所属手册已停用，请复核是否允许继续操作。",
    "所属手册已过有效期，请先确认是否需要延期、核销或改用有效手册。",
  ]);

  const attachmentTips = getAttachmentGuardTips({
    fileName: "单耗测算表",
    fileCategory: "单耗依据资料",
    fileVersion: "",
    isOfficial: false,
    submittedToCustoms: true,
    submittedAt: "",
    storagePath: "",
    relatedEntityType: "",
    relatedEntityId: "",
  });
  assert.equal(attachmentTips.blockingErrors.includes("已提交海关时，请填写提交日期"), true);
  assert.equal(attachmentTips.reviewWarnings.some((text) => text.includes("非正式版但已标记提交海关")), true);
  assert.equal(attachmentTips.reviewWarnings.some((text) => text.includes("文件路径或 URL 为空")), true);

  assert.deepEqual(getConsumptionGuardTips({ declaredUnitConsumption: "0.8", netConsumption: "1", processLoss: "-1" }).blockingErrors, [
    "申报单耗不能小于净耗",
    "工艺损耗不能为负数",
  ]);

  assert.deepEqual(getExportProductGuardTips({ isFinalExportProduct: false, hsCode: "" }).reviewWarnings, [
    "当前选择的产品未标记为最终出口成品，请复核是否适合作为出口产品。",
    "最终出口成品缺少 HS 编码，请补充后再用于出口报关资料追溯。",
  ]);
});

test("guard result helpers preserve blocking and review levels", () => {
  const result = buildGuardResult({
    blockingErrors: ["请填写库存地点"],
    reviewWarnings: ["非正式版但已提交海关"],
  });

  assert.equal(result.hasBlockingErrors, true);
  assert.equal(result.hasReviewWarnings, true);
  assert.match(guardMessagesToText(result), /阻断：请填写库存地点/);
  assert.match(guardMessagesToText(result), /提示：非正式版但已提交海关/);
});
