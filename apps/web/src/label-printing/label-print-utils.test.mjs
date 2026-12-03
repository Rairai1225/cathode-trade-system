import assert from "node:assert/strict";
import test from "node:test";

import {
  LABEL_BOUNDARY_TIPS,
  LABEL_SIZE_MM,
  buildLabelModel,
  buildLabelPrintTitle,
  buildPrintableLabels,
  getLabelQrPayload,
} from "./label-print-utils.mjs";

const sampleQr = {
  id: "qr-1",
  qrCode: "SIM-YL-20350411-000001",
  objectTypeCode: "YL",
  objectTypeName: "原料",
  objectCategory: "物料对象",
  status: "已生成",
  printStatus: "未打印",
  itemNameSnapshot: "硫酸镍",
  batchNoSnapshot: "IMP-202606-001",
  supplierBatchNoSnapshot: "NI-202606-A",
  supplierPackageNoSnapshot: "TP-001",
  packageType: "吨袋+托盘",
  packageUnit: "托",
  netWeight: 1000,
  grossWeight: 1015,
  weightUnit: "kg",
  bondedFlag: true,
  sequenceDate: "2026-06-20",
  material: { code: "MAT-NI-001", name: "硫酸镍" },
  productItem: null,
  importBatch: { importBatchNo: "IMP-202606-001" },
  manual: { manualNo: "E123456789" },
};

test("label size is fixed to 80mm by 50mm", () => {
  assert.deepEqual(LABEL_SIZE_MM, { width: 80, height: 50 });
});

test("QR payload contains only the internal QR code", () => {
  assert.equal(getLabelQrPayload(sampleQr), "SIM-YL-20350411-000001");
});

test("buildLabelModel maps raw material label fields for business users", () => {
  const model = buildLabelModel(sampleQr);

  assert.equal(model.brand, "三元正极进料加工系统");
  assert.equal(model.subtitle, "进料加工内部标签");
  assert.equal(model.typeLabel, "保税原料");
  assert.equal(model.qrPayload, sampleQr.qrCode);
  assert.equal(model.primaryName, "硫酸镍");
  assert.equal(model.batchLine, "批号：IMP-202606-001");
  assert.equal(model.supplierLine, "供应商批号：NI-202606-A / 包装号：TP-001");
  assert.equal(model.weightLine, "净重：1000 kg / 毛重：1015 kg");
  assert.equal(model.packageLine, "包装：吨袋+托盘 / 托");
  assert.equal(model.sourceLine, "进口批次：IMP-202606-001 / 手册：E123456789");
  assert.equal(model.statusLine, "状态：已生成 / 保税");
});

test("buildLabelModel uses readable labels for product and document object types", () => {
  assert.equal(buildLabelModel({ ...sampleQr, objectTypeCode: "CP", objectTypeName: "成品" }).typeLabel, "成品");
  assert.equal(buildLabelModel({ ...sampleQr, objectTypeCode: "QQT", objectTypeName: "前驱体" }).typeLabel, "前驱体 / 中间品");
  assert.equal(buildLabelModel({ ...sampleQr, objectTypeCode: "CKD", objectTypeName: "出口单" }).typeLabel, "出口单");
  assert.equal(buildLabelModel({ ...sampleQr, objectTypeCode: "TP", objectTypeName: "托盘/吨袋" }).typeLabel, "托盘/吨袋");
});

test("buildPrintableLabels uses selected records first and falls back to current detail", () => {
  const second = { ...sampleQr, id: "qr-2", qrCode: "SIM-CP-20350411-000001", objectTypeCode: "CP" };

  assert.deepEqual(buildPrintableLabels([sampleQr, second], new Set(["qr-2"]), sampleQr).map((item) => item.id), ["qr-2"]);
  assert.deepEqual(buildPrintableLabels([sampleQr, second], new Set(), sampleQr).map((item) => item.id), ["qr-1"]);
  assert.deepEqual(buildPrintableLabels([sampleQr, second], new Set(), null), []);
});

test("print title and boundary tips keep browser-print scope clear", () => {
  assert.equal(buildLabelPrintTitle([sampleQr]), "标签预览与打印（1 张）");
  assert.equal(buildLabelPrintTitle([sampleQr, { ...sampleQr, id: "qr-2" }]), "标签预览与打印（2 张）");
  const tips = LABEL_BOUNDARY_TIPS.join(" ");
  assert.match(tips, /不连接蓝牙打印机/);
  assert.match(tips, /不执行 PDA 扫码/);
  assert.match(tips, /不改变库存/);
  assert.match(tips, /不代表货物已入库/);
});
