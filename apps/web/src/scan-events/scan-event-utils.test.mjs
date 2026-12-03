import assert from "node:assert/strict";
import test from "node:test";

import {
  SCAN_EVENT_BOUNDARY_TIPS,
  buildScanEventCsv,
  buildScanEventCsvFilename,
  buildScanEventFilterPayload,
  getScanEventActionLabel,
  getScanEventResultBadgeClass,
  getScanEventResultLabel,
  getScanEventSourceLabel,
} from "./scan-event-utils.mjs";

test("scan event labels keep business wording readable", () => {
  assert.equal(getScanEventActionLabel("production_issue"), "生产领用 / 投料");
  assert.equal(getScanEventResultLabel("pending_confirmation"), "待确认");
  assert.equal(getScanEventSourceLabel("api_test"), "接口测试");
  assert.equal(getScanEventResultBadgeClass("success"), "status-badge success");
  assert.equal(getScanEventResultBadgeClass("failed"), "status-badge danger");
  assert.equal(getScanEventResultBadgeClass("pending_confirmation"), "status-badge warning");
});

test("scan event filter payload trims and normalizes fields", () => {
  assert.deepEqual(
    buildScanEventFilterPayload({
      keyword: " 原料 ",
      qrCode: " sim-yl-20350411-000001 ",
      objectTypeCode: " yl ",
      actionCode: " inbound ",
      resultStatus: " pending_confirmation ",
      confirmationStatus: " 待确认 ",
      ruleMatched: " true ",
      isInventoryImpact: " true ",
      sourceModule: " pda ",
      location: " 原料仓 ",
      deviceCode: " PDA-001 ",
      scannedAtFrom: " 2026-06-01 ",
      scannedAtTo: " 2026-06-30 ",
    }),
    {
      keyword: "原料",
      qrCode: "SIM-YL-20350411-000001",
      objectTypeCode: "YL",
      actionCode: "inbound",
      resultStatus: "pending_confirmation",
      confirmationStatus: "待确认",
      ruleMatched: "true",
      isInventoryImpact: "true",
      sourceModule: "pda",
      location: "原料仓",
      deviceCode: "PDA-001",
      scannedAtFrom: "2026-06-01",
      scannedAtTo: "2026-06-30",
    },
  );
});

test("scan event CSV keeps Chinese columns and escapes values", () => {
  const csv = buildScanEventCsv([
    {
      eventCode: "SCAN-20260620-000001",
      qrCode: "SIM-YL-20350411-000001",
      objectTypeCode: "YL",
      objectTypeName: "原料",
      objectCategory: "物料对象",
      actionCode: "inbound",
      actionName: "入库",
      beforeStatus: "已生成",
      afterStatus: "已入库",
      ruleMatched: true,
      resultStatus: "pending_confirmation",
      isInventoryImpact: true,
      confirmationStatus: "待确认",
      sourceModule: "web",
      businessNode: "原料入库",
      location: "原料仓",
      deviceCode: "PDA-001",
      deviceName: "仓库手持终端",
      operator: { name: "系统管理员" },
      importBatch: { importBatchNo: "IMP-202606-001" },
      material: { code: "MAT-NI-001", name: "硫酸镍" },
      manual: { manualNo: "E123456789" },
      scannedAt: "2026-06-20T08:00:00.000Z",
      resultMessage: "等待仓库确认, 只记录扫码流水",
      remark: "含逗号, 需要转义",
    },
  ]);

  assert.equal(buildScanEventCsvFilename(), "scan-events.csv");
  assert.ok(csv.startsWith("\uFEFF扫码流水号,二维码编号"));
  assert.match(csv, /待确认/);
  assert.match(csv, /是/);
  assert.match(csv, /"等待仓库确认, 只记录扫码流水"/);
  assert.match(csv, /"含逗号, 需要转义"/);
});

test("scan event boundary tips exclude execution features", () => {
  const text = SCAN_EVENT_BOUNDARY_TIPS.join(" ");
  assert.match(text, /事实记录层/);
  assert.match(text, /不做 PDA/);
  assert.match(text, /不生成库存流水/);
  assert.match(text, /不改变库存/);
  assert.match(text, /不改变二维码状态/);
  assert.match(text, /不执行业务动作/);
  assert.match(text, /不自动创建风险事项/);
});
