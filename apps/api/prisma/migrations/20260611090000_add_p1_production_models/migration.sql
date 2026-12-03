-- CreateTable
CREATE TABLE "production_records" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productionNo" TEXT NOT NULL,
    "manualId" TEXT NOT NULL,
    "routeTemplateId" TEXT,
    "productionStage" TEXT NOT NULL,
    "productionDate" DATETIME,
    "productionBatchNo" TEXT,
    "status" TEXT NOT NULL,
    "consumptionId" TEXT,
    "processConfirmStatus" TEXT NOT NULL,
    "customsConfirmStatus" TEXT NOT NULL,
    "processConfirmedById" TEXT,
    "customsConfirmedById" TEXT,
    "processConfirmedAt" DATETIME,
    "customsConfirmedAt" DATETIME,
    "lossReason" TEXT,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "production_records_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "production_records_routeTemplateId_fkey" FOREIGN KEY ("routeTemplateId") REFERENCES "route_templates" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "production_records_consumptionId_fkey" FOREIGN KEY ("consumptionId") REFERENCES "consumptions" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "production_records_processConfirmedById_fkey" FOREIGN KEY ("processConfirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "production_records_customsConfirmedById_fkey" FOREIGN KEY ("customsConfirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "production_input_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productionRecordId" TEXT NOT NULL,
    "itemKind" TEXT NOT NULL,
    "materialId" TEXT,
    "productItemId" TEXT,
    "inputQuantity" DECIMAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL,
    "sourceStockLocation" TEXT,
    "inventoryMovementId" TEXT,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "production_input_items_productionRecordId_fkey" FOREIGN KEY ("productionRecordId") REFERENCES "production_records" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "production_input_items_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "production_input_items_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "production_input_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "production_output_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productionRecordId" TEXT NOT NULL,
    "productItemId" TEXT NOT NULL,
    "outputQuantity" DECIMAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL,
    "inboundLocation" TEXT,
    "isFinalExportProduct" BOOLEAN NOT NULL DEFAULT false,
    "inventoryMovementId" TEXT,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "production_output_items_productionRecordId_fkey" FOREIGN KEY ("productionRecordId") REFERENCES "production_records" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "production_output_items_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "production_output_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "production_records_productionNo_key" ON "production_records"("productionNo");

-- CreateIndex
CREATE INDEX "production_records_manualId_idx" ON "production_records"("manualId");

-- CreateIndex
CREATE INDEX "production_records_routeTemplateId_idx" ON "production_records"("routeTemplateId");

-- CreateIndex
CREATE INDEX "production_records_consumptionId_idx" ON "production_records"("consumptionId");

-- CreateIndex
CREATE INDEX "production_records_productionStage_idx" ON "production_records"("productionStage");

-- CreateIndex
CREATE INDEX "production_records_status_idx" ON "production_records"("status");

-- CreateIndex
CREATE INDEX "production_records_productionDate_idx" ON "production_records"("productionDate");

-- CreateIndex
CREATE INDEX "production_input_items_productionRecordId_idx" ON "production_input_items"("productionRecordId");

-- CreateIndex
CREATE INDEX "production_input_items_materialId_idx" ON "production_input_items"("materialId");

-- CreateIndex
CREATE INDEX "production_input_items_productItemId_idx" ON "production_input_items"("productItemId");

-- CreateIndex
CREATE INDEX "production_input_items_inventoryMovementId_idx" ON "production_input_items"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "production_output_items_productionRecordId_idx" ON "production_output_items"("productionRecordId");

-- CreateIndex
CREATE INDEX "production_output_items_productItemId_idx" ON "production_output_items"("productItemId");

-- CreateIndex
CREATE INDEX "production_output_items_inventoryMovementId_idx" ON "production_output_items"("inventoryMovementId");
