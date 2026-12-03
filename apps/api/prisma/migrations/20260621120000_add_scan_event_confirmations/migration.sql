-- CreateTable
CREATE TABLE "scan_event_confirmations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "confirmationCode" TEXT NOT NULL,
    "scanEventId" TEXT NOT NULL,
    "qrCodeId" TEXT,
    "qrCode" TEXT NOT NULL,
    "actionCode" TEXT NOT NULL,
    "actionName" TEXT NOT NULL,
    "confirmationStatus" TEXT NOT NULL DEFAULT '待确认',
    "confirmationResult" TEXT NOT NULL DEFAULT 'pending',
    "reviewDepartment" TEXT NOT NULL DEFAULT '系统',
    "confirmedById" TEXT,
    "confirmedByNameSnapshot" TEXT,
    "confirmedAt" DATETIME,
    "beforeQrStatus" TEXT,
    "afterQrStatus" TEXT,
    "inventoryMovementId" TEXT,
    "inventoryMovementNo" TEXT,
    "businessModule" TEXT,
    "businessRecordId" TEXT,
    "businessRecordNoSnapshot" TEXT,
    "failureReason" TEXT,
    "rejectReason" TEXT,
    "rollbackNote" TEXT,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "scan_event_confirmations_scanEventId_fkey" FOREIGN KEY ("scanEventId") REFERENCES "scan_events" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "scan_event_confirmations_qrCodeId_fkey" FOREIGN KEY ("qrCodeId") REFERENCES "internal_qr_codes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_event_confirmations_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "scan_event_confirmations_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "scan_event_confirmations_confirmationCode_key" ON "scan_event_confirmations"("confirmationCode");

-- CreateIndex
CREATE UNIQUE INDEX "scan_event_confirmations_scanEventId_key" ON "scan_event_confirmations"("scanEventId");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_qrCodeId_idx" ON "scan_event_confirmations"("qrCodeId");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_qrCode_idx" ON "scan_event_confirmations"("qrCode");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_confirmationStatus_idx" ON "scan_event_confirmations"("confirmationStatus");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_confirmationResult_idx" ON "scan_event_confirmations"("confirmationResult");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_reviewDepartment_idx" ON "scan_event_confirmations"("reviewDepartment");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_confirmedById_idx" ON "scan_event_confirmations"("confirmedById");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_inventoryMovementId_idx" ON "scan_event_confirmations"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_businessModule_idx" ON "scan_event_confirmations"("businessModule");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_businessRecordId_idx" ON "scan_event_confirmations"("businessRecordId");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_confirmedAt_idx" ON "scan_event_confirmations"("confirmedAt");

-- CreateIndex
CREATE INDEX "scan_event_confirmations_createdAt_idx" ON "scan_event_confirmations"("createdAt");
