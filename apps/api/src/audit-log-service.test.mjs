import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  buildAuditWhere,
  getRequestIp,
  getUserAgent,
  roleSnapshot,
  userSnapshot,
} = require("./audit-log-service.js");

test("roleSnapshot maps legacy and new role fields", () => {
  assert.deepEqual(roleSnapshot({ role: "关务" }), { roleCode: "customs", roleName: "关务" });
  assert.deepEqual(roleSnapshot({ roleCode: "warehouse", role: "仓库" }), { roleCode: "warehouse", roleName: "仓库" });
});

test("userSnapshot stores stable user and role values", () => {
  const snapshot = userSnapshot({
    id: "u1",
    name: "测试用户",
    email: "user@example.com",
    roleCode: "production",
    role: "生产/工艺",
  });

  assert.equal(snapshot.userId, "u1");
  assert.equal(snapshot.userNameSnapshot, "测试用户");
  assert.equal(snapshot.roleCode, "production");
  assert.equal(snapshot.roleName, "生产/工艺");
});

test("buildAuditWhere supports common filters", () => {
  const url = new URL(
    "http://localhost/audit?keyword=入库&userId=u1&roleCode=warehouse&module=import&actionCode=action.import.confirmInbound&result=成功&createdAtFrom=2026-07-01&createdAtTo=2026-07-02",
  );
  const where = buildAuditWhere(url);

  assert.equal(where.userId, "u1");
  assert.equal(where.roleCode, "warehouse");
  assert.equal(where.module, "import");
  assert.equal(where.actionCode, "action.import.confirmInbound");
  assert.equal(where.result, "成功");
  assert.ok(where.createdAt.gte instanceof Date);
  assert.ok(where.createdAt.lte instanceof Date);
  assert.ok(where.OR.length >= 5);
});

test("request helpers extract IP and user agent", () => {
  const req = {
    headers: {
      "x-forwarded-for": "192.0.2.10, 192.0.2.11",
      "user-agent": "node-test",
    },
    socket: { remoteAddress: "127.0.0.1" },
  };

  assert.equal(getRequestIp(req), "192.0.2.10");
  assert.equal(getUserAgent(req), "node-test");
});
