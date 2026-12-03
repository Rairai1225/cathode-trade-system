import assert from "node:assert/strict";
import test from "node:test";

import {
  QR_STATUS_CHANGE_BOUNDARY_TIPS,
  QR_STATUS_CHANGE_CONFIRM_BOUNDARY_TEXT,
  buildCreateQrStatusChangePayload,
  buildQrStatusChangeActionPayload,
  buildQrStatusChangeCsv,
  buildQrStatusChangeCsvFilename,
  buildQrStatusChangeFilterPayload,
  canRunQrStatusChangeAction,
  getAllowedQrStatusChangeActions,
  getBusinessModuleLabel,
  getQrStatusChangeResultLabel,
  getQrStatusChangeStatusBadgeClass,
  validateCreateQrStatusChangeForm,
  validateQrStatusChangeActionForm,
} from "./qr-status-change-utils.mjs";

const pendingRecord = {
  id: "qsc-1",
  changeCode: "QSC-20260621-000001",
  qrCodeId: "qr-1",
  qrCode: "SIM-YL-20350411-000001",
  objectTypeCode: "YL",
  fromStatus: "已外发",
  toStatus: "已入库",
  changeType: "状态纠正",
  changeReason: "扫码联动后发现外发状态需纠正",
  relatedInventoryReversalRecordId: "rev-1",
  relatedInventoryReversalRecord: { reversalCode: "REV-20260621-000001" },
  relatedInventoryMovementId: "mov-1",
  relatedInventoryMovement: { movementNo: "MOV-ISSUE-OUT-202606-001-item-1" },
  scanEventId: "scan-1",
  scanEvent: { eventCode: "SCAN-20260621-000001" },
  scanEventConfirmationId: "conf-1",
  scanEventConfirmation: { confirmationCode: "SECONF-20260621-000001" },
  businessModule: "outsourcing",
  businessRecordId: "out-1",
  businessRecordNoSnapshot: "OUT-202606-001",
  reviewDepartment: "关务",
  changedByNameSnapshot: "张三",
  changedAt: "2026-06-21T08:00:00.000Z",
  confirmedByNameSnapshot: "",
  confirmedAt: "",
  status: "待确认",
  result: "pending",
  rejectReason: "",
  failureReason: "",
  remark: "演示备注,含逗号",
  createdAt: "2026-06-21T08:00:00.000Z",
};

test("labels and badge classes keep QR status change wording readable", () => {
  assert.equal(getQrStatusChangeResultLabel("pending"), "待处理");
  assert.equal(getQrStatusChangeResultLabel("confirmed"), "已确认");
  assert.equal(getBusinessModuleLabel("outsourcing"), "外发加工");
  assert.equal(getBusinessModuleLabel("inventory"), "库存流水");
  assert.equal(getQrStatusChangeStatusBadgeClass("待确认"), "status-badge warning");
  assert.equal(getQrStatusChangeStatusBadgeClass("已确认"), "status-badge success");
  assert.equal(getQrStatusChangeStatusBadgeClass("确认失败"), "status-badge danger");
});

test("pending records expose review actions while terminal records are read-only", () => {
  assert.deepEqual(getAllowedQrStatusChangeActions(pendingRecord), ["confirm", "reject", "fail", "cancel"]);
  assert.equal(canRunQrStatusChangeAction(pendingRecord, "confirm"), true);
  assert.deepEqual(getAllowedQrStatusChangeActions({ ...pendingRecord, status: "已确认", result: "confirmed" }), []);
  assert.deepEqual(getAllowedQrStatusChangeActions({ ...pendingRecord, status: "已取消", result: "cancelled" }), []);
});

test("create status change form requires QR reference, states, type and reason", () => {
  assert.deepEqual(validateCreateQrStatusChangeForm({}), {
    qrCode: "请填写二维码 ID 或二维码编号",
    fromStatus: "请填写纠正前状态",
    toStatus: "请填写纠正后状态",
    changeType: "请选择变更类型",
    changeReason: "请填写变更原因",
  });
  assert.equal(
    validateCreateQrStatusChangeForm({
      qrCode: "SIM-YL-1",
      fromStatus: "已入库",
      toStatus: "已入库",
      changeType: "状态纠正",
      changeReason: "状态重复",
    }).toStatus,
    "纠正前状态和纠正后状态不能相同",
  );
  assert.deepEqual(
    validateCreateQrStatusChangeForm({
      qrCode: "SIM-YL-1",
      fromStatus: "已外发",
      toStatus: "已入库",
      changeType: "状态纠正",
      changeReason: "外发误操作",
    }),
    {},
  );
});

test("create and action payloads only include backend-supported fields", () => {
  assert.deepEqual(
    buildCreateQrStatusChangePayload({
      qrCodeId: " qr-1 ",
      qrCode: " SIM-YL-1 ",
      fromStatus: " 已外发 ",
      toStatus: " 已入库 ",
      changeType: " 状态纠正 ",
      changeReason: " 外发误操作 ",
      relatedInventoryReversalRecordId: " rev-1 ",
      relatedInventoryMovementId: " mov-1 ",
      scanEventId: " scan-1 ",
      scanEventConfirmationId: " conf-1 ",
      businessModule: " outsourcing ",
      businessRecordId: " out-1 ",
      businessRecordNoSnapshot: " OUT-202606-001 ",
      reviewDepartment: " 关务 ",
      changedByNameSnapshot: "不应提交",
      remark: " 申请备注 ",
    }),
    {
      qrCodeId: "qr-1",
      qrCode: "SIM-YL-1",
      fromStatus: "已外发",
      toStatus: "已入库",
      changeType: "状态纠正",
      changeReason: "外发误操作",
      relatedInventoryReversalRecordId: "rev-1",
      relatedInventoryMovementId: "mov-1",
      scanEventId: "scan-1",
      scanEventConfirmationId: "conf-1",
      businessModule: "outsourcing",
      businessRecordId: "out-1",
      businessRecordNoSnapshot: "OUT-202606-001",
      reviewDepartment: "关务",
      remark: "申请备注",
    },
  );
  assert.deepEqual(
    buildQrStatusChangeActionPayload("confirm", { reviewDepartment: " 仓库 ", confirmedByNameSnapshot: "不应提交", remark: " 复核通过 " }),
    { reviewDepartment: "仓库", remark: "复核通过" },
  );
  assert.deepEqual(
    buildQrStatusChangeActionPayload("reject", { reviewDepartment: "关务", rejectReason: " 单证不一致 ", remark: " 备注 " }),
    { reviewDepartment: "关务", rejectReason: "单证不一致", remark: "备注" },
  );
  assert.deepEqual(
    buildQrStatusChangeActionPayload("fail", { reviewDepartment: "系统", failureReason: " 状态更新失败 " }),
    { reviewDepartment: "系统", failureReason: "状态更新失败", remark: "" },
  );
  assert.deepEqual(
    buildQrStatusChangeActionPayload("cancel", { reviewDepartment: "业务", cancelReason: " 误建申请 ", remark: "会被取消原因覆盖" }),
    { reviewDepartment: "业务", cancelReason: "误建申请", remark: "误建申请" },
  );
});

test("action forms require reasons for reject, fail and cancel", () => {
  assert.deepEqual(validateQrStatusChangeActionForm("confirm", {}), {});
  assert.equal(validateQrStatusChangeActionForm("reject", {}).rejectReason, "请填写驳回原因");
  assert.equal(validateQrStatusChangeActionForm("fail", {}).failureReason, "请填写失败原因");
  assert.equal(validateQrStatusChangeActionForm("cancel", {}).cancelReason, "请填写取消说明");
});

test("filter payload trims fields and preserves date range", () => {
  assert.deepEqual(
    buildQrStatusChangeFilterPayload({
      keyword: " QSC ",
      qrCode: " sim-yl-1 ",
      objectTypeCode: " YL ",
      fromStatus: " 已外发 ",
      toStatus: " 已入库 ",
      changeType: " 状态纠正 ",
      status: " 待确认 ",
      result: " pending ",
      reviewDepartment: " 关务 ",
      createdAtFrom: "2026-06-01",
      createdAtTo: "2026-06-30",
    }),
    {
      keyword: "QSC",
      qrCode: "SIM-YL-1",
      objectTypeCode: "YL",
      fromStatus: "已外发",
      toStatus: "已入库",
      changeType: "状态纠正",
      status: "待确认",
      result: "pending",
      reviewDepartment: "关务",
      createdAtFrom: "2026-06-01",
      createdAtTo: "2026-06-30",
    },
  );
});

test("CSV export keeps Chinese columns and escapes QR status change records", () => {
  const csv = buildQrStatusChangeCsv([pendingRecord]);
  assert.equal(buildQrStatusChangeCsvFilename(), "qr-status-change-records.csv");
  assert.match(csv, /^﻿状态变更编号,二维码,对象类型,前状态,后状态/);
  assert.match(csv, /QSC-20260621-000001/);
  assert.match(csv, /SIM-YL-20350411-000001/);
  assert.match(csv, /REV-20260621-000001/);
  assert.match(csv, /MOV-ISSUE-OUT-202606-001-item-1/);
  assert.match(csv, /SCAN-20260621-000001/);
  assert.match(csv, /SECONF-20260621-000001/);
  assert.match(csv, /外发加工/);
  assert.match(csv, /"演示备注,含逗号"/);
});

test("boundary text states status effects and explicit non-goals", () => {
  const boundaryText = `${QR_STATUS_CHANGE_BOUNDARY_TIPS.join(" ")} ${QR_STATUS_CHANGE_CONFIRM_BOUNDARY_TEXT}`;
  assert.match(boundaryText, /确认后修改二维码状态/);
  assert.match(boundaryText, /不会生成库存流水/);
  assert.match(boundaryText, /不会重算手册余额/);
  assert.match(boundaryText, /不会自动创建风险事项/);
  assert.match(boundaryText, /不删除扫码记录/);
  assert.match(boundaryText, /库存冲正/);
});
