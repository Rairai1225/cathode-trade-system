-- 74B-1: formal label print fact ledger

CREATE TABLE "label_print_records" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "recordNo" TEXT NOT NULL,
  "internalQrCodeId" TEXT NOT NULL,
  "qrCode" TEXT NOT NULL,
  "objectTypeCode" TEXT NOT NULL,
  "objectTypeName" TEXT NOT NULL,
  "objectCode" TEXT,
  "itemNameSnapshot" TEXT NOT NULL,
  "batchNoSnapshot" TEXT,
  "manualNoSnapshot" TEXT,
  "locationSnapshot" TEXT,
  "netWeightSnapshot" DECIMAL,
  "unitSnapshot" TEXT,
  "templateCode" TEXT NOT NULL,
  "templateVersion" TEXT NOT NULL,
  "printMode" TEXT NOT NULL,
  "printerType" TEXT NOT NULL,
  "printerDeviceName" TEXT,
  "printerMacAddress" TEXT,
  "printCopyNo" INTEGER NOT NULL DEFAULT 1,
  "printResult" TEXT NOT NULL DEFAULT 'pending',
  "failureReason" TEXT,
  "printedById" TEXT,
  "printedAt" DATETIME,
  "clientRequestId" TEXT NOT NULL,
  "deviceSessionId" TEXT,
  "isReprint" BOOLEAN NOT NULL DEFAULT false,
  "reprintReasonCode" TEXT,
  "reprintReasonText" TEXT,
  "reprintOfRecordId" TEXT,
  "reprintApprovedById" TEXT,
  "reprintApprovedAt" DATETIME,
  "voidStatus" TEXT NOT NULL DEFAULT 'none',
  "voidReasonCode" TEXT,
  "voidReasonText" TEXT,
  "voidedById" TEXT,
  "voidedAt" DATETIME,
  "voidApprovedById" TEXT,
  "voidApprovedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT,
  "updatedAt" DATETIME NOT NULL,
  "updatedById" TEXT,
  "auditTraceId" TEXT,
  "remark" TEXT,
  CONSTRAINT "label_print_records_internalQrCodeId_fkey" FOREIGN KEY ("internalQrCodeId") REFERENCES "internal_qr_codes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "label_print_records_printedById_fkey" FOREIGN KEY ("printedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "label_print_records_reprintOfRecordId_fkey" FOREIGN KEY ("reprintOfRecordId") REFERENCES "label_print_records" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "label_print_records_reprintApprovedById_fkey" FOREIGN KEY ("reprintApprovedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "label_print_records_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "label_print_records_voidApprovedById_fkey" FOREIGN KEY ("voidApprovedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "label_print_records_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "label_print_records_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "label_print_records_recordNo_key" ON "label_print_records"("recordNo");
CREATE UNIQUE INDEX "label_print_records_clientRequestId_key" ON "label_print_records"("clientRequestId");
CREATE INDEX "label_print_records_qrCode_idx" ON "label_print_records"("qrCode");
CREATE INDEX "label_print_records_internalQrCodeId_idx" ON "label_print_records"("internalQrCodeId");
CREATE INDEX "label_print_records_printResult_idx" ON "label_print_records"("printResult");
CREATE INDEX "label_print_records_printedAt_idx" ON "label_print_records"("printedAt");
CREATE INDEX "label_print_records_printedById_idx" ON "label_print_records"("printedById");
CREATE INDEX "label_print_records_templateCode_templateVersion_idx" ON "label_print_records"("templateCode", "templateVersion");
CREATE INDEX "label_print_records_isReprint_idx" ON "label_print_records"("isReprint");
CREATE INDEX "label_print_records_voidStatus_idx" ON "label_print_records"("voidStatus");
CREATE INDEX "label_print_records_createdAt_idx" ON "label_print_records"("createdAt");
CREATE INDEX "label_print_records_reprintOfRecordId_idx" ON "label_print_records"("reprintOfRecordId");
