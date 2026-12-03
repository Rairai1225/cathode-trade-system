-- Historical header links do not identify a purchase line or its quantity.
CREATE TABLE "import_procurement_allocations" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "procurementItemId" TEXT NOT NULL REFERENCES "import_procurement_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "importBatchId" TEXT NOT NULL REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "manualId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "quantity" DECIMAL NOT NULL CHECK ("quantity" > 0),
    "unit" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "import_procurement_allocations_procurementItemId_importBatchId_key" ON "import_procurement_allocations"("procurementItemId", "importBatchId");
CREATE INDEX "import_procurement_allocations_importBatchId_id_idx" ON "import_procurement_allocations"("importBatchId", "id");
