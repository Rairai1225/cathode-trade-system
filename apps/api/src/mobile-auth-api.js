const { prisma } = require("./db");
const { fail, ok } = require("./response");
const { getAuthenticatedUser } = require("./auth");
const {
  MOBILE_AUTH_STATUS,
  buildControlledMobileLoginResult,
  buildMobileLoginSkeletonResult,
  buildSafeMobileProfile,
  getMobileAuthConfig,
  getMobileAuthStatus,
} = require("./mobile-auth-service");

function methodNotAllowed(res, allowedMethod) {
  fail(res, 405, "METHOD_NOT_ALLOWED", `该接口仅支持 ${allowedMethod} 请求`);
  return true;
}

async function handleMobileAuthApi(req, res, path, _url, readJson, apiPrefix = "/api/v1", deps = {}) {
  const basePath = `${apiPrefix}/mobile-auth`;
  if (!path.startsWith(`${basePath}/`)) return false;

  const env = deps.env || process.env;
  const db = deps.prisma || prisma;
  const resolveAuthenticatedUser = deps.getAuthenticatedUser || getAuthenticatedUser;
  const now = deps.now || new Date();

  if (path === `${basePath}/login`) {
    if (req.method !== "POST") return methodNotAllowed(res, "POST");

    const config = getMobileAuthConfig(env);
    if (!config.loginEnabled) {
      const result = buildMobileLoginSkeletonResult(env);
      fail(res, result.httpStatus, result.errorCode, result.message, result.details);
      return true;
    }

    const body = typeof readJson === "function" ? await readJson(req) : {};
    const result = await buildControlledMobileLoginResult({
      code: body.code,
      env,
      prisma: db,
      wechatIdentityProvider: deps.wechatIdentityProvider,
      now,
    });

    if (!result.success) {
      fail(res, result.httpStatus, result.errorCode, result.message, result.details);
      return true;
    }

    ok(res, result.data);
    return true;
  }

  if (path === `${basePath}/status`) {
    if (req.method !== "GET") return methodNotAllowed(res, "GET");

    const status = await getMobileAuthStatus({
      req,
      prisma: db,
      getAuthenticatedUser: resolveAuthenticatedUser,
      now,
    });
    ok(res, status);
    return true;
  }

  if (path === `${basePath}/profile`) {
    if (req.method !== "GET") return methodNotAllowed(res, "GET");

    const status = await getMobileAuthStatus({
      req,
      prisma: db,
      getAuthenticatedUser: resolveAuthenticatedUser,
      now,
    });
    ok(res, buildSafeMobileProfile(status));
    return true;
  }

  return false;
}

module.exports = {
  MOBILE_AUTH_STATUS,
  buildControlledMobileLoginResult,
  buildMobileLoginSkeletonResult,
  buildSafeMobileProfile,
  getMobileAuthStatus,
  handleMobileAuthApi,
};
