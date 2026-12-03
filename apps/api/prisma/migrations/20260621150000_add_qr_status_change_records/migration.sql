-- CreateTable
CREATE TABLE "qr_status_change_records" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "changeCode" TEXT NOT NULL,
    "qrCodeId" TEXT NOT NULL,
    "qrCode" TEXT NOT NULL,
    "objectTypeCode" TEXT NOT NULL,
    "fromStatus" TEXT NOT NULL,
    "toStatus" TEXT NOT NULL,
    "changeType" TEXT NOT NULL DEFAULT '状态纠正',
    "changeReason" TEXT NOT NULL,
    "relatedInventoryReversalRecordId" TEXT,
    "relatedInventoryMovementId" TEXT,
    "scanEventId" TEXT,
    "scanEventConfirmationId" TEXT,
    "businessModule" TEXT,
    "businessRecordId" TEXT,
    "businessRecordNoSnapshot" TEXT,
    "reviewDepartment" TEXT NOT NULL DEFAULT '系统',
    "changedById" TEXT,
    "changedByNameSnapshot" TEXT,
    "changedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT '待确认',
    "result" TEXT NOT NULL DEFAULT 'pending',
    "confirmedById" TEXT,
    "confirmedByNameSnapshot" TEXT,
    "confirmedAt" DATETIME,
    "rejectReason" TEXT,
    "failureReason" TEXT,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "qr_status_change_records_qrCodeId_fkey" FOREIGN KEY ("qrCodeId") REFERENCES "internal_qr_codes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "qr_status_change_records_relatedInventoryReversalRecordId_fkey" FOREIGN KEY ("relatedInventoryReversalRecordId") REFERENCES "inventory_reversal_records" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "qr_status_change_records_relatedInventoryMovementId_fkey" FOREIGN KEY ("relatedInventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "qr_status_change_records_scanEventId_fkey" FOREIGN KEY ("scanEventId") REFERENCES "scan_events" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "qr_status_change_records_scanEventConfirmationId_fkey" FOREIGN KEY ("scanEventConfirmationId") REFERENCES "scan_event_confirmations" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "qr_status_change_records_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "qr_status_change_records_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "qr_status_change_records_changeCode_key" ON "qr_status_change_records"("changeCode");

-- CreateIndex
CREATE INDEX "qr_status_change_records_qrCodeId_idx" ON "qr_status_change_records"("qrCodeId");

-- CreateIndex
CREATE INDEX "qr_status_change_records_qrCode_idx" ON "qr_status_change_records"("qrCode");

-- CreateIndex
CREATE INDEX "qr_status_change_records_objectTypeCode_idx" ON "qr_status_change_records"("objectTypeCode");

-- CreateIndex
CREATE INDEX "qr_status_change_records_fromStatus_idx" ON "qr_status_change_records"("fromStatus");

-- CreateIndex
CREATE INDEX "qr_status_change_records_toStatus_idx" ON "qr_status_change_records"("toStatus");

-- CreateIndex
CREATE INDEX "qr_status_change_records_changeType_idx" ON "qr_status_change_records"("changeType");

-- CreateIndex
CREATE INDEX "qr_status_change_records_status_idx" ON "qr_status_change_records"("status");

-- CreateIndex
CREATE INDEX "qr_status_change_records_result_idx" ON "qr_status_change_records"("result");

-- CreateIndex
CREATE INDEX "qr_status_change_records_relatedInventoryReversalRecordId_idx" ON "qr_status_change_records"("relatedInventoryReversalRecordId");

-- CreateIndex
CREATE INDEX "qr_status_change_records_relatedInventoryMovementId_idx" ON "qr_status_change_records"("relatedInventoryMovementId");

-- CreateIndex
CREATE INDEX "qr_status_change_records_scanEventId_idx" ON "qr_status_change_records"("scanEventId");

-- CreateIndex
CREATE INDEX "qr_status_change_records_scanEventConfirmationId_idx" ON "qr_status_change_records"("scanEventConfirmationId");

-- CreateIndex
CREATE INDEX "qr_status_change_records_businessModule_idx" ON "qr_status_change_records"("businessModule");

-- CreateIndex
CREATE INDEX "qr_status_change_records_businessRecordId_idx" ON "qr_status_change_records"("businessRecordId");

-- CreateIndex
CREATE INDEX "qr_status_change_records_reviewDepartment_idx" ON "qr_status_change_records"("reviewDepartment");

-- CreateIndex
CREATE INDEX "qr_status_change_records_changedById_idx" ON "qr_status_change_records"("changedById");

-- CreateIndex
CREATE INDEX "qr_status_change_records_confirmedById_idx" ON "qr_status_change_records"("confirmedById");

-- CreateIndex
CREATE INDEX "qr_status_change_records_createdAt_idx" ON "qr_status_change_records"("createdAt");
