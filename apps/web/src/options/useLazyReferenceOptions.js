import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import { usePermissions } from "../permissions/PermissionContext";
import { buildReferenceSessionKey, mergeReferenceOptions, shouldLoadReferenceDirectory } from "./reference-option-utils.mjs";

export function useLazyReferenceOptions({ includeCurrentUser = false, readPermission, requestPath, resourceKey }) {
  const { access, hasPermission } = usePermissions();
  const canLoadDirectory = hasPermission(readPermission);
  const sessionKey = buildReferenceSessionKey(access, readPermission, canLoadDirectory);
  const initialOptions = includeCurrentUser ? mergeReferenceOptions(access.user) : [];
  const [contextOptions, setContextOptions] = useState(initialOptions);
  const [directoryOptions, setDirectoryOptions] = useState([]);
  const [loadingScopes, setLoadingScopes] = useState([]);
  const [error, setError] = useState("");
  const stateRef = useRef({
    dataByScope: new Map(),
    loadedScopes: new Set(),
    requestIds: new Map(),
    requests: new Map(),
    sessionKey,
  });

  useEffect(() => {
    stateRef.current = {
      dataByScope: new Map(),
      loadedScopes: new Set(),
      requestIds: new Map(),
      requests: new Map(),
      sessionKey,
    };
    setContextOptions(includeCurrentUser ? mergeReferenceOptions(access.user) : []);
    setDirectoryOptions([]);
    setLoadingScopes([]);
    setError("");
  }, [sessionKey]);

  const mergeContextOptions = useCallback((...values) => {
    setContextOptions((current) => mergeReferenceOptions(current, values));
  }, []);

  const ensureOptions = useCallback(async ({ allowed = true, preservedOptions = [], scopeKey = "all" } = {}) => {
    mergeContextOptions(preservedOptions);
    const current = stateRef.current;
    const path = typeof requestPath === "function" ? requestPath(scopeKey) : requestPath;
    const existingRequest = current.requests.get(scopeKey);
    if (!shouldLoadReferenceDirectory({
      allowed,
      canReadDirectory: canLoadDirectory,
      loaded: current.loadedScopes.has(scopeKey),
      loading: Boolean(existingRequest),
      requestPath: path,
    })) {
      return existingRequest || current.dataByScope.get(scopeKey) || [];
    }

    const requestId = (current.requestIds.get(scopeKey) || 0) + 1;
    current.requestIds.set(scopeKey, requestId);
    setLoadingScopes((scopes) => [...new Set([...scopes, scopeKey])]);
    setError("");

    const request = apiRequest(path)
      .then((data) => {
        const latest = stateRef.current;
        if (latest.sessionKey !== sessionKey || latest.requestIds.get(scopeKey) !== requestId) return [];
        const items = data.items || data || [];
        latest.dataByScope.set(scopeKey, items);
        latest.loadedScopes.add(scopeKey);
        setDirectoryOptions(mergeReferenceOptions([...latest.dataByScope.values()]));
        return items;
      })
      .catch((loadError) => {
        const latest = stateRef.current;
        if (latest.sessionKey === sessionKey && latest.requestIds.get(scopeKey) === requestId) {
          setError(loadError.message || `${resourceKey}选项加载失败`);
        }
        return [];
      })
      .finally(() => {
        const latest = stateRef.current;
        if (latest.sessionKey === sessionKey && latest.requestIds.get(scopeKey) === requestId) {
          latest.requests.delete(scopeKey);
          setLoadingScopes((scopes) => scopes.filter((item) => item !== scopeKey));
        }
      });

    current.requests.set(scopeKey, request);
    return request;
  }, [canLoadDirectory, mergeContextOptions, requestPath, resourceKey, sessionKey]);

  return {
    canLoadDirectory,
    ensureOptions,
    error,
    loading: loadingScopes.length > 0,
    loadingScopes,
    mergeContextOptions,
    options: useMemo(() => mergeReferenceOptions(contextOptions, directoryOptions), [contextOptions, directoryOptions]),
  };
}
