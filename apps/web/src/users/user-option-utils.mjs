import { mergeReferenceOptions, shouldLoadReferenceDirectory } from "../options/reference-option-utils.mjs";

export function mergeUserOptions(...values) {
  return mergeReferenceOptions(values);
}

export function shouldLoadUserDirectory({ allowed, canManageUsers, loaded, loading }) {
  return shouldLoadReferenceDirectory({ allowed, canReadDirectory: canManageUsers, loaded, loading, requestPath: "/users" });
}
