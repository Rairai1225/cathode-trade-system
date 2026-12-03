-- W15B-DB-Migration: mobile WeChat binding and session schema

CREATE TABLE "mobile_wechat_bindings" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "openidHash" TEXT NOT NULL,
  "unionidHash" TEXT,
  "bindingStatus" TEXT NOT NULL DEFAULT 'pending',
  "mobileRole" TEXT,
  "departmentScope" TEXT,
  "visibleScope" TEXT,
  "authorizedById" TEXT,
  "authorizedAt" DATETIME,
  "expiresAt" DATETIME,
  "disabledAt" DATETIME,
  "rejectedAt" DATETIME,
  "lastLoginAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "mobile_wechat_bindings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mobile_wechat_bindings_authorizedById_fkey" FOREIGN KEY ("authorizedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "mobile_sessions" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "bindingId" TEXT NOT NULL,
  "tokenId" TEXT NOT NULL,
  "sessionId" TEXT,
  "issuedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" DATETIME NOT NULL,
  "revokedAt" DATETIME,
  "revokedReason" TEXT,
  "lastUsedAt" DATETIME,
  "userAgentSummary" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "mobile_sessions_bindingId_fkey" FOREIGN KEY ("bindingId") REFERENCES "mobile_wechat_bindings" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "mobile_wechat_bindings_openidHash_key" ON "mobile_wechat_bindings"("openidHash");
CREATE UNIQUE INDEX "mobile_wechat_bindings_unionidHash_key" ON "mobile_wechat_bindings"("unionidHash");
CREATE INDEX "mobile_wechat_bindings_userId_idx" ON "mobile_wechat_bindings"("userId");
CREATE INDEX "mobile_wechat_bindings_bindingStatus_idx" ON "mobile_wechat_bindings"("bindingStatus");
CREATE INDEX "mobile_wechat_bindings_mobileRole_idx" ON "mobile_wechat_bindings"("mobileRole");
CREATE INDEX "mobile_wechat_bindings_expiresAt_idx" ON "mobile_wechat_bindings"("expiresAt");
CREATE INDEX "mobile_wechat_bindings_authorizedById_idx" ON "mobile_wechat_bindings"("authorizedById");

CREATE UNIQUE INDEX "mobile_sessions_tokenId_key" ON "mobile_sessions"("tokenId");
CREATE UNIQUE INDEX "mobile_sessions_sessionId_key" ON "mobile_sessions"("sessionId");
CREATE INDEX "mobile_sessions_bindingId_idx" ON "mobile_sessions"("bindingId");
CREATE INDEX "mobile_sessions_expiresAt_idx" ON "mobile_sessions"("expiresAt");
CREATE INDEX "mobile_sessions_revokedAt_idx" ON "mobile_sessions"("revokedAt");
CREATE INDEX "mobile_sessions_lastUsedAt_idx" ON "mobile_sessions"("lastUsedAt");
