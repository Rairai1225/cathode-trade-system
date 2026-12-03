const crypto = require("node:crypto");
const { prisma } = require("./db");
const { ROLE_DEFINITIONS } = require("./access-control-data");

const USER_ROLES = ROLE_DEFINITIONS.map((role) => role.name);
const TOKEN_TTL_SECONDS = 12 * 60 * 60;

const sessionSecret = process.env.PORTFOLIO_SESSION_SECRET || crypto.randomBytes(32).toString("hex");

function getTokenSecret() {
  return sessionSecret;
}

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function sign(value) {
  return crypto
    .createHmac("sha256", getTokenSecret())
    .update(value)
    .digest("base64url");
}

function createToken(user) {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64url(
    JSON.stringify({
      sub: user.id,
      role: user.role,
      roleCode: user.roleCode,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    }),
  );
  const signature = sign(`${header}.${payload}`);
  return `${header}.${payload}.${signature}`;
}

function verifyToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("令牌格式不正确");
  }

  const [header, payload, signature] = parts;
  const expected = sign(`${header}.${payload}`);
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    throw new Error("令牌签名无效");
  }

  const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  const now = Math.floor(Date.now() / 1000);
  if (!data.exp || data.exp < now) {
    throw new Error("令牌已过期");
  }

  return data;
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    department: user.department,
    role: user.role,
    roleCode: user.roleCode,
    roleId: user.roleId,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    const error = new Error("请先登录");
    error.statusCode = 401;
    error.code = "UNAUTHORIZED";
    throw error;
  }

  let tokenPayload;
  try {
    tokenPayload = verifyToken(match[1]);
  } catch (error) {
    error.statusCode = 401;
    error.code = "INVALID_TOKEN";
    throw error;
  }

  const user = await prisma.user.findUnique({
    where: { id: tokenPayload.sub },
  });

  if (!user || user.status === "停用") {
    const error = new Error("用户不存在或已停用");
    error.statusCode = 401;
    error.code = "USER_UNAVAILABLE";
    throw error;
  }

  return user;
}

function ensureRole(user, allowedRoles) {
  if (!allowedRoles.includes(user.role)) {
    const error = new Error("当前角色无权访问该接口");
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }
}

function getDemoPassword() {
  return "portfolio-demo";
}

function canWriteBusiness(user) {
  const password = process.env.PORTFOLIO_EDITOR_PASSWORD;
  return user?.email === "editor@example.test" && user.roleCode === "admin" && user.status !== "停用"
    && Boolean(password) && password !== getDemoPassword();
}

function canLoginToPortfolio(user, password) {
  if (!user || user.status === "停用" || !password) return false;
  if (user.email === "viewer@example.test" && user.roleCode === "readonly") {
    return password === getDemoPassword();
  }
  return canWriteBusiness(user) && password === process.env.PORTFOLIO_EDITOR_PASSWORD;
}

module.exports = {
  USER_ROLES,
  TOKEN_TTL_SECONDS,
  createToken,
  sanitizeUser,
  getAuthenticatedUser,
  ensureRole,
  getDemoPassword,
  canLoginToPortfolio,
  canWriteBusiness,
};
