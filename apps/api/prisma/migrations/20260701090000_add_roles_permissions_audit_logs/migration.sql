-- Task 61: role permissions and audit logs基础版

ALTER TABLE "users" ADD COLUMN "roleCode" TEXT;
ALTER TABLE "users" ADD COLUMN "roleId" TEXT;

CREATE TABLE "roles" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "isSystem" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "permissions" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "menuKey" TEXT,
  "actionKey" TEXT,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT '启用',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "role_permissions" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "roleId" TEXT NOT NULL,
  "permissionId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "role_permissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "permissions" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "login_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT,
  "email" TEXT NOT NULL,
  "roleCode" TEXT,
  "roleName" TEXT,
  "loginResult" TEXT NOT NULL,
  "failureReason" TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "login_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "operation_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT,
  "userNameSnapshot" TEXT,
  "email" TEXT,
  "roleCode" TEXT,
  "roleName" TEXT,
  "module" TEXT,
  "operationType" TEXT,
  "actionCode" TEXT,
  "actionName" TEXT,
  "targetType" TEXT,
  "targetId" TEXT,
  "targetCode" TEXT,
  "result" TEXT NOT NULL,
  "failureReason" TEXT,
  "remark" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "operation_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "business_logs" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT,
  "userNameSnapshot" TEXT,
  "email" TEXT,
  "roleCode" TEXT,
  "roleName" TEXT,
  "module" TEXT,
  "businessEventType" TEXT,
  "actionCode" TEXT,
  "actionName" TEXT,
  "targetType" TEXT,
  "targetId" TEXT,
  "targetCode" TEXT,
  "result" TEXT NOT NULL,
  "failureReason" TEXT,
  "beforeSnapshot" TEXT,
  "afterSnapshot" TEXT,
  "remark" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "business_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");
CREATE INDEX "roles_status_idx" ON "roles"("status");

CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");
CREATE INDEX "permissions_category_idx" ON "permissions"("category");
CREATE INDEX "permissions_menuKey_idx" ON "permissions"("menuKey");
CREATE INDEX "permissions_actionKey_idx" ON "permissions"("actionKey");

CREATE UNIQUE INDEX "role_permissions_roleId_permissionId_key" ON "role_permissions"("roleId", "permissionId");
CREATE INDEX "role_permissions_permissionId_idx" ON "role_permissions"("permissionId");

CREATE INDEX "users_roleCode_idx" ON "users"("roleCode");
CREATE INDEX "users_roleId_idx" ON "users"("roleId");

CREATE INDEX "login_logs_userId_idx" ON "login_logs"("userId");
CREATE INDEX "login_logs_email_idx" ON "login_logs"("email");
CREATE INDEX "login_logs_roleCode_idx" ON "login_logs"("roleCode");
CREATE INDEX "login_logs_loginResult_idx" ON "login_logs"("loginResult");
CREATE INDEX "login_logs_createdAt_idx" ON "login_logs"("createdAt");

CREATE INDEX "operation_logs_userId_idx" ON "operation_logs"("userId");
CREATE INDEX "operation_logs_roleCode_idx" ON "operation_logs"("roleCode");
CREATE INDEX "operation_logs_module_idx" ON "operation_logs"("module");
CREATE INDEX "operation_logs_actionCode_idx" ON "operation_logs"("actionCode");
CREATE INDEX "operation_logs_result_idx" ON "operation_logs"("result");
CREATE INDEX "operation_logs_createdAt_idx" ON "operation_logs"("createdAt");

CREATE INDEX "business_logs_userId_idx" ON "business_logs"("userId");
CREATE INDEX "business_logs_roleCode_idx" ON "business_logs"("roleCode");
CREATE INDEX "business_logs_module_idx" ON "business_logs"("module");
CREATE INDEX "business_logs_actionCode_idx" ON "business_logs"("actionCode");
CREATE INDEX "business_logs_result_idx" ON "business_logs"("result");
CREATE INDEX "business_logs_createdAt_idx" ON "business_logs"("createdAt");
