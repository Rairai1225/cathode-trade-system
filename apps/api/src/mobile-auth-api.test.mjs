import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  MOBILE_AUTH_STATUS,
  buildMobileLoginSkeletonResult,
  buildSafeMobileProfile,
  getMobileAuthStatus,
  handleMobileAuthApi,
} = require("./mobile-auth-api.js");

function makeResponseRecorder() {
  return {
    statusCode: null,
    payload: null,
    writeHead(statusCode) {
      this.statusCode = statusCode;
    },
    end(raw) {
      this.payload = JSON.parse(raw);
    },
  };
}

function readJsonStub() {
  return Promise.resolve({ code: "debug-code" });
}

function makeThrowingWriteDelegate(binding = null) {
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
        delete: writeError,
        upsert: writeError,
        createMany: writeError,
        updateMany: writeError,
        deleteMany: writeError,
      },
      mobileSession: {
        findFirst: async (args) => {
          calls.push({ model: "MobileSession", action: "findFirst", args });
          return null;
        },
        create: writeError,
        update: writeError,
        delete: writeError,
        upsert: writeError,
        createMany: writeError,
        updateMany: writeError,
        deleteMany: writeError,
      },
    },
  };
}

function serialize(value) {
  return JSON.stringify(value);
}

function assertNoSensitivePayload(value) {
  const raw = serialize(value);
  assert.doesNotMatch(raw, /openidHash/i);
  assert.doesNotMatch(raw, /unionidHash/i);
  assert.doesNotMatch(raw, /AppSecret/i);
  assert.doesNotMatch(raw, /secret/i);
  assert.doesNotMatch(raw, /token/i);
  assert.doesNotMatch(raw, /phone/i);
  assert.doesNotMatch(raw, /avatar/i);
  assert.doesNotMatch(raw, /nickname/i);
}

test("login skeleton fails safely when mobile WeChat login is disabled by default", async () => {
  const res = makeResponseRecorder();
  const handled = await handleMobileAuthApi(
    { method: "POST", headers: {} },
    res,
    "/api/v1/mobile-auth/login",
    new URL("http://local/api/v1/mobile-auth/login"),
    () => {
      throw new Error("login skeleton should not parse request body");
    },
    "/api/v1",
    { env: {} },
  );

  assert.equal(handled, true);
  assert.equal(res.statusCode, 503);
  assert.equal(res.payload.success, false);
  assert.equal(res.payload.error.details.status, MOBILE_AUTH_STATUS.WECHAT_LOGIN_DISABLED);
  assert.equal(res.payload.error.details.credentialIssued, false);
  assertNoSensitivePayload(res.payload);
});

test("login skeleton fails safely when login is enabled but config is incomplete", () => {
  const result = buildMobileLoginSkeletonResult({
    WECHAT_MINIAPP_LOGIN_ENABLED: "true",
  });

  assert.equal(result.httpStatus, 503);
  assert.equal(result.status, MOBILE_AUTH_STATUS.NOT_CONFIGURED);
  assert.equal(result.details.credentialIssued, false);
  assert.equal(result.details.wechatServerCalled, false);
  assertNoSensitivePayload(result);
});

test("login skeleton remains unsupported even when config names are present", () => {
  const result = buildMobileLoginSkeletonResult({
    WECHAT_MINIAPP_LOGIN_ENABLED: "true",
    WECHAT_MINIAPP_APP_ID: "configured",
    WECHAT_MINIAPP_APP_SECRET: "configured",
  });

  assert.equal(result.httpStatus, 501);
  assert.equal(result.status, MOBILE_AUTH_STATUS.UNSUPPORTED);
  assert.equal(result.details.credentialIssued, false);
  assert.equal(result.details.wechatServerCalled, false);
  assertNoSensitivePayload(result);
});

test("login rejects missing code before provider exchange", async () => {
  const res = makeResponseRecorder();
  const handled = await handleMobileAuthApi(
    { method: "POST", headers: {} },
    res,
    "/api/v1/mobile-auth/login",
    new URL("http://local/api/v1/mobile-auth/login"),
    () => Promise.resolve({}),
    "/api/v1",
    {
      env: {
        WECHAT_MINIAPP_LOGIN_ENABLED: "true",
        WECHAT_MINIAPP_APP_ID: "configured",
        WECHAT_MINIAPP_APP_SECRET: "configured",
        MOBILE_AUTH_IDENTITY_HASH_PEPPER: "unit-test-pepper-only",
      },
      wechatIdentityProvider: async () => {
        throw new Error("provider should not be called without code");
      },
    },
  );

  assert.equal(handled, true);
  assert.equal(res.statusCode, 400);
  assert.equal(res.payload.error.details.status, "invalid_code");
  assertNoSensitivePayload(res.payload);
});

test("login fails safely when identity hash pepper is missing", async () => {
  const res = makeResponseRecorder();
  const handled = await handleMobileAuthApi(
    { method: "POST", headers: {} },
    res,
    "/api/v1/mobile-auth/login",
    new URL("http://local/api/v1/mobile-auth/login"),
    readJsonStub,
    "/api/v1",
    {
      env: {
        WECHAT_MINIAPP_LOGIN_ENABLED: "true",
        WECHAT_MINIAPP_APP_ID: "configured",
        WECHAT_MINIAPP_APP_SECRET: "configured",
      },
      wechatIdentityProvider: async () => ({
        success: true,
        identity: { openid: "test-open-id-alpha", unionid: "test-union-id-alpha" },
      }),
    },
  );

  assert.equal(handled, true);
  assert.equal(res.statusCode, 503);
  assert.equal(res.payload.error.details.status, "not_configured");
  assertNoSensitivePayload(res.payload);
});

test("login with fake provider maps active binding without returning identity or token", async () => {
  const binding = {
    id: "binding-1",
    userId: "user-1",
    openidHash: "must-not-return",
    unionidHash: "must-not-return",
    bindingStatus: "active",
    mobileRole: "coordinator",
    departmentScope: "project",
    visibleScope: "readonly",
    expiresAt: new Date("2026-08-01T00:00:00.000Z"),
  };
  const { prisma, calls } = makeThrowingWriteDelegate(binding);
  const res = makeResponseRecorder();
  const handled = await handleMobileAuthApi(
    { method: "POST", headers: {} },
    res,
    "/api/v1/mobile-auth/login",
    new URL("http://local/api/v1/mobile-auth/login"),
    readJsonStub,
    "/api/v1",
    {
      env: {
        WECHAT_MINIAPP_LOGIN_ENABLED: "true",
        WECHAT_MINIAPP_APP_ID: "configured",
        WECHAT_MINIAPP_APP_SECRET: "configured",
        MOBILE_AUTH_IDENTITY_HASH_PEPPER: "unit-test-pepper-only",
      },
      prisma,
      wechatIdentityProvider: async () => ({
        success: true,
        identity: { openid: "test-open-id-alpha", unionid: "test-union-id-alpha" },
      }),
      now: new Date("2026-07-03T10:00:00.000Z"),
    },
  );

  assert.equal(handled, true);
  assert.equal(res.statusCode, 200);
  assert.equal(res.payload.success, true);
  assert.equal(res.payload.data.status, MOBILE_AUTH_STATUS.AUTHORIZED_READONLY);
  assert.equal(res.payload.data.canAccessMobileApi, false);
  assert.equal(res.payload.data.credentialIssued, false);
  assert.deepEqual(calls.map((item) => item.action), ["findFirst"]);
  assertNoSensitivePayload(res.payload);
});

test("status returns safe not_logged_in state when bearer token is absent or invalid", async () => {
  const { prisma } = makeThrowingWriteDelegate();
  const result = await getMobileAuthStatus({
    req: { method: "GET", headers: {} },
    prisma,
    getAuthenticatedUser: async () => {
      throw new Error("unauthorized");
    },
    now: new Date("2026-07-03T10:00:00.000Z"),
  });

  assert.equal(result.status, MOBILE_AUTH_STATUS.NOT_LOGGED_IN);
  assert.equal(result.authenticated, false);
  assert.equal(result.mobileAccess, false);
  assertNoSensitivePayload(result);
});

test("status uses bearer user only as a restricted probe and reports no mobile binding", async () => {
  const { prisma, calls } = makeThrowingWriteDelegate(null);
  const result = await getMobileAuthStatus({
    req: { method: "GET", headers: { authorization: "Bearer web-token" } },
    prisma,
    getAuthenticatedUser: async () => ({ id: "user-1", roleCode: "coordinator", phone: "10000000000" }),
    now: new Date("2026-07-03T10:00:00.000Z"),
  });

  assert.equal(result.status, MOBILE_AUTH_STATUS.BOUND_WITHOUT_MOBILE_ACCESS);
  assert.equal(result.authenticated, true);
  assert.equal(result.mobileAccess, false);
  assert.equal(result.authMode, "web_bearer_status_probe");
  assert.deepEqual(calls.map((item) => item.action), ["findFirst"]);
  assertNoSensitivePayload(result);
});

test("status maps pending rejected disabled expired and authorized bindings safely", async () => {
  const base = {
    id: "binding-1",
    userId: "user-1",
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

  for (const [binding, expected] of scenarios) {
    const { prisma } = makeThrowingWriteDelegate(binding);
    const result = await getMobileAuthStatus({
      req: { method: "GET", headers: { authorization: "Bearer web-token" } },
      prisma,
      getAuthenticatedUser: async () => ({ id: "user-1", roleCode: "coordinator" }),
      now: new Date("2026-07-03T10:00:00.000Z"),
    });

    assert.equal(result.status, expected);
    assertNoSensitivePayload(result);
  }
});

test("profile response is a safe placeholder without WeChat identity or token fields", () => {
  const profile = buildSafeMobileProfile({
    status: MOBILE_AUTH_STATUS.AUTHORIZED_READONLY,
    authenticated: true,
    mobileAccess: true,
    mobileRole: "coordinator",
    departmentScope: "project",
    visibleScope: "readonly",
    bindingStatus: "active",
    authMode: "web_bearer_status_probe",
    updatedAt: "2026-07-03T10:00:00.000Z",
  });

  assert.equal(profile.status, MOBILE_AUTH_STATUS.AUTHORIZED_READONLY);
  assert.equal(profile.wechatLoginImplemented, false);
  assert.equal(profile.mobileCredentialIssued, false);
  assertNoSensitivePayload(profile);
});

test("handler returns status and profile shells without exposing sensitive details", async () => {
  const binding = {
    id: "binding-1",
    userId: "user-1",
    openidHash: "must-not-return",
    unionidHash: "must-not-return",
    bindingStatus: "active",
    mobileRole: "coordinator",
    departmentScope: "project",
    visibleScope: "readonly",
    expiresAt: new Date("2026-08-01T00:00:00.000Z"),
  };
  const { prisma } = makeThrowingWriteDelegate(binding);
  const deps = {
    prisma,
    getAuthenticatedUser: async () => ({ id: "user-1", roleCode: "coordinator" }),
    now: new Date("2026-07-03T10:00:00.000Z"),
  };

  for (const path of ["/api/v1/mobile-auth/status", "/api/v1/mobile-auth/profile"]) {
    const res = makeResponseRecorder();
    const handled = await handleMobileAuthApi(
      { method: "GET", headers: { authorization: "Bearer web-token" } },
      res,
      path,
      new URL(`http://local${path}`),
      readJsonStub,
      "/api/v1",
      deps,
    );

    assert.equal(handled, true);
    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assertNoSensitivePayload(res.payload);
  }
});

test("handler rejects unexpected methods without querying binding data", async () => {
  const { prisma, calls } = makeThrowingWriteDelegate();
  const res = makeResponseRecorder();
  const handled = await handleMobileAuthApi(
    { method: "POST", headers: {} },
    res,
    "/api/v1/mobile-auth/status",
    new URL("http://local/api/v1/mobile-auth/status"),
    readJsonStub,
    "/api/v1",
    { prisma },
  );

  assert.equal(handled, true);
  assert.equal(res.statusCode, 405);
  assert.deepEqual(calls, []);
});
