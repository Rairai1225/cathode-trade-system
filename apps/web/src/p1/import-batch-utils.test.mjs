import assert from "node:assert/strict";
import test from "node:test";
import {
  createConfirmInboundForm,
  formatImportBatchStatus,
  formatInboundStatus,
  importBatchToForm,
  mapConfirmDeclaredFormToPayload,
  mapConfirmInboundFormToPayload,
  mapImportBatchFormToPayload,
  validateConfirmDeclaredForm,
  validateConfirmInboundForm,
  validateImportBatchForm,
} from "./import-batch-utils.mjs";

test("import batch status helpers keep business text readable", () => {
  assert.equal(formatImportBatchStatus("已报关"), "已报关");
  assert.equal(formatImportBatchStatus("unknown"), "unknown");
  assert.equal(formatInboundStatus("部分入库"), "部分入库");
});

test("import batch form validation requires core fields and non-negative quantities", () => {
  assert.deepEqual(
    validateImportBatchForm({
      importBatchNo: "",
      manualId: "",
      materialId: "",
      projectId: "",
      supplierName: "",
      sourceCountry: "",
      plannedQuantity: "-1",
      declaredQuantity: "-2",
      inboundQuantity: "-3",
      unit: "",
      declarationNo: "",
      declaredAt: "",
      expectedArrivalAt: "",
      inboundAt: "",
      status: "",
      inboundStatus: "",
      attachmentStatus: "",
      remark: "",
    }),
    [
      "请填写进口批次号",
      "请选择所属手册",
      "请选择料件",
      "请填写供应商",
      "计划数量不能为负数",
      "报关数量不能为负数",
      "入库数量不能为负数",
      "请填写单位",
      "请选择进口批次状态",
      "请选择入库状态",
    ],
  );
});

test("import batch form maps numbers, nullable project and dates", () => {
  assert.deepEqual(
    mapImportBatchFormToPayload({
      importBatchNo: "IMP-001",
      manualId: "manual-1",
      materialId: "mat-1",
      projectId: "",
      supplierName: " 供应商A ",
      sourceCountry: "",
      plannedQuantity: "100",
      declaredQuantity: "",
      inboundQuantity: "0",
      unit: "kg",
      declarationNo: "",
      declaredAt: "",
      expectedArrivalAt: "2026-06-10",
      inboundAt: "",
      status: "计划中",
      inboundStatus: "待入库",
      attachmentStatus: "",
      remark: " 备注 ",
    }),
    {
      importBatchNo: "IMP-001",
      manualId: "manual-1",
      materialId: "mat-1",
      projectId: null,
      supplierId: null,
      carrierId: null,
      supplierName: "供应商A",
      carrierNameSnapshot: null,
      sourceCountry: null,
      transportMode: null,
      logisticsNo: null,
      plannedQuantity: 100,
      declaredQuantity: 0,
      inboundQuantity: 0,
      unit: "kg",
      declarationNo: null,
      declaredAt: null,
      expectedArrivalAt: "2026-06-10",
      inboundAt: null,
      status: "计划中",
      inboundStatus: "待入库",
      attachmentStatus: null,
      remark: "备注",
    },
  );
});

test("confirm declared and inbound forms validate and map payloads", () => {
  assert.deepEqual(validateConfirmDeclaredForm({ declaredQuantity: "-1", declarationNo: "", declaredAt: "" }), [
    "报关数量不能为负数",
    "请填写报关单号",
    "请选择报关日期",
  ]);
  assert.deepEqual(
    mapConfirmDeclaredFormToPayload({
      declaredQuantity: "5000",
      declarationNo: "DECL-001",
      declaredAt: "2026-06-12",
      customsOwnerId: "",
      remark: "unused",
    }),
    { declaredQuantity: 5000, declarationNo: "DECL-001", declaredAt: "2026-06-12", customsOwnerId: null },
  );

  assert.deepEqual(validateConfirmInboundForm({ inboundQuantity: "0", inboundAt: "", stockLocation: "" }), [
    "入库数量必须大于 0",
    "请选择入库日期",
    "请填写库存地点",
  ]);
  assert.deepEqual(
    mapConfirmInboundFormToPayload({
      inboundQuantity: "1500",
      inboundAt: "2026-06-13",
      stockLocation: "运营工厂保税仓",
      warehouseOwnerId: "",
      remark: " 入库 ",
    }),
    {
      inboundQuantity: 1500,
      inboundAt: "2026-06-13",
      stockLocation: "运营工厂保税仓",
      warehouseId: null,
      storageLocationId: null,
      warehouseOwnerId: null,
      remark: "入库",
    },
  );
});

test("confirm inbound defaults to pending quantity and guards obvious over-inbound mistakes", () => {
  const form = createConfirmInboundForm({ plannedQuantity: 100, declaredQuantity: 80, inboundQuantity: 30 });
  assert.equal(form.inboundQuantity, 50);
  assert.equal(form.stockLocation, "");
  assert.equal(form.expectedInboundQuantity, 30);
  assert.ok(form.receiptNo);
  const request = mapConfirmInboundFormToPayload(form);
  assert.equal(request.receiptQuantity, 50);
  assert.equal(request.expectedInboundQuantity, 30);
  assert.equal(request.inboundQuantity, undefined);

  assert.deepEqual(
    validateConfirmInboundForm(
      { inboundQuantity: "60", inboundAt: "2026-06-10", stockLocation: "运营工厂保税仓" },
      {
        pendingQuantity: 50,
        declaredAt: "2026-06-12",
        manual: { status: "停用", validTo: "2026-01-01" },
        material: { includedInManual: false },
        now: new Date("2026-06-14"),
      },
    ),
    [
      "入库数量不能超过未入库数量",
      "所属手册已停用，请复核是否允许继续操作。",
      "所属手册已过有效期，请先确认是否需要延期、核销或改用有效手册。",
      "所选料件未纳入手册，请复核是否允许入库到该手册。",
      "报关日期晚于入库日期，请复核日期是否录入正确。",
    ],
  );
});

test("import batch data maps back into editable date fields", () => {
  const form = importBatchToForm({
    importBatchNo: "IMP-001",
    manualId: "manual-1",
    materialId: "mat-1",
    projectId: null,
    supplierName: "供应商A",
    plannedQuantity: 100,
    declaredQuantity: 80,
    inboundQuantity: 30,
    unit: "kg",
    declaredAt: "2026-06-12T00:00:00.000Z",
    expectedArrivalAt: "2026-06-15T00:00:00.000Z",
    inboundAt: null,
    status: "部分入库",
    inboundStatus: "部分入库",
  });

  assert.equal(form.declaredAt, "2026-06-12");
  assert.equal(form.expectedArrivalAt, "2026-06-15");
  assert.equal(form.inboundAt, "");
});


test("receipt dates compare the declaration and inbound calendar days", () => {
  const form = { inboundQuantity: 5, inboundAt: "2026-12-01", stockLocation: "虚构库位甲" };
  assert.deepEqual(validateConfirmInboundForm(form, { declaredAt: "2026-12-01T15:00:00Z" }), []);
  assert.ok(validateConfirmInboundForm(form, { declaredAt: "2026-12-02T08:00:00Z" }).length);
});
