-- CreateTable
CREATE TABLE "package_rules" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ruleCode" TEXT NOT NULL,
    "qrObjectCodeId" TEXT NOT NULL,
    "objectTypeCode" TEXT NOT NULL,
    "objectTypeName" TEXT NOT NULL,
    "materialId" TEXT,
    "productItemId" TEXT,
    "itemNameSnapshot" TEXT NOT NULL,
    "packageType" TEXT NOT NULL,
    "packageUnit" TEXT NOT NULL,
    "defaultGrossWeight" DECIMAL,
    "defaultNetWeight" DECIMAL,
    "weightUnit" TEXT NOT NULL DEFAULT 'kg',
    "quantityPerPackage" DECIMAL,
    "quantityUnit" TEXT NOT NULL DEFAULT 'kg',
    "isDefault" BOOLEAN NOT NULL DEFAULT true,
    "isBondedRelated" BOOLEAN NOT NULL DEFAULT true,
    "allowWeightOverride" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "package_rules_qrObjectCodeId_fkey" FOREIGN KEY ("qrObjectCodeId") REFERENCES "qr_object_codes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "package_rules_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "package_rules_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "package_rules_ruleCode_key" ON "package_rules"("ruleCode");

-- CreateIndex
CREATE INDEX "package_rules_qrObjectCodeId_idx" ON "package_rules"("qrObjectCodeId");

-- CreateIndex
CREATE INDEX "package_rules_objectTypeCode_idx" ON "package_rules"("objectTypeCode");

-- CreateIndex
CREATE INDEX "package_rules_materialId_idx" ON "package_rules"("materialId");

-- CreateIndex
CREATE INDEX "package_rules_productItemId_idx" ON "package_rules"("productItemId");

-- CreateIndex
CREATE INDEX "package_rules_packageType_idx" ON "package_rules"("packageType");

-- CreateIndex
CREATE INDEX "package_rules_isActive_idx" ON "package_rules"("isActive");

-- CreateIndex
CREATE INDEX "package_rules_isDefault_idx" ON "package_rules"("isDefault");
