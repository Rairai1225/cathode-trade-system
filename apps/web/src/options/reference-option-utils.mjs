function flattenOptions(values, result = []) {
  for (const value of values) {
    if (Array.isArray(value)) flattenOptions(value, result);
    else if (value?.id) result.push(value);
  }
  return result;
}

export function mergeReferenceOptions(...values) {
  const byId = new Map();
  for (const option of flattenOptions(values)) {
    const current = byId.get(option.id) || {};
    byId.set(option.id, { ...current, ...option });
  }
  return [...byId.values()];
}

export function shouldLoadReferenceDirectory({ allowed, canReadDirectory, loaded, loading, requestPath }) {
  return Boolean(allowed && canReadDirectory && requestPath && !loaded && !loading);
}

export function buildReferenceSessionKey(access, readPermission, canReadDirectory) {
  return [access?.user?.id || "anonymous", access?.user?.roleCode || access?.roleCode || "unknown", readPermission, canReadDirectory ? "allowed" : "denied"].join(":");
}
