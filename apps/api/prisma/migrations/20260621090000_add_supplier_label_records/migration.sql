-- CreateTable
CREATE TABLE "supplier_label_records" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "recordCode" TEXT NOT NULL,
    "importBatchId" TEXT,
    "materialId" TEXT,
    "packageRuleId" TEXT,
    "supplierName" TEXT NOT NULL,
    "supplierMaterialName" TEXT NOT NULL,
    "supplierBatchNo" TEXT NOT NULL,
    "supplierPackageNo" TEXT NOT NULL,
    "supplierQrContent" TEXT,
    "netWeight" DECIMAL,
    "grossWeight" DECIMAL,
    "weightUnit" TEXT NOT NULL DEFAULT 'kg',
    "packageType" TEXT,
    "originCountry" TEXT,
    "productionDate" DATETIME,
    "arrivalDate" DATETIME,
    "coaNo" TEXT,
    "invoiceNo" TEXT,
    "packingListNo" TEXT,
    "customsDeclarationNo" TEXT,
    "originalLabelPhotoPath" TEXT,
    "packagePhotoPath" TEXT,
    "relabeledPhotoPath" TEXT,
    "internalQrCode" TEXT,
    "internalQrCodeId" TEXT,
    "manualNoSnapshot" TEXT,
    "bondedFlag" BOOLEAN NOT NULL DEFAULT true,
    "checkStatus" TEXT NOT NULL DEFAULT '待核对',
    "relabelStatus" TEXT NOT NULL DEFAULT '未换标',
    "exceptionFlag" BOOLEAN NOT NULL DEFAULT false,
    "exceptionNote" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "supplier_label_records_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "supplier_label_records_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "supplier_label_records_packageRuleId_fkey" FOREIGN KEY ("packageRuleId") REFERENCES "package_rules" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "supplier_label_records_recordCode_key" ON "supplier_label_records"("recordCode");

-- CreateIndex
CREATE INDEX "supplier_label_records_importBatchId_idx" ON "supplier_label_records"("importBatchId");

-- CreateIndex
CREATE INDEX "supplier_label_records_materialId_idx" ON "supplier_label_records"("materialId");

-- CreateIndex
CREATE INDEX "supplier_label_records_packageRuleId_idx" ON "supplier_label_records"("packageRuleId");

-- CreateIndex
CREATE INDEX "supplier_label_records_supplierName_idx" ON "supplier_label_records"("supplierName");

-- CreateIndex
CREATE INDEX "supplier_label_records_supplierBatchNo_idx" ON "supplier_label_records"("supplierBatchNo");

-- CreateIndex
CREATE INDEX "supplier_label_records_supplierPackageNo_idx" ON "supplier_label_records"("supplierPackageNo");

-- CreateIndex
CREATE INDEX "supplier_label_records_checkStatus_idx" ON "supplier_label_records"("checkStatus");

-- CreateIndex
CREATE INDEX "supplier_label_records_relabelStatus_idx" ON "supplier_label_records"("relabelStatus");

-- CreateIndex
CREATE INDEX "supplier_label_records_exceptionFlag_idx" ON "supplier_label_records"("exceptionFlag");

-- CreateIndex
CREATE INDEX "supplier_label_records_isActive_idx" ON "supplier_label_records"("isActive");

-- CreateIndex
CREATE INDEX "supplier_label_records_arrivalDate_idx" ON "supplier_label_records"("arrivalDate");
