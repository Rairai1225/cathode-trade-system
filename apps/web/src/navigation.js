import { menuItems, menuSections } from "./navigation-data.mjs";

export { menuItems, menuSections };

export function getRouteFromHash() {
  const route = window.location.hash.replace(/^#\/?/, "");
  return route || "dashboard";
}

export function splitRouteAndQuery(route) {
  const routeText = String(route || "");
  const queryIndex = routeText.indexOf("?");
  if (queryIndex < 0) return { path: routeText, searchParams: new URLSearchParams() };
  return {
    path: routeText.slice(0, queryIndex),
    searchParams: new URLSearchParams(routeText.slice(queryIndex + 1)),
  };
}

export function getRouteSearchParams(route) {
  return splitRouteAndQuery(route).searchParams;
}

export function routeWithManualScope(route, manualId) {
  if (!manualId || !["manual-overview", "manual-timeline", "customs-package"].includes(route)) return route;
  return `${route}?manualId=${encodeURIComponent(manualId)}`;
}

export function getBaseRouteKey(route) {
  const routeText = splitRouteAndQuery(route).path;
  if (routeText.startsWith("p1-label-print-records/")) return "p1-label-print-records";
  return routeText;
}

export function parseLabelPrintRecordDetailId(route) {
  const routeText = splitRouteAndQuery(route).path;
  const prefix = "p1-label-print-records/";
  if (!routeText.startsWith(prefix)) return "";
  const id = routeText.slice(prefix.length);
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export function isKnownRoute(route) {
  const baseRoute = getBaseRouteKey(route);
  if (baseRoute === "login") return true;
  return menuItems.some((item) => item.key === baseRoute);
}

export function navigateTo(route) {
  window.location.hash = `/${route}`;
}
