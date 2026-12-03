import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const { buildWechatIdentityHashes } = require("./mobile-auth-hash.js");
const { exchangeCodeForWechatIdentity } = require("./mobile-auth-wechat-client.js");
const {
  MOBILE_AUTH_STATUS,
  buildControlledMobileLoginResult,
} = require("./mobile-auth-service.js");

function serialize(value) {
  return JSON.stringify(value);
}

function assertNoSensitivePayload(value) {
  const raw = serialize(value);
  assert.doesNotMatch(raw, /test-open-id/i);
  assert.doesNotMatch(raw, /test-union-id/i);
  assert.doesNotMatch(raw, /openidHash/i);
  assert.doesNotMatch(raw, /unionidHash/i);
  assert.doesNotMatch(raw, /token/i);
  assert.doesNotMatch(raw, /sessionId/i);
  assert.doesNotMatch(raw, /AppSecret/i);
  assert.doesNotMatch(raw, /pepper/i);
}

function makeReadonlyPrisma(binding = null) {
  const calls = [];
  const writeError = () => {
    throw new Error("write should not be called");
  };

  return {
    calls,
    prisma: {
      mobileWechatBinding: {
        findFirst: async (args) => {
          calls.push({ model: "MobileWechatBinding", action: "findFirst", args });
          return binding;
        },
        create: writeError,
        update: writeError,
        upsert: writeError,
        delete: writeError,
        createMany: writeError,
        deleteMany: writeError,
        updateMany: writeError,
      },
      mobileSession: {
        create: writeError,
        update: writeError,
        upsert: writeError,
        delete: writeError,
        createMany: writeError,
        deleteMany: writeError,
        updateMany: writeError,
      },
    },
  };
}

const configuredEnv = {
  WECHAT_MINIAPP_LOGIN_ENABLED: "true",
  WECHAT_MINIAPP_APP_ID: "configured",
  WECHAT_MINIAPP_APP_SECRET: "configured",
  MOBILE_AUTH_IDENTITY_HASH_PEPPER: "unit-test-pepper-only",
};

const fakeProvider = async () => ({
  success: true,
  identity: {
    openid: "test-open-id-alpha",
    unionid: "test-union-id-alpha",
  },
});

test("identity hash requires an explicit pepper and never uses a fallback", () => {
  assert.throws(
    () => buildWechatIdentityHashes({ openid: "test-open-id-alpha" }, { env: {} }),
    /HASH_PEPPER_MISSING/,
  );
});

test("identity hash output is deterministic and does not expose original identity", () => {
  const first = buildWechatIdentityHashes(
    { openid: "test-open-id-alpha", unionid: "test-union-id-alpha" },
    { env: configuredEnv },
  );
  const second = buildWechatIdentityHashes(
    { openid: "test-open-id-alpha", unionid: "test-union-id-alpha" },
    { env: configuredEnv },
  );

  assert.equal(first.openidHash, second.openidHash);
  assert.equal(first.unionidHash, second.unionidHash);
  assert.match(first.openidHash, /^[a-f0-9]{64}$/);
  assert.notEqual(first.openidHash, "test-open-id-alpha");
  assert.doesNotMatch(serialize(first), /test-open-id-alpha/i);
  assert.doesNotMatch(serialize(first), /test-union-id-alpha/i);
  assert.doesNotMatch(serialize(first), /unit-test-pepper-only/i);
});

test("default WeChat identity provider is unsupported and does not call a real service", async () => {
  const result = await exchangeCodeForWechatIdentity("code-for-test");

  assert.equal(result.success, false);
  assert.equal(result.status, MOBILE_AUTH_STATUS.WECHAT_PROVIDER_UNSUPPORTED);
  assertNoSensitivePayload(result);
});

test("controlled login keeps real provider path unsupported without dependency injection", async () => {
  const { prisma, calls } = makeReadonlyPrisma(null);
  const result = await buildControlledMobileLoginResult({
    code: "code-for-test",
    env: configuredEnv,
    prisma,
    now: new Date("2026-07-03T10:00:00.000Z"),
  });

  assert.equal(result.success, false);
  assert.equal(result.httpStatus, 501);
  assert.equal(result.details.status, MOBILE_AUTH_STATUS.WECHAT_PROVIDER_UNSUPPORTED);
  assert.deepEqual(calls, []);
  assertNoSensitivePayload(result);
});

test("controlled login returns unbound when fake identity has no binding", async () => {
  const { prisma, calls } = makeReadonlyPrisma(null);
  const result = await buildControlledMobileLoginResult({
    code: "code-for-test",
    env: configuredEnv,
    prisma,
    wechatIdentityProvider: fakeProvider,
    now: new Date("2026-07-03T10:00:00.000Z"),
  });

  assert.equal(result.httpStatus, 200);
  assert.equal(result.data.status, MOBILE_AUTH_STATUS.WECHAT_LOGGED_IN_UNBOUND);
  assert.equal(result.data.canAccessMobileApi, false);
  assert.deepEqual(calls.map((item) => item.action), ["findFirst"]);
  assertNoSensitivePayload(result);
});

test("controlled login maps binding states without issuing mobile access", async () => {
  const base = {
    id: "binding-1",
    openidHash: "must-not-return",
    unionidHash: "must-not-return",
    mobileRole: "coordinator",
    departmentScope: "project",
    visibleScope: "readonly",
    expiresAt: new Date("2026-08-01T00:00:00.000Z"),
  };
  const scenarios = [
    [{ ...base, bindingStatus: "pending" }, MOBILE_AUTH_STATUS.BINDING_PENDING],
    [{ ...base, bindingStatus: "rejected", rejectedAt: new Date("2026-07-01T00:00:00.000Z") }, MOBILE_AUTH_STATUS.BINDING_REJECTED],
    [{ ...base, bindingStatus: "disabled", disabledAt: new Date("2026-07-01T00:00:00.000Z") }, MOBILE_AUTH_STATUS.BINDING_DISABLED],
    [{ ...base, bindingStatus: "active", expiresAt: new Date("2026-07-01T00:00:00.000Z") }, MOBILE_AUTH_STATUS.BINDING_EXPIRED],
    [{ ...base, bindingStatus: "active" }, MOBILE_AUTH_STATUS.AUTHORIZED_READONLY],
  ];

  for (const [binding, expectedStatus] of scenarios) {
    const { prisma, calls } = makeReadonlyPrisma(binding);
    const result = await buildControlledMobileLoginResult({
      code: "code-for-test",
      env: configuredEnv,
      prisma,
      wechatIdentityProvider: fakeProvider,
      now: new Date("2026-07-03T10:00:00.000Z"),
    });

    assert.equal(result.httpStatus, 200);
    assert.equal(result.data.status, expectedStatus);
    assert.equal(result.data.canAccessMobileApi, false);
    assert.equal(result.data.credentialIssued, false);
    assert.deepEqual(calls.map((item) => item.action), ["findFirst"]);
    assertNoSensitivePayload(result);
  }
});
