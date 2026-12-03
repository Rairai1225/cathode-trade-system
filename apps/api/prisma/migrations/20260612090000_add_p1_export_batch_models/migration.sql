-- CreateTable
CREATE TABLE "export_batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "exportBatchNo" TEXT NOT NULL,
    "manualId" TEXT NOT NULL,
    "projectId" TEXT,
    "customerId" TEXT,
    "buyerName" TEXT,
    "destinationCountryOrRegion" TEXT,
    "tradeTerm" TEXT,
    "exportStatus" TEXT NOT NULL DEFAULT '待出库',
    "customsDeclarationStatus" TEXT NOT NULL DEFAULT '待报关',
    "documentStatus" TEXT NOT NULL DEFAULT '待准备',
    "plannedExportDate" DATETIME,
    "actualExportDate" DATETIME,
    "outboundDate" DATETIME,
    "declarationNo" TEXT,
    "transportMode" TEXT,
    "logisticsNo" TEXT,
    "stockLocation" TEXT,
    "customsConfirmedById" TEXT,
    "customsConfirmedAt" DATETIME,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "export_batches_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "export_batches_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "export_batches_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "export_batches_customsConfirmedById_fkey" FOREIGN KEY ("customsConfirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "export_batch_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "exportBatchId" TEXT NOT NULL,
    "productItemId" TEXT NOT NULL,
    "exportQuantity" DECIMAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL,
    "stockLocation" TEXT,
    "grossWeight" DECIMAL,
    "netWeight" DECIMAL,
    "packageCount" INTEGER,
    "packageType" TEXT,
    "inventoryMovementId" TEXT,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "export_batch_items_exportBatchId_fkey" FOREIGN KEY ("exportBatchId") REFERENCES "export_batches" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "export_batch_items_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "export_batch_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "export_batches_exportBatchNo_key" ON "export_batches"("exportBatchNo");

-- CreateIndex
CREATE INDEX "export_batches_manualId_idx" ON "export_batches"("manualId");

-- CreateIndex
CREATE INDEX "export_batches_projectId_idx" ON "export_batches"("projectId");

-- CreateIndex
CREATE INDEX "export_batches_customerId_idx" ON "export_batches"("customerId");

-- CreateIndex
CREATE INDEX "export_batches_exportStatus_idx" ON "export_batches"("exportStatus");

-- CreateIndex
CREATE INDEX "export_batches_customsDeclarationStatus_idx" ON "export_batches"("customsDeclarationStatus");

-- CreateIndex
CREATE INDEX "export_batches_documentStatus_idx" ON "export_batches"("documentStatus");

-- CreateIndex
CREATE INDEX "export_batches_plannedExportDate_idx" ON "export_batches"("plannedExportDate");

-- CreateIndex
CREATE INDEX "export_batches_actualExportDate_idx" ON "export_batches"("actualExportDate");

-- CreateIndex
CREATE INDEX "export_batch_items_exportBatchId_idx" ON "export_batch_items"("exportBatchId");

-- CreateIndex
CREATE INDEX "export_batch_items_productItemId_idx" ON "export_batch_items"("productItemId");

-- CreateIndex
CREATE INDEX "export_batch_items_inventoryMovementId_idx" ON "export_batch_items"("inventoryMovementId");
