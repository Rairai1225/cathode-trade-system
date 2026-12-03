CREATE TABLE "insurance_records" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "insuranceRecordNo" TEXT NOT NULL,
  "insuranceType" TEXT NOT NULL,
  "insuranceStatus" TEXT NOT NULL DEFAULT '草稿',
  "documentStatus" TEXT NOT NULL DEFAULT '未准备',
  "claimStatus" TEXT NOT NULL DEFAULT '无索赔',
  "status" TEXT NOT NULL DEFAULT '启用',
  "salesOrderExportRouteId" TEXT NOT NULL,
  "salesOrderExportRouteNoSnapshot" TEXT NOT NULL,
  "exportBatchId" TEXT,
  "exportBatchNoSnapshot" TEXT,
  "shippingNodeId" TEXT,
  "shippingNodeNoSnapshot" TEXT,
  "shipmentRefNoSnapshot" TEXT,
  "responsibleUserId" TEXT,
  "insurerName" TEXT,
  "brokerName" TEXT,
  "applicantParty" TEXT,
  "insuredParty" TEXT,
  "beneficiaryParty" TEXT,
  "insuranceResponsibleParty" TEXT,
  "responsibleDepartment" TEXT NOT NULL,
  "policyNo" TEXT,
  "certificateNo" TEXT,
  "policyIssuedAt" DATETIME,
  "policyEffectiveAt" DATETIME,
  "coverageStartAt" DATETIME,
  "coverageEndAt" DATETIME,
  "insuredAmount" DECIMAL,
  "insuredCurrency" TEXT,
  "coverageRate" DECIMAL,
  "premiumAmount" DECIMAL,
  "premiumCurrency" TEXT,
  "deductibleNote" TEXT,
  "coverageClause" TEXT,
  "coverageScope" TEXT,
  "additionalCoverage" TEXT,
  "originPlace" TEXT,
  "destinationPlace" TEXT,
  "transportMode" TEXT,
  "vesselName" TEXT,
  "voyageNo" TEXT,
  "billOfLadingNo" TEXT,
  "containerNo" TEXT,
  "policyDocumentRef" TEXT,
  "certificateDocumentRef" TEXT,
  "invoiceDocumentRef" TEXT,
  "claimDocumentRef" TEXT,
  "documentRequirement" TEXT,
  "claimAmount" DECIMAL,
  "claimCurrency" TEXT,
  "claimNote" TEXT,
  "isCritical" BOOLEAN NOT NULL DEFAULT false,
  "riskLevel" TEXT NOT NULL DEFAULT '低',
  "riskNote" TEXT,
  "exceptionNote" TEXT,
  "remark" TEXT,
  "createdById" TEXT,
  "updatedById" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "insurance_records_salesOrderExportRouteId_fkey" FOREIGN KEY ("salesOrderExportRouteId") REFERENCES "sales_order_export_routes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "insurance_records_exportBatchId_fkey" FOREIGN KEY ("exportBatchId") REFERENCES "export_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "insurance_records_shippingNodeId_fkey" FOREIGN KEY ("shippingNodeId") REFERENCES "shipping_nodes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "insurance_records_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "insurance_records_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "insurance_records_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "insurance_records_insuranceRecordNo_key" ON "insurance_records"("insuranceRecordNo");
CREATE INDEX "insurance_records_policyNo_idx" ON "insurance_records"("policyNo");
CREATE INDEX "insurance_records_salesOrderExportRouteId_idx" ON "insurance_records"("salesOrderExportRouteId");
CREATE INDEX "insurance_records_exportBatchId_idx" ON "insurance_records"("exportBatchId");
CREATE INDEX "insurance_records_shippingNodeId_idx" ON "insurance_records"("shippingNodeId");
CREATE INDEX "insurance_records_shipmentRefNoSnapshot_idx" ON "insurance_records"("shipmentRefNoSnapshot");
CREATE INDEX "insurance_records_responsibleUserId_idx" ON "insurance_records"("responsibleUserId");
CREATE INDEX "insurance_records_insuranceStatus_idx" ON "insurance_records"("insuranceStatus");
CREATE INDEX "insurance_records_documentStatus_idx" ON "insurance_records"("documentStatus");
CREATE INDEX "insurance_records_claimStatus_idx" ON "insurance_records"("claimStatus");
CREATE INDEX "insurance_records_coverageEndAt_idx" ON "insurance_records"("coverageEndAt");
CREATE INDEX "insurance_records_riskLevel_idx" ON "insurance_records"("riskLevel");
CREATE INDEX "insurance_records_status_idx" ON "insurance_records"("status");
