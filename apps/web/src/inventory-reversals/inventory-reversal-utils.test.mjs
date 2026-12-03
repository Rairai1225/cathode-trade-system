import assert from "node:assert/strict";
import test from "node:test";

import {
  INVENTORY_REVERSAL_BOUNDARY_TIPS,
  INVENTORY_REVERSAL_CONFIRM_BOUNDARY_TEXT,
  buildCreateReversalPayload,
  buildInventoryReversalCsv,
  buildInventoryReversalCsvFilename,
  buildInventoryReversalFilterPayload,
  buildReversalActionPayload,
  canRunReversalAction,
  getAllowedReversalActions,
  getBusinessModuleLabel,
  getReversalResultLabel,
  getReversalStatusBadgeClass,
  validateCreateReversalForm,
  validateReversalActionForm,
} from "./inventory-reversal-utils.mjs";

const pendingRecord = {
  id: "rev-1",
  reversalCode: "REV-20260621-000001",
  originalInventoryMovementId: "mov-1",
  originalInventoryMovementNo: "MOV-202606-001",
  reversalInventoryMovementId: null,
  reversalInventoryMovementNo: null,
  scanEventId: "scan-1",
  scanEvent: { eventCode: "SCAN-20260621-000001" },
  scanEventConfirmationId: "conf-1",
  scanEventConfirmation: { confirmationCode: "SECONF-20260621-000001" },
  qrCodeId: "qr-1",
  qrCode: "SIM-YL-20350411-000001",
  businessModule: "import",
  businessRecordId: "imp-1",
  businessRecordNoSnapshot: "IMP-202606-001",
  reversalReason: "原料入库重量录入错误",
  reversalType: "部分冲正",
  reversalQuantity: 25.5,
  quantityUnit: "千克",
  reviewDepartment: "关务",
  requestedByNameSnapshot: "张三",
  requestedAt: "2026-06-21T08:00:00.000Z",
  confirmedByNameSnapshot: "",
  confirmedAt: "",
  status: "待确认",
  result: "pending",
  failureReason: "",
  rejectReason: "",
  remark: "演示备注,含逗号",
  createdAt: "2026-06-21T08:00:00.000Z",
};

test("labels and badge classes keep inventory reversal wording readable", () => {
  assert.equal(getReversalResultLabel("pending"), "待处理");
  assert.equal(getReversalResultLabel("confirmed"), "已确认");
  assert.equal(getBusinessModuleLabel("import"), "进口批次");
  assert.equal(getBusinessModuleLabel("outsourcing"), "外发加工");
  assert.equal(getReversalStatusBadgeClass("待确认"), "status-badge warning");
  assert.equal(getReversalStatusBadgeClass("已确认"), "status-badge success");
  assert.equal(getReversalStatusBadgeClass("已驳回"), "status-badge danger");
});

test("pending records expose all review actions while terminal records are read-only", () => {
  assert.deepEqual(getAllowedReversalActions(pendingRecord), ["confirm", "reject", "fail", "cancel"]);
  assert.equal(canRunReversalAction(pendingRecord, "confirm"), true);
  assert.equal(canRunReversalAction({ ...pendingRecord, status: "已确认", result: "confirmed" }, "confirm"), false);
  assert.deepEqual(getAllowedReversalActions({ ...pendingRecord, status: "已确认", result: "confirmed" }), []);
  assert.deepEqual(getAllowedReversalActions({ ...pendingRecord, status: "已取消", result: "cancelled" }), []);
});

test("create reversal form requires original movement and reason, and validates partial quantity", () => {
  assert.deepEqual(validateCreateReversalForm({}), {
    originalInventoryMovementId: "请选择原库存流水或填写真实 ID",
    reversalReason: "请填写冲正原因",
  });
  assert.equal(
    validateCreateReversalForm({
      originalInventoryMovementId: "mov-1",
      reversalReason: "部分冲正",
      reversalType: "部分冲正",
      reversalQuantity: "",
    }).reversalQuantity,
    "请填写大于 0 的冲正数量",
  );
  assert.equal(
    validateCreateReversalForm({
      originalInventoryMovementId: "mov-1",
      reversalReason: "部分冲正",
      reversalType: "部分冲正",
      reversalQuantity: "-1",
    }).reversalQuantity,
    "请填写大于 0 的冲正数量",
  );
  assert.deepEqual(
    validateCreateReversalForm({
      originalInventoryMovementId: "mov-1",
      reversalReason: "全额冲正",
      reversalType: "全额冲正",
    }),
    {},
  );
});

test("create and action payloads only include backend-supported fields", () => {
  assert.deepEqual(
    buildCreateReversalPayload({
      originalInventoryMovementId: " mov-1 ",
      reversalReason: " 重量错误 ",
      reversalType: "部分冲正",
      reversalQuantity: " 12.5 ",
      reviewDepartment: " 关务 ",
      remark: " 申请备注 ",
      requestedByNameSnapshot: "不应提交",
    }),
    {
      originalInventoryMovementId: "mov-1",
      reversalReason: "重量错误",
      reversalType: "部分冲正",
      reversalQuantity: "12.5",
      reviewDepartment: "关务",
      remark: "申请备注",
    },
  );
  assert.deepEqual(
    buildReversalActionPayload("confirm", { reviewDepartment: " 仓库 ", confirmedByNameSnapshot: "不应提交", remark: " 复核通过 " }),
    { reviewDepartment: "仓库", remark: "复核通过" },
  );
  assert.deepEqual(
    buildReversalActionPayload("reject", { reviewDepartment: "关务", rejectReason: " 单证不一致 ", remark: " 备注 " }),
    { reviewDepartment: "关务", rejectReason: "单证不一致", remark: "备注" },
  );
  assert.deepEqual(
    buildReversalActionPayload("fail", { reviewDepartment: "系统", failureReason: " 余额重算失败 " }),
    { reviewDepartment: "系统", failureReason: "余额重算失败", remark: "" },
  );
  assert.deepEqual(
    buildReversalActionPayload("cancel", { reviewDepartment: "业务", cancelReason: " 误建申请 ", remark: "会被取消原因覆盖" }),
    { reviewDepartment: "业务", cancelReason: "误建申请", remark: "误建申请" },
  );
});

test("action forms require reasons for reject, fail and cancel", () => {
  assert.deepEqual(validateReversalActionForm("confirm", {}), {});
  assert.equal(validateReversalActionForm("reject", {}).rejectReason, "请填写驳回原因");
  assert.equal(validateReversalActionForm("fail", {}).failureReason, "请填写失败原因");
  assert.equal(validateReversalActionForm("cancel", {}).cancelReason, "请填写取消说明");
});

test("filter payload trims fields and preserves date range", () => {
  assert.deepEqual(
    buildInventoryReversalFilterPayload({
      keyword: " REV ",
      originalInventoryMovementId: " mov-1 ",
      reversalInventoryMovementId: " mov-rev-1 ",
      qrCode: " sim-yl-1 ",
      businessModule: " import ",
      status: " 待确认 ",
      result: " pending ",
      reviewDepartment: " 关务 ",
      createdAtFrom: "2026-06-01",
      createdAtTo: "2026-06-30",
    }),
    {
      keyword: "REV",
      originalInventoryMovementId: "mov-1",
      reversalInventoryMovementId: "mov-rev-1",
      qrCode: "SIM-YL-1",
      businessModule: "import",
      status: "待确认",
      result: "pending",
      reviewDepartment: "关务",
      createdAtFrom: "2026-06-01",
      createdAtTo: "2026-06-30",
    },
  );
});

test("CSV export keeps Chinese columns and escapes reversal records", () => {
  const csv = buildInventoryReversalCsv([pendingRecord]);
  assert.equal(buildInventoryReversalCsvFilename(), "inventory-reversal-records.csv");
  assert.match(csv, /^﻿冲正编号,原库存流水,反向库存流水,关联扫码流水/);
  assert.match(csv, /REV-20260621-000001/);
  assert.match(csv, /SCAN-20260621-000001/);
  assert.match(csv, /SECONF-20260621-000001/);
  assert.match(csv, /SIM-YL-20350411-000001/);
  assert.match(csv, /部分冲正/);
  assert.match(csv, /25.5/);
  assert.match(csv, /"演示备注,含逗号"/);
});

test("boundary text states reversal effects and explicit non-goals", () => {
  const boundaryText = `${INVENTORY_REVERSAL_BOUNDARY_TIPS.join(" ")} ${INVENTORY_REVERSAL_CONFIRM_BOUNDARY_TEXT}`;
  assert.match(boundaryText, /不删除原库存流水/);
  assert.match(boundaryText, /生成反向库存流水/);
  assert.match(boundaryText, /重算手册余额/);
  assert.match(boundaryText, /不自动修改二维码状态/);
  assert.match(boundaryText, /不自动创建风险事项/);
  assert.match(boundaryText, /不自动判断海关合规/);
});
