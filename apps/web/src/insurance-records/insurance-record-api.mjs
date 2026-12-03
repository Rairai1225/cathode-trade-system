import { apiRequest } from "../api";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { INSURANCE_RECORD_PAGE_CONFIG } from "./insurance-record-utils.mjs";

export function listInsuranceRecords(params = {}) {
  return apiRequest(`${INSURANCE_RECORD_PAGE_CONFIG.endpoint}${buildQueryString(params)}`);
}

export function getInsuranceRecordSummary(params = {}) {
  return apiRequest(`${INSURANCE_RECORD_PAGE_CONFIG.endpoint}/summary${buildQueryString(params)}`);
}

export function getInsuranceRecord(id) {
  return apiRequest(`${INSURANCE_RECORD_PAGE_CONFIG.endpoint}/${id}`);
}

export function createInsuranceRecord(payload) {
  return apiRequest(INSURANCE_RECORD_PAGE_CONFIG.endpoint, { method: "POST", body: payload });
}

export function updateInsuranceRecord(id, payload) {
  return apiRequest(`${INSURANCE_RECORD_PAGE_CONFIG.endpoint}/${id}`, { method: "PATCH", body: payload });
}

export function disableInsuranceRecord(id) {
  return apiRequest(`${INSURANCE_RECORD_PAGE_CONFIG.endpoint}/${id}`, { method: "DELETE" });
}

export function listSalesOrderExportRoutes(params = {}) {
  return apiRequest(`/sales-order-export-routes${buildQueryString(params)}`);
}

export function listExportBatches(params = {}) {
  return apiRequest(`/p1/export-batches${buildQueryString(params)}`);
}

export function listShippingNodes(params = {}) {
  return apiRequest(`/shipping-nodes${buildQueryString(params)}`);
}

export function listUsers(params = {}) {
  return apiRequest(`/users${buildQueryString(params)}`);
}
