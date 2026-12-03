import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION,
  EXCEPTION_CASE_BOUNDARY_NOTE,
  buildExceptionCaseListWhere,
  buildExceptionCaseSummary,
  getExceptionCasePermission,
  validateExceptionActionPayload,
  validateExceptionCasePayload,
} = require("./exception-case-api.js");
const { DEFAULT_ROLE_PERMISSIONS } = require("./access-control-data.js");

test("exception case permissions follow role boundaries", () => {
  assert.equal(DEFAULT_EXCEPTION_CASE_PAGE_PERMISSION, "page.exception-cases");
  assert.equal(getExceptionCasePermission("create"), "action.exceptionCases.create");
  assert.equal(getExceptionCasePermission("addAction"), "action.exceptionCases.addAction");
  assert.equal(getExceptionCasePermission("close"), "action.exceptionCases.close");

  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.exception-cases"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.exceptionCases.cancel"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.coordinator.includes("action.exceptionCases.assign"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.quality.includes("action.exceptionCases.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.customs.includes("page.exception-cases"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.exceptionCases.addAction"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.readonly.includes("page.exception-cases"));
  assert.equal(DEFAULT_ROLE_PERMISSIONS.readonly.includes("action.exceptionCases.edit"), false);
});

test("validateExceptionCasePayload requires case number and normalizes optional references", () => {
  assert.throws(
    () => validateExceptionCasePayload({ caseTitle: "质检未放行" }),
    /请填写异常处置单号/,
  );
  assert.throws(
    () => validateExceptionCasePayload({ caseNo: "EX-001" }),
    /请填写异常标题/,
  );

  assert.deepEqual(
    validateExceptionCasePayload({
      caseNo: " EX-001 ",
      caseTitle: " 质检未放行 ",
      exceptionType: "",
      exceptionSource: "",
      severityLevel: "",
      manualId: "",
      qualityInspectionId: "qi-1",
      batchCodeId: "",
      discoveredAt: "2026-07-01",
      responsibleDepartment: "质量",
      requiredResolutionDate: "",
      description: " 需要复核 ",
      caseStatus: "",
      nonconformingDisposition: "",
      qualityImpactLevel: "",
      customsImpactLevel: "",
      inventoryImpactLevel: "",
      customerImpactLevel: "",
      remark: "",
    }),
    {
      caseNo: "EX-001",
      caseTitle: "质检未放行",
      exceptionType: "质量异常",
      exceptionSource: "人工登记",
      severityLevel: "中",
      manualId: null,
      qualityInspectionId: "qi-1",
      batchCodeId: null,
      discoveredAt: new Date("2026-07-01"),
      responsibleDepartment: "质量",
      requiredResolutionDate: null,
      description: "需要复核",
      caseStatus: "草稿",
      nonconformingDisposition: "人工复核",
      qualityImpactLevel: "中",
      customsImpactLevel: "无",
      inventoryImpactLevel: "无",
      customerImpactLevel: "无",
      remark: null,
    },
  );
});

test("validateExceptionActionPayload requires action content and default result", () => {
  assert.throws(
    () => validateExceptionActionPayload({ actionType: "原因分析" }),
    /请填写处理内容/,
  );

  assert.deepEqual(
    validateExceptionActionPayload({
      actionType: "",
      actionDate: "2026-07-02",
      operatorId: "",
      department: "质量",
      actionContent: " 已通知复检 ",
      resultStatus: "",
      nextAction: "",
      attachmentNote: " 纸质记录 ",
      remark: "",
    }),
    {
      actionType: "登记",
      actionDate: new Date("2026-07-02"),
      operatorId: null,
      department: "质量",
      actionContent: "已通知复检",
      resultStatus: "已完成",
      nextAction: null,
      attachmentNote: "纸质记录",
      remark: null,
    },
  );
});

test("buildExceptionCaseListWhere supports keyword, related object and overdue filters", () => {
  const url = new URL(
    "http://localhost/api/v1/exception-cases?keyword=EX&exceptionType=质量异常&manualId=manual-1&qualityInspectionId=qi-1&caseStatus=处理中&overdue=true",
  );
  const where = buildExceptionCaseListWhere(url, new Date("2026-07-10T00:00:00.000Z"));

  assert.equal(where.deletedAt, null);
  assert.equal(where.exceptionType, "质量异常");
  assert.equal(where.manualId, "manual-1");
  assert.equal(where.qualityInspectionId, "qi-1");
  assert.equal(where.caseStatus, "处理中");
  assert.ok(Array.isArray(where.OR));
  assert.deepEqual(where.requiredResolutionDate, { lt: new Date("2026-07-10T00:00:00.000Z") });
  assert.deepEqual(where.NOT, { caseStatus: { in: ["已关闭", "已取消"] } });
});

test("buildExceptionCaseSummary flags open, high severity and boundary notes without side effects", () => {
  const summary = buildExceptionCaseSummary([
    { id: "1", caseNo: "EX-001", caseStatus: "处理中", severityLevel: "高", requiredResolutionDate: "2026-07-01" },
    { id: "2", caseNo: "EX-002", caseStatus: "已关闭", severityLevel: "中", requiredResolutionDate: "2026-07-03" },
    { id: "3", caseNo: "EX-003", caseStatus: "待复核", severityLevel: "中", requiredResolutionDate: "2026-07-20" },
  ], new Date("2026-07-10T00:00:00.000Z"));

  assert.equal(summary.total, 3);
  assert.equal(summary.openCount, 2);
  assert.equal(summary.highSeverityCount, 1);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.status, "danger");
  assert.match(summary.boundaryNote, /不自动冻结库存/);
  assert.match(EXCEPTION_CASE_BOUNDARY_NOTE, /不自动阻断出入库/);
});
