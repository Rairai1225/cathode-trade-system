import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  SUPPLIER_LABEL_RECORD_SEED_ITEMS,
  buildSupplierLabelRecordSqlWhere,
  serializeSupplierLabelRecord,
  validateSupplierLabelRecordPayload,
} = require("./supplier-label-record-api.js");

test("validateSupplierLabelRecordPayload requires supplier label core fields", () => {
  assert.throws(
    () =>
      validateSupplierLabelRecordPayload({
        supplierName: "",
        supplierMaterialName: "演示前驱原料甲",
        supplierBatchNo: "NI-202606",
        supplierPackageNo: "TP-001",
      }),
    /请填写供应商名称/,
  );
  assert.throws(
    () =>
      validateSupplierLabelRecordPayload({
        supplierName: "Nickel Global Supplier",
        supplierMaterialName: "",
        supplierBatchNo: "NI-202606",
        supplierPackageNo: "TP-001",
      }),
    /请填写供应商标签品名/,
  );
  assert.throws(
    () =>
      validateSupplierLabelRecordPayload({
        supplierName: "Nickel Global Supplier",
        supplierMaterialName: "演示前驱原料甲",
        supplierBatchNo: "",
        supplierPackageNo: "TP-001",
      }),
    /请填写供应商批号/,
  );
  assert.throws(
    () =>
      validateSupplierLabelRecordPayload({
        supplierName: "Nickel Global Supplier",
        supplierMaterialName: "演示前驱原料甲",
        supplierBatchNo: "NI-202606",
        supplierPackageNo: "",
      }),
    /请填写包装号/,
  );
});

test("validateSupplierLabelRecordPayload maps weights, statuses and photo paths without uploading files", () => {
  assert.deepEqual(
    validateSupplierLabelRecordPayload({
      recordCode: " spl-202606-000001 ",
      importBatchId: " import-1 ",
      materialId: " mat-1 ",
      packageRuleId: " pack-1 ",
      supplierName: " Nickel Global Supplier ",
      supplierMaterialName: " 演示前驱原料甲 ",
      supplierBatchNo: " NI-202606-A ",
      supplierPackageNo: " TP-001 ",
      supplierQrContent: " QR-ORIGINAL-001 ",
      netWeight: "1000.5",
      grossWeight: "",
      weightUnit: "",
      packageType: " 吨袋+托盘 ",
      originCountry: " 印度尼西亚 ",
      productionDate: "2026-05-30",
      arrivalDate: "2026-06-10",
      coaNo: " COA-001 ",
      invoiceNo: "",
      packingListNo: " PL-001 ",
      customsDeclarationNo: " DECL-001 ",
      originalLabelPhotoPath: " local://demo/supplier-label-ni-001.jpg ",
      packagePhotoPath: " 待上传 ",
      relabeledPhotoPath: "",
      internalQrCode: "",
      internalQrCodeId: "",
      manualNoSnapshot: " E123456789 ",
      bondedFlag: "是",
      checkStatus: "",
      relabelStatus: "",
      exceptionFlag: "false",
      exceptionNote: "",
      isActive: "true",
      remark: " 仅记录路径，不上传文件 ",
    }),
    {
      recordCode: "SPL-202606-000001",
      importBatchId: "import-1",
      materialId: "mat-1",
      packageRuleId: "pack-1",
      supplierName: "Nickel Global Supplier",
      supplierMaterialName: "演示前驱原料甲",
      supplierBatchNo: "NI-202606-A",
      supplierPackageNo: "TP-001",
      supplierQrContent: "QR-ORIGINAL-001",
      netWeight: 1000.5,
      grossWeight: null,
      weightUnit: "kg",
      packageType: "吨袋+托盘",
      originCountry: "印度尼西亚",
      productionDate: new Date("2026-05-30T00:00:00.000Z"),
      arrivalDate: new Date("2026-06-10T00:00:00.000Z"),
      coaNo: "COA-001",
      invoiceNo: null,
      packingListNo: "PL-001",
      customsDeclarationNo: "DECL-001",
      originalLabelPhotoPath: "local://demo/supplier-label-ni-001.jpg",
      packagePhotoPath: "待上传",
      relabeledPhotoPath: null,
      internalQrCode: null,
      internalQrCodeId: null,
      manualNoSnapshot: "E123456789",
      bondedFlag: true,
      checkStatus: "待核对",
      relabelStatus: "未换标",
      exceptionFlag: false,
      exceptionNote: null,
      isActive: true,
      remark: "仅记录路径，不上传文件",
    },
  );
});

test("buildSupplierLabelRecordSqlWhere supports traceability filters", () => {
  const where = buildSupplierLabelRecordSqlWhere(
    new URL(
      "http://127.0.0.1/api/v1/supplier-label-records?keyword=NI&importBatchId=imp-1&materialId=mat-1&supplierName=Nickel&supplierBatchNo=B01&supplierPackageNo=TP01&checkStatus=异常&relabelStatus=未换标&exceptionFlag=true&active=false&arrivalDateFrom=2026-06-01&arrivalDateTo=2026-06-30",
    ),
  );

  assert.match(where.sql, /"importBatchId" = \?/);
  assert.match(where.sql, /"materialId" = \?/);
  assert.match(where.sql, /"supplierName" LIKE \?/);
  assert.match(where.sql, /"supplierBatchNo" LIKE \?/);
  assert.match(where.sql, /"supplierPackageNo" LIKE \?/);
  assert.match(where.sql, /"checkStatus" = \?/);
  assert.match(where.sql, /"relabelStatus" = \?/);
  assert.match(where.sql, /"exceptionFlag" = \?/);
  assert.match(where.sql, /"isActive" = \?/);
  assert.match(where.sql, /"arrivalDate" >= \?/);
  assert.match(where.sql, /"arrivalDate" <= \?/);
  assert.ok(where.params.includes("%NI%"));
  assert.ok(where.params.includes("imp-1"));
  assert.ok(where.params.includes(1));
  assert.ok(where.params.includes(0));
});

test("serializeSupplierLabelRecord keeps photo paths as ledger text and exposes linked summaries", () => {
  const serialized = serializeSupplierLabelRecord({
    id: "record-1",
    recordCode: "SPL-202606-000001",
    importBatchId: "imp-1",
    materialId: "mat-1",
    packageRuleId: "pack-1",
    supplierName: "Nickel Global Supplier",
    supplierMaterialName: "演示前驱原料甲",
    supplierBatchNo: "NI-202606-A",
    supplierPackageNo: "TP-001",
    supplierQrContent: "QR-ORIGINAL-001",
    netWeight: 1000,
    grossWeight: null,
    weightUnit: "kg",
    packageType: "吨袋+托盘",
    originCountry: "印度尼西亚",
    productionDate: new Date("2026-05-30T00:00:00.000Z"),
    arrivalDate: new Date("2026-06-10T00:00:00.000Z"),
    coaNo: "COA-001",
    invoiceNo: null,
    packingListNo: "PL-001",
    customsDeclarationNo: "DECL-001",
    originalLabelPhotoPath: "local://demo/supplier-label-ni-001.jpg",
    packagePhotoPath: "待上传",
    relabeledPhotoPath: null,
    internalQrCode: null,
    internalQrCodeId: null,
    manualNoSnapshot: "E123456789",
    bondedFlag: true,
    checkStatus: "已核对",
    relabelStatus: "未换标",
    exceptionFlag: false,
    exceptionNote: null,
    isActive: true,
    remark: "台账记录",
    createdAt: new Date("2026-06-20T00:00:00.000Z"),
    updatedAt: new Date("2026-06-20T01:00:00.000Z"),
    importBatchNo: "IMP-202606-001",
    materialCode: "DEMO-RAW-01",
    materialName: "演示前驱原料甲",
    packageRuleCode: "PACK-YL-001",
  });

  assert.equal(serialized.value, "record-1");
  assert.equal(serialized.label, "SPL-202606-000001 - Nickel Global Supplier / NI-202606-A / TP-001");
  assert.equal(serialized.netWeightLabel, "1000 kg");
  assert.equal(serialized.grossWeightLabel, "待确认");
  assert.equal(serialized.originalLabelPhotoPath, "local://demo/supplier-label-ni-001.jpg");
  assert.deepEqual(serialized.importBatch, { id: "imp-1", importBatchNo: "IMP-202606-001" });
  assert.deepEqual(serialized.material, { id: "mat-1", code: "DEMO-RAW-01", name: "演示前驱原料甲" });
});

test("seed items provide demo records without real uploaded files or internal QR codes", () => {
  assert.deepEqual(
    SUPPLIER_LABEL_RECORD_SEED_ITEMS.map((item) => item.recordCode),
    ["SPL-202606-000001", "SPL-202606-000002"],
  );
  assert.ok(SUPPLIER_LABEL_RECORD_SEED_ITEMS.every((item) => !item.internalQrCode && !item.internalQrCodeId));
  assert.ok(SUPPLIER_LABEL_RECORD_SEED_ITEMS.every((item) => String(item.originalLabelPhotoPath).startsWith("local://demo/")));
});
