CREATE TABLE IF NOT EXISTS "production_material_reviews" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "productionRecordId" TEXT NOT NULL,
  "materialId" TEXT NOT NULL,
  "consumptionId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "snapshot" TEXT NOT NULL,
  CONSTRAINT "production_material_reviews_production_fkey" FOREIGN KEY ("productionRecordId")
    REFERENCES "production_records" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "production_material_reviews_record_material_revision"
  ON "production_material_reviews" ("productionRecordId", "materialId", "revision");
