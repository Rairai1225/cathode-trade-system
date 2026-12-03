-- Task 70: domestic manganese and project material ledger

CREATE TABLE "project_material_items" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "projectId" TEXT NOT NULL,
  "manualId" TEXT,
  "salesOrderId" TEXT,
  "productItemId" TEXT,
  "materialId" TEXT NOT NULL,
  "materialRole" TEXT NOT NULL,
  "materialControlType" TEXT NOT NULL,
  "bondedAttribute" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "includedInManual" BOOLEAN NOT NULL DEFAULT false,
  "affectsManualBalance" BOOLEAN NOT NULL DEFAULT false,
  "affectsBondedDeduction" BOOLEAN NOT NULL DEFAULT false,
  "participatesInProcurementCalculation" BOOLEAN NOT NULL DEFAULT true,
  "participatesInProductionInput" BOOLEAN NOT NULL DEFAULT true,
  "participatesInQualityInspection" BOOLEAN NOT NULL DEFAULT true,
  "participatesInLabelTrace" BOOLEAN NOT NULL DEFAULT true,
  "estimatedUnitConsumption" DECIMAL,
  "estimatedLossRate" DECIMAL,
  "safetyBufferQuantity" DECIMAL,
  "plannedQuantity" DECIMAL,
  "unit" TEXT NOT NULL,
  "complianceNote" TEXT,
  "usageNote" TEXT,
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "createdById" TEXT,
  "updatedById" TEXT,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "project_material_items_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "project_material_items_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "project_material_items_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "project_material_items_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "project_material_items_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "project_material_items_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "project_material_items_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "project_material_items_projectId_idx" ON "project_material_items"("projectId");
CREATE INDEX "project_material_items_manualId_idx" ON "project_material_items"("manualId");
CREATE INDEX "project_material_items_salesOrderId_idx" ON "project_material_items"("salesOrderId");
CREATE INDEX "project_material_items_productItemId_idx" ON "project_material_items"("productItemId");
CREATE INDEX "project_material_items_materialId_idx" ON "project_material_items"("materialId");
CREATE INDEX "project_material_items_materialRole_idx" ON "project_material_items"("materialRole");
CREATE INDEX "project_material_items_materialControlType_idx" ON "project_material_items"("materialControlType");
CREATE INDEX "project_material_items_bondedAttribute_idx" ON "project_material_items"("bondedAttribute");
CREATE INDEX "project_material_items_sourceType_idx" ON "project_material_items"("sourceType");
CREATE INDEX "project_material_items_includedInManual_idx" ON "project_material_items"("includedInManual");
CREATE INDEX "project_material_items_affectsManualBalance_idx" ON "project_material_items"("affectsManualBalance");
CREATE INDEX "project_material_items_affectsBondedDeduction_idx" ON "project_material_items"("affectsBondedDeduction");
CREATE INDEX "project_material_items_participatesInProcurementCalculation_idx" ON "project_material_items"("participatesInProcurementCalculation");
CREATE INDEX "project_material_items_participatesInProductionInput_idx" ON "project_material_items"("participatesInProductionInput");
CREATE INDEX "project_material_items_participatesInQualityInspection_idx" ON "project_material_items"("participatesInQualityInspection");
CREATE INDEX "project_material_items_participatesInLabelTrace_idx" ON "project_material_items"("participatesInLabelTrace");
CREATE INDEX "project_material_items_status_idx" ON "project_material_items"("status");
