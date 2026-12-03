import { apiRequest } from "../api";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { SHIPPING_NODE_PAGE_CONFIG } from "./shipping-node-utils.mjs";

export function listShippingNodes(params) {
  return apiRequest(`${SHIPPING_NODE_PAGE_CONFIG.endpoint}${buildQueryString(params)}`);
}

export function getShippingNode(id) {
  return apiRequest(`${SHIPPING_NODE_PAGE_CONFIG.endpoint}/${id}`);
}

export function createShippingNode(payload) {
  return apiRequest(SHIPPING_NODE_PAGE_CONFIG.endpoint, { method: "POST", body: payload });
}

export function updateShippingNode(id, payload) {
  return apiRequest(`${SHIPPING_NODE_PAGE_CONFIG.endpoint}/${id}`, { method: "PATCH", body: payload });
}

export function disableShippingNode(id) {
  return apiRequest(`${SHIPPING_NODE_PAGE_CONFIG.endpoint}/${id}`, { method: "DELETE" });
}

export function getShippingNodeSummary(params = {}) {
  return apiRequest(`${SHIPPING_NODE_PAGE_CONFIG.endpoint}/summary${buildQueryString(params)}`);
}
