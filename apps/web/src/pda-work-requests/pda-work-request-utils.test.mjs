import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  PDA_WORK_REQUEST_ACTIONS,
  PDA_WORK_REQUEST_EXECUTION_WARNING_TEXT,
  buildPdaWorkRequestActionModalSummary,
  buildPdaWorkRequestActionResult,
  buildPdaWorkRequestActionFailureMessage,
  buildPdaWorkRequestActionSuccessMessage,
  buildPdaWorkRequestFilterPayload,
  buildPdaWorkRequestReviewPayload,
  getPdaWorkRequestActionModalTitle,
  getPdaWorkRequestActionSubmitLabel,
  getPdaWorkRequestActionSubmittingText,
  getAllowedPdaWorkRequestActions,
  getPdaWorkRequestActionBoundaryText,
  getPdaWorkRequestExecutionStatusBadgeClass,
  getPdaWorkRequestExecutionStatusHelp,
  getPdaWorkRequestExecutionStatusLabel,
  getPdaWorkRequestPriorityLabel,
  getPdaWorkRequestStatusBadgeClass,
  getPdaWorkRequestStatusHelp,
  getPdaWorkRequestStatusLabel,
  getPdaWorkRequestWorkTypeLabel,
  canApproveAndExecutePdaWorkRequest,
  validatePdaWorkRequestReviewForm,
} from "./pda-work-request-utils.mjs";

const pageSource = readFileSync(new URL("./PdaWorkRequestReviewPage.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

test("PDA work request labels keep review states business-readable", () => {
  assert.equal(getPdaWorkRequestStatusLabel("draft"), "草稿");
  assert.equal(getPdaWorkRequestStatusLabel("submitted"), "待审核");
  assert.equal(getPdaWorkRequestStatusLabel("supplement_required"), "要求补充");
  assert.equal(getPdaWorkRequestStatusLabel("approved"), "已通过");
  assert.equal(getPdaWorkRequestStatusLabel("rejected"), "已驳回");
  assert.equal(getPdaWorkRequestStatusLabel("executed"), "已执行");
  assert.equal(getPdaWorkRequestStatusLabel("voided"), "已作废");
  assert.equal(getPdaWorkRequestStatusLabel("failed"), "执行失败");
  assert.equal(getPdaWorkRequestStatusLabel("unexpected"), "unexpected");
  assert.equal(getPdaWorkRequestStatusBadgeClass("submitted"), "status-badge warning");
  assert.equal(getPdaWorkRequestStatusBadgeClass("rejected"), "status-badge danger");
  assert.equal(getPdaWorkRequestStatusBadgeClass("executed"), "status-badge success");
  assert.match(getPdaWorkRequestStatusHelp("submitted"), /等待管理员处理/);
  assert.match(getPdaWorkRequestStatusHelp("supplement_required"), /现场补充/);
  assert.match(getPdaWorkRequestStatusHelp("failed"), /单独设计重试/);
  assert.match(getPdaWorkRequestStatusHelp("executed"), /正式库存联动/);
});

test("PDA work request work type and priority labels avoid actionCode exposure", () => {
  assert.equal(getPdaWorkRequestWorkTypeLabel("inbound"), "原料入库");
  assert.equal(getPdaWorkRequestWorkTypeLabel("outsource_issue"), "外发出库");
  assert.equal(getPdaWorkRequestWorkTypeLabel("outsource_return"), "返还入库");
  assert.equal(getPdaWorkRequestWorkTypeLabel("production_issue"), "生产领用");
  assert.equal(getPdaWorkRequestWorkTypeLabel("production_output"), "生产产出");
  assert.equal(getPdaWorkRequestWorkTypeLabel("export_outbound"), "出口出库");
  assert.equal(getPdaWorkRequestWorkTypeLabel("query"), "异常数据：查询");
  assert.equal(getPdaWorkRequestPriorityLabel("normal"), "普通");
  assert.equal(getPdaWorkRequestPriorityLabel("high"), "加急");
  assert.equal(getPdaWorkRequestPriorityLabel("urgent"), "异常");
});

test("PDA work request filters trim input and keep date range fields", () => {
  assert.deepEqual(
    buildPdaWorkRequestFilterPayload({
      status: " submitted ",
      workType: " inbound ",
      requestCode: " PDAREQ-20260628-000001 ",
      internalQrCode: " SIM-CP-20350411-000001 ",
      submittedByName: " 管理员 ",
      priority: " normal ",
      executionStatus: " failed ",
      submittedAtFrom: "2026-06-28",
      submittedAtTo: "2026-06-29",
    }),
    {
      status: "submitted",
      workType: "inbound",
      requestCode: "PDAREQ-20260628-000001",
      internalQrCode: "SIM-CP-20350411-000001",
      submittedByName: "管理员",
      priority: "normal",
      executionStatus: "failed",
      submittedAtFrom: "2026-06-28",
      submittedAtTo: "2026-06-29",
    },
  );
});

test("PDA work request actions expose controlled review and execute operations", () => {
  assert.deepEqual(getAllowedPdaWorkRequestActions({ status: "submitted", workType: "inbound" }), [
    PDA_WORK_REQUEST_ACTIONS.approveAndExecute,
    PDA_WORK_REQUEST_ACTIONS.requireSupplement,
    PDA_WORK_REQUEST_ACTIONS.reject,
    PDA_WORK_REQUEST_ACTIONS.void,
  ]);
  assert.deepEqual(getAllowedPdaWorkRequestActions({ status: "supplement_required", workType: "export_outbound" }), [
    PDA_WORK_REQUEST_ACTIONS.approveAndExecute,
    PDA_WORK_REQUEST_ACTIONS.reject,
    PDA_WORK_REQUEST_ACTIONS.void,
  ]);
  for (const status of ["approved", "executed", "rejected", "voided", "failed"]) {
    assert.deepEqual(getAllowedPdaWorkRequestActions({ status }), []);
  }
  assert.equal(Object.values(PDA_WORK_REQUEST_ACTIONS).includes("approve"), false);
  assert.equal(Object.values(PDA_WORK_REQUEST_ACTIONS).includes("execute"), false);
  assert.equal(canApproveAndExecutePdaWorkRequest({ status: "submitted", workType: "inbound" }), true);
  assert.equal(canApproveAndExecutePdaWorkRequest({ status: "supplement_required", workType: "export_outbound" }), true);
  assert.equal(canApproveAndExecutePdaWorkRequest({ status: "submitted", workType: "query" }), false);
  assert.equal(canApproveAndExecutePdaWorkRequest({ status: "executed", workType: "inbound" }), false);
  assert.equal(canApproveAndExecutePdaWorkRequest({ status: "submitted", workType: "inbound", executionStatus: "executed" }), false);
  assert.equal(canApproveAndExecutePdaWorkRequest({ status: "submitted", workType: "inbound", executionStatus: "validation_failed" }), true);
});

test("PDA work request execution status copy separates validation failure from stock failure", () => {
  assert.equal(getPdaWorkRequestExecutionStatusLabel("validation_failed"), "执行前校验未通过");
  assert.match(getPdaWorkRequestExecutionStatusHelp("validation_failed"), /未进入正式库存联动/);
  assert.match(getPdaWorkRequestExecutionStatusHelp("failed"), /已尝试进入库存联动/);
  assert.match(getPdaWorkRequestExecutionStatusHelp("success"), /库存流水/);
  assert.equal(getPdaWorkRequestExecutionStatusBadgeClass("validation_failed"), "status-badge warning");
  assert.equal(getPdaWorkRequestExecutionStatusBadgeClass("failed"), "status-badge danger");
  assert.notEqual(getPdaWorkRequestExecutionStatusBadgeClass("validation_failed"), getPdaWorkRequestExecutionStatusBadgeClass("failed"));
});

test("PDA work request review forms require reasons and keep execution explicit", () => {
  assert.deepEqual(validatePdaWorkRequestReviewForm("require-supplement", { supplementRequest: "" }), [
    "请填写补充要求",
  ]);
  assert.deepEqual(validatePdaWorkRequestReviewForm("reject", { rejectReason: "" }), ["请填写驳回原因"]);
  assert.deepEqual(validatePdaWorkRequestReviewForm("void", { voidReason: "" }), ["请填写作废原因"]);
  assert.deepEqual(validatePdaWorkRequestReviewForm("approve-and-execute", { reviewComment: "" }), [
    "请填写审核备注",
  ]);

  assert.deepEqual(
    buildPdaWorkRequestReviewPayload("reject", {
      rejectReason: " 二维码和作业场景不匹配 ",
      reviewComment: " 退回现场确认 ",
      inventoryMovementId: "should-ignore",
      executionStatus: "executed",
    }),
    {
      rejectReason: "二维码和作业场景不匹配",
      reviewComment: "退回现场确认",
    },
  );
  assert.deepEqual(
    buildPdaWorkRequestReviewPayload("approve-and-execute", {
      reviewComment: " 审核通过 ",
      executionRemark: " 按现有库存联动执行 ",
      confirmedQuantity: " 1 ",
      confirmedUnit: " kg ",
      confirmedWarehouseLocation: " 原料平库 ",
      inventoryMovementId: "should-ignore",
      executionStatus: "executed",
    }),
    {
      reviewComment: "审核通过",
      executionRemark: "按现有库存联动执行",
      confirmedQuantity: "1",
      confirmedUnit: "kg",
      confirmedWarehouseLocation: "原料平库",
    },
  );
  assert.equal(PDA_WORK_REQUEST_EXECUTION_WARNING_TEXT.includes("正式影响库存"), true);
  assert.equal(PDA_WORK_REQUEST_EXECUTION_WARNING_TEXT.includes("手册余额"), true);
  assert.equal(PDA_WORK_REQUEST_EXECUTION_WARNING_TEXT.includes("关联扫码确认置为已确认"), true);
  assert.match(getPdaWorkRequestActionBoundaryText("require-supplement"), /不会影响库存/);
  assert.match(getPdaWorkRequestActionBoundaryText("require-supplement"), /补充资料/);
  assert.match(getPdaWorkRequestActionBoundaryText("reject"), /通常不可恢复/);
  assert.match(getPdaWorkRequestActionBoundaryText("void"), /通常不可恢复/);
  assert.match(getPdaWorkRequestActionBoundaryText("approve-and-execute"), /正式影响库存/);
});

test("PDA work request action messages make execute results explicit", () => {
  assert.equal(
    buildPdaWorkRequestActionSuccessMessage(PDA_WORK_REQUEST_ACTIONS.requireSupplement),
    "已要求补充；本操作不会影响库存。",
  );
  assert.equal(
    buildPdaWorkRequestActionSuccessMessage(PDA_WORK_REQUEST_ACTIONS.approveAndExecute, {
      request: {
        requestCode: "PDAREQ-20260630-000010",
        inventoryMovementId: "mov-id-1",
      },
      inventoryMovement: {
        movementNo: "MOV-20260630-000010",
      },
    }),
    "PDAREQ-20260630-000010 已执行成功。库存流水：MOV-20260630-000010、mov-id-1。扫码确认已确认，二维码状态已按规则更新。",
  );
  assert.equal(
    buildPdaWorkRequestActionFailureMessage(PDA_WORK_REQUEST_ACTIONS.approveAndExecute, {
      code: "INBOUND_QUANTITY_EXCEEDED",
      message: "本次扫码入库后会超过进口批次可入库数量",
    }),
    "审核执行失败。错误码：INBOUND_QUANTITY_EXCEEDED。原因：本次扫码入库后会超过进口批次可入库数量。请先复核申请详情；系统不会把失败伪装成成功。",
  );
});

test("PDA work request action modal copy is explicit for every operation", () => {
  assert.equal(getPdaWorkRequestActionModalTitle(PDA_WORK_REQUEST_ACTIONS.approveAndExecute), "审核通过并执行库存联动");
  assert.equal(getPdaWorkRequestActionModalTitle(PDA_WORK_REQUEST_ACTIONS.requireSupplement), "要求补充");
  assert.equal(getPdaWorkRequestActionModalTitle(PDA_WORK_REQUEST_ACTIONS.reject), "驳回作业申请");
  assert.equal(getPdaWorkRequestActionModalTitle(PDA_WORK_REQUEST_ACTIONS.void), "作废作业申请");
  assert.equal(getPdaWorkRequestActionSubmitLabel(PDA_WORK_REQUEST_ACTIONS.approveAndExecute), "确认执行");
  assert.equal(getPdaWorkRequestActionSubmitLabel(PDA_WORK_REQUEST_ACTIONS.requireSupplement), "提交补充要求");
  assert.equal(getPdaWorkRequestActionSubmitLabel(PDA_WORK_REQUEST_ACTIONS.reject), "确认驳回");
  assert.equal(getPdaWorkRequestActionSubmitLabel(PDA_WORK_REQUEST_ACTIONS.void), "确认作废");
  assert.match(getPdaWorkRequestActionSubmittingText(PDA_WORK_REQUEST_ACTIONS.approveAndExecute), /正在执行库存联动，请勿重复点击/);
  assert.match(getPdaWorkRequestActionSubmittingText(PDA_WORK_REQUEST_ACTIONS.requireSupplement), /正在提交要求补充/);
  assert.match(getPdaWorkRequestActionSubmittingText(PDA_WORK_REQUEST_ACTIONS.reject), /正在提交驳回/);
  assert.match(getPdaWorkRequestActionSubmittingText(PDA_WORK_REQUEST_ACTIONS.void), /正在提交作废/);
});

test("PDA work request action modal summary shows key request facts", () => {
  assert.deepEqual(
    buildPdaWorkRequestActionModalSummary({
      requestCode: "PDAREQ-20260630-000002",
      workType: "inbound",
      status: "submitted",
      internalQrCode: "SIM-YL-20350411-000002",
      scanEventCode: "SCAN-20260630-000001",
      scanEventId: "scan-id-1",
      quantity: "1",
      unit: "kg",
      warehouseLocation: "原料平库",
      submittedByName: "系统管理员",
      importBatchNo: "IMP-202606-002",
      importBatchId: "import-id-1",
    }),
    [
      { label: "申请编号", value: "PDAREQ-20260630-000002" },
      { label: "作业类型", value: "原料入库" },
      { label: "当前状态", value: "待审核" },
      { label: "二维码", value: "SIM-YL-20350411-000002" },
      { label: "扫码流水", value: "SCAN-20260630-000001" },
      { label: "数量", value: "1 kg" },
      { label: "库位", value: "原料平库" },
      { label: "提交人", value: "系统管理员" },
      { label: "进口批次", value: "IMP-202606-002" },
    ],
  );
});

test("PDA work request action modal result keeps success and failure visible", () => {
  assert.deepEqual(
    buildPdaWorkRequestActionResult(PDA_WORK_REQUEST_ACTIONS.approveAndExecute, "success", {
      request: {
        requestCode: "PDAREQ-20260630-000010",
        status: "executed",
        executionStatus: "success",
      },
      inventoryMovement: {
        movementNo: "MOV-20260630-000010",
      },
    }),
    {
      tone: "success",
      title: "已执行",
      message: "PDAREQ-20260630-000010 已执行成功。库存流水：MOV-20260630-000010。扫码确认已确认，二维码状态已按规则更新。",
      nextStep: "可关闭弹窗查看刷新后的详情；该申请已进入只读状态。",
    },
  );
  assert.deepEqual(
    buildPdaWorkRequestActionResult(PDA_WORK_REQUEST_ACTIONS.approveAndExecute, "failure", {
      code: "INBOUND_QUANTITY_EXCEEDED",
      message: "本次扫码入库后会超过进口批次可入库数量",
    }),
    {
      tone: "danger",
      title: "执行失败",
      message: "审核执行失败。错误码：INBOUND_QUANTITY_EXCEEDED。原因：本次扫码入库后会超过进口批次可入库数量。请先复核申请详情；系统不会把失败伪装成成功。",
      nextStep: "本次未生成库存流水，库存未变化；请查看详情中的执行结果，再决定补充、驳回或作废。",
    },
  );
});

test("PDA work request review page keeps operation feedback inside the modal", () => {
  assert.match(pageSource, /ActionModalBody/);
  assert.match(pageSource, /actionModalResult/);
  assert.match(pageSource, /modal-result-card/);
  assert.doesNotMatch(pageSource, /setActionModal\(null\);\s*setDetail\(data\.request \|\| data\)/);
  assert.match(pageSource, /getPdaWorkRequestActionSubmittingText\(action\)/);
});

test("PDA work request modal and card CSS support narrow windows and long text", () => {
  const modalPanel = styles.match(/\.modal-panel\s*\{([\s\S]*?)\}/)?.[1] || "";
  const modalBody = styles.match(/\.modal-body\s*\{([\s\S]*?)\}/)?.[1] || "";
  const modalActions = styles.match(/(?:^|\n)\.modal-actions\s*\{([\s\S]*?)\}/)?.[1] || "";
  const cardGrid = styles.match(/\.pda-work-request-card-grid\s*\{([\s\S]*?)\}/)?.[1] || "";

  assert.match(modalPanel, /display:\s*flex;/);
  assert.match(modalPanel, /overflow:\s*hidden;/);
  assert.match(modalBody, /overflow-y:\s*auto;/);
  assert.match(modalActions, /position:\s*sticky;/);
  assert.match(cardGrid, /auto-fit/);
  assert.match(styles, /\.pda-work-request-action-summary/);
  assert.match(styles, /\.modal-result-card/);
  assert.match(styles, /overflow-wrap:\s*anywhere;/);
});
