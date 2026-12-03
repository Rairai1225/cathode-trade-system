-- Task 62: suppliers, carriers, warehouses, storage locations and batch codes

CREATE TABLE "suppliers" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "supplierCode" TEXT NOT NULL,
  "supplierName" TEXT NOT NULL,
  "supplierShortName" TEXT,
  "supplierType" TEXT,
  "countryOrRegion" TEXT,
  "unifiedSocialCreditCode" TEXT,
  "contactPerson" TEXT,
  "contactPhone" TEXT,
  "contactEmail" TEXT,
  "address" TEXT,
  "mainMaterials" TEXT,
  "isBondedMaterialSupplier" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT '启用',
  "remark" TEXT,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "carriers" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "carrierCode" TEXT NOT NULL,
  "carrierName" TEXT NOT NULL,
  "carrierType" TEXT,
  "contactPerson" TEXT,
  "contactPhone" TEXT,
  "contactEmail" TEXT,
  "transportMode" TEXT,
  "serviceScope" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "remark" TEXT,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "warehouses" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "warehouseCode" TEXT NOT NULL,
  "warehouseName" TEXT NOT NULL,
  "warehouseType" TEXT,
  "bondedFlag" BOOLEAN NOT NULL DEFAULT false,
  "ownerCompany" TEXT,
  "locationAddress" TEXT,
  "managerName" TEXT,
  "managerPhone" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "remark" TEXT,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "storage_locations" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "warehouseId" TEXT NOT NULL,
  "locationCode" TEXT NOT NULL,
  "locationName" TEXT NOT NULL,
  "locationType" TEXT,
  "bondedFlag" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT '启用',
  "remark" TEXT,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "storage_locations_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "batch_codes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "batchCode" TEXT NOT NULL,
  "batchName" TEXT,
  "manualId" TEXT,
  "materialId" TEXT,
  "productItemId" TEXT,
  "supplierId" TEXT,
  "sourceType" TEXT,
  "productionDate" DATETIME,
  "receivedDate" DATETIME,
  "qualityStatus" TEXT NOT NULL DEFAULT '待检',
  "bondedStatus" TEXT NOT NULL DEFAULT '待确认',
  "status" TEXT NOT NULL DEFAULT '启用',
  "remark" TEXT,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "batch_codes_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "batch_codes_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "batch_codes_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "batch_codes_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

ALTER TABLE "import_batches" ADD COLUMN "supplierId" TEXT REFERENCES "suppliers" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "import_batches" ADD COLUMN "carrierId" TEXT REFERENCES "carriers" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "import_batches" ADD COLUMN "carrierNameSnapshot" TEXT;
ALTER TABLE "import_batches" ADD COLUMN "transportMode" TEXT;
ALTER TABLE "import_batches" ADD COLUMN "logisticsNo" TEXT;

ALTER TABLE "inventory_movements" ADD COLUMN "warehouseId" TEXT REFERENCES "warehouses" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD COLUMN "storageLocationId" TEXT REFERENCES "storage_locations" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD COLUMN "warehouseNameSnapshot" TEXT;
ALTER TABLE "inventory_movements" ADD COLUMN "storageLocationNameSnapshot" TEXT;

CREATE UNIQUE INDEX "suppliers_supplierCode_key" ON "suppliers"("supplierCode");
CREATE INDEX "suppliers_supplierName_idx" ON "suppliers"("supplierName");
CREATE INDEX "suppliers_supplierType_idx" ON "suppliers"("supplierType");
CREATE INDEX "suppliers_countryOrRegion_idx" ON "suppliers"("countryOrRegion");
CREATE INDEX "suppliers_status_idx" ON "suppliers"("status");

CREATE UNIQUE INDEX "carriers_carrierCode_key" ON "carriers"("carrierCode");
CREATE INDEX "carriers_carrierName_idx" ON "carriers"("carrierName");
CREATE INDEX "carriers_carrierType_idx" ON "carriers"("carrierType");
CREATE INDEX "carriers_transportMode_idx" ON "carriers"("transportMode");
CREATE INDEX "carriers_status_idx" ON "carriers"("status");

CREATE UNIQUE INDEX "warehouses_warehouseCode_key" ON "warehouses"("warehouseCode");
CREATE INDEX "warehouses_warehouseName_idx" ON "warehouses"("warehouseName");
CREATE INDEX "warehouses_warehouseType_idx" ON "warehouses"("warehouseType");
CREATE INDEX "warehouses_bondedFlag_idx" ON "warehouses"("bondedFlag");
CREATE INDEX "warehouses_ownerCompany_idx" ON "warehouses"("ownerCompany");
CREATE INDEX "warehouses_status_idx" ON "warehouses"("status");

CREATE UNIQUE INDEX "storage_locations_warehouseId_locationCode_key" ON "storage_locations"("warehouseId", "locationCode");
CREATE INDEX "storage_locations_warehouseId_idx" ON "storage_locations"("warehouseId");
CREATE INDEX "storage_locations_locationName_idx" ON "storage_locations"("locationName");
CREATE INDEX "storage_locations_locationType_idx" ON "storage_locations"("locationType");
CREATE INDEX "storage_locations_bondedFlag_idx" ON "storage_locations"("bondedFlag");
CREATE INDEX "storage_locations_status_idx" ON "storage_locations"("status");

CREATE UNIQUE INDEX "batch_codes_batchCode_key" ON "batch_codes"("batchCode");
CREATE INDEX "batch_codes_manualId_idx" ON "batch_codes"("manualId");
CREATE INDEX "batch_codes_materialId_idx" ON "batch_codes"("materialId");
CREATE INDEX "batch_codes_productItemId_idx" ON "batch_codes"("productItemId");
CREATE INDEX "batch_codes_supplierId_idx" ON "batch_codes"("supplierId");
CREATE INDEX "batch_codes_sourceType_idx" ON "batch_codes"("sourceType");
CREATE INDEX "batch_codes_qualityStatus_idx" ON "batch_codes"("qualityStatus");
CREATE INDEX "batch_codes_bondedStatus_idx" ON "batch_codes"("bondedStatus");
CREATE INDEX "batch_codes_status_idx" ON "batch_codes"("status");

CREATE INDEX "import_batches_supplierId_idx" ON "import_batches"("supplierId");
CREATE INDEX "import_batches_carrierId_idx" ON "import_batches"("carrierId");

CREATE INDEX "inventory_movements_warehouseId_idx" ON "inventory_movements"("warehouseId");
CREATE INDEX "inventory_movements_storageLocationId_idx" ON "inventory_movements"("storageLocationId");
