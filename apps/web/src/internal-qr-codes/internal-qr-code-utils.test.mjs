import assert from "node:assert/strict";
import test from "node:test";

import {
  INTERNAL_QR_BOUNDARY_TIPS,
  buildInternalQrCodeCsv,
  buildInternalQrCodeCsvFilename,
  createEmptyInternalQrBatchForm,
  createEmptyInternalQrForm,
  internalQrCodeToForm,
  internalQrCodeToPayload,
  internalQrBatchToPayload,
  validateInternalQrBatchForm,
  validateInternalQrForm,
  validateInternalQrVoidForm,
} from "./internal-qr-code-utils.mjs";

test("validateInternalQrForm requires object type and prevents material/product conflict", () => {
  assert.deepEqual(validateInternalQrForm(createEmptyInternalQrForm()), {
    objectTypeCode: "请选择对象类型",
  });

  assert.deepEqual(
    validateInternalQrForm({
      ...createEmptyInternalQrForm(),
      objectTypeCode: "YL",
      materialId: "mat-1",
      productItemId: "prod-1",
      netWeight: "-1",
    }),
    {
      productItemId: "料件和成品不能同时选择",
      netWeight: "净重必须是大于等于 0 的数字",
    },
  );
});

test("internalQrCodeToPayload trims values and keeps ledger-only status defaults", () => {
  assert.deepEqual(
    internalQrCodeToPayload({
      ...createEmptyInternalQrForm(),
      objectTypeCode: " yl ",
      packageRuleId: " pack-1 ",
      supplierLabelRecordId: " spl-1 ",
      importBatchId: " imp-1 ",
      materialId: " mat-1 ",
      itemNameSnapshot: " 硫酸镍 ",
      supplierBatchNoSnapshot: " NI-202606-A ",
      supplierPackageNoSnapshot: " TP-001 ",
      netWeight: "1000",
      grossWeight: "",
      currentLocation: " 原料仓 ",
      bondedFlag: true,
      remark: " 只生成台账 ",
    }),
    {
      objectTypeCode: "YL",
      packageRuleId: "pack-1",
      supplierLabelRecordId: "spl-1",
      importBatchId: "imp-1",
      materialId: "mat-1",
      productItemId: null,
      manualId: null,
      exportBatchId: null,
      itemNameSnapshot: "硫酸镍",
      batchNoSnapshot: null,
      supplierBatchNoSnapshot: "NI-202606-A",
      supplierPackageNoSnapshot: "TP-001",
      packageType: null,
      packageUnit: null,
      netWeight: 1000,
      grossWeight: null,
      weightUnit: "kg",
      currentLocation: "原料仓",
      bondedFlag: true,
      sequenceDate: null,
      remark: "只生成台账",
    },
  );
});

test("batch payload limits quantity and excludes supplier label binding", () => {
  assert.deepEqual(validateInternalQrBatchForm(createEmptyInternalQrBatchForm()), {
    objectTypeCode: "请选择对象类型",
  });
  assert.deepEqual(
    validateInternalQrBatchForm({ ...createEmptyInternalQrBatchForm(), objectTypeCode: "YL", quantity: "101", supplierLabelRecordId: "spl-1" }),
    {
      quantity: "生成数量必须是 1-100 的整数",
      supplierLabelRecordId: "批量生成不支持绑定单条供应商原标签",
    },
  );

  assert.deepEqual(
    internalQrBatchToPayload({
      ...createEmptyInternalQrBatchForm(),
      objectTypeCode: "CP",
      quantity: "3",
      packageRuleId: "pack-1",
      productItemId: "prod-1",
      netWeight: "",
      bondedFlag: true,
    }),
    {
      objectTypeCode: "CP",
      quantity: 3,
      packageRuleId: "pack-1",
      importBatchId: null,
      materialId: null,
      productItemId: "prod-1",
      manualId: null,
      exportBatchId: null,
      itemNameSnapshot: null,
      batchNoSnapshot: null,
      supplierBatchNoSnapshot: null,
      supplierPackageNoSnapshot: null,
      packageType: null,
      packageUnit: null,
      netWeight: null,
      grossWeight: null,
      weightUnit: "kg",
      currentLocation: null,
      bondedFlag: true,
      sequenceDate: null,
      remark: null,
    },
  );
});

test("internalQrCodeToForm maps API item into editable form", () => {
  assert.deepEqual(
    internalQrCodeToForm({
      objectTypeCode: "YL",
      packageRuleId: "pack-1",
      supplierLabelRecordId: "spl-1",
      importBatchId: "imp-1",
      materialId: "mat-1",
      productItemId: null,
      manualId: "manual-1",
      exportBatchId: null,
      itemNameSnapshot: "硫酸镍",
      batchNoSnapshot: "IMP-202606-001",
      supplierBatchNoSnapshot: "NI-202606-A",
      supplierPackageNoSnapshot: "TP-001",
      packageType: "吨袋+托盘",
      packageUnit: "托",
      netWeight: 1000,
      grossWeight: null,
      weightUnit: "kg",
      currentLocation: "原料仓",
      bondedFlag: true,
      sequenceDate: "2026-06-20",
      remark: "台账",
    }),
    {
      objectTypeCode: "YL",
      packageRuleId: "pack-1",
      supplierLabelRecordId: "spl-1",
      importBatchId: "imp-1",
      materialId: "mat-1",
      productItemId: "",
      manualId: "manual-1",
      exportBatchId: "",
      itemNameSnapshot: "硫酸镍",
      batchNoSnapshot: "IMP-202606-001",
      supplierBatchNoSnapshot: "NI-202606-A",
      supplierPackageNoSnapshot: "TP-001",
      packageType: "吨袋+托盘",
      packageUnit: "托",
      netWeight: "1000",
      grossWeight: "",
      weightUnit: "kg",
      currentLocation: "原料仓",
      bondedFlag: true,
      sequenceDate: "2026-06-20",
      remark: "台账",
    },
  );
});

test("validateInternalQrVoidForm requires a reason", () => {
  assert.deepEqual(validateInternalQrVoidForm({ voidReason: "" }), { voidReason: "请填写作废原因" });
  assert.deepEqual(validateInternalQrVoidForm({ voidReason: "贴错标签" }), {});
});

test("CSV export keeps Chinese columns and escapes values", () => {
  const csv = buildInternalQrCodeCsv([
    {
      qrCode: "SIM-YL-20350411-000001",
      objectTypeCode: "YL",
      objectTypeName: "原料",
      objectCategory: "物料对象",
      status: "已生成",
      printStatus: "未打印",
      packageType: "吨袋+托盘",
      packageUnit: "托",
      netWeight: 1000,
      grossWeight: null,
      weightUnit: "kg",
      material: { code: "MAT-NI-001", name: "硫酸镍" },
      productItem: null,
      supplierBatchNoSnapshot: "NI-202606-A",
      supplierPackageNoSnapshot: "TP-001",
      importBatch: { importBatchNo: "IMP-202606-001" },
      manual: { manualNo: "E123456789" },
      currentLocation: "原料仓",
      bondedFlag: true,
      sequenceDate: "2026-06-20",
      remark: "只生成台账,不入库",
    },
  ]);

  assert.match(csv, /^\uFEFF内部二维码编号,对象类型编码/);
  assert.match(csv, /SIM-YL-20350411-000001/);
  assert.match(csv, /"只生成台账,不入库"/);
  assert.match(csv, /待确认/);
  assert.equal(buildInternalQrCodeCsvFilename(), "internal-qr-codes.csv");
});

test("boundary tips exclude QR image, printing, PDA and inventory effects", () => {
  const text = INTERNAL_QR_BOUNDARY_TIPS.join(" ");
  assert.match(text, /不生成二维码图片/);
  assert.match(text, /不打印标签/);
  assert.match(text, /不执行 PDA 扫码/);
  assert.match(text, /不改变库存/);
  assert.match(text, /不代表货物已入库/);
});
