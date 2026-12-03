ALTER TABLE "customers" ADD COLUMN "deletedAt" DATETIME;

ALTER TABLE "customer_subject_relations" ADD COLUMN "status" TEXT NOT NULL DEFAULT '启用';
ALTER TABLE "customer_subject_relations" ADD COLUMN "deletedAt" DATETIME;

ALTER TABLE "contacts" ADD COLUMN "status" TEXT NOT NULL DEFAULT '启用';
ALTER TABLE "contacts" ADD COLUMN "deletedAt" DATETIME;
