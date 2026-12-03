-- CreateTable
CREATE TABLE "qr_object_codes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "examples" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "qr_object_codes_code_key" ON "qr_object_codes"("code");

-- CreateIndex
CREATE INDEX "qr_object_codes_category_idx" ON "qr_object_codes"("category");

-- CreateIndex
CREATE INDEX "qr_object_codes_isActive_idx" ON "qr_object_codes"("isActive");
