import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  INTERNAL_QR_CODE_PREFIX,
  INTERNAL_QR_CODE_SEED_ITEMS,
  buildInternalQrCodeFromSequence,
  buildInternalQrCodeSqlWhere,
  serializeInternalQrCode,
  validateInternalQrCodeBatchGeneratePayload,
  validateInternalQrCodeGeneratePayload,
  validateInternalQrCodePatchPayload,
  validateInternalQrCodeVoidPayload,
} = require("./internal-qr-code-api.js");

test("buildInternalQrCodeFromSequence formats portfolio internal QR code numbers", () => {
  assert.equal(INTERNAL_QR_CODE_PREFIX, "SIM");
  assert.equal(buildInternalQrCodeFromSequence("yl", "2026-06-20", 1), "SIM-YL-20260620-000001");
  assert.equal(buildInternalQrCodeFromSequence("CP", new Date("2026-06-20T08:00:00.000Z"), 28), "SIM-CP-20260620-000028");
  assert.throws(() => buildInternalQrCodeFromSequence("", "2026-06-20", 1), /对象类型编码/);
  assert.throws(() => buildInternalQrCodeFromSequence("YL", "2026-06-20", 0), /流水号/);
});

test("validateInternalQrCodeGeneratePayload requires object type and keeps ledger-only defaults", () => {
  assert.throws(() => validateInternalQrCodeGeneratePayload({ objectTypeCode: "" }), /请选择对象类型/);
  assert.throws(
    () => validateInternalQrCodeGeneratePayload({ objectTypeCode: "YL", materialId: "mat-1", productItemId: "prod-1" }),
    /不能同时关联料件和成品/,
  );

  assert.deepEqual(
    validateInternalQrCodeGeneratePayload({
      objectTypeCode: " yl ",
      packageRuleId: " pack-1 ",
      supplierLabelRecordId: " spl-1 ",
      importBatchId: " imp-1 ",
      materialId: " mat-1 ",
      itemNameSnapshot: " 演示前驱原料甲 ",
      supplierBatchNoSnapshot: " NI-202606-A ",
      supplierPackageNoSnapshot: " TP-001 ",
      packageType: " 吨袋+托盘 ",
      packageUnit: " 托 ",
      netWeight: "1000.5",
      grossWeight: "",
      weightUnit: "",
      currentLocation: " 原料仓 ",
      bondedFlag: "是",
      sequenceDate: "2026-06-20",
      status: "",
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
      itemNameSnapshot: "演示前驱原料甲",
      batchNoSnapshot: null,
      supplierBatchNoSnapshot: "NI-202606-A",
      supplierPackageNoSnapshot: "TP-001",
      packageType: "吨袋+托盘",
      packageUnit: "托",
      netWeight: 1000.5,
      grossWeight: null,
      weightUnit: "kg",
      currentLocation: "原料仓",
      bondedFlag: true,
      sequenceDate: new Date("2026-06-20T00:00:00.000Z"),
      status: "已生成",
      remark: "只生成台账",
    },
  );
});

test("validateInternalQrCodeBatchGeneratePayload limits quantity and excludes a single supplier label source", () => {
  assert.throws(() => validateInternalQrCodeBatchGeneratePayload({ objectTypeCode: "YL", quantity: 0 }), /生成数量必须是 1-100/);
  assert.throws(() => validateInternalQrCodeBatchGeneratePayload({ objectTypeCode: "YL", quantity: 101 }), /生成数量必须是 1-100/);
  assert.throws(
    () => validateInternalQrCodeBatchGeneratePayload({ objectTypeCode: "YL", quantity: 2, supplierLabelRecordId: "spl-1" }),
    /批量生成不支持绑定单条供应商原标签/,
  );

  const payload = validateInternalQrCodeBatchGeneratePayload({
    objectTypeCode: "CP",
    quantity: "3",
    packageRuleId: "pack-cp-1",
    productItemId: "prod-1",
    sequenceDate: "2026-06-20",
    netWeight: "",
    bondedFlag: "true",
  });

  assert.equal(payload.quantity, 3);
  assert.equal(payload.objectTypeCode, "CP");
  assert.equal(payload.status, "已生成");
  assert.equal(payload.printStatus, undefined);
  assert.equal(payload.netWeight, null);
});

test("validateInternalQrCodePatchPayload blocks identity and print fields", () => {
  assert.throws(() => validateInternalQrCodePatchPayload({ qrCode: "SIM-YL-20260620-000009" }), /不允许修改二维码编号/);
  assert.throws(() => validateInternalQrCodePatchPayload({ objectTypeCode: "CP" }), /不允许修改对象类型/);
  assert.throws(() => validateInternalQrCodePatchPayload({ printStatus: "已打印" }), /不允许在二维码台账维护中修改打印状态/);

  assert.deepEqual(validateInternalQrCodePatchPayload({ netWeight: "1000", currentLocation: "原料仓", remark: "复核" }), {
    itemNameSnapshot: undefined,
    batchNoSnapshot: undefined,
    supplierBatchNoSnapshot: undefined,
    supplierPackageNoSnapshot: undefined,
    packageType: undefined,
    packageUnit: undefined,
    netWeight: 1000,
    grossWeight: undefined,
    weightUnit: undefined,
    currentLocation: "原料仓",
    bondedFlag: undefined,
    remark: "复核",
  });
});

test("validateInternalQrCodeVoidPayload requires a reason", () => {
  assert.throws(() => validateInternalQrCodeVoidPayload({ voidReason: "" }), /请填写作废原因/);
  assert.deepEqual(validateInternalQrCodeVoidPayload({ voidReason: " 标签贴错 " }), { voidReason: "标签贴错" });
});

test("buildInternalQrCodeSqlWhere supports QR ledger filters", () => {
  const where = buildInternalQrCodeSqlWhere(
    new URL(
      "http://127.0.0.1/api/v1/internal-qr-codes?keyword=NI&objectTypeCode=YL&objectCategory=物料对象&status=已生成&printStatus=未打印&packageRuleId=pack-1&supplierLabelRecordId=spl-1&importBatchId=imp-1&materialId=mat-1&productItemId=prod-1&manualId=manual-1&bondedFlag=true&createdAtFrom=2026-06-01&createdAtTo=2026-06-30",
    ),
  );

  assert.match(where.sql, /q\."objectTypeCode" = \?/);
  assert.match(where.sql, /q\."status" = \?/);
  assert.match(where.sql, /q\."printStatus" = \?/);
  assert.match(where.sql, /q\."supplierLabelRecordId" = \?/);
  assert.match(where.sql, /q\."bondedFlag" = \?/);
  assert.match(where.sql, /q\."createdAt" >= \?/);
  assert.match(where.sql, /q\."createdAt" <= \?/);
  assert.ok(where.params.includes("%NI%"));
  assert.ok(where.params.includes("YL"));
  assert.ok(where.params.includes(1));
});

test("serializeInternalQrCode exposes linked summaries and ledger-only boundaries", () => {
  const serialized = serializeInternalQrCode({
    id: "qr-1",
    qrCode: "SIM-YL-20260620-000001",
    qrPrefix: "SIM",
    qrObjectCodeId: "obj-1",
    objectTypeCode: "YL",
    objectTypeName: "原料",
    objectCategory: "物料对象",
    sequenceDate: new Date("2026-06-20T00:00:00.000Z"),
    sequenceNo: 1,
    status: "已生成",
    packageRuleId: "pack-1",
    supplierLabelRecordId: "spl-1",
    importBatchId: "imp-1",
    materialId: "mat-1",
    productItemId: null,
    manualId: "manual-1",
    exportBatchId: null,
    itemNameSnapshot: "演示前驱原料甲",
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
    printStatus: "未打印",
    printCount: 0,
    lastPrintedAt: null,
    voidReason: null,
    voidedAt: null,
    remark: "只生成台账",
    createdAt: new Date("2026-06-20T01:00:00.000Z"),
    updatedAt: new Date("2026-06-20T02:00:00.000Z"),
    packageRuleCode: "PACK-YL-001",
    supplierRecordCode: "SPL-202606-000001",
    importBatchNo: "IMP-202606-001",
    materialCode: "DEMO-RAW-01",
    materialName: "演示前驱原料甲",
    productItemCode: null,
    productItemName: null,
    manualNo: "E123456789",
    exportBatchNo: null,
  });

  assert.equal(serialized.value, "qr-1");
  assert.equal(serialized.label, "SIM-YL-20260620-000001 / 原料 / 演示前驱原料甲");
  assert.equal(serialized.sequenceDate, "2026-06-20");
  assert.equal(serialized.netWeightLabel, "1000 kg");
  assert.equal(serialized.grossWeightLabel, "待确认");
  assert.deepEqual(serialized.supplierLabelRecord, { id: "spl-1", recordCode: "SPL-202606-000001" });
  assert.deepEqual(serialized.material, { id: "mat-1", code: "DEMO-RAW-01", name: "演示前驱原料甲" });
  assert.equal(serialized.boundaryNote.includes("不生成二维码图片"), true);
});

test("seed items include demo ledgers without print, scan or inventory effects", () => {
  assert.deepEqual(
    INTERNAL_QR_CODE_SEED_ITEMS.map((item) => item.qrCode),
    ["SIM-YL-20260620-000001", "SIM-YL-20260620-000002", "SIM-CP-20260620-000001"],
  );
  assert.ok(INTERNAL_QR_CODE_SEED_ITEMS.every((item) => item.status === "已生成"));
  assert.ok(INTERNAL_QR_CODE_SEED_ITEMS.every((item) => item.printStatus === "未打印"));
  assert.ok(INTERNAL_QR_CODE_SEED_ITEMS.every((item) => !item.inventoryMovementId && !item.scanEventId));
});
