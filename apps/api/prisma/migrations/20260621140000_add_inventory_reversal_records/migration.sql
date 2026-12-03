-- CreateTable
CREATE TABLE "inventory_reversal_records" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reversalCode" TEXT NOT NULL,
    "originalInventoryMovementId" TEXT NOT NULL,
    "originalInventoryMovementNo" TEXT NOT NULL,
    "reversalInventoryMovementId" TEXT,
    "reversalInventoryMovementNo" TEXT,
    "scanEventId" TEXT,
    "scanEventConfirmationId" TEXT,
    "qrCodeId" TEXT,
    "qrCode" TEXT,
    "businessModule" TEXT,
    "businessRecordId" TEXT,
    "businessRecordNoSnapshot" TEXT,
    "reversalReason" TEXT NOT NULL,
    "reversalType" TEXT NOT NULL DEFAULT '全额冲正',
    "reversalQuantity" DECIMAL,
    "quantityUnit" TEXT,
    "reviewDepartment" TEXT NOT NULL DEFAULT '系统',
    "requestedById" TEXT,
    "requestedByNameSnapshot" TEXT,
    "requestedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedById" TEXT,
    "confirmedByNameSnapshot" TEXT,
    "confirmedAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT '待确认',
    "result" TEXT NOT NULL DEFAULT 'pending',
    "failureReason" TEXT,
    "rejectReason" TEXT,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "inventory_reversal_records_originalInventoryMovementId_fkey" FOREIGN KEY ("originalInventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_reversal_records_reversalInventoryMovementId_fkey" FOREIGN KEY ("reversalInventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "inventory_reversal_records_scanEventId_fkey" FOREIGN KEY ("scanEventId") REFERENCES "scan_events" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "inventory_reversal_records_scanEventConfirmationId_fkey" FOREIGN KEY ("scanEventConfirmationId") REFERENCES "scan_event_confirmations" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "inventory_reversal_records_qrCodeId_fkey" FOREIGN KEY ("qrCodeId") REFERENCES "internal_qr_codes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "inventory_reversal_records_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "inventory_reversal_records_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "inventory_reversal_records_reversalCode_key" ON "inventory_reversal_records"("reversalCode");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_originalInventoryMovementId_idx" ON "inventory_reversal_records"("originalInventoryMovementId");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_reversalInventoryMovementId_idx" ON "inventory_reversal_records"("reversalInventoryMovementId");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_scanEventId_idx" ON "inventory_reversal_records"("scanEventId");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_scanEventConfirmationId_idx" ON "inventory_reversal_records"("scanEventConfirmationId");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_qrCodeId_idx" ON "inventory_reversal_records"("qrCodeId");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_status_idx" ON "inventory_reversal_records"("status");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_result_idx" ON "inventory_reversal_records"("result");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_businessModule_idx" ON "inventory_reversal_records"("businessModule");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_businessRecordId_idx" ON "inventory_reversal_records"("businessRecordId");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_reviewDepartment_idx" ON "inventory_reversal_records"("reviewDepartment");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_requestedById_idx" ON "inventory_reversal_records"("requestedById");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_confirmedById_idx" ON "inventory_reversal_records"("confirmedById");

-- CreateIndex
CREATE INDEX "inventory_reversal_records_createdAt_idx" ON "inventory_reversal_records"("createdAt");
