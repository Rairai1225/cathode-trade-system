import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  LABEL_PRINT_RECORD_BOUNDARY_NOTICE,
  LABEL_PRINT_RECORD_DETAIL_ACTIONS,
  LABEL_PRINT_RECORD_DETAIL_BOUNDARY_NOTICE,
  LABEL_PRINT_RECORD_DETAIL_EFFECTIVE_ERROR_TEXT,
  LABEL_PRINT_RECORD_EFFECTIVE_BOUNDARY_TEXT,
  LABEL_PRINT_RECORD_AUDIT_BOUNDARY_NOTICE,
  LABEL_PRINT_RECORD_AUDIT_EMPTY_TEXT,
  LABEL_PRINT_RECORD_AUDIT_ERROR_TEXT,
  LABEL_PRINT_RECORD_AUDIT_FORBIDDEN_TEXT,
  LABEL_PRINT_RECORD_EMPTY_TEXT,
  LABEL_PRINT_RECORD_ERROR_TEXT,
  LABEL_PRINT_RECORD_LIST_ACTIONS,
  LABEL_PRINT_REPRINT_SUCCESS_TEXT,
  LABEL_PRINT_VOID_SUCCESS_TEXT,
  createEmptyLabelPrintReprintForm,
  createEmptyLabelPrintVoidForm,
  buildLabelPrintRecordDetailRoute,
  buildLabelPrintRecordEffectiveNotice,
  buildLabelPrintRecordQuery,
  buildLabelPrintAuditQuery,
  formatLabelPrintRecordBoolean,
  formatLabelPrintAuditAction,
  formatLabelPrintAuditResult,
  formatLabelPrintRecordWeight,
  formatLabelPrintResult,
  formatLabelVoidStatus,
  generateLabelPrintReprintClientRequestId,
  getLabelPrintRecordEffectiveStatus,
  getLabelPrintReprintAvailability,
  getLabelPrintVoidAvailability,
  formatLabelPrintRecordEffectiveListStatus,
  mapLabelPrintAuditRows,
  mapLabelPrintReprintFormToPayload,
  mapLabelPrintVoidFormToPayload,
  normalizeLabelPrintAuditError,
  mapLabelPrintRecordDetail,
  mapLabelPrintRecordRow,
  validateLabelPrintReprintForm,
  validateLabelPrintVoidForm,
} from "./label-print-record-utils.mjs";

test("label print record query only uses backend-supported list filters", () => {
  assert.equal(
    buildLabelPrintRecordQuery({
      qrCode: " SIM-YL-20350411-000002 ",
      printResult: " success ",
      objectTypeCode: " yl ",
      dateFrom: "2026-07-01",
      dateTo: "2026-07-07",
      page: 2,
      pageSize: 20,
      keyword: "ignored",
    }),
    "?qrCode=SIM-YL-20350411-000002&printResult=success&objectTypeCode=YL&dateFrom=2026-07-01&dateTo=2026-07-07&page=2&pageSize=20",
  );
});

test("label print record labels keep print facts business-readable", () => {
  assert.equal(formatLabelPrintResult("pending"), "待打印");
  assert.equal(formatLabelPrintResult("printing"), "打印中");
  assert.equal(formatLabelPrintResult("success"), "打印成功");
  assert.equal(formatLabelPrintResult("failed"), "打印失败");
  assert.equal(formatLabelPrintResult("cancelled"), "已取消");
  assert.equal(formatLabelPrintResult("voided"), "已作废");
  assert.equal(formatLabelPrintResult("SUCCESS"), "打印成功");
  assert.equal(formatLabelPrintResult("custom"), "custom");

  assert.equal(formatLabelVoidStatus("none"), "未作废");
  assert.equal(formatLabelVoidStatus("requested"), "作废申请中");
  assert.equal(formatLabelVoidStatus("voided"), "已作废");
  assert.equal(formatLabelVoidStatus("VOIDED"), "已作废");
  assert.equal(formatLabelVoidStatus("custom"), "custom");

  assert.equal(formatLabelPrintRecordBoolean(true), "是");
  assert.equal(formatLabelPrintRecordBoolean(false), "否");
  assert.equal(formatLabelPrintRecordWeight("1000", "kg"), "1000 kg");
  assert.equal(formatLabelPrintRecordWeight(null, "kg"), "-");
});

test("label print record row mapping keeps the list read-only and traceable", () => {
  const row = mapLabelPrintRecordRow({
    id: "lpr-1",
    recordNo: "LPR-20260707-000001",
    qrCode: "SIM-YL-20350411-000002",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    itemNameSnapshot: "硫酸镍",
    batchNoSnapshot: "IMP-202606-001",
    netWeightSnapshot: "1000",
    unitSnapshot: "kg",
    manualNoSnapshot: "E123456789",
    locationSnapshot: "原料仓",
    printResult: "success",
    isReprint: false,
    voidStatus: "none",
    printMode: "PDA",
    printerType: "K319",
    printerDeviceName: "K319-A",
    templateCode: "K319_HORIZONTAL_MATERIAL_LABEL",
    templateVersion: "v1.0.0",
  });

  assert.equal(row.recordNo, "LPR-20260707-000001");
  assert.equal(row.qrCode, "SIM-YL-20350411-000002");
  assert.equal(row.objectLabel, "YL / 原料");
  assert.equal(row.printResultLabel, "打印成功");
  assert.equal(row.isReprintLabel, "否");
  assert.equal(row.voidStatusLabel, "未作废");
  assert.equal(row.effectiveStatusLabel, "详情页确认");
  assert.equal(row.printerLabel, "K319 / K319-A");
  assert.equal(row.templateLabel, "K319_HORIZONTAL_MATERIAL_LABEL / v1.0.0");
});

test("label print record list copy states read-only boundaries", () => {
  assert.match(LABEL_PRINT_RECORD_BOUNDARY_NOTICE, /不代表入库/);
  assert.match(LABEL_PRINT_RECORD_BOUNDARY_NOTICE, /不代表扫码确认/);
  assert.match(LABEL_PRINT_RECORD_BOUNDARY_NOTICE, /不生成库存流水/);
  assert.match(LABEL_PRINT_RECORD_BOUNDARY_NOTICE, /测试打印不会出现在本页/);
  assert.equal(LABEL_PRINT_RECORD_EMPTY_TEXT, "暂无正式打印记录。测试打印不会显示在这里。");
  assert.equal(LABEL_PRINT_RECORD_ERROR_TEXT, "打印记录加载失败，请检查后端服务或稍后重试。");
});

test("label print record list exposes no write or inventory actions", () => {
  assert.deepEqual(LABEL_PRINT_RECORD_LIST_ACTIONS, []);
});

test("label print record detail route and mapping keep print facts readable", () => {
  assert.equal(buildLabelPrintRecordDetailRoute("lpr-1"), "p1-label-print-records/lpr-1");
  assert.equal(buildLabelPrintRecordDetailRoute("lpr/1"), "p1-label-print-records/lpr%2F1");

  const detail = mapLabelPrintRecordDetail({
    id: "lpr-1",
    recordNo: "LPR-20260707-000001",
    qrCode: "SIM-YL-20350411-000002",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    objectCode: "",
    itemNameSnapshot: "硫酸镍",
    batchNoSnapshot: "IMP-202606-001",
    netWeightSnapshot: "1000",
    unitSnapshot: "kg",
    manualNoSnapshot: "E123456789",
    locationSnapshot: "原料仓",
    printResult: "success",
    printMode: "PDA",
    printerType: "K319",
    printerDeviceName: "K319-A",
    printerMacAddress: "AA:BB:CC",
    printCopyNo: 1,
    templateCode: "K319_HORIZONTAL_MATERIAL_LABEL",
    templateVersion: "v1.0.0",
    clientRequestId: "PDA-PRINT-20260707120000-a1b2",
    deviceSessionId: "",
    isReprint: false,
    voidStatus: "none",
  });

  assert.equal(detail.recordNo, "LPR-20260707-000001");
  assert.equal(detail.qrCode, "SIM-YL-20350411-000002");
  assert.equal(detail.printResultLabel, "打印成功");
  assert.equal(detail.templateVersion, "v1.0.0");
  assert.equal(detail.objectCode, "未维护");
  assert.equal(detail.deviceSessionId, "未维护");
  assert.equal(detail.reprintSummary, "非补打记录");
  assert.equal(detail.voidSummary, "未作废");
  assert.deepEqual(LABEL_PRINT_RECORD_DETAIL_ACTIONS, []);
  assert.match(LABEL_PRINT_RECORD_DETAIL_BOUNDARY_NOTICE, /打印记录不代表入库/);
});

test("label print record effective notice covers current, risk and fallback states", () => {
  const record = {
    id: "lpr-1",
    recordNo: "LPR-20260707-000001",
    qrCode: "SIM-YL-20350411-000002",
    voidStatus: "none",
    printResult: "success",
  };

  const errorNotice = buildLabelPrintRecordEffectiveNotice(record, null, true);
  assert.equal(errorNotice.tone, "warning");
  assert.equal(errorNotice.title, "当前有效标签判断");
  assert.equal(errorNotice.text, LABEL_PRINT_RECORD_DETAIL_EFFECTIVE_ERROR_TEXT);
  assert.equal(errorNotice.boundaryText, LABEL_PRINT_RECORD_EFFECTIVE_BOUNDARY_TEXT);

  const currentNotice = buildLabelPrintRecordEffectiveNotice(record, {
    currentEffectiveRecord: { id: "lpr-1" },
    effectiveCount: 1,
    hasMultipleEffectiveRecords: false,
  });
  assert.match(currentNotice.text, /当前记录是该二维码的当前有效正式打印标签/);
  assert.equal(currentNotice.isCurrentEffectiveRecord, true);
  assert.equal(currentNotice.effectiveCountLabel, "1");
  assert.equal(currentNotice.currentEffectiveRecordLabel, "lpr-1");

  assert.match(
    buildLabelPrintRecordEffectiveNotice(record, {
      currentEffectiveRecord: { id: "lpr-1" },
      effectiveCount: 2,
      hasMultipleEffectiveRecords: true,
    }).text,
    /存在多条成功且未作废的正式打印记录/,
  );

  assert.match(
    buildLabelPrintRecordEffectiveNotice({ ...record, voidStatus: "voided" }, {
      currentEffectiveRecord: { id: "lpr-2" },
      effectiveCount: 1,
      hasMultipleEffectiveRecords: false,
    }).text,
    /当前打印记录已作废/,
  );

  assert.match(
    buildLabelPrintRecordEffectiveNotice(record, {
      currentEffectiveRecord: { id: "lpr-2" },
      effectiveCount: 1,
      hasMultipleEffectiveRecords: false,
    }).text,
    /当前记录不是该二维码的当前有效标签/,
  );

  assert.match(
    getLabelPrintRecordEffectiveStatus({ ...record, isReprint: true, printResult: "pending" }, {
      currentEffectiveRecord: { id: "lpr-1" },
      effectiveCount: 1,
      hasMultipleEffectiveRecords: false,
    }).text,
    /当前补打记录尚未完成打印，不是有效标签/,
  );

  assert.match(
    getLabelPrintRecordEffectiveStatus({ ...record, printResult: "failed" }, {
      currentEffectiveRecord: null,
      effectiveCount: 0,
      hasMultipleEffectiveRecords: false,
    }).text,
    /当前记录未打印成功，不是有效标签/,
  );
});

test("label print record list effective status is local-only and conservative", () => {
  assert.deepEqual(formatLabelPrintRecordEffectiveListStatus({ printResult: "success", voidStatus: "none" }), {
    label: "详情页确认",
    className: "status-badge warning",
  });
  assert.deepEqual(formatLabelPrintRecordEffectiveListStatus({ printResult: "success", voidStatus: "voided" }), {
    label: "已作废",
    className: "status-badge danger",
  });
  assert.equal(formatLabelPrintRecordEffectiveListStatus({ printResult: "pending", isReprint: true }).label, "补打待打印");
  assert.equal(formatLabelPrintRecordEffectiveListStatus({ printResult: "printing" }).label, "未完成打印");
  assert.equal(formatLabelPrintRecordEffectiveListStatus({ printResult: "failed" }).label, "未成功");
});

test("label print audit query and mapping reuse business logs safely", () => {
  const record = {
    id: "lpr-1",
    recordNo: "LPR-20260707-000001",
    qrCode: "SIM-YL-20350411-000002",
  };

  assert.equal(
    buildLabelPrintAuditQuery(record),
    "/audit/business-logs?module=label-print&pageSize=100&keyword=LPR-20260707-000001",
  );
  assert.equal(formatLabelPrintAuditAction("label.print.requested"), "发起正式打印");
  assert.equal(formatLabelPrintAuditAction("label.print.started"), "开始打印");
  assert.equal(formatLabelPrintAuditAction("label.print.succeeded"), "打印成功");
  assert.equal(formatLabelPrintAuditAction("label.print.failed"), "打印失败");
  assert.equal(formatLabelPrintAuditAction("label.print.cancelled"), "打印取消");
  assert.equal(formatLabelPrintAuditAction("label.reprint.requested"), "创建补打记录");
  assert.equal(formatLabelPrintAuditAction("label.void.completed"), "作废打印记录");
  assert.equal(formatLabelPrintAuditResult("成功"), "成功");
  assert.equal(formatLabelPrintAuditResult("failed"), "失败");
  assert.equal(formatLabelPrintAuditResult("cancelled"), "已取消");
  assert.equal(formatLabelPrintAuditResult(""), "未记录");

  const rows = mapLabelPrintAuditRows(
    [
      {
        id: "log-1",
        actionCode: "label.print.requested",
        actionName: "正式标签打印记录准备",
        result: "成功",
        userNameSnapshot: "管理员",
        targetId: "lpr-1",
        targetCode: "LPR-20260707-000001",
        createdAt: "2026-07-07T10:00:00.000Z",
        remark: "打印记录审计，不代表库存动作",
      },
      {
        id: "log-2",
        actionCode: "label.print.started",
        targetCode: "SIM-YL-20350411-000002",
        result: "success",
      },
      {
        id: "log-3",
        actionCode: "label.print.succeeded",
        afterSnapshot: JSON.stringify({ labelPrintRecord: { id: "lpr-1", recordNo: "LPR-20260707-000001" } }),
        result: "success",
      },
      {
        id: "log-4",
        actionCode: "label.reprint.requested",
        afterSnapshot: JSON.stringify({ sourceRecordId: "lpr-1", sourceRecordNo: "LPR-20260707-000001" }),
        result: "success",
      },
      {
        id: "log-5",
        actionCode: "label.void.completed",
        beforeSnapshot: { labelPrintRecord: { id: "lpr-1" } },
        result: "success",
      },
      {
        id: "log-other",
        actionCode: "label.print.succeeded",
        targetId: "other",
        result: "success",
      },
      {
        id: "log-scan",
        actionCode: "action.scan.confirm",
        targetId: "lpr-1",
        result: "success",
      },
    ],
    record,
  );

  assert.deepEqual(rows.map((row) => row.actionLabel), [
    "发起正式打印",
    "开始打印",
    "打印成功",
    "创建补打记录",
    "作废打印记录",
  ]);
  assert.equal(rows[0].resultLabel, "成功");
  assert.equal(rows[0].operatorLabel, "管理员");
  assert.equal(rows[0].targetLabel, "LPR-20260707-000001");
  assert.equal(rows[0].rawActionCode, "label.print.requested");
  assert.match(LABEL_PRINT_RECORD_AUDIT_BOUNDARY_NOTICE, /不代表入库/);
  assert.equal(LABEL_PRINT_RECORD_AUDIT_EMPTY_TEXT, "暂无关联打印审计记录。");
  assert.equal(LABEL_PRINT_RECORD_AUDIT_ERROR_TEXT, "打印审计加载失败，详情信息仍可查看。");
  assert.equal(LABEL_PRINT_RECORD_AUDIT_FORBIDDEN_TEXT, "当前账号无权查看打印审计。");
});

test("label print audit error text distinguishes permission failures", () => {
  assert.equal(normalizeLabelPrintAuditError({ status: 403 }), LABEL_PRINT_RECORD_AUDIT_FORBIDDEN_TEXT);
  assert.equal(normalizeLabelPrintAuditError({ status: 401 }), LABEL_PRINT_RECORD_AUDIT_FORBIDDEN_TEXT);
  assert.equal(normalizeLabelPrintAuditError(new Error("network")), LABEL_PRINT_RECORD_AUDIT_ERROR_TEXT);
});

test("label print record reprint availability follows first-phase record and permission rules", () => {
  const baseRecord = { id: "lpr-1", printResult: "success", voidStatus: "none", objectTypeCode: "YL" };

  assert.deepEqual(getLabelPrintReprintAvailability(baseRecord, true, false), {
    enabled: true,
    reason: "",
  });
  assert.match(getLabelPrintReprintAvailability({ ...baseRecord, printResult: "failed" }, true, false).reason, /未打印成功/);
  assert.match(getLabelPrintReprintAvailability({ ...baseRecord, printResult: "cancelled" }, true, false).reason, /未打印成功/);
  assert.match(getLabelPrintReprintAvailability({ ...baseRecord, printResult: "pending" }, true, false).reason, /未打印成功/);
  assert.match(getLabelPrintReprintAvailability({ ...baseRecord, printResult: "printing" }, true, false).reason, /未打印成功/);
  assert.match(getLabelPrintReprintAvailability({ ...baseRecord, voidStatus: "voided" }, true, false).reason, /已作废/);
  assert.match(getLabelPrintReprintAvailability({ ...baseRecord, objectTypeCode: "CP" }, true, false).reason, /原料标签补打/);
  assert.match(getLabelPrintReprintAvailability(baseRecord, false, false).reason, /无补打权限/);
  assert.match(getLabelPrintReprintAvailability(baseRecord, true, true).reason, /提交中/);
});

test("label print record void availability follows first-phase record and permission rules", () => {
  const baseRecord = { id: "lpr-1", printResult: "success", voidStatus: "none", objectTypeCode: "YL" };

  assert.deepEqual(getLabelPrintVoidAvailability(baseRecord, true, false), {
    enabled: true,
    reason: "",
  });
  assert.equal(getLabelPrintVoidAvailability({ ...baseRecord, printResult: "failed" }, true, false).enabled, true);
  assert.equal(getLabelPrintVoidAvailability({ ...baseRecord, printResult: "cancelled" }, true, false).enabled, true);
  assert.match(getLabelPrintVoidAvailability({ ...baseRecord, printResult: "pending" }, true, false).reason, /尚未进入可作废状态/);
  assert.match(getLabelPrintVoidAvailability({ ...baseRecord, printResult: "printing" }, true, false).reason, /正在打印中/);
  assert.match(getLabelPrintVoidAvailability({ ...baseRecord, voidStatus: "voided" }, true, false).reason, /已作废/);
  assert.match(getLabelPrintVoidAvailability({ ...baseRecord, objectTypeCode: "CP" }, true, false).reason, /原料标签作废/);
  assert.match(getLabelPrintVoidAvailability(baseRecord, false, false).reason, /无作废权限/);
  assert.match(getLabelPrintVoidAvailability(baseRecord, true, true).reason, /提交中/);
});

test("label print record reprint form validates controlled reasons and maps safe payload", () => {
  const emptyForm = createEmptyLabelPrintReprintForm();
  assert.match(validateLabelPrintReprintForm(emptyForm).join("\n"), /请选择补打原因/);
  assert.match(validateLabelPrintReprintForm({ ...emptyForm, reasonCode: "wrong_paste", confirmed: true }).join("\n"), /请填写补打原因说明/);
  assert.match(validateLabelPrintReprintForm({ ...emptyForm, reasonCode: "damaged" }).join("\n"), /请确认补打边界/);
  assert.deepEqual(validateLabelPrintReprintForm({ ...emptyForm, reasonCode: "damaged", confirmed: true }), []);

  const clientRequestId = generateLabelPrintReprintClientRequestId(new Date(2026, 6, 7, 12, 34, 56), "a1b2c3");
  assert.equal(clientRequestId, "WEB-REPRINT-20260707123456-A1B2C3");

  const payload = mapLabelPrintReprintFormToPayload(
    {
      reasonCode: "wrong_paste",
      reasonText: " 原标签贴错，需要重新贴标 ",
      remark: " Web 发起 ",
      confirmed: true,
    },
    new Date(2026, 6, 7, 12, 34, 56),
    "a1b2c3",
  );

  assert.deepEqual(payload, {
    reasonCode: "wrong_paste",
    reasonText: "原标签贴错，需要重新贴标",
    remark: "Web 发起",
    printerType: "K319",
    clientRequestId: "WEB-REPRINT-20260707123456-A1B2C3",
  });
  assert.equal(Object.prototype.hasOwnProperty.call(payload, "inventoryMovementId"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, "scanEventId"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, "pdaWorkRequestId"), false);
});

test("label print record void form validates controlled reasons and maps safe payload", () => {
  const emptyForm = createEmptyLabelPrintVoidForm();
  assert.match(validateLabelPrintVoidForm(emptyForm).join("\n"), /请选择作废原因/);
  assert.match(
    validateLabelPrintVoidForm({ ...emptyForm, reasonCode: "wrong_object", onsiteConfirmed: true, boundaryConfirmed: true }).join("\n"),
    /请填写作废原因说明/,
  );
  assert.match(validateLabelPrintVoidForm({ ...emptyForm, reasonCode: "damaged", boundaryConfirmed: true }).join("\n"), /请确认现场纸面标签/);
  assert.match(
    validateLabelPrintVoidForm({ ...emptyForm, reasonCode: "damaged", onsiteConfirmed: true }).join("\n"),
    /请确认作废不会删除二维码台账或冲正库存/,
  );
  assert.deepEqual(validateLabelPrintVoidForm({ ...emptyForm, reasonCode: "damaged", onsiteConfirmed: true, boundaryConfirmed: true }), []);

  const payload = mapLabelPrintVoidFormToPayload({
    reasonCode: "wrong_object",
    reasonText: " 贴到错误对象 ",
    remark: " 现场已隔离 ",
    onsiteConfirmed: true,
    boundaryConfirmed: true,
  });

  assert.deepEqual(payload, {
    reasonCode: "wrong_object",
    reasonText: "贴到错误对象",
    remark: "现场已隔离",
  });
  assert.equal(Object.prototype.hasOwnProperty.call(payload, "inventoryMovementId"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, "scanEventId"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, "pdaWorkRequestId"), false);
  assert.match(LABEL_PRINT_REPRINT_SUCCESS_TEXT, /补打记录不代表纸面已经打印/);
  assert.match(LABEL_PRINT_REPRINT_SUCCESS_TEXT, /补打记录尚未出纸，不是当前有效标签/);
  assert.match(LABEL_PRINT_VOID_SUCCESS_TEXT, /作废不删除二维码台账，不冲正库存/);
});

test("label print record detail page source exposes only scoped reprint and void actions", () => {
  const source = readFileSync(new URL("./LabelPrintRecordDetailPage.jsx", import.meta.url), "utf8");
  const listSource = readFileSync(new URL("./LabelPrintRecordListPage.jsx", import.meta.url), "utf8");
  const utilsSource = readFileSync(new URL("./label-print-record-utils.mjs", import.meta.url), "utf8");

  assert.match(source, /标签打印记录详情/);
  assert.match(source, /LABEL_PRINT_RECORD_DETAIL_BOUNDARY_NOTICE/);
  assert.match(source, /当前有效标签状态/);
  assert.match(source, /label-print-records\/\$\{encodeURIComponent\(recordId\)\}/);
  assert.match(source, /label-print-records\/effective\/\$\{encodeURIComponent\(record\.qrCode\)\}/);
  assert.match(source, /创建补打记录/);
  assert.match(source, /补打原因（必填）/);
  assert.match(source, /补打说明（按原因必填）/);
  assert.match(source, /备注（可选）/);
  assert.match(source, /作废打印记录/);
  assert.match(source, /作废原因（必填）/);
  assert.match(source, /作废说明（按原因必填）/);
  assert.match(source, /label-print-records\/\$\{encodeURIComponent\(recordId\)\}\/reprint/);
  assert.match(source, /label-print-records\/\$\{encodeURIComponent\(recordId\)\}\/void/);
  assert.match(source, /LABEL_PRINT_REPRINT_SUCCESS_TEXT/);
  assert.match(source, /LABEL_PRINT_VOID_SUCCESS_TEXT/);
  assert.match(source, /loadDetail\(\)/);
  assert.match(source, /打印审计/);
  assert.match(source, /buildLabelPrintAuditQuery/);
  assert.match(utilsSource, /audit\/business-logs/);
  assert.match(source, /loadAuditRecords/);
  assert.match(source, /window\.confirm/);

  for (const forbidden of ["inventory-movements", "scan-event-confirmations", "pda-work-requests", "manual-balances", "删除审计", "编辑审计"]) {
    assert.equal(source.includes(forbidden), false, `detail page must not call ${forbidden}`);
  }

  assert.equal(listSource.includes("创建补打记录"), false, "list page must not expose reprint action");
  assert.equal(listSource.includes("作废打印记录"), false, "list page must not expose void action");
  assert.equal(listSource.includes("label-print-records/effective"), false, "list page must not call effective per row");
  assert.deepEqual(LABEL_PRINT_RECORD_LIST_ACTIONS, []);
});
