const crypto = require("node:crypto");

function hasValue(value) {
  return String(value || "").trim().length > 0;
}

function getIdentityHashPepper(env = process.env) {
  const pepper = String(env.MOBILE_AUTH_IDENTITY_HASH_PEPPER || "").trim();
  if (!hasValue(pepper)) {
    const error = new Error("HASH_PEPPER_MISSING");
    error.code = "HASH_PEPPER_MISSING";
    throw error;
  }
  return pepper;
}

function hashIdentityValue(value, label, pepper) {
  if (!hasValue(value)) return null;
  return crypto
    .createHmac("sha256", pepper)
    .update(`${label}:${String(value)}`)
    .digest("hex");
}

function buildWechatIdentityHashes(identity = {}, { env = process.env } = {}) {
  if (!hasValue(identity.openid)) {
    const error = new Error("INVALID_WECHAT_IDENTITY");
    error.code = "INVALID_WECHAT_IDENTITY";
    throw error;
  }

  const pepper = getIdentityHashPepper(env);

  return {
    openidHash: hashIdentityValue(identity.openid, "openid", pepper),
    unionidHash: hashIdentityValue(identity.unionid, "unionid", pepper),
  };
}

module.exports = {
  buildWechatIdentityHashes,
  getIdentityHashPepper,
};
