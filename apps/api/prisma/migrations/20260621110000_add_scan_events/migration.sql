-- CreateTable
CREATE TABLE "scan_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventCode" TEXT NOT NULL,
    "qrCodeId" TEXT,
    "qrCode" TEXT NOT NULL,
    "objectTypeCode" TEXT,
    "objectTypeName" TEXT,
    "objectCategory" TEXT,
    "actionCode" TEXT NOT NULL,
    "actionName" TEXT NOT NULL,
    "beforeStatus" TEXT,
    "afterStatus" TEXT,
    "ruleId" TEXT,
    "ruleCode" TEXT,
    "ruleMatched" BOOLEAN NOT NULL DEFAULT false,
    "resultStatus" TEXT NOT NULL,
    "resultMessage" TEXT NOT NULL,
    "isInventoryImpact" BOOLEAN NOT NULL DEFAULT false,
    "inventoryMovementId" TEXT,
    "requiresConfirmation" BOOLEAN NOT NULL DEFAULT false,
    "confirmationStatus" TEXT NOT NULL DEFAULT '无需确认',
    "sourceModule" TEXT NOT NULL DEFAULT 'web',
    "businessNode" TEXT,
    "importBatchId" TEXT,
    "outsourcingOrderId" TEXT,
    "productionRecordId" TEXT,
    "exportBatchId" TEXT,
    "materialId" TEXT,
    "productItemId" TEXT,
    "manualId" TEXT,
    "location" TEXT,
    "deviceCode" TEXT,
    "deviceName" TEXT,
    "appVersion" TEXT,
    "operatorId" TEXT,
    "operatorNameSnapshot" TEXT,
    "scannedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "scan_events_qrCodeId_fkey" FOREIGN KEY ("qrCodeId") REFERENCES "internal_qr_codes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "object_state_rules" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_outsourcingOrderId_fkey" FOREIGN KEY ("outsourcingOrderId") REFERENCES "outsourcing_orders" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_productionRecordId_fkey" FOREIGN KEY ("productionRecordId") REFERENCES "production_records" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_exportBatchId_fkey" FOREIGN KEY ("exportBatchId") REFERENCES "export_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_events_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "scan_events_eventCode_key" ON "scan_events"("eventCode");

-- CreateIndex
CREATE INDEX "scan_events_qrCodeId_idx" ON "scan_events"("qrCodeId");

-- CreateIndex
CREATE INDEX "scan_events_qrCode_idx" ON "scan_events"("qrCode");

-- CreateIndex
CREATE INDEX "scan_events_objectTypeCode_idx" ON "scan_events"("objectTypeCode");

-- CreateIndex
CREATE INDEX "scan_events_actionCode_idx" ON "scan_events"("actionCode");

-- CreateIndex
CREATE INDEX "scan_events_resultStatus_idx" ON "scan_events"("resultStatus");

-- CreateIndex
CREATE INDEX "scan_events_confirmationStatus_idx" ON "scan_events"("confirmationStatus");

-- CreateIndex
CREATE INDEX "scan_events_ruleMatched_idx" ON "scan_events"("ruleMatched");

-- CreateIndex
CREATE INDEX "scan_events_isInventoryImpact_idx" ON "scan_events"("isInventoryImpact");

-- CreateIndex
CREATE INDEX "scan_events_sourceModule_idx" ON "scan_events"("sourceModule");

-- CreateIndex
CREATE INDEX "scan_events_businessNode_idx" ON "scan_events"("businessNode");

-- CreateIndex
CREATE INDEX "scan_events_importBatchId_idx" ON "scan_events"("importBatchId");

-- CreateIndex
CREATE INDEX "scan_events_outsourcingOrderId_idx" ON "scan_events"("outsourcingOrderId");

-- CreateIndex
CREATE INDEX "scan_events_productionRecordId_idx" ON "scan_events"("productionRecordId");

-- CreateIndex
CREATE INDEX "scan_events_exportBatchId_idx" ON "scan_events"("exportBatchId");

-- CreateIndex
CREATE INDEX "scan_events_materialId_idx" ON "scan_events"("materialId");

-- CreateIndex
CREATE INDEX "scan_events_productItemId_idx" ON "scan_events"("productItemId");

-- CreateIndex
CREATE INDEX "scan_events_manualId_idx" ON "scan_events"("manualId");

-- CreateIndex
CREATE INDEX "scan_events_operatorId_idx" ON "scan_events"("operatorId");

-- CreateIndex
CREATE INDEX "scan_events_deviceCode_idx" ON "scan_events"("deviceCode");

-- CreateIndex
CREATE INDEX "scan_events_scannedAt_idx" ON "scan_events"("scannedAt");
