-- Task 66: IQC quality inspection reports and item ledger

CREATE TABLE "quality_inspection_reports" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "reportNo" TEXT NOT NULL,
  "inspectionType" TEXT NOT NULL,
  "inspectionObjectType" TEXT NOT NULL,
  "manualId" TEXT,
  "batchCodeId" TEXT,
  "materialId" TEXT,
  "productItemId" TEXT,
  "supplierId" TEXT,
  "importProcurementId" TEXT,
  "importBatchId" TEXT,
  "productionRecordId" TEXT,
  "exportBatchId" TEXT,
  "relatedBusinessNoSnapshot" TEXT,
  "sampleDate" DATETIME,
  "inspectionDate" DATETIME,
  "inspectorId" TEXT,
  "reviewerId" TEXT,
  "inspectionStatus" TEXT NOT NULL DEFAULT '待检',
  "qualityConclusion" TEXT NOT NULL DEFAULT '待判定',
  "qualityGrade" TEXT,
  "releaseStatus" TEXT NOT NULL DEFAULT '未放行',
  "reportFileNote" TEXT,
  "abnormalNote" TEXT,
  "disposalSuggestion" TEXT,
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "quality_inspection_reports_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_batchCodeId_fkey" FOREIGN KEY ("batchCodeId") REFERENCES "batch_codes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_importProcurementId_fkey" FOREIGN KEY ("importProcurementId") REFERENCES "import_procurements" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_productionRecordId_fkey" FOREIGN KEY ("productionRecordId") REFERENCES "production_records" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_exportBatchId_fkey" FOREIGN KEY ("exportBatchId") REFERENCES "export_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_inspectorId_fkey" FOREIGN KEY ("inspectorId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_reports_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "quality_inspection_items" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "reportId" TEXT NOT NULL,
  "itemName" TEXT NOT NULL,
  "standardRequirement" TEXT,
  "measuredValue" TEXT,
  "unit" TEXT,
  "result" TEXT NOT NULL DEFAULT '待判定',
  "method" TEXT,
  "remark" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT '启用',
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "quality_inspection_items_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "quality_inspection_reports" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "quality_inspection_reports_reportNo_key" ON "quality_inspection_reports"("reportNo");
CREATE INDEX "quality_inspection_reports_manualId_idx" ON "quality_inspection_reports"("manualId");
CREATE INDEX "quality_inspection_reports_batchCodeId_idx" ON "quality_inspection_reports"("batchCodeId");
CREATE INDEX "quality_inspection_reports_materialId_idx" ON "quality_inspection_reports"("materialId");
CREATE INDEX "quality_inspection_reports_productItemId_idx" ON "quality_inspection_reports"("productItemId");
CREATE INDEX "quality_inspection_reports_supplierId_idx" ON "quality_inspection_reports"("supplierId");
CREATE INDEX "quality_inspection_reports_importProcurementId_idx" ON "quality_inspection_reports"("importProcurementId");
CREATE INDEX "quality_inspection_reports_importBatchId_idx" ON "quality_inspection_reports"("importBatchId");
CREATE INDEX "quality_inspection_reports_productionRecordId_idx" ON "quality_inspection_reports"("productionRecordId");
CREATE INDEX "quality_inspection_reports_exportBatchId_idx" ON "quality_inspection_reports"("exportBatchId");
CREATE INDEX "quality_inspection_reports_inspectionType_idx" ON "quality_inspection_reports"("inspectionType");
CREATE INDEX "quality_inspection_reports_inspectionObjectType_idx" ON "quality_inspection_reports"("inspectionObjectType");
CREATE INDEX "quality_inspection_reports_inspectionStatus_idx" ON "quality_inspection_reports"("inspectionStatus");
CREATE INDEX "quality_inspection_reports_qualityConclusion_idx" ON "quality_inspection_reports"("qualityConclusion");
CREATE INDEX "quality_inspection_reports_releaseStatus_idx" ON "quality_inspection_reports"("releaseStatus");
CREATE INDEX "quality_inspection_reports_status_idx" ON "quality_inspection_reports"("status");
CREATE INDEX "quality_inspection_reports_inspectionDate_idx" ON "quality_inspection_reports"("inspectionDate");

CREATE INDEX "quality_inspection_items_reportId_idx" ON "quality_inspection_items"("reportId");
CREATE INDEX "quality_inspection_items_result_idx" ON "quality_inspection_items"("result");
CREATE INDEX "quality_inspection_items_status_idx" ON "quality_inspection_items"("status");
CREATE INDEX "quality_inspection_items_sortOrder_idx" ON "quality_inspection_items"("sortOrder");
