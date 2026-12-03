// Adds an independently generated example of receiving a supplier label and checking it on a handheld.
export async function seedFieldExample(db) {
  const reference = "DEMO-SUP-LABEL-01";
  if (await db.supplierLabelRecord.findUnique({ where: { recordCode: reference } })) return;
  const incoming = await db.importBatch.findUniqueOrThrow({
    where: { importBatchNo: "DEMO-IMPORT-02" },
    include: { manual: true, material: true, supplier: true },
  });
  const batch = await db.batchCode.findUniqueOrThrow({ where: { batchCode: "DEMO-RAW-BATCH-02" } });
  const type = await db.qrObjectCode.findUniqueOrThrow({ where: { code: "YL" } });
  const location = await db.storageLocation.findFirstOrThrow({
    where: { locationCode: "DEMO-BIN-01" },
  });
  const report = await db.qualityInspectionReport.findUniqueOrThrow({
    where: { reportNo: "DEMO-QC-02" },
  });
  const warehouseUser = await db.user.findUniqueOrThrow({
    where: { email: "warehouse@example.test" },
  });
  const source = await db.supplierLabelRecord.create({
    data: {
      recordCode: reference,
      importBatchId: incoming.id,
      materialId: incoming.materialId,
      supplierName: incoming.supplier.supplierName,
      supplierMaterialName: incoming.material.name,
      supplierBatchNo: batch.batchCode,
      supplierPackageNo: "DEMO-SUBPACK-01",
      supplierQrContent: "SIM-SUPPLIER-PACK-01",
      netWeight: 5,
      grossWeight: 5.4,
      weightUnit: "kg",
      packageType: "演示小包装",
      arrivalDate: incoming.inboundAt,
      coaNo: report.reportNo,
      manualNoSnapshot: incoming.manual.manualNo,
      checkStatus: "已核对",
      relabelStatus: "已换标",
      remark: "本记录对应演示批次中的一件包装。",
    },
  });
  const sequenceDate = incoming.inboundAt;
  const dateKey = sequenceDate.toISOString().slice(0, 10).replaceAll("-", "");
  const qr = await db.internalQrCode.create({
    data: {
      qrCode: `SIM-YL-${dateKey}-000001`,
      qrPrefix: "SIM",
      qrObjectCodeId: type.id,
      objectTypeCode: type.code,
      objectTypeName: type.name,
      objectCategory: type.category,
      sequenceDate,
      sequenceNo: 1,
      status: "已入库",
      supplierLabelRecordId: source.id,
      importBatchId: incoming.id,
      materialId: incoming.materialId,
      manualId: incoming.manualId,
      itemNameSnapshot: incoming.material.name,
      batchNoSnapshot: batch.batchCode,
      supplierBatchNoSnapshot: batch.batchCode,
      supplierPackageNoSnapshot: source.supplierPackageNo,
      netWeight: 5,
      grossWeight: 5.4,
      weightUnit: "kg",
      packageUnit: "件",
      currentLocation: location.locationCode,
      bondedFlag: true,
    },
  });
  await db.supplierLabelRecord.update({
    where: { id: source.id },
    data: { internalQrCodeId: qr.id, internalQrCode: qr.qrCode },
  });
  const scan = await db.scanEvent.create({
    data: {
      eventCode: "DEMO-FIELD-QUERY-01",
      qrCodeId: qr.id,
      qrCode: qr.qrCode,
      objectTypeCode: type.code,
      objectTypeName: type.name,
      actionCode: "production_issue",
      actionName: "生产领用",
      beforeStatus: "已入库",
      afterStatus: "已入库",
      resultStatus: "pending_confirmation",
      resultMessage: "模拟领用申请已提交，等待审核。",
      requiresConfirmation: true,
      confirmationStatus: "待确认",
      importBatchId: incoming.id,
      materialId: incoming.materialId,
      manualId: incoming.manualId,
      location: location.locationCode,
      operatorId: warehouseUser.id,
      operatorNameSnapshot: warehouseUser.name,
      scannedAt: incoming.inboundAt,
    },
  });
  await db.pdaWorkRequest.upsert({
    where: { requestCode: "DEMO-FIELD-WORK-01" },
    update: {},
    create: {
      requestCode: "DEMO-FIELD-WORK-01",
      workType: "production_issue",
      status: "submitted",
      title: "核对演示原料包装领用",
      scanEventId: scan.id,
      internalQrCodeId: qr.id,
      internalQrCode: qr.qrCode,
      manualId: incoming.manualId,
      materialId: incoming.materialId,
      batchNo: batch.batchCode,
      quantity: 5,
      unit: "kg",
      submittedByUserId: warehouseUser.id,
      submittedByName: warehouseUser.name,
    },
  });
}
