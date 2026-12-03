-- Task 71B: sales order export route ledger

CREATE TABLE "sales_order_export_routes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "routeNo" TEXT NOT NULL,
  "salesOrderId" TEXT NOT NULL,
  "salesOrderItemId" TEXT,
  "projectId" TEXT,
  "manualId" TEXT,
  "productItemId" TEXT,
  "routeName" TEXT NOT NULL,
  "routeType" TEXT NOT NULL,
  "routeStatus" TEXT NOT NULL DEFAULT '草稿',
  "plannedQuantity" DECIMAL NOT NULL,
  "executedQuantity" DECIMAL NOT NULL DEFAULT 0,
  "remainingQuantitySnapshot" DECIMAL,
  "unit" TEXT NOT NULL,
  "plannedDeliveryDate" DATETIME,
  "plannedExportDate" DATETIME NOT NULL,
  "sellerEntity" TEXT NOT NULL,
  "buyerEntity" TEXT NOT NULL,
  "payerEntity" TEXT,
  "consigneeEntity" TEXT,
  "notifyParty" TEXT,
  "finalCustomer" TEXT,
  "finalUseFactory" TEXT,
  "domesticReceiver" TEXT,
  "domesticProcessor" TEXT,
  "operatingEnterprise" TEXT,
  "processingEnterprise" TEXT,
  "customsDeclarationEntity" TEXT,
  "documentResponsibleParty" TEXT NOT NULL,
  "insuranceResponsibleParty" TEXT,
  "logisticsResponsibleParty" TEXT,
  "originCountry" TEXT,
  "originPlace" TEXT,
  "domesticDeliveryPlace" TEXT,
  "exportPort" TEXT,
  "destinationCountry" TEXT NOT NULL,
  "destinationPort" TEXT,
  "finalDestination" TEXT,
  "tradeTerm" TEXT NOT NULL,
  "transportMode" TEXT,
  "currency" TEXT,
  "pricingNote" TEXT,
  "incotermRiskNote" TEXT,
  "insuranceRequirement" TEXT,
  "documentRequirement" TEXT,
  "shippingRequirement" TEXT,
  "complianceNote" TEXT NOT NULL,
  "linkedExportBatchIdsJson" TEXT,
  "linkedShipmentNodeIdsJson" TEXT,
  "linkedInsuranceRecordIdsJson" TEXT,
  "linkedQualityInspectionIdsJson" TEXT,
  "linkedAttachmentIdsJson" TEXT,
  "linkedExceptionCaseIdsJson" TEXT,
  "linkedAuditPackageSection" TEXT,
  "riskLevel" TEXT,
  "riskTagsJson" TEXT,
  "riskNote" TEXT,
  "remark" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "createdById" TEXT,
  "updatedById" TEXT,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "sales_order_export_routes_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "sales_order_export_routes_salesOrderItemId_fkey" FOREIGN KEY ("salesOrderItemId") REFERENCES "sales_order_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_order_export_routes_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_order_export_routes_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_order_export_routes_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_order_export_routes_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "sales_order_export_routes_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "sales_order_export_routes_routeNo_key" ON "sales_order_export_routes"("routeNo");
CREATE INDEX "sales_order_export_routes_salesOrderId_idx" ON "sales_order_export_routes"("salesOrderId");
CREATE INDEX "sales_order_export_routes_salesOrderItemId_idx" ON "sales_order_export_routes"("salesOrderItemId");
CREATE INDEX "sales_order_export_routes_projectId_idx" ON "sales_order_export_routes"("projectId");
CREATE INDEX "sales_order_export_routes_manualId_idx" ON "sales_order_export_routes"("manualId");
CREATE INDEX "sales_order_export_routes_productItemId_idx" ON "sales_order_export_routes"("productItemId");
CREATE INDEX "sales_order_export_routes_routeType_idx" ON "sales_order_export_routes"("routeType");
CREATE INDEX "sales_order_export_routes_routeStatus_idx" ON "sales_order_export_routes"("routeStatus");
CREATE INDEX "sales_order_export_routes_status_idx" ON "sales_order_export_routes"("status");
CREATE INDEX "sales_order_export_routes_buyerEntity_idx" ON "sales_order_export_routes"("buyerEntity");
CREATE INDEX "sales_order_export_routes_payerEntity_idx" ON "sales_order_export_routes"("payerEntity");
CREATE INDEX "sales_order_export_routes_consigneeEntity_idx" ON "sales_order_export_routes"("consigneeEntity");
CREATE INDEX "sales_order_export_routes_finalCustomer_idx" ON "sales_order_export_routes"("finalCustomer");
CREATE INDEX "sales_order_export_routes_finalUseFactory_idx" ON "sales_order_export_routes"("finalUseFactory");
CREATE INDEX "sales_order_export_routes_domesticReceiver_idx" ON "sales_order_export_routes"("domesticReceiver");
CREATE INDEX "sales_order_export_routes_domesticProcessor_idx" ON "sales_order_export_routes"("domesticProcessor");
CREATE INDEX "sales_order_export_routes_destinationCountry_idx" ON "sales_order_export_routes"("destinationCountry");
CREATE INDEX "sales_order_export_routes_tradeTerm_idx" ON "sales_order_export_routes"("tradeTerm");
CREATE INDEX "sales_order_export_routes_plannedExportDate_idx" ON "sales_order_export_routes"("plannedExportDate");
