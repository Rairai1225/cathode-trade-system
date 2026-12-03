-- A historical return is not evidence of the quantity agreed with the processor.
CREATE TABLE "outsourcing_return_plans" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "outsourcingOrderId" TEXT NOT NULL REFERENCES "outsourcing_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "productItemId" TEXT NOT NULL REFERENCES "product_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "expectedQuantity" DECIMAL NOT NULL CHECK ("expectedQuantity" > 0),
  "unit" TEXT NOT NULL CHECK (length(trim("unit")) > 0),
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "outsourcing_return_plans_outsourcingOrderId_productItemId_key"
  ON "outsourcing_return_plans"("outsourcingOrderId", "productItemId");
