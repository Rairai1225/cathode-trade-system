import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import { usePermissions } from "../permissions/PermissionContext";
import { mergeUserOptions, shouldLoadUserDirectory } from "./user-option-utils.mjs";

export function useLazyUserOptions() {
  const { access, hasPermission } = usePermissions();
  const sessionKey = access.user?.id || "anonymous";
  const canManageUsers = hasPermission("system.users.manage");
  const [contextUsers, setContextUsers] = useState(() => mergeUserOptions(access.user));
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const stateRef = useRef({ loaded: false, loading: false, promise: null, requestId: 0, sessionKey });

  useEffect(() => {
    stateRef.current = {
      loaded: false,
      loading: false,
      promise: null,
      requestId: stateRef.current.requestId + 1,
      sessionKey,
    };
    setContextUsers(mergeUserOptions(access.user));
    setDirectoryUsers([]);
    setLoading(false);
    setError("");
  }, [sessionKey]);

  const mergeContextUsers = useCallback((...values) => {
    setContextUsers((current) => mergeUserOptions(current, values));
  }, []);

  const ensureUserOptions = useCallback(async ({ allowed = true, preservedUsers = [] } = {}) => {
    mergeContextUsers(preservedUsers);
    const current = stateRef.current;
    if (!shouldLoadUserDirectory({
      allowed,
      canManageUsers,
      loaded: current.loaded,
      loading: current.loading,
    })) {
      return current.promise || [];
    }

    const requestId = current.requestId + 1;
    current.requestId = requestId;
    current.loading = true;
    setLoading(true);
    setError("");

    const request = apiRequest("/users?page=1&pageSize=100")
      .then((data) => {
        if (stateRef.current.sessionKey !== sessionKey || stateRef.current.requestId !== requestId) return [];
        const items = data.items || data || [];
        setDirectoryUsers(items);
        stateRef.current.loaded = true;
        return items;
      })
      .catch((loadError) => {
        if (stateRef.current.sessionKey === sessionKey && stateRef.current.requestId === requestId) {
          setError(loadError.message || "用户选项加载失败");
        }
        return [];
      })
      .finally(() => {
        if (stateRef.current.sessionKey === sessionKey && stateRef.current.requestId === requestId) {
          stateRef.current.loading = false;
          stateRef.current.promise = null;
          setLoading(false);
        }
      });

    current.promise = request;
    return request;
  }, [canManageUsers, mergeContextUsers, sessionKey]);

  const users = useMemo(
    () => mergeUserOptions(contextUsers, directoryUsers, access.user),
    [access.user, contextUsers, directoryUsers],
  );

  return {
    canManageUsers,
    ensureUserOptions,
    error,
    loading,
    mergeContextUsers,
    users,
  };
}
