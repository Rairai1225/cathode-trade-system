import { resolveApiBaseUrl } from "./api-base-url.mjs";

const API_BASE_URL = resolveApiBaseUrl({ configuredBaseUrl: import.meta.env.VITE_API_BASE_URL });
const TOKEN_KEY = "p0_web_token";

export function getStoredToken() {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest(path, options = {}) {
  const token = Object.prototype.hasOwnProperty.call(options, "token")
    ? options.token
    : getStoredToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new Error("连接不到系统服务，请确认连接后重试。", { cause: error });
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success === false) {
    const message = payload?.error?.message || "请求失败";
    const error = new Error(message);
    error.status = response.status;
    error.code = payload?.error?.code;
    throw error;
  }

  return payload.data;
}

export function login(email, password) {
  return apiRequest("/auth/login", {
    method: "POST",
    body: { email, password },
    token: null,
  });
}

export function getCurrentUser(token) {
  return apiRequest("/auth/me", { token });
}

export { API_BASE_URL };
