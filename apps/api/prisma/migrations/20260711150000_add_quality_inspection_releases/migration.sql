CREATE TABLE "quality_inspection_releases" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "releaseNo" TEXT NOT NULL,
  "releaseType" TEXT NOT NULL,
  "releaseStatus" TEXT NOT NULL DEFAULT '草稿',
  "releaseDecision" TEXT NOT NULL DEFAULT '未决定',
  "status" TEXT NOT NULL DEFAULT '启用',
  "qualityInspectionReportId" TEXT NOT NULL,
  "importBatchId" TEXT,
  "exportBatchId" TEXT,
  "salesOrderExportRouteId" TEXT,
  "batchCodeId" TEXT,
  "qualityInspectionReportNoSnapshot" TEXT NOT NULL,
  "importBatchNoSnapshot" TEXT,
  "exportBatchNoSnapshot" TEXT,
  "salesOrderExportRouteNoSnapshot" TEXT,
  "batchCodeSnapshot" TEXT,
  "productNameSnapshot" TEXT,
  "inspectionStatusSnapshot" TEXT NOT NULL,
  "qualityConclusionSnapshot" TEXT NOT NULL,
  "reportReleaseStatusSnapshot" TEXT,
  "qualityResponsibleDepartment" TEXT NOT NULL,
  "responsibleUserId" TEXT,
  "releaseBasis" TEXT,
  "decisionReason" TEXT,
  "conditionalRequirements" TEXT,
  "deviationAcceptanceNote" TEXT,
  "validFrom" DATETIME,
  "validUntil" DATETIME,
  "submittedById" TEXT,
  "submittedByNameSnapshot" TEXT,
  "submittedAt" DATETIME,
  "decidedById" TEXT,
  "decidedByNameSnapshot" TEXT,
  "decidedAt" DATETIME,
  "revokedById" TEXT,
  "revokedByNameSnapshot" TEXT,
  "revokedAt" DATETIME,
  "revocationReason" TEXT,
  "releaseDocumentRef" TEXT,
  "coaReference" TEXT,
  "customerApprovalReference" TEXT,
  "exceptionCaseReference" TEXT,
  "riskLevel" TEXT NOT NULL DEFAULT '低',
  "riskNote" TEXT,
  "isCritical" BOOLEAN NOT NULL DEFAULT false,
  "remark" TEXT,
  "createdById" TEXT,
  "updatedById" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "quality_inspection_releases_qualityInspectionReportId_fkey" FOREIGN KEY ("qualityInspectionReportId") REFERENCES "quality_inspection_reports" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_exportBatchId_fkey" FOREIGN KEY ("exportBatchId") REFERENCES "export_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_salesOrderExportRouteId_fkey" FOREIGN KEY ("salesOrderExportRouteId") REFERENCES "sales_order_export_routes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_batchCodeId_fkey" FOREIGN KEY ("batchCodeId") REFERENCES "batch_codes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "quality_inspection_releases_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "quality_inspection_releases_releaseNo_key" ON "quality_inspection_releases"("releaseNo");
CREATE INDEX "quality_inspection_releases_qualityInspectionReportId_idx" ON "quality_inspection_releases"("qualityInspectionReportId");
CREATE INDEX "quality_inspection_releases_importBatchId_idx" ON "quality_inspection_releases"("importBatchId");
CREATE INDEX "quality_inspection_releases_exportBatchId_idx" ON "quality_inspection_releases"("exportBatchId");
CREATE INDEX "quality_inspection_releases_salesOrderExportRouteId_idx" ON "quality_inspection_releases"("salesOrderExportRouteId");
CREATE INDEX "quality_inspection_releases_batchCodeId_idx" ON "quality_inspection_releases"("batchCodeId");
CREATE INDEX "quality_inspection_releases_responsibleUserId_idx" ON "quality_inspection_releases"("responsibleUserId");
CREATE INDEX "quality_inspection_releases_releaseType_idx" ON "quality_inspection_releases"("releaseType");
CREATE INDEX "quality_inspection_releases_releaseStatus_idx" ON "quality_inspection_releases"("releaseStatus");
CREATE INDEX "quality_inspection_releases_releaseDecision_idx" ON "quality_inspection_releases"("releaseDecision");
CREATE INDEX "quality_inspection_releases_decidedAt_idx" ON "quality_inspection_releases"("decidedAt");
CREATE INDEX "quality_inspection_releases_validUntil_idx" ON "quality_inspection_releases"("validUntil");
CREATE INDEX "quality_inspection_releases_riskLevel_idx" ON "quality_inspection_releases"("riskLevel");
CREATE INDEX "quality_inspection_releases_status_idx" ON "quality_inspection_releases"("status");
