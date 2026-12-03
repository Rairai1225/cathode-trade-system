-- CreateTable
CREATE TABLE "object_state_rules" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ruleCode" TEXT NOT NULL,
    "qrObjectCodeId" TEXT NOT NULL,
    "objectTypeCode" TEXT NOT NULL,
    "objectTypeName" TEXT NOT NULL,
    "objectCategory" TEXT NOT NULL,
    "actionCode" TEXT NOT NULL,
    "actionName" TEXT NOT NULL,
    "fromStatus" TEXT NOT NULL,
    "toStatus" TEXT NOT NULL,
    "isInventoryImpact" BOOLEAN NOT NULL DEFAULT false,
    "isPdaEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isReadOnly" BOOLEAN NOT NULL DEFAULT false,
    "requiresConfirmation" BOOLEAN NOT NULL DEFAULT true,
    "requiresRemark" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT NOT NULL,
    "riskNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "object_state_rules_qrObjectCodeId_fkey" FOREIGN KEY ("qrObjectCodeId") REFERENCES "qr_object_codes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "object_state_rules_ruleCode_key" ON "object_state_rules"("ruleCode");

-- CreateIndex
CREATE INDEX "object_state_rules_qrObjectCodeId_idx" ON "object_state_rules"("qrObjectCodeId");

-- CreateIndex
CREATE INDEX "object_state_rules_objectTypeCode_idx" ON "object_state_rules"("objectTypeCode");

-- CreateIndex
CREATE INDEX "object_state_rules_objectCategory_idx" ON "object_state_rules"("objectCategory");

-- CreateIndex
CREATE INDEX "object_state_rules_actionCode_idx" ON "object_state_rules"("actionCode");

-- CreateIndex
CREATE INDEX "object_state_rules_fromStatus_idx" ON "object_state_rules"("fromStatus");

-- CreateIndex
CREATE INDEX "object_state_rules_toStatus_idx" ON "object_state_rules"("toStatus");

-- CreateIndex
CREATE INDEX "object_state_rules_isInventoryImpact_idx" ON "object_state_rules"("isInventoryImpact");

-- CreateIndex
CREATE INDEX "object_state_rules_isPdaEnabled_idx" ON "object_state_rules"("isPdaEnabled");

-- CreateIndex
CREATE INDEX "object_state_rules_isReadOnly_idx" ON "object_state_rules"("isReadOnly");

-- CreateIndex
CREATE INDEX "object_state_rules_isActive_idx" ON "object_state_rules"("isActive");
