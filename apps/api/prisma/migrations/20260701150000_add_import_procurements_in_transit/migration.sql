-- Task 64: import procurement and in-transit basic ledger

CREATE TABLE "import_procurements" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "planNo" TEXT NOT NULL,
  "manualId" TEXT NOT NULL,
  "salesOrderId" TEXT,
  "supplierId" TEXT NOT NULL,
  "carrierId" TEXT,
  "buyerName" TEXT,
  "supplierContractNo" TEXT,
  "logisticsNo" TEXT,
  "transportMode" TEXT,
  "departurePort" TEXT,
  "destinationPort" TEXT,
  "expectedDepartureDate" DATETIME,
  "actualDepartureDate" DATETIME,
  "expectedArrivalPortDate" DATETIME,
  "actualArrivalPortDate" DATETIME,
  "expectedFactoryArrivalDate" DATETIME,
  "actualFactoryArrivalDate" DATETIME,
  "procurementStatus" TEXT NOT NULL DEFAULT '草稿',
  "transportStatus" TEXT NOT NULL DEFAULT '未发运',
  "customsStatus" TEXT NOT NULL DEFAULT '未开始',
  "documentStatus" TEXT NOT NULL DEFAULT '待补充',
  "linkedImportBatchId" TEXT,
  "ownerId" TEXT,
  "customsOwnerId" TEXT,
  "warehouseOwnerId" TEXT,
  "priority" TEXT NOT NULL DEFAULT '中',
  "riskLevel" TEXT NOT NULL DEFAULT '无',
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "import_procurements_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "import_procurements_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "import_procurements_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "import_procurements_carrierId_fkey" FOREIGN KEY ("carrierId") REFERENCES "carriers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "import_procurements_linkedImportBatchId_fkey" FOREIGN KEY ("linkedImportBatchId") REFERENCES "import_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "import_procurements_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "import_procurements_customsOwnerId_fkey" FOREIGN KEY ("customsOwnerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "import_procurements_warehouseOwnerId_fkey" FOREIGN KEY ("warehouseOwnerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "import_procurement_items" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "procurementId" TEXT NOT NULL,
  "materialId" TEXT NOT NULL,
  "salesOrderItemId" TEXT,
  "batchCodeId" TEXT,
  "plannedQuantity" DECIMAL NOT NULL DEFAULT 0,
  "shippedQuantity" DECIMAL NOT NULL DEFAULT 0,
  "arrivedQuantity" DECIMAL NOT NULL DEFAULT 0,
  "linkedImportQuantity" DECIMAL NOT NULL DEFAULT 0,
  "unit" TEXT NOT NULL,
  "supplierBatchNo" TEXT,
  "packageCount" INTEGER,
  "packageSpec" TEXT,
  "itemStatus" TEXT NOT NULL DEFAULT '待采购',
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "import_procurement_items_procurementId_fkey" FOREIGN KEY ("procurementId") REFERENCES "import_procurements" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "import_procurement_items_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "import_procurement_items_salesOrderItemId_fkey" FOREIGN KEY ("salesOrderItemId") REFERENCES "sales_order_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "import_procurement_items_batchCodeId_fkey" FOREIGN KEY ("batchCodeId") REFERENCES "batch_codes" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "import_procurements_planNo_key" ON "import_procurements"("planNo");
CREATE INDEX "import_procurements_manualId_idx" ON "import_procurements"("manualId");
CREATE INDEX "import_procurements_salesOrderId_idx" ON "import_procurements"("salesOrderId");
CREATE INDEX "import_procurements_supplierId_idx" ON "import_procurements"("supplierId");
CREATE INDEX "import_procurements_carrierId_idx" ON "import_procurements"("carrierId");
CREATE INDEX "import_procurements_linkedImportBatchId_idx" ON "import_procurements"("linkedImportBatchId");
CREATE INDEX "import_procurements_procurementStatus_idx" ON "import_procurements"("procurementStatus");
CREATE INDEX "import_procurements_transportStatus_idx" ON "import_procurements"("transportStatus");
CREATE INDEX "import_procurements_customsStatus_idx" ON "import_procurements"("customsStatus");
CREATE INDEX "import_procurements_documentStatus_idx" ON "import_procurements"("documentStatus");
CREATE INDEX "import_procurements_priority_idx" ON "import_procurements"("priority");
CREATE INDEX "import_procurements_riskLevel_idx" ON "import_procurements"("riskLevel");
CREATE INDEX "import_procurements_status_idx" ON "import_procurements"("status");
CREATE INDEX "import_procurements_expectedArrivalPortDate_idx" ON "import_procurements"("expectedArrivalPortDate");
CREATE INDEX "import_procurements_expectedFactoryArrivalDate_idx" ON "import_procurements"("expectedFactoryArrivalDate");

CREATE INDEX "import_procurement_items_procurementId_idx" ON "import_procurement_items"("procurementId");
CREATE INDEX "import_procurement_items_materialId_idx" ON "import_procurement_items"("materialId");
CREATE INDEX "import_procurement_items_salesOrderItemId_idx" ON "import_procurement_items"("salesOrderItemId");
CREATE INDEX "import_procurement_items_batchCodeId_idx" ON "import_procurement_items"("batchCodeId");
CREATE INDEX "import_procurement_items_itemStatus_idx" ON "import_procurement_items"("itemStatus");
CREATE INDEX "import_procurement_items_status_idx" ON "import_procurement_items"("status");
