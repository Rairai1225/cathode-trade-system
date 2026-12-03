const { buildWechatIdentityHashes } = require("./mobile-auth-hash");
const { exchangeCodeForWechatIdentity } = require("./mobile-auth-wechat-client");

const MOBILE_AUTH_STATUS = Object.freeze({
  NOT_CONFIGURED: "not_configured",
  NOT_LOGGED_IN: "not_logged_in",
  WECHAT_LOGIN_DISABLED: "wechat_login_disabled",
  WECHAT_LOGGED_IN_UNBOUND: "wechat_logged_in_unbound",
  INVALID_CODE: "invalid_code",
  WECHAT_PROVIDER_UNSUPPORTED: "wechat_provider_unsupported",
  WECHAT_EXCHANGE_FAILED: "wechat_exchange_failed",
  BINDING_PENDING: "binding_pending",
  BINDING_REJECTED: "binding_rejected",
  BINDING_DISABLED: "binding_disabled",
  BINDING_EXPIRED: "binding_expired",
  BOUND_WITHOUT_MOBILE_ACCESS: "bound_without_mobile_access",
  AUTHORIZED_READONLY: "authorized_readonly",
  UNSUPPORTED: "unsupported",
});

function isEnabled(value) {
  return ["1", "true", "yes", "on"].includes(String(value || "").trim().toLowerCase());
}

function hasValue(value) {
  return String(value || "").trim().length > 0;
}

function getMobileAuthConfig(env = process.env) {
  const loginEnabled = isEnabled(env.WECHAT_MINIAPP_LOGIN_ENABLED);
  const hasWechatAppId = hasValue(env.WECHAT_MINIAPP_APP_ID);
  const hasWechatAppSecret = hasValue(env.WECHAT_MINIAPP_APP_SECRET);

  return {
    loginEnabled,
    configured: loginEnabled && hasWechatAppId && hasWechatAppSecret,
    bindingRequired: isEnabled(env.MOBILE_AUTH_BINDING_REQUIRED),
  };
}

function buildMobileLoginSkeletonResult(env = process.env) {
  const config = getMobileAuthConfig(env);

  if (!config.loginEnabled) {
    return {
      httpStatus: 503,
      errorCode: "MOBILE_WECHAT_LOGIN_DISABLED",
      status: MOBILE_AUTH_STATUS.WECHAT_LOGIN_DISABLED,
      message: "移动端微信登录尚未启用。",
      details: {
        status: MOBILE_AUTH_STATUS.WECHAT_LOGIN_DISABLED,
        loginImplemented: false,
        credentialIssued: false,
        wechatServerCalled: false,
      },
    };
  }

  if (!config.configured) {
    return {
      httpStatus: 503,
      errorCode: "MOBILE_WECHAT_LOGIN_NOT_CONFIGURED",
      status: MOBILE_AUTH_STATUS.NOT_CONFIGURED,
      message: "移动端微信登录配置未完成。",
      details: {
        status: MOBILE_AUTH_STATUS.NOT_CONFIGURED,
        loginImplemented: false,
        credentialIssued: false,
        wechatServerCalled: false,
      },
    };
  }

  return {
    httpStatus: 501,
    errorCode: "MOBILE_WECHAT_LOGIN_UNSUPPORTED",
    status: MOBILE_AUTH_STATUS.UNSUPPORTED,
    message: "真实微信登录尚未实现。",
    details: {
      status: MOBILE_AUTH_STATUS.UNSUPPORTED,
      loginImplemented: false,
      credentialIssued: false,
      wechatServerCalled: false,
    },
  };
}

function buildLoginFailure({ httpStatus, errorCode, status, message }) {
  return {
    success: false,
    httpStatus,
    errorCode,
    message,
    details: {
      status,
      credentialIssued: false,
      sessionCreated: false,
      wechatServerCalled: false,
    },
  };
}

function normalizeStatus(value) {
  return String(value || "").trim().toLowerCase();
}

function isBeforeOrEqual(dateLike, now) {
  if (!dateLike) return false;
  const date = dateLike instanceof Date ? dateLike : new Date(dateLike);
  return Number.isFinite(date.getTime()) && date.getTime() <= now.getTime();
}

function mapBindingToStatus(binding, now = new Date()) {
  if (!binding) return MOBILE_AUTH_STATUS.BOUND_WITHOUT_MOBILE_ACCESS;

  const rawStatus = normalizeStatus(binding.bindingStatus);

  if (binding.disabledAt || ["disabled", "停用", "已停用"].includes(rawStatus)) {
    return MOBILE_AUTH_STATUS.BINDING_DISABLED;
  }

  if (binding.rejectedAt || ["rejected", "拒绝", "已拒绝"].includes(rawStatus)) {
    return MOBILE_AUTH_STATUS.BINDING_REJECTED;
  }

  if (isBeforeOrEqual(binding.expiresAt, now)) {
    return MOBILE_AUTH_STATUS.BINDING_EXPIRED;
  }

  if (["pending", "待审核", "申请中", "待绑定"].includes(rawStatus)) {
    return MOBILE_AUTH_STATUS.BINDING_PENDING;
  }

  if (["active", "authorized", "approved", "enabled", "启用", "已授权", "通过"].includes(rawStatus)) {
    return MOBILE_AUTH_STATUS.AUTHORIZED_READONLY;
  }

  return MOBILE_AUTH_STATUS.BOUND_WITHOUT_MOBILE_ACCESS;
}

function safeDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function buildSafeBindingView(binding, status) {
  if (!binding) {
    return {
      bindingStatus: null,
      mobileRole: null,
      departmentScope: null,
      visibleScope: null,
      expiresAt: null,
    };
  }

  return {
    bindingStatus: status,
    mobileRole: binding.mobileRole || null,
    departmentScope: binding.departmentScope || null,
    visibleScope: binding.visibleScope || null,
    expiresAt: safeDate(binding.expiresAt),
  };
}

function getStatusLabel(status) {
  const labels = {
    [MOBILE_AUTH_STATUS.NOT_CONFIGURED]: "配置未完成",
    [MOBILE_AUTH_STATUS.NOT_LOGGED_IN]: "未登录",
    [MOBILE_AUTH_STATUS.WECHAT_LOGIN_DISABLED]: "微信登录未启用",
    [MOBILE_AUTH_STATUS.WECHAT_LOGGED_IN_UNBOUND]: "微信身份未绑定系统用户",
    [MOBILE_AUTH_STATUS.INVALID_CODE]: "登录 code 无效",
    [MOBILE_AUTH_STATUS.WECHAT_PROVIDER_UNSUPPORTED]: "微信身份服务未启用",
    [MOBILE_AUTH_STATUS.WECHAT_EXCHANGE_FAILED]: "微信身份换取失败",
    [MOBILE_AUTH_STATUS.BINDING_PENDING]: "绑定待审核",
    [MOBILE_AUTH_STATUS.BINDING_REJECTED]: "绑定已拒绝",
    [MOBILE_AUTH_STATUS.BINDING_DISABLED]: "移动端访问已停用",
    [MOBILE_AUTH_STATUS.BINDING_EXPIRED]: "绑定已过期",
    [MOBILE_AUTH_STATUS.BOUND_WITHOUT_MOBILE_ACCESS]: "未获得移动端访问权限",
    [MOBILE_AUTH_STATUS.AUTHORIZED_READONLY]: "已识别只读绑定",
    [MOBILE_AUTH_STATUS.UNSUPPORTED]: "真实微信登录未实现",
  };

  return labels[status] || "状态待确认";
}

function getNextAction(status) {
  const actions = {
    [MOBILE_AUTH_STATUS.WECHAT_LOGGED_IN_UNBOUND]: "请联系管理员完成微信身份与系统用户绑定。",
    [MOBILE_AUTH_STATUS.BINDING_PENDING]: "请等待管理员审核绑定申请。",
    [MOBILE_AUTH_STATUS.BINDING_REJECTED]: "请联系管理员确认拒绝原因后重新申请。",
    [MOBILE_AUTH_STATUS.BINDING_DISABLED]: "请联系管理员确认移动端访问是否需要恢复。",
    [MOBILE_AUTH_STATUS.BINDING_EXPIRED]: "请联系管理员重新授权移动端访问。",
    [MOBILE_AUTH_STATUS.AUTHORIZED_READONLY]: "当前仅完成绑定状态识别，后续仍需正式移动端凭证签发。",
    [MOBILE_AUTH_STATUS.BOUND_WITHOUT_MOBILE_ACCESS]: "请联系管理员确认移动端访问范围。",
  };

  return actions[status] || "请使用 Mock 模式或等待后续登录能力完善。";
}

function summarizeScope(value) {
  if (!value) return null;
  return "已配置";
}

function buildSafeLoginData({ status, binding = null, now = new Date() }) {
  return {
    status,
    statusLabel: getStatusLabel(status),
    message: getStatusLabel(status),
    canAccessMobileApi: false,
    dataMode: "api",
    nextAction: getNextAction(status),
    credentialIssued: false,
    sessionCreated: false,
    mobileRole: binding?.mobileRole || null,
    departmentScopeSummary: summarizeScope(binding?.departmentScope),
    visibleScopeSummary: summarizeScope(binding?.visibleScope),
    updatedAt: now.toISOString(),
  };
}

async function findBindingByIdentityHashes(prisma, hashes) {
  const filters = [{ openidHash: hashes.openidHash }];
  if (hashes.unionidHash) {
    filters.push({ unionidHash: hashes.unionidHash });
  }

  return prisma?.mobileWechatBinding?.findFirst?.({
    where: { OR: filters },
    orderBy: { updatedAt: "desc" },
  });
}

async function buildControlledMobileLoginResult({
  code,
  env = process.env,
  prisma,
  wechatIdentityProvider,
  now = new Date(),
} = {}) {
  const config = getMobileAuthConfig(env);

  if (!config.loginEnabled) {
    return buildLoginFailure({
      httpStatus: 503,
      errorCode: "MOBILE_WECHAT_LOGIN_DISABLED",
      status: MOBILE_AUTH_STATUS.WECHAT_LOGIN_DISABLED,
      message: "移动端微信登录尚未启用。",
    });
  }

  if (!config.configured) {
    return buildLoginFailure({
      httpStatus: 503,
      errorCode: "MOBILE_WECHAT_LOGIN_NOT_CONFIGURED",
      status: MOBILE_AUTH_STATUS.NOT_CONFIGURED,
      message: "移动端微信登录配置未完成。",
    });
  }

  if (!hasValue(code)) {
    return buildLoginFailure({
      httpStatus: 400,
      errorCode: "MOBILE_WECHAT_CODE_INVALID",
      status: MOBILE_AUTH_STATUS.INVALID_CODE,
      message: "缺少微信登录 code。",
    });
  }

  let identityResult;
  try {
    identityResult = await exchangeCodeForWechatIdentity(code, {
      provider: wechatIdentityProvider,
    });
  } catch {
    identityResult = {
      success: false,
      status: MOBILE_AUTH_STATUS.WECHAT_EXCHANGE_FAILED,
      message: "微信身份换取失败。",
    };
  }

  if (!identityResult.success) {
    const status = identityResult.status || MOBILE_AUTH_STATUS.WECHAT_EXCHANGE_FAILED;
    return buildLoginFailure({
      httpStatus: status === MOBILE_AUTH_STATUS.WECHAT_PROVIDER_UNSUPPORTED ? 501 : 502,
      errorCode: status === MOBILE_AUTH_STATUS.WECHAT_PROVIDER_UNSUPPORTED
        ? "MOBILE_WECHAT_PROVIDER_UNSUPPORTED"
        : "MOBILE_WECHAT_EXCHANGE_FAILED",
      status,
      message: identityResult.message || "微信身份换取失败。",
    });
  }

  let hashes;
  try {
    hashes = buildWechatIdentityHashes(identityResult.identity, { env });
  } catch {
    return buildLoginFailure({
      httpStatus: 503,
      errorCode: "MOBILE_WECHAT_LOGIN_NOT_CONFIGURED",
      status: MOBILE_AUTH_STATUS.NOT_CONFIGURED,
      message: "移动端微信登录配置未完成。",
    });
  }

  const binding = await findBindingByIdentityHashes(prisma, hashes);
  const status = binding ? mapBindingToStatus(binding, now) : MOBILE_AUTH_STATUS.WECHAT_LOGGED_IN_UNBOUND;

  return {
    success: true,
    httpStatus: 200,
    data: buildSafeLoginData({ status, binding, now }),
  };
}

async function getMobileAuthStatus({
  req,
  prisma,
  getAuthenticatedUser,
  now = new Date(),
} = {}) {
  let user = null;

  if (typeof getAuthenticatedUser === "function") {
    try {
      user = await getAuthenticatedUser(req);
    } catch {
      user = null;
    }
  }

  if (!user?.id) {
    return {
      status: MOBILE_AUTH_STATUS.NOT_LOGGED_IN,
      authenticated: false,
      mobileAccess: false,
      authMode: "none",
      officialWechatLogin: false,
      updatedAt: now.toISOString(),
    };
  }

  const binding = await prisma?.mobileWechatBinding?.findFirst?.({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      sessions: {
        orderBy: { issuedAt: "desc" },
        take: 1,
      },
    },
  });

  const status = mapBindingToStatus(binding, now);
  const safeBinding = buildSafeBindingView(binding, status);

  return {
    status,
    authenticated: true,
    mobileAccess: status === MOBILE_AUTH_STATUS.AUTHORIZED_READONLY,
    authMode: "web_bearer_status_probe",
    officialWechatLogin: false,
    ...safeBinding,
    updatedAt: now.toISOString(),
    notice: "当前状态查询复用 Web Bearer 凭证，仅用于受限联调，不代表正式微信登录。",
  };
}

function buildSafeMobileProfile(statusResult = {}) {
  return {
    status: statusResult.status || MOBILE_AUTH_STATUS.NOT_LOGGED_IN,
    authenticated: Boolean(statusResult.authenticated),
    mobileAccess: Boolean(statusResult.mobileAccess),
    authMode: statusResult.authMode || "none",
    officialWechatLogin: false,
    wechatLoginImplemented: false,
    mobileCredentialIssued: false,
    mobileRole: statusResult.mobileRole || null,
    departmentScope: statusResult.departmentScope || null,
    visibleScope: statusResult.visibleScope || null,
    bindingStatus: statusResult.bindingStatus || null,
    expiresAt: statusResult.expiresAt || null,
    updatedAt: statusResult.updatedAt || new Date().toISOString(),
    permissionNotice: "当前仅为移动端认证受限骨架，不代表正式微信登录或真实移动端权限。",
  };
}

module.exports = {
  MOBILE_AUTH_STATUS,
  buildMobileLoginSkeletonResult,
  buildControlledMobileLoginResult,
  buildSafeMobileProfile,
  getMobileAuthConfig,
  getMobileAuthStatus,
  mapBindingToStatus,
};
