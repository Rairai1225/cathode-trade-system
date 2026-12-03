-- Task 63: sales orders, manual finished-product occupancy and export batch references

CREATE TABLE "sales_orders" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "orderNo" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "projectId" TEXT,
  "manualId" TEXT,
  "buyerName" TEXT,
  "finalCustomerName" TEXT,
  "destinationCountryOrRegion" TEXT,
  "deliveryMode" TEXT,
  "tradeTerm" TEXT,
  "plannedDeliveryDate" DATETIME,
  "orderStatus" TEXT NOT NULL DEFAULT '草稿',
  "reviewStatus" TEXT NOT NULL DEFAULT '未评审',
  "documentStatus" TEXT NOT NULL DEFAULT '待补充',
  "priority" TEXT NOT NULL DEFAULT '中',
  "ownerId" TEXT,
  "customsOwnerId" TEXT,
  "warehouseOwnerId" TEXT,
  "unit" TEXT NOT NULL DEFAULT '千克',
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "sales_orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sales_orders_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_orders_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_orders_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_orders_customsOwnerId_fkey" FOREIGN KEY ("customsOwnerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_orders_warehouseOwnerId_fkey" FOREIGN KEY ("warehouseOwnerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "sales_order_items" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "salesOrderId" TEXT NOT NULL,
  "productItemId" TEXT NOT NULL,
  "manualId" TEXT,
  "orderQuantity" DECIMAL NOT NULL DEFAULT 0,
  "occupiedQuantity" DECIMAL NOT NULL DEFAULT 0,
  "unit" TEXT NOT NULL,
  "specificationNote" TEXT,
  "customerRequirementNote" TEXT,
  "plannedDeliveryDate" DATETIME,
  "itemStatus" TEXT NOT NULL DEFAULT '待确认',
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "sales_order_items_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sales_order_items_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sales_order_items_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

ALTER TABLE "export_batches" ADD COLUMN "salesOrderId" TEXT REFERENCES "sales_orders" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "export_batches" ADD COLUMN "salesOrderNoSnapshot" TEXT;

ALTER TABLE "export_batch_items" ADD COLUMN "salesOrderItemId" TEXT REFERENCES "sales_order_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "export_batch_items" ADD COLUMN "salesOrderItemProductSnapshot" TEXT;

CREATE UNIQUE INDEX "sales_orders_orderNo_key" ON "sales_orders"("orderNo");
CREATE INDEX "sales_orders_customerId_idx" ON "sales_orders"("customerId");
CREATE INDEX "sales_orders_projectId_idx" ON "sales_orders"("projectId");
CREATE INDEX "sales_orders_manualId_idx" ON "sales_orders"("manualId");
CREATE INDEX "sales_orders_orderStatus_idx" ON "sales_orders"("orderStatus");
CREATE INDEX "sales_orders_reviewStatus_idx" ON "sales_orders"("reviewStatus");
CREATE INDEX "sales_orders_documentStatus_idx" ON "sales_orders"("documentStatus");
CREATE INDEX "sales_orders_priority_idx" ON "sales_orders"("priority");
CREATE INDEX "sales_orders_plannedDeliveryDate_idx" ON "sales_orders"("plannedDeliveryDate");
CREATE INDEX "sales_orders_status_idx" ON "sales_orders"("status");

CREATE INDEX "sales_order_items_salesOrderId_idx" ON "sales_order_items"("salesOrderId");
CREATE INDEX "sales_order_items_productItemId_idx" ON "sales_order_items"("productItemId");
CREATE INDEX "sales_order_items_manualId_idx" ON "sales_order_items"("manualId");
CREATE INDEX "sales_order_items_itemStatus_idx" ON "sales_order_items"("itemStatus");
CREATE INDEX "sales_order_items_status_idx" ON "sales_order_items"("status");

CREATE INDEX "export_batches_salesOrderId_idx" ON "export_batches"("salesOrderId");
CREATE INDEX "export_batch_items_salesOrderItemId_idx" ON "export_batch_items"("salesOrderItemId");
