-- CreateTable
CREATE TABLE "pda_work_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "requestCode" TEXT NOT NULL,
    "workType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "priority" TEXT,
    "title" TEXT,
    "description" TEXT,
    "scanEventId" TEXT,
    "rawScanContent" TEXT,
    "internalQrCodeId" TEXT,
    "internalQrCode" TEXT,
    "matchedKeyword" TEXT,
    "parseSummary" TEXT,
    "manualId" TEXT,
    "materialId" TEXT,
    "productItemId" TEXT,
    "batchNo" TEXT,
    "quantity" DECIMAL,
    "unit" TEXT,
    "warehouseLocation" TEXT,
    "packageInfo" TEXT,
    "importBatchId" TEXT,
    "outsourcingOrderId" TEXT,
    "outsourcingIssueItemId" TEXT,
    "outsourcingReturnItemId" TEXT,
    "productionRecordId" TEXT,
    "productionInputItemId" TEXT,
    "productionOutputItemId" TEXT,
    "exportBatchId" TEXT,
    "exportBatchItemId" TEXT,
    "submittedByUserId" TEXT,
    "submittedByName" TEXT,
    "submittedByEmail" TEXT,
    "submittedDeviceCode" TEXT,
    "submittedDeviceName" TEXT,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "siteLocation" TEXT,
    "siteRemark" TEXT,
    "photoEvidenceJson" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedByName" TEXT,
    "reviewedAt" DATETIME,
    "reviewComment" TEXT,
    "rejectReason" TEXT,
    "supplementRequest" TEXT,
    "executedAt" DATETIME,
    "executionStatus" TEXT,
    "executionResult" TEXT,
    "inventoryMovementId" TEXT,
    "relatedInventoryMovementIdsJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "voidedAt" DATETIME,
    "voidReason" TEXT
);

-- CreateIndex
CREATE UNIQUE INDEX "pda_work_requests_requestCode_key" ON "pda_work_requests"("requestCode");

-- CreateIndex
CREATE INDEX "pda_work_requests_status_idx" ON "pda_work_requests"("status");

-- CreateIndex
CREATE INDEX "pda_work_requests_workType_idx" ON "pda_work_requests"("workType");

-- CreateIndex
CREATE INDEX "pda_work_requests_submittedAt_idx" ON "pda_work_requests"("submittedAt");

-- CreateIndex
CREATE INDEX "pda_work_requests_submittedByUserId_idx" ON "pda_work_requests"("submittedByUserId");

-- CreateIndex
CREATE INDEX "pda_work_requests_internalQrCode_idx" ON "pda_work_requests"("internalQrCode");

-- CreateIndex
CREATE INDEX "pda_work_requests_scanEventId_idx" ON "pda_work_requests"("scanEventId");

-- CreateIndex
CREATE INDEX "pda_work_requests_executionStatus_idx" ON "pda_work_requests"("executionStatus");

-- CreateIndex
CREATE INDEX "pda_work_requests_manualId_idx" ON "pda_work_requests"("manualId");

-- CreateIndex
CREATE INDEX "pda_work_requests_importBatchId_idx" ON "pda_work_requests"("importBatchId");

-- CreateIndex
CREATE INDEX "pda_work_requests_outsourcingOrderId_idx" ON "pda_work_requests"("outsourcingOrderId");

-- CreateIndex
CREATE INDEX "pda_work_requests_productionRecordId_idx" ON "pda_work_requests"("productionRecordId");

-- CreateIndex
CREATE INDEX "pda_work_requests_exportBatchId_idx" ON "pda_work_requests"("exportBatchId");
