export function normalizeAccess(access) {
  const permissions = Array.isArray(access?.permissions) ? access.permissions : [];
  const menuKeys = Array.isArray(access?.menuKeys)
    ? access.menuKeys
    : permissions.filter((code) => code.startsWith("page.")).map((code) => code.replace("page.", ""));
  const actionPermissions = Array.isArray(access?.actionPermissions)
    ? access.actionPermissions
    : permissions.filter((code) => code.startsWith("action."));

  return {
    user: access?.user || null,
    role: access?.role || null,
    permissions,
    menuKeys,
    actionPermissions,
    canWriteBusiness: access?.canWriteBusiness === true,
  };
}

export function isAdminAccess(access) {
  return normalizeAccess(access).role?.code === "admin";
}

export function hasPermission(access, code) {
  if (!code) return true;
  const normalized = normalizeAccess(access);
  return isAdminAccess(normalized) || normalized.permissions.includes(code);
}

export function canViewPage(access, pageKey) {
  if (!pageKey || pageKey === "login") return true;
  const normalized = normalizeAccess(access);
  return isAdminAccess(normalized) || normalized.menuKeys.includes(pageKey) || normalized.permissions.includes(`page.${pageKey}`);
}

export function canDo(access, actionCode) {
  if (!actionCode) return true;
  const normalized = normalizeAccess(access);
  return isAdminAccess(normalized) || normalized.actionPermissions.includes(actionCode) || normalized.permissions.includes(actionCode);
}

export function filterMenuByPermissions(sections, access) {
  const normalized = normalizeAccess(access);
  if (isAdminAccess(normalized)) return sections;

  return sections
    .map((section) => {
      const items = section.items.filter((item) => {
        if (item.adminOnlyPlanning) return false;
        const permission = item.permission || `page.${item.key}`;
        return hasPermission(normalized, permission);
      });
      return { ...section, items };
    })
    .filter((section) => section.items.length > 0);
}

export function getUnauthorizedMessage(routeKey) {
  return `当前角色无权访问 ${routeKey || "该页面"}。如确需使用，请联系系统管理员调整角色或权限。`;
}

export function getDefaultExpandedSectionLabelsForRole(roleCode) {
  const defaults = {
    admin: ["系统管理", "业务主线"],
    executive: ["总览与驾驶舱", "风险与协同", "资料与合规"],
    coordinator: ["我的工作台", "风险与协同", "业务主线"],
    sales: ["业务主线", "风险与协同"],
    purchase: ["业务主线", "基础资料"],
    customs: ["资料与合规", "业务主线", "风险与协同"],
    warehouse: ["现场操作", "业务主线"],
    production: ["业务主线", "风险与协同"],
    quality: ["业务主线"],
    finance: ["总览与驾驶舱", "业务主线"],
    readonly: ["总览与驾驶舱", "资料与合规", "风险与协同"],
  };
  return defaults[roleCode] || ["我的工作台"];
}
