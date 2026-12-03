-- CreateTable
CREATE TABLE "manual_balance_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "manualId" TEXT NOT NULL,
    "itemKind" TEXT NOT NULL,
    "materialId" TEXT,
    "productItemId" TEXT,
    "balanceDirection" TEXT NOT NULL,
    "registeredQuantity" DECIMAL NOT NULL DEFAULT 0,
    "importedQuantity" DECIMAL NOT NULL DEFAULT 0,
    "inboundQuantity" DECIMAL NOT NULL DEFAULT 0,
    "outsourcedQuantity" DECIMAL NOT NULL DEFAULT 0,
    "outsourcingPendingQuantity" DECIMAL NOT NULL DEFAULT 0,
    "productionInputQuantity" DECIMAL NOT NULL DEFAULT 0,
    "productionOutputQuantity" DECIMAL NOT NULL DEFAULT 0,
    "outboundQuantity" DECIMAL NOT NULL DEFAULT 0,
    "declaredExportQuantity" DECIMAL NOT NULL DEFAULT 0,
    "currentStockQuantity" DECIMAL NOT NULL DEFAULT 0,
    "remainingQuantity" DECIMAL NOT NULL DEFAULT 0,
    "balanceStatus" TEXT NOT NULL,
    "reconciliationNote" TEXT,
    "lastCalculatedAt" DATETIME,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "manual_balance_items_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "manual_balance_items_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "manual_balance_items_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "import_batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "importBatchNo" TEXT NOT NULL,
    "manualId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "projectId" TEXT,
    "supplierName" TEXT NOT NULL,
    "sourceCountry" TEXT,
    "plannedQuantity" DECIMAL NOT NULL DEFAULT 0,
    "declaredQuantity" DECIMAL NOT NULL DEFAULT 0,
    "inboundQuantity" DECIMAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL,
    "declarationNo" TEXT,
    "declaredAt" DATETIME,
    "expectedArrivalAt" DATETIME,
    "inboundAt" DATETIME,
    "status" TEXT NOT NULL,
    "inboundStatus" TEXT NOT NULL,
    "attachmentStatus" TEXT,
    "purchaseOwnerId" TEXT,
    "customsOwnerId" TEXT,
    "warehouseOwnerId" TEXT,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "import_batches_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "import_batches_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "import_batches_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "import_batches_purchaseOwnerId_fkey" FOREIGN KEY ("purchaseOwnerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "import_batches_customsOwnerId_fkey" FOREIGN KEY ("customsOwnerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "import_batches_warehouseOwnerId_fkey" FOREIGN KEY ("warehouseOwnerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "inventory_movements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "movementNo" TEXT NOT NULL,
    "manualId" TEXT NOT NULL,
    "itemKind" TEXT NOT NULL,
    "materialId" TEXT,
    "productItemId" TEXT,
    "movementType" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "quantity" DECIMAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL,
    "stockLocation" TEXT NOT NULL,
    "sourceModule" TEXT NOT NULL,
    "sourceId" TEXT,
    "sourceNo" TEXT NOT NULL,
    "movementAt" DATETIME NOT NULL,
    "confirmedById" TEXT,
    "confirmedAt" DATETIME,
    "affectsManualBalance" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL,
    "adjustmentReason" TEXT,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "inventory_movements_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_movements_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "inventory_movements_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "inventory_movements_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "manual_balance_items_manualId_idx" ON "manual_balance_items"("manualId");

-- CreateIndex
CREATE INDEX "manual_balance_items_materialId_idx" ON "manual_balance_items"("materialId");

-- CreateIndex
CREATE INDEX "manual_balance_items_productItemId_idx" ON "manual_balance_items"("productItemId");

-- CreateIndex
CREATE INDEX "manual_balance_items_balanceStatus_idx" ON "manual_balance_items"("balanceStatus");

-- CreateIndex
CREATE UNIQUE INDEX "import_batches_importBatchNo_key" ON "import_batches"("importBatchNo");

-- CreateIndex
CREATE INDEX "import_batches_manualId_idx" ON "import_batches"("manualId");

-- CreateIndex
CREATE INDEX "import_batches_materialId_idx" ON "import_batches"("materialId");

-- CreateIndex
CREATE INDEX "import_batches_projectId_idx" ON "import_batches"("projectId");

-- CreateIndex
CREATE INDEX "import_batches_status_idx" ON "import_batches"("status");

-- CreateIndex
CREATE INDEX "import_batches_inboundStatus_idx" ON "import_batches"("inboundStatus");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_movements_movementNo_key" ON "inventory_movements"("movementNo");

-- CreateIndex
CREATE INDEX "inventory_movements_manualId_idx" ON "inventory_movements"("manualId");

-- CreateIndex
CREATE INDEX "inventory_movements_materialId_idx" ON "inventory_movements"("materialId");

-- CreateIndex
CREATE INDEX "inventory_movements_productItemId_idx" ON "inventory_movements"("productItemId");

-- CreateIndex
CREATE INDEX "inventory_movements_movementType_idx" ON "inventory_movements"("movementType");

-- CreateIndex
CREATE INDEX "inventory_movements_status_idx" ON "inventory_movements"("status");

-- CreateIndex
CREATE INDEX "inventory_movements_sourceModule_sourceNo_idx" ON "inventory_movements"("sourceModule", "sourceNo");
