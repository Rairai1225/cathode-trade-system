const WECHAT_PROVIDER_STATUS = Object.freeze({
  INVALID_CODE: "invalid_code",
  WECHAT_PROVIDER_UNSUPPORTED: "wechat_provider_unsupported",
  WECHAT_EXCHANGE_FAILED: "wechat_exchange_failed",
});

function hasValue(value) {
  return String(value || "").trim().length > 0;
}

function sanitizeIdentity(identity = {}) {
  if (!hasValue(identity.openid)) {
    return null;
  }

  return {
    openid: String(identity.openid),
    unionid: hasValue(identity.unionid) ? String(identity.unionid) : null,
  };
}

async function callInjectedProvider(provider, code) {
  if (typeof provider === "function") {
    return provider({ code });
  }

  if (provider && typeof provider.exchangeCodeForWechatIdentity === "function") {
    return provider.exchangeCodeForWechatIdentity({ code });
  }

  return null;
}

async function exchangeCodeForWechatIdentity(code, { provider } = {}) {
  const normalizedCode = String(code || "").trim();

  if (!normalizedCode) {
    return {
      success: false,
      status: WECHAT_PROVIDER_STATUS.INVALID_CODE,
      message: "缺少微信登录 code。",
    };
  }

  if (!provider) {
    return {
      success: false,
      status: WECHAT_PROVIDER_STATUS.WECHAT_PROVIDER_UNSUPPORTED,
      message: "真实微信身份服务尚未启用。",
    };
  }

  try {
    const providerResult = await callInjectedProvider(provider, normalizedCode);
    const rawIdentity = providerResult?.identity || providerResult;
    const identity = sanitizeIdentity(rawIdentity);

    if (!identity) {
      return {
        success: false,
        status: WECHAT_PROVIDER_STATUS.WECHAT_EXCHANGE_FAILED,
        message: "微信身份结果不可用。",
      };
    }

    return {
      success: true,
      identity,
    };
  } catch {
    return {
      success: false,
      status: WECHAT_PROVIDER_STATUS.WECHAT_EXCHANGE_FAILED,
      message: "微信身份换取失败。",
    };
  }
}

module.exports = {
  WECHAT_PROVIDER_STATUS,
  exchangeCodeForWechatIdentity,
};
