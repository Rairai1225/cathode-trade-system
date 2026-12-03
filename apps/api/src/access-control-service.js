const { prisma } = require("./db");
const {
  ROLE_DEFINITIONS,
  PERMISSION_CATALOG,
  DEFAULT_ROLE_PERMISSIONS,
  normalizePermissionCodes,
  normalizeRoleCode,
} = require("./access-control-data");
const { sanitizeUser } = require("./auth");

function getRoleDefinition(roleCode) {
  return ROLE_DEFINITIONS.find((role) => role.code === roleCode) || ROLE_DEFINITIONS.find((role) => role.code === "readonly");
}

function getFallbackPermissions(roleCode) {
  return normalizePermissionCodes(DEFAULT_ROLE_PERMISSIONS[roleCode] || DEFAULT_ROLE_PERMISSIONS.readonly || []);
}

function splitPermissions(permissions) {
  const permissionSet = new Set(permissions);
  return {
    menuKeys: PERMISSION_CATALOG.filter((permission) => permission.category === "page" && permissionSet.has(permission.code))
      .map((permission) => permission.menuKey)
      .filter(Boolean),
    actionPermissions: permissions.filter((permission) => permission.startsWith("action.")),
  };
}

async function getRoleWithPermissions(user) {
  const roleCode = normalizeRoleCode(user?.roleCode || user?.role);

  try {
    const roles = await prisma.$queryRawUnsafe(
      'SELECT "id", "code", "name", "description", "status" FROM "roles" WHERE "code" = ? LIMIT 1',
      roleCode,
    );
    const role = roles[0];
    if (role && role.status !== "停用") {
      const permissions = await prisma.$queryRawUnsafe(
        `SELECT p."code"
         FROM "role_permissions" rp
         JOIN "permissions" p ON p."id" = rp."permissionId"
         WHERE rp."roleId" = ? AND p."status" != '停用'`,
        role.id,
      );
      return {
        role,
        permissions: normalizePermissionCodes(permissions.map((item) => item.code)),
      };
    }
  } catch (error) {
    if (error?.code !== "P2021" && error?.code !== "P2022") {
      throw error;
    }
  }

  const role = getRoleDefinition(roleCode);
  return {
    role: {
      id: user?.roleId || role.code,
      code: role.code,
      name: role.name,
      description: role.description,
      status: "启用",
    },
    permissions: getFallbackPermissions(role.code),
  };
}

async function getUserAccessPayload(user) {
  const { role, permissions } = await getRoleWithPermissions(user);
  const split = splitPermissions(permissions);

  return {
    user: sanitizeUser({
      ...user,
      role: role.name || user.role,
      roleCode: role.code || user.roleCode,
      roleId: role.id || user.roleId,
    }),
    role: {
      id: role.id,
      code: role.code,
      name: role.name,
      description: role.description,
    },
    permissions,
    menuKeys: split.menuKeys,
    actionPermissions: split.actionPermissions,
  };
}

async function hasPermission(user, permissionCode) {
  if (!permissionCode) return true;
  const { permissions } = await getRoleWithPermissions(user);
  return permissions.includes(permissionCode);
}

async function requirePermission(user, permissionCode) {
  if (await hasPermission(user, permissionCode)) return true;
  const error = new Error("当前角色无权执行该操作");
  error.statusCode = 403;
  error.code = "FORBIDDEN";
  error.permissionCode = permissionCode;
  throw error;
}

function buildDefaultRoleMatrix() {
  return ROLE_DEFINITIONS.map((role) => ({
    roleCode: role.code,
    roleName: role.name,
    permissions: getFallbackPermissions(role.code),
  }));
}

module.exports = {
  getRoleDefinition,
  getFallbackPermissions,
  splitPermissions,
  getRoleWithPermissions,
  getUserAccessPayload,
  hasPermission,
  requirePermission,
  buildDefaultRoleMatrix,
};
