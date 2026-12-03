CREATE TABLE "shipping_nodes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "nodeNo" TEXT NOT NULL,
  "shipmentRefNo" TEXT NOT NULL,
  "salesOrderExportRouteId" TEXT NOT NULL,
  "salesOrderExportRouteNoSnapshot" TEXT NOT NULL,
  "exportBatchId" TEXT,
  "exportBatchNoSnapshot" TEXT,
  "carrierId" TEXT,
  "carrierNameSnapshot" TEXT,
  "responsibleUserId" TEXT,
  "nodeType" TEXT NOT NULL,
  "nodeName" TEXT NOT NULL,
  "legType" TEXT NOT NULL DEFAULT 'international_main_carriage',
  "sequence" INTEGER NOT NULL,
  "nodeStatus" TEXT NOT NULL DEFAULT '未开始',
  "status" TEXT NOT NULL DEFAULT '启用',
  "plannedAt" DATETIME NOT NULL,
  "actualAt" DATETIME,
  "timeZone" TEXT NOT NULL DEFAULT 'Asia/Shanghai',
  "responsibleDepartment" TEXT NOT NULL,
  "responsibleParty" TEXT,
  "transportMode" TEXT,
  "originPort" TEXT,
  "destinationPort" TEXT,
  "transitPort" TEXT,
  "location" TEXT,
  "bookingNo" TEXT,
  "vesselName" TEXT,
  "voyageNo" TEXT,
  "billOfLadingNo" TEXT,
  "containerNo" TEXT,
  "sealNo" TEXT,
  "logisticsNo" TEXT,
  "documentStatus" TEXT,
  "documentRequirement" TEXT,
  "isCritical" BOOLEAN NOT NULL DEFAULT false,
  "riskLevel" TEXT NOT NULL DEFAULT '低',
  "riskNote" TEXT,
  "delayReason" TEXT,
  "exceptionNote" TEXT,
  "remark" TEXT,
  "createdById" TEXT,
  "updatedById" TEXT,
  "deletedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "shipping_nodes_salesOrderExportRouteId_fkey" FOREIGN KEY ("salesOrderExportRouteId") REFERENCES "sales_order_export_routes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "shipping_nodes_exportBatchId_fkey" FOREIGN KEY ("exportBatchId") REFERENCES "export_batches" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "shipping_nodes_carrierId_fkey" FOREIGN KEY ("carrierId") REFERENCES "carriers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "shipping_nodes_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "shipping_nodes_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "shipping_nodes_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "shipping_nodes_nodeNo_key" ON "shipping_nodes"("nodeNo");
CREATE INDEX "shipping_nodes_shipmentRefNo_idx" ON "shipping_nodes"("shipmentRefNo");
CREATE INDEX "shipping_nodes_salesOrderExportRouteId_idx" ON "shipping_nodes"("salesOrderExportRouteId");
CREATE INDEX "shipping_nodes_exportBatchId_idx" ON "shipping_nodes"("exportBatchId");
CREATE INDEX "shipping_nodes_carrierId_idx" ON "shipping_nodes"("carrierId");
CREATE INDEX "shipping_nodes_responsibleUserId_idx" ON "shipping_nodes"("responsibleUserId");
CREATE INDEX "shipping_nodes_nodeType_idx" ON "shipping_nodes"("nodeType");
CREATE INDEX "shipping_nodes_nodeStatus_idx" ON "shipping_nodes"("nodeStatus");
CREATE INDEX "shipping_nodes_plannedAt_idx" ON "shipping_nodes"("plannedAt");
CREATE INDEX "shipping_nodes_status_idx" ON "shipping_nodes"("status");
