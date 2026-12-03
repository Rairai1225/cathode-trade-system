import test from "node:test";
import assert from "node:assert/strict";
import {
  attachmentEntityTypeOptions,
  attachmentToForm,
  buildAttachmentRiskTips,
  buildAttachmentStats,
  createEmptyAttachmentForm,
  DOCUMENT_LIBRARY_BOUNDARY_NOTE,
  formatAttachmentDate,
  formatAttachmentStatus,
  formatAttachmentVersion,
  formatUserOption,
  getAttachmentQuickFilters,
  getCategoryFilterValues,
  mapAttachmentFormToPayload,
  validateAttachmentForm,
  yesNo,
} from "./attachment-utils.mjs";

test("attachment validation requires P0 core fields", () => {
  assert.deepEqual(validateAttachmentForm(createEmptyAttachmentForm()), [
    "请填写文件名称",
    "请选择文件类别",
    "请选择关联对象类型",
    "请填写关联对象 ID",
    "请填写文件版本",
    "请选择上传人",
  ]);
});

test("attachment validation requires submitted date when submitted to customs", () => {
  const errors = validateAttachmentForm({
    ...createEmptyAttachmentForm(),
    fileName: "单耗测算表.xlsx",
    fileCategory: "单耗依据",
    relatedEntityType: "Consumption",
    relatedEntityId: "consumption-1",
    fileVersion: "V1.0",
    uploaderId: "user-1",
    submittedToCustoms: true,
    submittedAt: "",
  });

  assert.deepEqual(errors, ["已提交海关时，请填写提交日期"]);
});

test("attachment payload trims text and maps booleans and dates", () => {
  const payload = mapAttachmentFormToPayload({
    ...createEmptyAttachmentForm(),
    fileName: " 单耗测算表.xlsx ",
    fileCategory: " 单耗依据 ",
    relatedEntityType: "Consumption",
    relatedEntityId: " consumption-1 ",
    fileVersion: " V1.0 ",
    isOfficial: true,
    submittedToCustoms: true,
    submittedAt: "2026-06-20",
    uploaderId: "user-1",
    uploadedAt: "",
    storagePath: " local://samples/单耗测算表.xlsx ",
    remark: " 备注 ",
  });

  assert.equal(payload.fileName, "单耗测算表.xlsx");
  assert.equal(payload.fileCategory, "单耗依据");
  assert.equal(payload.isOfficial, true);
  assert.equal(payload.submittedToCustoms, true);
  assert.equal(payload.submittedAt, "2026-06-20");
  assert.equal(payload.uploadedAt, null);
  assert.equal(payload.storagePath, "local://samples/单耗测算表.xlsx");
});

test("attachmentToForm maps backend dates into editable values", () => {
  const form = attachmentToForm({
    fileName: "外发加工说明.docx",
    fileCategory: "外发加工资料",
    relatedEntityType: "ProcessingManual",
    relatedEntityId: "manual-1",
    fileVersion: "V1.0",
    isOfficial: false,
    submittedToCustoms: true,
    submittedAt: "2026-06-20T00:00:00.000Z",
    uploadedAt: "2026-06-18T00:00:00.000Z",
    uploaderId: "user-1",
  });

  assert.equal(form.fileName, "外发加工说明.docx");
  assert.equal(form.submittedAt, "2026-06-20");
  assert.equal(form.uploadedAt, "2026-06-18");
});

test("risk tips cover draft and customs submission states", () => {
  assert.deepEqual(
    buildAttachmentRiskTips({
      fileCategory: "单耗依据资料",
      relatedEntityType: "Consumption",
      relatedEntityId: "consumption-1",
      fileVersion: "V1.0",
      isOfficial: false,
      submittedToCustoms: false,
      submittedAt: null,
      storagePath: "shared://consumption",
    }),
    ["草稿/非正式版，请确认是否可用于正式提交。", "未提交海关，请确认资料提交状态。"],
  );

  assert.deepEqual(
    buildAttachmentRiskTips({
      fileCategory: "单耗依据资料",
      relatedEntityType: "Consumption",
      relatedEntityId: "consumption-1",
      fileVersion: "V1.0",
      isOfficial: true,
      submittedToCustoms: true,
      submittedAt: null,
      storagePath: "shared://consumption",
    }),
    ["该资料标记为已提交海关，但未填写提交日期，请补充提交时间，便于后续追溯。"],
  );
});

test("document library risk tips cover traceability gaps with business readable text", () => {
  const tips = buildAttachmentRiskTips({
    fileCategory: "",
    relatedEntityType: "",
    relatedEntityId: "",
    fileVersion: "",
    isOfficial: false,
    submittedToCustoms: true,
    submittedAt: null,
    storagePath: "",
  });

  assert.ok(tips.includes("该资料标记为已提交海关，但未填写提交日期，请补充提交时间，便于后续追溯。"));
  assert.ok(tips.includes("该资料仍是非正式版但已标记提交海关，请复核实际提交版本。"));
  assert.ok(tips.includes("文件路径或 URL 为空，当前仅能作为资料台账记录，后续追溯时可能需要补充共享盘或系统链接。"));
  assert.ok(tips.includes("资料类别为空，请补充分类，便于按手册、单耗、外发、生产或出口场景查找。"));
  assert.ok(tips.includes("关联对象类型为空，请说明该资料对应手册、单耗、外发、生产、出口、任务或风险。"));
  assert.ok(tips.includes("关联对象 ID 为空，请填写对象编号或系统 ID。"));
  assert.ok(tips.includes("文件版本为空，请补充版本号，例如 V1.0、V2.0 或定稿版。"));
});

test("document library status and version helpers keep ledger wording clear", () => {
  assert.equal(formatAttachmentStatus({ isOfficial: true, submittedToCustoms: true }), "正式版 / 已提交海关");
  assert.equal(formatAttachmentStatus({ isOfficial: true, submittedToCustoms: false }), "正式版 / 未提交海关");
  assert.equal(formatAttachmentStatus({ isOfficial: false, submittedToCustoms: false }), "非正式版 / 未提交海关");
  assert.equal(formatAttachmentVersion(" V1.0 "), "V1.0");
  assert.equal(formatAttachmentVersion(""), "未填写版本");
});

test("quick filters include key document library scenarios and compatible category aliases", () => {
  const filters = getAttachmentQuickFilters();
  const labels = filters.map((item) => item.label);

  assert.ok(labels.includes("单耗依据资料"));
  assert.ok(labels.includes("出口报关资料"));
  assert.ok(labels.includes("海关沟通 / 补正资料"));
  assert.deepEqual(getCategoryFilterValues("手册备案资料"), ["手册备案资料", "手册资料"]);
  assert.deepEqual(getCategoryFilterValues("海关沟通 / 补正资料"), ["海关沟通 / 补正资料", "补正材料"]);
});

test("entity type labels cover P1 business objects", () => {
  const values = attachmentEntityTypeOptions.map((item) => item.value);

  assert.ok(values.includes("ProcessingManual"));
  assert.ok(values.includes("Consumption"));
  assert.ok(values.includes("OutsourcingOrder"));
  assert.ok(values.includes("ProductionRecord"));
  assert.ok(values.includes("ExportBatch"));
});

test("document library boundary note explains ledger-only and non-AI scope", () => {
  assert.match(DOCUMENT_LIBRARY_BOUNDARY_NOTE, /不代表真实文件上传/);
  assert.match(DOCUMENT_LIBRARY_BOUNDARY_NOTE, /不接 AI/);
  assert.match(DOCUMENT_LIBRARY_BOUNDARY_NOTE, /不做 OCR/);
  assert.match(DOCUMENT_LIBRARY_BOUNDARY_NOTE, /不自动生成海关资料/);
});

test("attachment stats summarize official, customs, draft, incomplete, and recent records", () => {
  const stats = buildAttachmentStats(
    [
      {
        fileName: "单耗测算表",
        fileCategory: "单耗依据资料",
        relatedEntityType: "Consumption",
        relatedEntityId: "consumption-1",
        fileVersion: "V1.0",
        isOfficial: true,
        submittedToCustoms: true,
        submittedAt: "2026-06-12T00:00:00.000Z",
        storagePath: "shared://consumption",
        updatedAt: "2026-06-12T00:00:00.000Z",
      },
      {
        fileName: "出口资料",
        fileCategory: "",
        relatedEntityType: "",
        relatedEntityId: "",
        fileVersion: "",
        isOfficial: false,
        submittedToCustoms: false,
        storagePath: "",
        updatedAt: "2026-05-01T00:00:00.000Z",
      },
    ],
    new Date("2026-06-13T00:00:00.000Z"),
  );

  assert.deepEqual(stats, {
    totalCount: 2,
    officialCount: 1,
    submittedToCustomsCount: 1,
    draftCount: 1,
    incompleteCount: 1,
    recentUpdatedCount: 1,
  });
});

test("format helpers return business-friendly values", () => {
  assert.equal(formatAttachmentDate("2026-06-20T00:00:00.000Z"), "2026-06-20");
  assert.equal(formatAttachmentDate(null), "-");
  assert.equal(formatUserOption({ name: "关务同事", role: "关务" }), "关务同事（关务）");
  assert.equal(yesNo(true), "是");
  assert.ok(attachmentEntityTypeOptions.some((item) => item.value === "Consumption"));
});
