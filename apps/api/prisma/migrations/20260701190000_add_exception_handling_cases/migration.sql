-- Task 67: Exception handling cases and nonconformance handling ledger

CREATE TABLE "exception_handling_cases" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "caseNo" TEXT NOT NULL,
  "caseTitle" TEXT NOT NULL,
  "exceptionType" TEXT NOT NULL DEFAULT '质量异常',
  "exceptionSource" TEXT NOT NULL DEFAULT '人工登记',
  "severityLevel" TEXT NOT NULL DEFAULT '中',
  "manualId" TEXT,
  "salesOrderId" TEXT,
  "qualityInspectionId" TEXT,
  "batchCodeId" TEXT,
  "importProcurementId" TEXT,
  "importBatchId" TEXT,
  "inventoryMovementId" TEXT,
  "outsourcingOrderId" TEXT,
  "productionRecordId" TEXT,
  "exportBatchId" TEXT,
  "relatedBusinessNoSnapshot" TEXT,
  "materialId" TEXT,
  "productItemId" TEXT,
  "batchCodeTextSnapshot" TEXT,
  "discoveredAt" DATETIME NOT NULL,
  "discoveredById" TEXT,
  "responsibleDepartment" TEXT NOT NULL,
  "responsibleUserId" TEXT,
  "requiredResolutionDate" DATETIME,
  "caseStatus" TEXT NOT NULL DEFAULT '草稿',
  "nonconformingDisposition" TEXT NOT NULL DEFAULT '人工复核',
  "qualityImpactLevel" TEXT NOT NULL DEFAULT '中',
  "customsImpactLevel" TEXT NOT NULL DEFAULT '无',
  "inventoryImpactLevel" TEXT NOT NULL DEFAULT '无',
  "customerImpactLevel" TEXT NOT NULL DEFAULT '无',
  "description" TEXT,
  "rootCause" TEXT,
  "temporaryAction" TEXT,
  "correctiveAction" TEXT,
  "preventiveAction" TEXT,
  "finalConclusion" TEXT,
  "closeReason" TEXT,
  "closedAt" DATETIME,
  "closedById" TEXT,
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "exception_handling_cases_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_qualityInspectionId_fkey" FOREIGN KEY ("qualityInspectionId") REFERENCES "quality_inspection_reports" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_batchCodeId_fkey" FOREIGN KEY ("batchCodeId") REFERENCES "batch_codes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_importProcurementId_fkey" FOREIGN KEY ("importProcurementId") REFERENCES "import_procurements" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_outsourcingOrderId_fkey" FOREIGN KEY ("outsourcingOrderId") REFERENCES "outsourcing_orders" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_productionRecordId_fkey" FOREIGN KEY ("productionRecordId") REFERENCES "production_records" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_exportBatchId_fkey" FOREIGN KEY ("exportBatchId") REFERENCES "export_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_discoveredById_fkey" FOREIGN KEY ("discoveredById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_cases_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "exception_handling_actions" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "caseId" TEXT NOT NULL,
  "actionType" TEXT NOT NULL DEFAULT '登记',
  "actionDate" DATETIME NOT NULL,
  "operatorId" TEXT,
  "department" TEXT,
  "actionContent" TEXT NOT NULL,
  "resultStatus" TEXT NOT NULL DEFAULT '已完成',
  "nextAction" TEXT,
  "attachmentNote" TEXT,
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "exception_handling_actions_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "exception_handling_cases" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "exception_handling_actions_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "exception_handling_cases_caseNo_key" ON "exception_handling_cases"("caseNo");
CREATE INDEX "exception_handling_cases_manualId_idx" ON "exception_handling_cases"("manualId");
CREATE INDEX "exception_handling_cases_salesOrderId_idx" ON "exception_handling_cases"("salesOrderId");
CREATE INDEX "exception_handling_cases_qualityInspectionId_idx" ON "exception_handling_cases"("qualityInspectionId");
CREATE INDEX "exception_handling_cases_batchCodeId_idx" ON "exception_handling_cases"("batchCodeId");
CREATE INDEX "exception_handling_cases_importProcurementId_idx" ON "exception_handling_cases"("importProcurementId");
CREATE INDEX "exception_handling_cases_importBatchId_idx" ON "exception_handling_cases"("importBatchId");
CREATE INDEX "exception_handling_cases_inventoryMovementId_idx" ON "exception_handling_cases"("inventoryMovementId");
CREATE INDEX "exception_handling_cases_outsourcingOrderId_idx" ON "exception_handling_cases"("outsourcingOrderId");
CREATE INDEX "exception_handling_cases_productionRecordId_idx" ON "exception_handling_cases"("productionRecordId");
CREATE INDEX "exception_handling_cases_exportBatchId_idx" ON "exception_handling_cases"("exportBatchId");
CREATE INDEX "exception_handling_cases_materialId_idx" ON "exception_handling_cases"("materialId");
CREATE INDEX "exception_handling_cases_productItemId_idx" ON "exception_handling_cases"("productItemId");
CREATE INDEX "exception_handling_cases_exceptionType_idx" ON "exception_handling_cases"("exceptionType");
CREATE INDEX "exception_handling_cases_exceptionSource_idx" ON "exception_handling_cases"("exceptionSource");
CREATE INDEX "exception_handling_cases_severityLevel_idx" ON "exception_handling_cases"("severityLevel");
CREATE INDEX "exception_handling_cases_caseStatus_idx" ON "exception_handling_cases"("caseStatus");
CREATE INDEX "exception_handling_cases_responsibleDepartment_idx" ON "exception_handling_cases"("responsibleDepartment");
CREATE INDEX "exception_handling_cases_responsibleUserId_idx" ON "exception_handling_cases"("responsibleUserId");
CREATE INDEX "exception_handling_cases_requiredResolutionDate_idx" ON "exception_handling_cases"("requiredResolutionDate");
CREATE INDEX "exception_handling_cases_status_idx" ON "exception_handling_cases"("status");

CREATE INDEX "exception_handling_actions_caseId_idx" ON "exception_handling_actions"("caseId");
CREATE INDEX "exception_handling_actions_operatorId_idx" ON "exception_handling_actions"("operatorId");
CREATE INDEX "exception_handling_actions_actionType_idx" ON "exception_handling_actions"("actionType");
CREATE INDEX "exception_handling_actions_resultStatus_idx" ON "exception_handling_actions"("resultStatus");
CREATE INDEX "exception_handling_actions_status_idx" ON "exception_handling_actions"("status");
CREATE INDEX "exception_handling_actions_actionDate_idx" ON "exception_handling_actions"("actionDate");
