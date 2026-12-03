import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  SCAN_CONFIRMATION_BOUNDARY_TIPS,
  SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT,
  buildActionPayload,
  buildExportOutboundLinkPayload,
  buildInboundLinkPayload,
  buildOutsourceIssueLinkPayload,
  buildOutsourceReturnLinkPayload,
  buildProductionInputLinkPayload,
  buildProductionOutputLinkPayload,
  buildScanConfirmationCsv,
  buildScanConfirmationCsvFilename,
  buildScanConfirmationFilterPayload,
  canRunInboundLink,
  canRunOutsourceIssueLink,
  canRunOutsourceReturnLink,
  canRunProductionInputLink,
  canRunProductionOutputLink,
  canRunExportOutboundLink,
  getExportOutboundLinkBlockReason,
  getInboundLinkBlockReason,
  getOutsourceIssueLinkBlockReason,
  getOutsourceReturnLinkBlockReason,
  getProductionInputLinkBlockReason,
  getProductionOutputLinkBlockReason,
  canRunConfirmationAction,
  getAllowedConfirmationActions,
  getBusinessModuleLabel,
  getConfirmationResultLabel,
  getConfirmationStatusBadgeClass,
  validateInboundLinkForm,
  validateOutsourceIssueLinkForm,
  validateOutsourceReturnLinkForm,
  validateProductionInputLinkForm,
  validateProductionOutputLinkForm,
  validateExportOutboundLinkForm,
  validateActionForm,
  validateCreateConfirmationForm,
} from "./scan-confirmation-utils.mjs";

const pendingRecord = {
  id: "conf-1",
  confirmationCode: "SECONF-20260620-000001",
  scanEvent: { eventCode: "SCAN-20260620-000002" },
  qrCode: "SIM-YL-20350411-000001",
  actionCode: "inbound",
  actionName: "入库",
  confirmationStatus: "待确认",
  confirmationResult: "pending",
  reviewDepartment: "仓库",
  beforeQrStatus: "已生成",
  afterQrStatus: "已入库",
  inventoryMovementNo: "",
  businessModule: "import",
  businessRecordNoSnapshot: "IMP-202606-001",
  rejectReason: "",
  failureReason: "",
  rollbackNote: "",
  remark: "等待复核",
  createdAt: "2026-06-20T08:00:00.000Z",
};

const confirmedInboundRecord = {
  ...pendingRecord,
  id: "conf-2",
  confirmationStatus: "已确认",
  confirmationResult: "confirmed",
  inventoryMovementId: "",
  inventoryMovementNo: "",
  qrCodeId: "qr-1",
  qrCode: "SIM-YL-20350411-000001",
};

const confirmedOutsourceIssueRecord = {
  ...pendingRecord,
  id: "conf-3",
  actionCode: "outsource_issue",
  actionName: "外发出库",
  confirmationStatus: "已确认",
  confirmationResult: "confirmed",
  inventoryMovementId: "",
  inventoryMovementNo: "",
  qrCodeId: "qr-2",
  qrCode: "SIM-YL-20350411-000002",
  beforeQrStatus: "已入库",
  afterQrStatus: "已外发",
  businessModule: "outsourcing",
  businessRecordId: "out-1",
  businessRecordNoSnapshot: "OUT-202606-001",
};

const confirmedOutsourceReturnRecord = {
  ...pendingRecord,
  id: "conf-4",
  actionCode: "outsource_return",
  actionName: "返还入库",
  confirmationStatus: "已确认",
  confirmationResult: "confirmed",
  inventoryMovementId: "",
  inventoryMovementNo: "",
  qrCodeId: "qr-4",
  qrCode: "SIM-QQT-20350411-000001",
  beforeQrStatus: "已生成",
  afterQrStatus: "已返还",
  businessModule: "outsourcing",
  businessRecordId: "out-1",
  businessRecordNoSnapshot: "OUT-202606-001",
};

const confirmedProductionInputYLRecord = {
  ...pendingRecord,
  id: "conf-5",
  actionCode: "production_issue",
  actionName: "生产领用",
  confirmationStatus: "已确认",
  confirmationResult: "confirmed",
  inventoryMovementId: "",
  inventoryMovementNo: "",
  qrCodeId: "qr-5",
  qrCode: "SIM-YL-20350411-000003",
  beforeQrStatus: "已入库",
  afterQrStatus: "已投料",
  businessModule: "production",
  businessRecordId: "prod-1",
  businessRecordNoSnapshot: "PROD-202606-001",
};

const confirmedProductionInputQQTRecord = {
  ...confirmedProductionInputYLRecord,
  id: "conf-6",
  qrCodeId: "qr-6",
  qrCode: "SIM-QQT-20350411-000002",
  beforeQrStatus: "已返还",
};

const confirmedProductionOutputRecord = {
  ...pendingRecord,
  id: "conf-7",
  actionCode: "production_output",
  actionName: "生产产出",
  confirmationStatus: "已确认",
  confirmationResult: "confirmed",
  inventoryMovementId: "",
  inventoryMovementNo: "",
  qrCodeId: "qr-7",
  qrCode: "SIM-CP-20350411-000001",
  beforeQrStatus: "已生成",
  afterQrStatus: "已成品入库",
  businessModule: "production",
  businessRecordId: "prod-1",
  businessRecordNoSnapshot: "PROD-202606-001",
};

const confirmedExportOutboundRecord = {
  ...pendingRecord,
  id: "conf-8",
  actionCode: "export_outbound",
  actionName: "出口出库",
  confirmationStatus: "已确认",
  confirmationResult: "confirmed",
  inventoryMovementId: "",
  inventoryMovementNo: "",
  qrCodeId: "qr-8",
  qrCode: "SIM-CP-20350411-000002",
  beforeQrStatus: "已成品入库",
  afterQrStatus: "已出口",
  businessModule: "export",
  businessRecordId: "export-1",
  businessRecordNoSnapshot: "EXP-202606-001",
};

test("confirmation labels and badges keep business wording readable", () => {
  assert.equal(getConfirmationResultLabel("pending"), "待处理");
  assert.equal(getConfirmationResultLabel("confirmed"), "已确认");
  assert.equal(getConfirmationResultLabel("rejected"), "已驳回");
  assert.equal(getConfirmationResultLabel("failed"), "确认失败");
  assert.equal(getBusinessModuleLabel("import"), "进口批次");
  assert.equal(getBusinessModuleLabel("qr_state"), "二维码状态");
  assert.equal(getConfirmationStatusBadgeClass("待确认"), "status-badge warning");
  assert.equal(getConfirmationStatusBadgeClass("已确认"), "status-badge success");
  assert.equal(getConfirmationStatusBadgeClass("已驳回"), "status-badge danger");
});

test("allowed actions follow confirmation audit status rules", () => {
  assert.deepEqual(getAllowedConfirmationActions({ confirmationStatus: "待确认" }), ["confirm", "reject", "fail", "cancel"]);
  assert.deepEqual(getAllowedConfirmationActions({ confirmationStatus: "已确认" }), ["fail"]);
  assert.deepEqual(getAllowedConfirmationActions({ confirmationStatus: "已驳回" }), []);
  assert.equal(canRunConfirmationAction({ confirmationStatus: "待确认" }, "confirm"), true);
  assert.equal(canRunConfirmationAction({ confirmationStatus: "已确认" }, "confirm"), false);
  assert.equal(canRunConfirmationAction({ confirmationStatus: "已确认" }, "fail"), true);
  assert.equal(canRunConfirmationAction({ confirmationStatus: "确认失败" }, "fail"), false);
});

test("filter payload trims fields and normalizes QR/action filters", () => {
  assert.deepEqual(
    buildScanConfirmationFilterPayload({
      keyword: " SECONF ",
      qrCode: " sim-yl-20350411-000001 ",
      actionCode: " InBound ",
      confirmationStatus: " 待确认 ",
      confirmationResult: " pending ",
      reviewDepartment: " 仓库 ",
      businessModule: " import ",
      createdAtFrom: "2026-06-01",
      createdAtTo: "2026-06-30",
    }),
    {
      keyword: "SECONF",
      qrCode: "SIM-YL-20350411-000001",
      actionCode: "inbound",
      confirmationStatus: "待确认",
      confirmationResult: "pending",
      reviewDepartment: "仓库",
      businessModule: "import",
      createdAtFrom: "2026-06-01",
      createdAtTo: "2026-06-30",
    },
  );
});

test("create and action forms validate required audit fields", () => {
  assert.deepEqual(validateCreateConfirmationForm({ scanEventId: "" }), { scanEventId: "请选择扫码事件或填写扫码事件 ID" });
  assert.deepEqual(validateCreateConfirmationForm({ scanEventId: "scan-1" }), {});
  assert.deepEqual(validateActionForm("confirm", { reviewDepartment: "仓库" }), {});
  assert.deepEqual(validateActionForm("reject", { rejectReason: "" }), { rejectReason: "请填写驳回原因" });
  assert.deepEqual(validateActionForm("fail", { failureReason: "" }), { failureReason: "请填写失败原因" });
  assert.deepEqual(validateActionForm("cancel", { cancelReason: "" }), { cancelReason: "请填写取消说明" });
});

test("action payloads keep confirmation-only boundaries and required reasons", () => {
  assert.deepEqual(buildActionPayload("confirm", { reviewDepartment: " 仓库 ", remark: " 已复核 " }), {
    reviewDepartment: "仓库",
    remark: "已复核",
  });
  assert.deepEqual(buildActionPayload("reject", { reviewDepartment: " 关务 ", rejectReason: " 状态不匹配 ", remark: "" }), {
    reviewDepartment: "关务",
    rejectReason: "状态不匹配",
    remark: "",
  });
  assert.deepEqual(buildActionPayload("fail", { failureReason: " 库存联动失败 " }), {
    reviewDepartment: "",
    failureReason: "库存联动失败",
    remark: "",
  });
  assert.deepEqual(buildActionPayload("cancel", { cancelReason: " 误建记录 " }), {
    reviewDepartment: "",
    cancelReason: "误建记录",
    remark: "误建记录",
  });
});

test("CSV export keeps Chinese columns, status labels and escaped values", () => {
  const csv = buildScanConfirmationCsv([
    {
      ...pendingRecord,
      remark: "等待仓库,关务复核",
      confirmedBy: { name: "管理员" },
      confirmedAt: "2026-06-20T09:00:00.000Z",
    },
  ]);

  assert.equal(buildScanConfirmationCsvFilename(), "scan-event-confirmations.csv");
  assert.ok(csv.startsWith("\uFEFF确认编号,扫码事件,二维码编号"));
  assert.match(csv, /SECONF-20260620-000001/);
  assert.match(csv, /进口批次/);
  assert.match(csv, /待处理/);
  assert.match(csv, /"等待仓库,关务复核"/);
});

test("inbound link action only appears for confirmed YL inbound records without inventory links", () => {
  assert.equal(canRunInboundLink(confirmedInboundRecord), true);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, confirmationStatus: "待确认" }), false);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, confirmationResult: "pending" }), false);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, actionCode: "outsource_issue" }), false);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, qrCode: "SIM-CP-20350411-000001" }), false);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, qrCode: "SIM-TP-20350411-000001" }), false);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, inventoryMovementId: "move-1" }), false);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, qrCode: "", qrCodeId: "" }), false);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, beforeQrStatus: "已入库" }), false);
  assert.equal(canRunInboundLink({ ...confirmedInboundRecord, beforeQrStatus: "冻结" }), false);

  assert.match(getInboundLinkBlockReason({ ...confirmedInboundRecord, qrCode: "SIM-TP-20350411-000001" }), /托盘\/吨袋容器码暂不支持/);
  assert.match(getInboundLinkBlockReason({ ...confirmedInboundRecord, inventoryMovementNo: "INV-001" }), /已关联库存流水/);
  assert.match(getInboundLinkBlockReason({ ...confirmedInboundRecord, beforeQrStatus: "已作废" }), /二维码状态不允许/);
});

test("inbound link form requires explicit confirmation and payload omits empty optional fields", () => {
  assert.deepEqual(validateInboundLinkForm({ confirmedInboundLink: false }), {
    confirmedInboundLink: "请先确认本次为原料入库联动",
  });
  assert.deepEqual(validateInboundLinkForm({ confirmedInboundLink: true }), {});
  assert.deepEqual(
    buildInboundLinkPayload({
      reviewDepartment: " 仓库 ",
      stockLocation: " 原料仓-A01 ",
      remark: " 扫码确认后联动进口入库 ",
      confirmedInboundLink: true,
    }),
    {
      reviewDepartment: "仓库",
      stockLocation: "原料仓-A01",
      remark: "扫码确认后联动进口入库",
    },
  );
  assert.deepEqual(buildInboundLinkPayload({ reviewDepartment: "仓库", stockLocation: "", remark: "" }), {
    reviewDepartment: "仓库",
  });
});

test("outsource issue link action only appears for confirmed YL outsource issue records without inventory links", () => {
  assert.equal(canRunOutsourceIssueLink(confirmedOutsourceIssueRecord), true);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, confirmationStatus: "待确认" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, confirmationResult: "pending" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, actionCode: "inbound" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, qrCode: "SIM-CP-20350411-000001" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, qrCode: "SIM-TP-20350411-000001" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, beforeQrStatus: "已生成" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, beforeQrStatus: "已外发" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, inventoryMovementId: "move-1" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, qrCode: "", qrCodeId: "" }), false);
  assert.equal(canRunOutsourceIssueLink({ ...confirmedOutsourceIssueRecord, confirmationStatus: "确认失败" }), false);

  assert.match(getOutsourceIssueLinkBlockReason({ ...confirmedOutsourceIssueRecord, qrCode: "SIM-TP-20350411-000001" }), /托盘\/吨袋容器码暂不支持/);
  assert.match(getOutsourceIssueLinkBlockReason({ ...confirmedOutsourceIssueRecord, beforeQrStatus: "已生成" }), /必须为已入库/);
  assert.match(getOutsourceIssueLinkBlockReason({ ...confirmedOutsourceIssueRecord, inventoryMovementNo: "INV-001" }), /已关联库存流水/);
});

test("outsource issue link form requires explicit confirmation and payload omits empty optional fields", () => {
  assert.deepEqual(validateOutsourceIssueLinkForm({ confirmedOutsourceIssueLink: false }), {
    confirmedOutsourceIssueLink: "请先确认本次为外发出库联动",
  });
  assert.deepEqual(validateOutsourceIssueLinkForm({ confirmedOutsourceIssueLink: true }), {});
  assert.deepEqual(
    buildOutsourceIssueLinkPayload({
      outsourcingOrderId: " out-1 ",
      issueItemId: " issue-1 ",
      reviewDepartment: " 仓库 ",
      stockLocation: " 原料仓-A01 ",
      remark: " 扫码确认后联动外发出库 ",
      confirmedOutsourceIssueLink: true,
    }),
    {
      outsourcingOrderId: "out-1",
      issueItemId: "issue-1",
      reviewDepartment: "仓库",
      stockLocation: "原料仓-A01",
      remark: "扫码确认后联动外发出库",
    },
  );
  assert.deepEqual(
    buildOutsourceIssueLinkPayload({
      outsourcingOrderId: "",
      issueItemId: "",
      reviewDepartment: "仓库",
      stockLocation: "",
      remark: "",
    }),
    {
      reviewDepartment: "仓库",
    },
  );
});

test("outsource return link action only appears for confirmed QQT return records without inventory links", () => {
  assert.equal(canRunOutsourceReturnLink(confirmedOutsourceReturnRecord), true);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, confirmationStatus: "待确认" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, confirmationResult: "pending" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, actionCode: "outsource_issue" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, qrCode: "SIM-YL-20350411-000001" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, qrCode: "SIM-TP-20350411-000001" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, qrCode: "SIM-CP-20350411-000001" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, qrCode: "SIM-BHG-20350411-000001" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, beforeQrStatus: "已入库" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, beforeQrStatus: "已返还" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, beforeQrStatus: "已作废" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, beforeQrStatus: "冻结" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, inventoryMovementId: "move-1" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, qrCode: "", qrCodeId: "" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, confirmationStatus: "确认失败" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, confirmationStatus: "已驳回" }), false);
  assert.equal(canRunOutsourceReturnLink({ ...confirmedOutsourceReturnRecord, confirmationStatus: "已取消" }), false);

  assert.match(getOutsourceReturnLinkBlockReason({ ...confirmedOutsourceReturnRecord, qrCode: "SIM-YL-20350411-000001" }), /不使用外发原料 YL 码/);
  assert.match(getOutsourceReturnLinkBlockReason({ ...confirmedOutsourceReturnRecord, qrCode: "SIM-TP-20350411-000001" }), /托盘\/吨袋容器码暂不支持/);
  assert.match(getOutsourceReturnLinkBlockReason({ ...confirmedOutsourceReturnRecord, qrCode: "SIM-CP-20350411-000001" }), /CP 成品码第一版不支持/);
  assert.match(getOutsourceReturnLinkBlockReason({ ...confirmedOutsourceReturnRecord, qrCode: "SIM-BHG-20350411-000001" }), /不是 QQT 前驱体\/中间品二维码/);
  assert.match(getOutsourceReturnLinkBlockReason({ ...confirmedOutsourceReturnRecord, beforeQrStatus: "已入库" }), /必须为已生成/);
  assert.match(getOutsourceReturnLinkBlockReason({ ...confirmedOutsourceReturnRecord, inventoryMovementNo: "INV-001" }), /已关联库存流水/);
});

test("outsource return link form requires explicit confirmation and payload omits empty optional fields", () => {
  assert.deepEqual(validateOutsourceReturnLinkForm({ confirmedOutsourceReturnLink: false }), {
    confirmedOutsourceReturnLink: "请先确认本次为返还入库联动",
  });
  assert.deepEqual(validateOutsourceReturnLinkForm({ confirmedOutsourceReturnLink: true }), {});
  assert.deepEqual(
    buildOutsourceReturnLinkPayload({
      outsourcingOrderId: " out-1 ",
      returnItemId: " return-1 ",
      reviewDepartment: " 仓库 ",
      inboundLocation: " 返还仓-B01 ",
      remark: " 扫码确认后联动返还入库 ",
      confirmedOutsourceReturnLink: true,
    }),
    {
      outsourcingOrderId: "out-1",
      returnItemId: "return-1",
      reviewDepartment: "仓库",
      inboundLocation: "返还仓-B01",
      remark: "扫码确认后联动返还入库",
    },
  );
  assert.deepEqual(
    buildOutsourceReturnLinkPayload({
      outsourcingOrderId: "",
      returnItemId: "",
      reviewDepartment: "仓库",
      inboundLocation: "",
      remark: "",
    }),
    {
      reviewDepartment: "仓库",
    },
  );
});

test("production input link action only appears for confirmed YL inbound or QQT returned records without inventory links", () => {
  assert.equal(canRunProductionInputLink(confirmedProductionInputYLRecord), true);
  assert.equal(canRunProductionInputLink(confirmedProductionInputQQTRecord), true);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, confirmationStatus: "待确认" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, confirmationResult: "pending" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, actionCode: "outsource_return" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, beforeQrStatus: "已生成" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, beforeQrStatus: "已返还" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, beforeQrStatus: "已投料" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputQQTRecord, beforeQrStatus: "已生成" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputQQTRecord, beforeQrStatus: "已入库" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputQQTRecord, beforeQrStatus: "已投料" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, qrCode: "SIM-TP-20350411-000001" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, qrCode: "SIM-CP-20350411-000001" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, qrCode: "SIM-BHG-20350411-000001" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, qrCode: "SIM-FCP-20350411-000001" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, inventoryMovementId: "move-1" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, qrCode: "", qrCodeId: "" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, confirmationStatus: "确认失败" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, confirmationStatus: "已驳回" }), false);
  assert.equal(canRunProductionInputLink({ ...confirmedProductionInputYLRecord, confirmationStatus: "已取消" }), false);

  assert.match(getProductionInputLinkBlockReason({ ...confirmedProductionInputYLRecord, qrCode: "SIM-TP-20350411-000001" }), /托盘\/吨袋容器码暂不支持/);
  assert.match(getProductionInputLinkBlockReason({ ...confirmedProductionInputYLRecord, qrCode: "SIM-CP-20350411-000001" }), /成品码不能作为生产投入领用/);
  assert.match(getProductionInputLinkBlockReason({ ...confirmedProductionInputYLRecord, qrCode: "SIM-BHG-20350411-000001" }), /不合格品\/副产品码第一版不参与/);
  assert.match(getProductionInputLinkBlockReason({ ...confirmedProductionInputYLRecord, qrCode: "SIM-FCP-20350411-000001" }), /不合格品\/副产品码第一版不参与/);
  assert.match(getProductionInputLinkBlockReason({ ...confirmedProductionInputYLRecord, beforeQrStatus: "已生成" }), /YL 原料二维码当前状态必须为已入库/);
  assert.match(getProductionInputLinkBlockReason({ ...confirmedProductionInputYLRecord, beforeQrStatus: "已投料" }), /YL 原料二维码当前状态必须为已入库/);
  assert.match(getProductionInputLinkBlockReason({ ...confirmedProductionInputQQTRecord, beforeQrStatus: "已入库" }), /QQT 前驱体\/中间品二维码当前状态必须为已返还/);
  assert.match(getProductionInputLinkBlockReason({ ...confirmedProductionInputYLRecord, inventoryMovementNo: "INV-001" }), /已关联库存流水/);
});

test("production input link form requires explicit confirmation and payload omits empty optional fields", () => {
  assert.deepEqual(validateProductionInputLinkForm({ confirmedProductionInputLink: false }), {
    confirmedProductionInputLink: "请先确认本次为生产领用联动",
  });
  assert.deepEqual(validateProductionInputLinkForm({ confirmedProductionInputLink: true }), {});
  assert.deepEqual(
    buildProductionInputLinkPayload({
      productionRecordId: " prod-1 ",
      inputItemId: " input-1 ",
      reviewDepartment: " 生产 ",
      sourceStockLocation: " 投料仓-A01 ",
      remark: " 扫码确认后联动生产领用 ",
      confirmedProductionInputLink: true,
    }),
    {
      productionRecordId: "prod-1",
      inputItemId: "input-1",
      reviewDepartment: "生产",
      sourceStockLocation: "投料仓-A01",
      remark: "扫码确认后联动生产领用",
    },
  );
  assert.deepEqual(
    buildProductionInputLinkPayload({
      productionRecordId: "",
      inputItemId: "",
      reviewDepartment: "生产",
      sourceStockLocation: "",
      remark: "",
    }),
    {
      reviewDepartment: "生产",
    },
  );
});

test("production output link action only appears for confirmed CP generated records without inventory links", () => {
  assert.equal(canRunProductionOutputLink(confirmedProductionOutputRecord), true);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, confirmationStatus: "待确认" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, confirmationResult: "pending" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, actionCode: "production_issue" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, beforeQrStatus: "已入库" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, beforeQrStatus: "已成品入库" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, beforeQrStatus: "已投料" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, beforeQrStatus: "已出口" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, beforeQrStatus: "已作废" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, beforeQrStatus: "冻结" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, qrCode: "SIM-YL-20350411-000001" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, qrCode: "SIM-QQT-20350411-000001" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, qrCode: "SIM-TP-20350411-000001" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, qrCode: "SIM-BHG-20350411-000001" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, qrCode: "SIM-FCP-20350411-000001" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, inventoryMovementId: "move-1" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, qrCode: "", qrCodeId: "" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, confirmationStatus: "确认失败" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, confirmationStatus: "已驳回" }), false);
  assert.equal(canRunProductionOutputLink({ ...confirmedProductionOutputRecord, confirmationStatus: "已取消" }), false);

  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, qrCode: "SIM-YL-20350411-000001" }), /原料码不能作为生产产出入库对象/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, qrCode: "SIM-QQT-20350411-000001" }), /前驱体\/中间品码第一版不作为生产产出入库对象/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, qrCode: "SIM-TP-20350411-000001" }), /托盘\/吨袋容器码暂不支持/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, qrCode: "SIM-BHG-20350411-000001" }), /不合格品\/副产品码第一版不参与/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, qrCode: "SIM-FCP-20350411-000001" }), /不合格品\/副产品码第一版不参与/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, beforeQrStatus: "已入库" }), /CP 成品二维码当前状态必须为已生成/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, beforeQrStatus: "已成品入库" }), /CP 成品二维码当前状态必须为已生成/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, beforeQrStatus: "已出口" }), /CP 成品二维码当前状态必须为已生成/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, beforeQrStatus: "冻结" }), /CP 成品二维码当前状态必须为已生成/);
  assert.match(getProductionOutputLinkBlockReason({ ...confirmedProductionOutputRecord, inventoryMovementNo: "INV-001" }), /已关联库存流水/);
});

test("production output link form requires explicit confirmation and payload omits empty optional fields", () => {
  assert.deepEqual(validateProductionOutputLinkForm({ confirmedProductionOutputLink: false }), {
    confirmedProductionOutputLink: "请先确认本次为生产产出联动",
  });
  assert.deepEqual(validateProductionOutputLinkForm({ confirmedProductionOutputLink: true }), {});
  assert.deepEqual(
    buildProductionOutputLinkPayload({
      productionRecordId: " prod-1 ",
      outputItemId: " output-1 ",
      reviewDepartment: " 仓库 ",
      inboundLocation: " 成品仓-A01 ",
      remark: " 扫码确认后联动生产产出入库 ",
      confirmedProductionOutputLink: true,
    }),
    {
      productionRecordId: "prod-1",
      outputItemId: "output-1",
      reviewDepartment: "仓库",
      inboundLocation: "成品仓-A01",
      remark: "扫码确认后联动生产产出入库",
    },
  );
  assert.deepEqual(
    buildProductionOutputLinkPayload({
      productionRecordId: "",
      outputItemId: "",
      reviewDepartment: "仓库",
      inboundLocation: "",
      remark: "",
    }),
    {
      reviewDepartment: "仓库",
    },
  );
});

test("export outbound link action only appears for confirmed CP finished-product records without inventory links", () => {
  assert.equal(canRunExportOutboundLink(confirmedExportOutboundRecord), true);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, confirmationStatus: "待确认" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, confirmationResult: "pending" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, actionCode: "production_output" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, beforeQrStatus: "已生成" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, beforeQrStatus: "已入库" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, beforeQrStatus: "已出口" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, beforeQrStatus: "已作废" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, beforeQrStatus: "冻结" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, qrCode: "SIM-YL-20350411-000001" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, qrCode: "SIM-QQT-20350411-000001" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, qrCode: "SIM-TP-20350411-000001" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, qrCode: "SIM-BHG-20350411-000001" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, qrCode: "SIM-FCP-20350411-000001" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, inventoryMovementId: "move-1" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, qrCode: "", qrCodeId: "" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, confirmationStatus: "确认失败" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, confirmationStatus: "已驳回" }), false);
  assert.equal(canRunExportOutboundLink({ ...confirmedExportOutboundRecord, confirmationStatus: "已取消" }), false);

  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, qrCode: "SIM-YL-20350411-000001" }), /原料码不能作为出口成品出库对象/);
  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, qrCode: "SIM-QQT-20350411-000001" }), /前驱体\/中间品码不能直接作为最终出口成品/);
  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, qrCode: "SIM-TP-20350411-000001" }), /托盘\/吨袋容器码暂不支持/);
  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, qrCode: "SIM-BHG-20350411-000001" }), /不合格品\/副产品码第一版不参与/);
  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, qrCode: "SIM-FCP-20350411-000001" }), /不合格品\/副产品码第一版不参与/);
  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, beforeQrStatus: "已生成" }), /CP 成品二维码当前状态必须为已成品入库/);
  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, beforeQrStatus: "已出口" }), /CP 成品二维码当前状态必须为已成品入库/);
  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, beforeQrStatus: "冻结" }), /CP 成品二维码当前状态必须为已成品入库/);
  assert.match(getExportOutboundLinkBlockReason({ ...confirmedExportOutboundRecord, inventoryMovementNo: "INV-001" }), /已关联库存流水/);
});

test("export outbound link form requires explicit confirmation and payload omits empty optional fields", () => {
  assert.deepEqual(validateExportOutboundLinkForm({ confirmedExportOutboundLink: false }), {
    confirmedExportOutboundLink: "请先确认本次为出口出库联动",
  });
  assert.deepEqual(validateExportOutboundLinkForm({ confirmedExportOutboundLink: true }), {});
  assert.deepEqual(
    buildExportOutboundLinkPayload({
      exportBatchId: " export-1 ",
      exportBatchItemId: " export-item-1 ",
      reviewDepartment: " 关务 ",
      remark: " 扫码确认后联动出口出库 ",
      confirmedExportOutboundLink: true,
    }),
    {
      exportBatchId: "export-1",
      exportBatchItemId: "export-item-1",
      reviewDepartment: "关务",
      remark: "扫码确认后联动出口出库",
    },
  );
  assert.deepEqual(
    buildExportOutboundLinkPayload({
      exportBatchId: "",
      exportBatchItemId: "",
      reviewDepartment: "仓库",
      remark: "",
    }),
    {
      reviewDepartment: "仓库",
    },
  );
});

test("boundary tips explain the limited YL inbound, issue, QQT return, production input, output and export links", () => {
  const text = SCAN_CONFIRMATION_BOUNDARY_TIPS.join(" ");
  assert.match(text, /仅支持已确认 YL 原料扫码的入库联动/);
  assert.match(text, /仅支持已确认 YL 原料扫码的外发出库联动/);
  assert.match(text, /仅支持已确认 QQT 前驱体\/中间品扫码的返还入库联动/);
  assert.match(text, /仅支持已确认 YL 已入库原料码或 QQT 已返还前驱体\/中间品码的生产领用联动/);
  assert.match(text, /仅支持已确认 CP 已生成成品码的生产产出联动/);
  assert.match(text, /仅支持已确认 CP 已成品入库成品码的出口出库联动/);
  assert.match(text, /外发出库是库存减少动作/);
  assert.match(text, /返还入库会增加库存并影响手册余额/);
  assert.match(text, /生产领用是库存减少动作/);
  assert.match(text, /生产产出是库存增加动作/);
  assert.match(text, /出口出库是库存减少动作/);
  assert.match(text, /不自动确认报关、出口完成或单证状态/);
  assert.match(text, /不执行 PDA 扫码/);
  assert.match(text, /只是人工复核扫码确认记录/);
  assert.match(SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT, /生成进口入库库存流水/);
  assert.match(SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT, /重算手册余额/);
  assert.match(SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT, /更新二维码状态/);
  assert.match(SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT, /仅支持 YL/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT, /生成外发出库库存流水/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT, /重算手册余额/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT, /更新二维码状态为已外发/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT, /库存减少动作/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT, /issueItemId/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT, /仅支持 YL/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT, /不支持 TP/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT, /生成外发返还入库库存流水/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT, /重算手册余额/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT, /更新 QQT 二维码状态为已返还/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT, /第一版仅支持 QQT/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT, /不使用外发 YL 原料码/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT, /不支持 TP/);
  assert.match(SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT, /不支持 CP/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /生成生产领用出库库存流水/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /重算手册余额/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /二维码状态更新为已投料/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /仅支持 YL 已入库/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /QQT 已返还/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /不支持 TP/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /CP 成品码/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /不会自动生成生产产出/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT, /出口/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT, /生成生产产出入库库存流水/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT, /重算手册余额/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT, /CP 二维码状态更新为已成品入库/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT, /仅支持 CP 已生成/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT, /不支持 YL 原料码/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT, /QQT 前驱体\/中间品码/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT, /TP 容器码/);
  assert.match(SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT, /不会自动生成生产领用或出口记录/);
  assert.match(SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT, /生成出口出库库存流水/);
  assert.match(SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT, /重算手册余额/);
  assert.match(SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT, /CP 二维码状态更新为已出口/);
  assert.match(SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT, /仅支持 CP 已成品入库/);
  assert.match(SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT, /不支持 YL 原料码/);
  assert.match(SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT, /QQT 前驱体\/中间品码/);
  assert.match(SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT, /TP 容器码/);
  assert.match(SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT, /不会自动确认报关、出口完成或单证状态/);
});

test("production input modal copy explains input item selection and excludes output or export actions", () => {
  const pageSource = readFileSync(new URL("./ScanConfirmationManagementPage.jsx", import.meta.url), "utf8");
  assert.match(pageSource, /同一物料\/产品多条投入明细时填写 inputItemId/);
  assert.match(pageSource, /我确认本次为生产领用联动，不是生产产出、成品入库或出口动作/);
  assert.match(pageSource, /生产领用联动完成：已生成生产领用出库库存流水、重算手册余额，并更新二维码状态为已投料/);
});

test("production output modal copy explains output item selection and excludes input or export actions", () => {
  const pageSource = readFileSync(new URL("./ScanConfirmationManagementPage.jsx", import.meta.url), "utf8");
  assert.match(pageSource, /同一产品多条产出明细时填写 outputItemId/);
  assert.match(pageSource, /我确认本次为生产产出联动，不是生产领用、出口出库或报关动作/);
  assert.match(pageSource, /生产产出联动完成：已生成生产产出入库库存流水、重算手册余额，并更新 CP 二维码状态为已成品入库/);
});

test("export outbound modal copy explains export item selection and excludes declaration or document actions", () => {
  const pageSource = readFileSync(new URL("./ScanConfirmationManagementPage.jsx", import.meta.url), "utf8");
  assert.match(pageSource, /同一产品多条出口明细时填写 exportBatchItemId/);
  assert.match(pageSource, /我确认本次为出口出库联动，不是报关确认、出口完成或单证状态维护/);
  assert.match(pageSource, /出口出库联动完成：已生成出口出库库存流水（库存减少）、重算手册余额，并更新 CP 二维码状态为已出口/);
});
