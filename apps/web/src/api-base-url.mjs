const API_PREFIX = "/api/v1";
const DEFAULT_API_PORT = "3001";

function stripTrailingSlashes(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function getCurrentLocation() {
  if (typeof window === "undefined") return null;
  return window.location;
}

export function resolveApiBaseUrl({ configuredBaseUrl, location = getCurrentLocation() } = {}) {
  const configured = stripTrailingSlashes(configuredBaseUrl);
  if (configured) return configured;

  const protocol = location?.protocol || "http:";
  const hostname = location?.hostname || "127.0.0.1";
  return `${protocol}//${hostname}:${DEFAULT_API_PORT}${API_PREFIX}`;
}

export function buildHealthUrlFromApiBaseUrl(apiBaseUrl) {
  try {
    const parsed = new URL(apiBaseUrl);
    return `${parsed.origin}/api/health`;
  } catch {
    const base = stripTrailingSlashes(apiBaseUrl).replace(/\/api\/v1$/, "");
    return `${base}/api/health`;
  }
}
