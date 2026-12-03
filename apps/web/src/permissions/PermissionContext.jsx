import { createContext, useContext } from "react";
import { canDo, canViewPage, hasPermission, normalizeAccess } from "./permission-utils.mjs";

const PermissionContext = createContext(normalizeAccess(null));

export function PermissionProvider({ access, children }) {
  return <PermissionContext.Provider value={normalizeAccess(access)}>{children}</PermissionContext.Provider>;
}

export function usePermissions() {
  const access = useContext(PermissionContext);
  return {
    access,
    canWriteBusiness: access.canWriteBusiness,
    hasPermission: (code) => hasPermission(access, code),
    canViewPage: (pageKey) => canViewPage(access, pageKey),
    canDo: (actionCode) => canDo(access, actionCode),
  };
}
