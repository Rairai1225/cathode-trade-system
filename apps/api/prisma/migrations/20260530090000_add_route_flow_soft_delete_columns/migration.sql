ALTER TABLE "route_templates" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "route_template_steps" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "manual_flow_records" ADD COLUMN "deletedAt" DATETIME;
