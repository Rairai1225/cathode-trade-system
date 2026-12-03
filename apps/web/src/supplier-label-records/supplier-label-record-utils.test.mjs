import assert from "node:assert/strict";
import test from "node:test";

import {
  SUPPLIER_LABEL_RECORD_BOUNDARY_TIPS,
  buildSupplierLabelRecordCsv,
  buildSupplierLabelRecordCsvFilename,
  createEmptySupplierLabelRecordForm,
  mapSupplierLabelRecordFormToPayload,
  supplierLabelRecordToForm,
  validateSupplierLabelRecordForm,
} from "./supplier-label-record-utils.mjs";

test("supplier label record validation requires core traceability fields", () => {
  assert.deepEqual(validateSupplierLabelRecordForm(createEmptySupplierLabelRecordForm()), [
    "请填写供应商名称",
    "请填写供应商标签品名",
    "请填写供应商批号",
    "请填写包装号",
  ]);

  assert.deepEqual(
    validateSupplierLabelRecordForm({
      ...createEmptySupplierLabelRecordForm(),
      supplierName: "Nickel Global Supplier",
      supplierMaterialName: "硫酸镍",
      supplierBatchNo: "NI-202606-A",
      supplierPackageNo: "TP-001",
      netWeight: "-1",
      grossWeight: "abc",
      productionDate: "bad-date",
      arrivalDate: "bad-date",
      exceptionFlag: true,
      exceptionNote: "",
    }),
    ["净重必须是大于等于 0 的数字", "毛重必须是大于等于 0 的数字", "生产日期不是有效日期", "到货日期不是有效日期", "异常记录请填写异常说明"],
  );
});

test("supplier label record payload preserves photo paths as text and does not upload files", () => {
  const payload = mapSupplierLabelRecordFormToPayload({
    ...createEmptySupplierLabelRecordForm(),
    recordCode: " spl-202606-000001 ",
    importBatchId: "imp-1",
    materialId: "mat-1",
    packageRuleId: "pack-1",
    supplierName: " Nickel Global Supplier ",
    supplierMaterialName: " 硫酸镍 ",
    supplierBatchNo: " NI-202606-A ",
    supplierPackageNo: " TP-001 ",
    supplierQrContent: " QR-001 ",
    netWeight: "1000",
    grossWeight: "",
    packageType: " 吨袋+托盘 ",
    originalLabelPhotoPath: " local://demo/supplier-label-ni-001.jpg ",
    packagePhotoPath: " 待上传 ",
    relabeledPhotoPath: "",
    manualNoSnapshot: " E123456789 ",
    exceptionFlag: false,
    remark: " 仅记录路径 ",
  });

  assert.equal(payload.recordCode, "SPL-202606-000001");
  assert.equal(payload.grossWeight, null);
  assert.equal(payload.originalLabelPhotoPath, "local://demo/supplier-label-ni-001.jpg");
  assert.equal(payload.packagePhotoPath, "待上传");
  assert.equal(payload.relabeledPhotoPath, null);
  assert.equal(payload.remark, "仅记录路径");
});

test("supplier label record form maps API item into editable values", () => {
  assert.deepEqual(
    supplierLabelRecordToForm({
      recordCode: "SPL-202606-000001",
      importBatchId: "imp-1",
      materialId: "mat-1",
      packageRuleId: "pack-1",
      supplierName: "Nickel Global Supplier",
      supplierMaterialName: "硫酸镍",
      supplierBatchNo: "NI-202606-A",
      supplierPackageNo: "TP-001",
      netWeight: 1000,
      grossWeight: null,
      productionDate: "2026-05-30T00:00:00.000Z",
      arrivalDate: "2026-06-10T00:00:00.000Z",
      bondedFlag: true,
      checkStatus: "已核对",
      relabelStatus: "未换标",
      exceptionFlag: false,
      isActive: true,
    }).productionDate,
    "2026-05-30",
  );
});

test("supplier label record CSV export keeps Chinese columns and boundary data", () => {
  const csv = buildSupplierLabelRecordCsv([
    {
      recordCode: "SPL-202606-000001",
      supplierName: "Nickel Global Supplier",
      supplierMaterialName: "硫酸镍",
      supplierBatchNo: "NI-202606-A",
      supplierPackageNo: "TP-001",
      supplierQrContent: "QR,001",
      netWeightLabel: "1000 kg",
      grossWeightLabel: "待确认",
      weightUnit: "kg",
      packageType: "吨袋+托盘",
      importBatch: { importBatchNo: "IMP-202606-001" },
      material: { code: "MAT-NI-001", name: "硫酸镍" },
      originCountry: "模拟地区 E",
      productionDate: "2026-05-30",
      arrivalDate: "2026-06-10",
      coaNo: "COA-001",
      originalLabelPhotoPath: "local://demo/supplier-label-ni-001.jpg",
      packagePhotoPath: "待上传",
      relabeledPhotoPath: "",
      internalQrCode: "",
      checkStatus: "已核对",
      relabelStatus: "未换标",
      exceptionFlag: false,
      exceptionNote: "",
      remark: "台账记录",
    },
  ]);

  assert.equal(buildSupplierLabelRecordCsvFilename(), "supplier-label-records.csv");
  assert.match(csv, /^﻿留存记录编号,供应商名称,供应商品名/);
  assert.match(csv, /"QR,001"/);
  assert.match(csv, /local:\/\/demo\/supplier-label-ni-001.jpg/);
});

test("supplier label record boundary tips exclude upload, scan and inventory execution", () => {
  const text = SUPPLIER_LABEL_RECORD_BOUNDARY_TIPS.join(" ");
  assert.match(text, /不生成二维码/);
  assert.match(text, /不打印标签/);
  assert.match(text, /不执行 PDA 扫码/);
  assert.match(text, /不改变库存/);
  assert.match(text, /不生成库存流水/);
  assert.match(text, /不真实上传照片/);
});
