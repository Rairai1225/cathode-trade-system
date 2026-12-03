import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";

const require = createRequire(import.meta.url);
const { USER_ROLES, getDemoPassword, canLoginToPortfolio, canWriteBusiness, sanitizeUser } = require("./auth.js");

test("auth role list exposes task 61 role names", () => {
  for (const roleName of ["系统管理员", "管理层", "试用协调人", "业务", "采购", "关务", "仓库", "生产/工艺", "质量", "财务", "只读审计"]) {
    assert.ok(USER_ROLES.includes(roleName), `${roleName} should be exposed`);
  }
});

test("sanitizeUser keeps legacy role and new role fields", () => {
  const user = sanitizeUser({
    id: "u1",
    name: "测试",
    email: "test@example.com",
    phone: null,
    department: "关务部",
    role: "关务",
    roleCode: "customs",
    roleId: "role-1",
    status: "启用",
    createdAt: new Date("2026-07-01T00:00:00.000Z"),
    updatedAt: new Date("2026-07-01T00:00:00.000Z"),
  });

  assert.equal(user.role, "关务");
  assert.equal(user.roleCode, "customs");
  assert.equal(user.roleId, "role-1");
});

test("public demonstration password only unlocks the synthetic viewer", () => {
  const password = getDemoPassword();
  assert.equal(password, "portfolio-demo");
  assert.ok(canLoginToPortfolio({ email: "viewer@example.test", roleCode: "readonly" }, password));
  assert.equal(canLoginToPortfolio({ email: "editor@example.test", roleCode: "admin" }, password), false);
  assert.equal(canLoginToPortfolio({ email: "other@example.test", roleCode: "readonly" }, password), false);
});

test("business writes require the enabled local maintenance account", (t) => {
  const original = process.env.PORTFOLIO_EDITOR_PASSWORD;
  t.after(() => {
    if (original === undefined) delete process.env.PORTFOLIO_EDITOR_PASSWORD;
    else process.env.PORTFOLIO_EDITOR_PASSWORD = original;
  });
  const editor = { roleCode: "admin", email: "editor@example.test" };
  delete process.env.PORTFOLIO_EDITOR_PASSWORD;
  assert.equal(canWriteBusiness(editor), false);
  process.env.PORTFOLIO_EDITOR_PASSWORD = getDemoPassword();
  assert.equal(canWriteBusiness(editor), false);
  process.env.PORTFOLIO_EDITOR_PASSWORD = randomUUID();
  assert.equal(canWriteBusiness(editor), true);
  assert.equal(canWriteBusiness({ ...editor, status: "停用" }), false);
  assert.equal(canWriteBusiness({ ...editor, email: "other@example.test" }), false);
  assert.equal(canWriteBusiness({ roleCode: "readonly", email: "viewer@example.test" }), false);
});
