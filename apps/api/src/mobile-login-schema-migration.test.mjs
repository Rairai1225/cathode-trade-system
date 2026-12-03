import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const schemaPath = join(import.meta.dirname, "..", "prisma", "schema.prisma");
const migrationPath = join(
  import.meta.dirname,
  "..",
  "prisma",
  "migrations",
  "20260703100000_add_mobile_wechat_binding_and_session",
  "migration.sql",
);

const schema = readFileSync(schemaPath, "utf8");
const migration = readFileSync(migrationPath, "utf8");

function extractModel(modelName) {
  const match = schema.match(new RegExp(`model ${modelName} \\{[\\s\\S]*?\\n\\}`));
  assert.ok(match, `schema should contain model ${modelName}`);
  return match[0];
}

function assertContains(value, expected, label) {
  assert.ok(value.includes(expected), `${label} should include ${expected}`);
}

test("schema defines MobileWechatBinding fields and constraints", () => {
  const model = extractModel("MobileWechatBinding");

  [
    "id              String    @id @default(cuid())",
    "userId          String",
    "openidHash      String    @unique",
    "unionidHash     String?   @unique",
    "bindingStatus   String    @default(\"pending\")",
    "mobileRole      String?",
    "departmentScope String?",
    "visibleScope    String?",
    "authorizedById  String?",
    "authorizedAt    DateTime?",
    "expiresAt       DateTime?",
    "disabledAt      DateTime?",
    "rejectedAt      DateTime?",
    "lastLoginAt     DateTime?",
    "createdAt       DateTime  @default(now())",
    "updatedAt       DateTime  @updatedAt",
    "@@index([userId])",
    "@@index([bindingStatus])",
    "@@index([mobileRole])",
    "@@index([expiresAt])",
    "@@index([authorizedById])",
    "@@map(\"mobile_wechat_bindings\")",
  ].forEach((expected) => assertContains(model, expected, "MobileWechatBinding model"));

  assertContains(
    model,
    "user         User            @relation(\"MobileWechatBindingUser\", fields: [userId], references: [id], onDelete: Restrict)",
    "MobileWechatBinding model",
  );
  assertContains(
    model,
    "authorizedBy User?           @relation(\"MobileWechatBindingAuthorizer\", fields: [authorizedById], references: [id], onDelete: SetNull)",
    "MobileWechatBinding model",
  );
});

test("schema defines MobileSession fields and constraints", () => {
  const model = extractModel("MobileSession");

  [
    "id               String    @id @default(cuid())",
    "bindingId        String",
    "tokenId          String    @unique",
    "sessionId        String?   @unique",
    "issuedAt         DateTime  @default(now())",
    "expiresAt        DateTime",
    "revokedAt        DateTime?",
    "revokedReason    String?",
    "lastUsedAt       DateTime?",
    "userAgentSummary String?",
    "createdAt        DateTime  @default(now())",
    "updatedAt        DateTime  @updatedAt",
    "@@index([bindingId])",
    "@@index([expiresAt])",
    "@@index([revokedAt])",
    "@@index([lastUsedAt])",
    "@@map(\"mobile_sessions\")",
  ].forEach((expected) => assertContains(model, expected, "MobileSession model"));

  assertContains(
    model,
    "binding MobileWechatBinding @relation(fields: [bindingId], references: [id], onDelete: Restrict)",
    "MobileSession model",
  );
});

test("schema does not store plaintext or reversible WeChat identity fields", () => {
  assert.equal(/\bopenid\s+String\b/.test(schema), false);
  assert.equal(/\bunionid\s+String\b/.test(schema), false);
  assert.equal(schema.includes("encryptedOpenid"), false);
  assert.equal(schema.includes("encryptedUnionid"), false);
});

test("migration creates mobile binding and session tables without seed data", () => {
  [
    'CREATE TABLE "mobile_wechat_bindings"',
    'CREATE TABLE "mobile_sessions"',
    'CREATE UNIQUE INDEX "mobile_wechat_bindings_openidHash_key"',
    'CREATE UNIQUE INDEX "mobile_wechat_bindings_unionidHash_key"',
    'CREATE UNIQUE INDEX "mobile_sessions_tokenId_key"',
    'CREATE UNIQUE INDEX "mobile_sessions_sessionId_key"',
    'ON DELETE RESTRICT ON UPDATE CASCADE',
    'ON DELETE SET NULL ON UPDATE CASCADE',
  ].forEach((expected) => assertContains(migration, expected, "migration"));

  assert.equal(/\bINSERT\b/i.test(migration), false);
});

test("migration does not contain credentials or identity examples", () => {
  const prohibitedPatterns = [
    /\bAppID\b/i,
    /\bAppSecret\b/i,
    /\bBearer\s+[A-Za-z0-9._-]+/i,
    /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./,
    /https?:\/\//i,
    /1[3-9]\d{9}/,
    /\b\d{17}[\dXx]\b/,
    /\b(openid|unionid)[_-]?[A-Za-z0-9]{8,}\b/i,
  ];

  prohibitedPatterns.forEach((pattern) => {
    assert.equal(pattern.test(migration), false, `migration should not match ${pattern}`);
  });
});
