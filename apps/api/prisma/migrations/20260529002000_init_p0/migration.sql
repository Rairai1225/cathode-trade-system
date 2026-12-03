-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "department" TEXT,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT '启用',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "countryOrRegion" TEXT NOT NULL,
    "customerType" TEXT NOT NULL,
    "ownerId" TEXT,
    "status" TEXT NOT NULL,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "customers_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "customer_subject_relations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "mainCustomerId" TEXT NOT NULL,
    "subjectName" TEXT NOT NULL,
    "subjectCountryOrRegion" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "isFinalUserOrActualFactory" BOOLEAN NOT NULL DEFAULT false,
    "isDomesticRelatedProcessor" BOOLEAN NOT NULL DEFAULT false,
    "inconsistencyReason" TEXT,
    "riskNote" TEXT,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "customer_subject_relations_mainCustomerId_fkey" FOREIGN KEY ("mainCustomerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "contacts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "customerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "contacts_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "projects" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "ownerId" TEXT,
    "status" TEXT NOT NULL,
    "involvedProductNote" TEXT NOT NULL,
    "futureExportOrderExpected" BOOLEAN NOT NULL DEFAULT false,
    "futureExportOrderNote" TEXT,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "projects_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "projects_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "processing_manuals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "manualNo" TEXT NOT NULL,
    "unifiedNo" TEXT NOT NULL,
    "dataStatus" TEXT NOT NULL,
    "supervisingCustoms" TEXT NOT NULL,
    "operatingEnterprise" TEXT NOT NULL,
    "operatingEnterpriseCustomsCode" TEXT NOT NULL,
    "processingEnterprise" TEXT NOT NULL,
    "processingEnterpriseCustomsCode" TEXT NOT NULL,
    "validFrom" DATETIME NOT NULL,
    "validTo" DATETIME NOT NULL,
    "verificationDeadline" DATETIME NOT NULL,
    "involvesDomesticMaterials" BOOLEAN NOT NULL DEFAULT false,
    "involvesOutsourcedProcessing" BOOLEAN NOT NULL DEFAULT false,
    "outsourcedFilingStatus" TEXT NOT NULL,
    "consumptionDeclarationStatus" TEXT NOT NULL,
    "changeCount" INTEGER NOT NULL DEFAULT 0,
    "returnOrCorrectionNotes" TEXT,
    "status" TEXT NOT NULL,
    "futureExportOrderExpected" BOOLEAN NOT NULL DEFAULT false,
    "remark" TEXT,
    "projectId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "processing_manuals_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "manual_document_checklists" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "manualId" TEXT NOT NULL,
    "documentName" TEXT NOT NULL,
    "documentCategory" TEXT NOT NULL,
    "responsibleDepartment" TEXT NOT NULL,
    "responsibleUserId" TEXT,
    "deadline" DATETIME NOT NULL,
    "preparationStatus" TEXT NOT NULL,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "relatedAttachmentNote" TEXT,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "manual_document_checklists_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "manual_document_checklists_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "materials" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "materialType" TEXT NOT NULL,
    "materialSource" TEXT NOT NULL,
    "specification" TEXT,
    "hsCode" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "includedInManual" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT '启用',
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "product_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "particleType" TEXT NOT NULL,
    "specification" TEXT,
    "hsCode" TEXT,
    "unit" TEXT NOT NULL,
    "includedInManual" BOOLEAN NOT NULL DEFAULT true,
    "isExportFinishedProduct" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT '启用',
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "route_templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "applicableProductId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT '启用',
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "route_templates_applicableProductId_fkey" FOREIGN KEY ("applicableProductId") REFERENCES "product_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "route_template_steps" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "routeTemplateId" TEXT NOT NULL,
    "processStage" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "processingLocation" TEXT NOT NULL,
    "processingEnterprise" TEXT NOT NULL,
    "isOutsourcedNode" BOOLEAN NOT NULL DEFAULT false,
    "inputMaterialNote" TEXT NOT NULL,
    "outputMaterialNote" TEXT NOT NULL,
    "intermediateItemType" TEXT,
    "particleType" TEXT NOT NULL,
    "isPhysicalMixing" BOOLEAN NOT NULL DEFAULT false,
    "particleRatio" TEXT,
    "involvesBondedSupervision" BOOLEAN NOT NULL DEFAULT false,
    "filingDescription" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT '启用',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "route_template_steps_routeTemplateId_fkey" FOREIGN KEY ("routeTemplateId") REFERENCES "route_templates" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "manual_flow_records" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "manualId" TEXT NOT NULL,
    "routeTemplateId" TEXT NOT NULL,
    "flowStage" TEXT NOT NULL,
    "processingEnterprise" TEXT NOT NULL,
    "inputMaterialNote" TEXT NOT NULL,
    "outputMaterialNote" TEXT NOT NULL,
    "isOutsourcedProcessing" BOOLEAN NOT NULL DEFAULT false,
    "involvesBondedSupervision" BOOLEAN NOT NULL DEFAULT false,
    "consumptionVersion" TEXT,
    "simplifiedQuantityNote" TEXT,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "manual_flow_records_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "manual_flow_records_routeTemplateId_fkey" FOREIGN KEY ("routeTemplateId") REFERENCES "route_templates" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "consumptions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "manualId" TEXT NOT NULL,
    "productItemId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "declaredUnitConsumption" REAL NOT NULL,
    "netConsumption" REAL NOT NULL,
    "processLoss" REAL,
    "visibleLossRate" REAL,
    "invisibleLossRate" REAL,
    "lossReason" TEXT NOT NULL,
    "calculationAttachmentNote" TEXT NOT NULL,
    "processConfirmationStatus" TEXT NOT NULL,
    "processConfirmedBy" TEXT,
    "customsConfirmationStatus" TEXT NOT NULL,
    "customsConfirmedBy" TEXT,
    "declarationVersion" TEXT NOT NULL,
    "submittedToCustoms" BOOLEAN NOT NULL DEFAULT false,
    "customsSubmittedAt" DATETIME,
    "status" TEXT NOT NULL,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "consumptions_manualId_fkey" FOREIGN KEY ("manualId") REFERENCES "processing_manuals" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "consumptions_productItemId_fkey" FOREIGN KEY ("productItemId") REFERENCES "product_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "consumptions_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "task_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "relatedEntityType" TEXT NOT NULL,
    "relatedEntityId" TEXT NOT NULL,
    "taskType" TEXT NOT NULL,
    "assigneeId" TEXT,
    "dueDate" DATETIME NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "completionNote" TEXT,
    "attachmentNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "task_items_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "risk_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "relatedEntityType" TEXT NOT NULL,
    "relatedEntityId" TEXT NOT NULL,
    "riskType" TEXT NOT NULL,
    "riskLevel" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "ownerId" TEXT,
    "discoveredAt" DATETIME NOT NULL,
    "requiredResolutionDate" DATETIME NOT NULL,
    "mitigationAction" TEXT,
    "status" TEXT NOT NULL,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "risk_items_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fileName" TEXT NOT NULL,
    "fileCategory" TEXT NOT NULL,
    "relatedEntityType" TEXT NOT NULL,
    "relatedEntityId" TEXT NOT NULL,
    "fileVersion" TEXT NOT NULL,
    "isOfficial" BOOLEAN NOT NULL DEFAULT false,
    "submittedToCustoms" BOOLEAN NOT NULL DEFAULT false,
    "submittedAt" DATETIME,
    "storagePath" TEXT,
    "uploaderId" TEXT,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "attachments_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "dictionary_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "category" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "remark" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_code_key" ON "customers"("code");

-- CreateIndex
CREATE UNIQUE INDEX "projects_code_key" ON "projects"("code");

-- CreateIndex
CREATE UNIQUE INDEX "processing_manuals_manualNo_key" ON "processing_manuals"("manualNo");

-- CreateIndex
CREATE UNIQUE INDEX "processing_manuals_unifiedNo_key" ON "processing_manuals"("unifiedNo");

-- CreateIndex
CREATE UNIQUE INDEX "materials_code_key" ON "materials"("code");

-- CreateIndex
CREATE UNIQUE INDEX "product_items_code_key" ON "product_items"("code");

-- CreateIndex
CREATE UNIQUE INDEX "dictionary_items_category_value_key" ON "dictionary_items"("category", "value");
