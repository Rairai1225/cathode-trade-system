-- CreateTable
CREATE TABLE "internal_qr_codes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "qrCode" TEXT NOT NULL,
    "qrPrefix" TEXT NOT NULL DEFAULT 'SIM',
    "qrObjectCodeId" TEXT NOT NULL,
    "objectTypeCode" TEXT NOT NULL,
    "objectTypeName" TEXT NOT NULL,
    "objectCategory" TEXT NOT NULL,
    "sequenceDate" DATETIME NOT NULL,
    "sequenceNo" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT '已生成',
    "packageRuleId" TEXT,
    "supplierLabelRecordId" TEXT,
    "importBatchId" TEXT,
    "materialId" TEXT,
    "productItemId" TEXT,
    "manualId" TEXT,
    "exportBatchId" TEXT,
    "itemNameSnapshot" TEXT,
    "batchNoSnapshot" TEXT,
    "supplierBatchNoSnapshot" TEXT,
    "supplierPackageNoSnapshot" TEXT,
    "packageType" TEXT,
    "packageUnit" TEXT,
    "netWeight" DECIMAL,
    "grossWeight" DECIMAL,
    "weightUnit" TEXT NOT NULL DEFAULT 'kg',
    "currentLocation" TEXT,
    "bondedFlag" BOOLEAN NOT NULL DEFAULT true,
    "printStatus" TEXT NOT NULL DEFAULT '未打印',
    "printCount" INTEGER NOT NULL DEFAULT 0,
    "lastPrintedAt" DATETIME,
    "voidReason" TEXT,
    "voidedAt" DATETIME,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "internal_qr_codes_qrObjectCodeId_fkey" FOREIGN KEY ("qrObjectCodeId") REFERENCES "qr_object_codes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "internal_qr_codes_packageRuleId_fkey" FOREIGN KEY ("packageRuleId") REFERENCES "package_rules" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "internal_qr_codes_supplierLabelRecordId_fkey" FOREIGN KEY ("supplierLabelRecordId") REFERENCES "supplier_label_records" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "internal_qr_codes_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "internal_qr_codes_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "internal_qr_codes_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "internal_qr_codes_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "internal_qr_codes_exportBatchId_fkey" FOREIGN KEY ("exportBatchId") REFERENCES "export_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "internal_qr_codes_qrCode_key" ON "internal_qr_codes"("qrCode");

-- CreateIndex
CREATE UNIQUE INDEX "internal_qr_codes_objectTypeCode_sequenceDate_sequenceNo_key" ON "internal_qr_codes"("objectTypeCode", "sequenceDate", "sequenceNo");

-- CreateIndex
CREATE INDEX "internal_qr_codes_qrObjectCodeId_idx" ON "internal_qr_codes"("qrObjectCodeId");

-- CreateIndex
CREATE INDEX "internal_qr_codes_objectTypeCode_idx" ON "internal_qr_codes"("objectTypeCode");

-- CreateIndex
CREATE INDEX "internal_qr_codes_objectCategory_idx" ON "internal_qr_codes"("objectCategory");

-- CreateIndex
CREATE INDEX "internal_qr_codes_status_idx" ON "internal_qr_codes"("status");

-- CreateIndex
CREATE INDEX "internal_qr_codes_printStatus_idx" ON "internal_qr_codes"("printStatus");

-- CreateIndex
CREATE INDEX "internal_qr_codes_packageRuleId_idx" ON "internal_qr_codes"("packageRuleId");

-- CreateIndex
CREATE INDEX "internal_qr_codes_supplierLabelRecordId_idx" ON "internal_qr_codes"("supplierLabelRecordId");

-- CreateIndex
CREATE INDEX "internal_qr_codes_importBatchId_idx" ON "internal_qr_codes"("importBatchId");

-- CreateIndex
CREATE INDEX "internal_qr_codes_materialId_idx" ON "internal_qr_codes"("materialId");

-- CreateIndex
CREATE INDEX "internal_qr_codes_productItemId_idx" ON "internal_qr_codes"("productItemId");

-- CreateIndex
CREATE INDEX "internal_qr_codes_manualId_idx" ON "internal_qr_codes"("manualId");

-- CreateIndex
CREATE INDEX "internal_qr_codes_exportBatchId_idx" ON "internal_qr_codes"("exportBatchId");

-- CreateIndex
CREATE INDEX "internal_qr_codes_bondedFlag_idx" ON "internal_qr_codes"("bondedFlag");

-- CreateIndex
CREATE INDEX "internal_qr_codes_createdAt_idx" ON "internal_qr_codes"("createdAt");
