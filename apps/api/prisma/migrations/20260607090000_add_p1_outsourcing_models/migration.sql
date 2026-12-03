-- CreateTable
CREATE TABLE "outsourcing_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "outsourcingNo" TEXT NOT NULL,
    "manualId" TEXT NOT NULL,
    "routeTemplateId" TEXT,
    "outsourcingCompanyName" TEXT NOT NULL,
    "outsourcingFilingStatus" TEXT NOT NULL,
    "issueDate" DATETIME,
    "expectedReturnDate" DATETIME,
    "status" TEXT NOT NULL,
    "lossReason" TEXT,
    "processConfirmStatus" TEXT NOT NULL,
    "customsConfirmStatus" TEXT NOT NULL,
    "processConfirmedById" TEXT,
    "customsConfirmedById" TEXT,
    "processConfirmedAt" DATETIME,
    "customsConfirmedAt" DATETIME,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "outsourcing_orders_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outsourcing_orders_routeTemplateId_fkey" FOREIGN KEY ("routeTemplateId") REFERENCES "route_templates" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "outsourcing_orders_processConfirmedById_fkey" FOREIGN KEY ("processConfirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "outsourcing_orders_customsConfirmedById_fkey" FOREIGN KEY ("customsConfirmedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "outsourcing_issue_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "outsourcingOrderId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "issueQuantity" DECIMAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL,
    "stockLocation" TEXT,
    "inventoryMovementId" TEXT,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "outsourcing_issue_items_outsourcingOrderId_fkey" FOREIGN KEY ("outsourcingOrderId") REFERENCES "outsourcing_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outsourcing_issue_items_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outsourcing_issue_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "outsourcing_return_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "outsourcingOrderId" TEXT NOT NULL,
    "productItemId" TEXT NOT NULL,
    "returnQuantity" DECIMAL NOT NULL DEFAULT 0,
    "confirmedLossQuantity" DECIMAL NOT NULL DEFAULT 0,
    "pendingDifferenceQuantity" DECIMAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL,
    "returnDate" DATETIME,
    "inboundLocation" TEXT,
    "inventoryMovementId" TEXT,
    "remark" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "outsourcing_return_items_outsourcingOrderId_fkey" FOREIGN KEY ("outsourcingOrderId") REFERENCES "outsourcing_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outsourcing_return_items_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outsourcing_return_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "outsourcing_orders_outsourcingNo_key" ON "outsourcing_orders"("outsourcingNo");

-- CreateIndex
CREATE INDEX "outsourcing_orders_manualId_idx" ON "outsourcing_orders"("manualId");

-- CreateIndex
CREATE INDEX "outsourcing_orders_routeTemplateId_idx" ON "outsourcing_orders"("routeTemplateId");

-- CreateIndex
CREATE INDEX "outsourcing_orders_outsourcingFilingStatus_idx" ON "outsourcing_orders"("outsourcingFilingStatus");

-- CreateIndex
CREATE INDEX "outsourcing_orders_status_idx" ON "outsourcing_orders"("status");

-- CreateIndex
CREATE INDEX "outsourcing_orders_expectedReturnDate_idx" ON "outsourcing_orders"("expectedReturnDate");

-- CreateIndex
CREATE INDEX "outsourcing_issue_items_outsourcingOrderId_idx" ON "outsourcing_issue_items"("outsourcingOrderId");

-- CreateIndex
CREATE INDEX "outsourcing_issue_items_materialId_idx" ON "outsourcing_issue_items"("materialId");

-- CreateIndex
CREATE INDEX "outsourcing_issue_items_inventoryMovementId_idx" ON "outsourcing_issue_items"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "outsourcing_return_items_outsourcingOrderId_idx" ON "outsourcing_return_items"("outsourcingOrderId");

-- CreateIndex
CREATE INDEX "outsourcing_return_items_productItemId_idx" ON "outsourcing_return_items"("productItemId");

-- CreateIndex
CREATE INDEX "outsourcing_return_items_inventoryMovementId_idx" ON "outsourcing_return_items"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "outsourcing_return_items_returnDate_idx" ON "outsourcing_return_items"("returnDate");
