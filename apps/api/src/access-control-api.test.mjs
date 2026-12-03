import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  ROLE_DEFINITIONS,
  PERMISSION_CATALOG,
  DEFAULT_ROLE_PERMISSIONS,
  normalizeRoleCode,
} = require("./access-control-data.js");
const { buildDefaultRoleMatrix, splitPermissions } = require("./access-control-service.js");

test("role catalog includes task 61 default roles", () => {
  assert.deepEqual(
    ROLE_DEFINITIONS.map((role) => role.code),
    ["admin", "executive", "coordinator", "sales", "purchase", "customs", "warehouse", "production", "quality", "finance", "readonly"],
  );
});

test("permission catalog includes page, action, system and log permissions", () => {
  const codes = PERMISSION_CATALOG.map((permission) => permission.code);

  assert.ok(codes.includes("page.p1-import-batches"));
  assert.ok(codes.includes("page.p1-label-print-records"));
  assert.ok(codes.includes("page.system-users"));
  assert.ok(codes.includes("action.import.confirmInbound"));
  assert.ok(codes.includes("action.production.customsConfirm"));
  assert.ok(codes.includes("action.labelPrint.view"));
  assert.ok(codes.includes("action.labelPrint.create"));
  assert.ok(codes.includes("action.labelPrint.reprint"));
  assert.ok(codes.includes("action.labelPrint.void"));
  assert.equal(codes.includes("action.labelPrint.reprint.approve"), false);
  assert.equal(codes.includes("action.labelPrint.void.approve"), false);
  assert.ok(codes.includes("system.users.manage"));
  assert.ok(codes.includes("log.business.view"));
});

test("default role matrix protects inventory and customs actions by role", () => {
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.import.confirmInbound"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.p1-label-print-records"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.labelPrint.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.labelPrint.reprint"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.labelPrint.void"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.import.confirmInbound"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("page.p1-label-print-records"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.labelPrint.view"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.labelPrint.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.labelPrint.reprint"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.labelPrint.void"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.executive.includes("action.import.confirmInbound"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.customs.includes("action.production.customsConfirm"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.production.includes("action.production.customsConfirm"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.production.includes("action.production.processConfirm"));
  assert.deepEqual(DEFAULT_ROLE_PERMISSIONS.readonly.filter((code) => code.startsWith("action.")), ["action.procurementCalculations.preview"]);
});

test("legacy role names normalize to new role codes", () => {
  assert.equal(normalizeRoleCode("系统管理员"), "admin");
  assert.equal(normalizeRoleCode("工艺"), "production");
  assert.equal(normalizeRoleCode("查看者"), "readonly");
});

test("access payload split extracts menu and action permissions", () => {
  const split = splitPermissions(["page.dashboard", "page.p1-workshop-simple", "action.export.confirmOutbound"]);

  assert.deepEqual(split.menuKeys, ["dashboard", "p1-workshop-simple"]);
  assert.deepEqual(split.actionPermissions, ["action.export.confirmOutbound"]);
});

test("default role matrix is exportable for permission explanation page", () => {
  const matrix = buildDefaultRoleMatrix();
  const admin = matrix.find((role) => role.roleCode === "admin");
  const readonly = matrix.find((role) => role.roleCode === "readonly");

  assert.ok(admin.permissions.includes("system.users.manage"));
  assert.ok(readonly.permissions.includes("log.login.view"));
});
