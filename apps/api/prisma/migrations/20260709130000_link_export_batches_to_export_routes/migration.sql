ALTER TABLE "export_batches" ADD COLUMN "salesOrderExportRouteId" TEXT;
ALTER TABLE "export_batches" ADD COLUMN "salesOrderExportRouteNoSnapshot" TEXT;

CREATE INDEX "export_batches_salesOrderExportRouteId_idx" ON "export_batches"("salesOrderExportRouteId");
