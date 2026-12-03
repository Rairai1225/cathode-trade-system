import { apiRequest } from "../api";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  listExportBatches,
  listSalesOrderExportRoutes,
  listUsers,
} from "../insurance-records/insurance-record-api.mjs";

const ENDPOINT = "/quality-inspection-releases";

export function listQualityInspectionReleases(params = {}) {
  return apiRequest(`${ENDPOINT}${buildQueryString(params)}`);
}

export function getQualityInspectionReleaseSummary(params = {}) {
  return apiRequest(`${ENDPOINT}/summary${buildQueryString(params)}`);
}

export function getQualityInspectionRelease(id) {
  return apiRequest(`${ENDPOINT}/${id}`);
}

export function createQualityInspectionRelease(payload) {
  return apiRequest(ENDPOINT, { method: "POST", body: payload });
}

export function updateQualityInspectionRelease(id, payload) {
  return apiRequest(`${ENDPOINT}/${id}`, { method: "PATCH", body: payload });
}

export function disableQualityInspectionRelease(id) {
  return apiRequest(`${ENDPOINT}/${id}`, { method: "DELETE" });
}

export function submitQualityInspectionReleaseReview(id) {
  return apiRequest(`${ENDPOINT}/${id}/submit-review`, { method: "POST", body: {} });
}

export function decideQualityInspectionRelease(id, payload) {
  return apiRequest(`${ENDPOINT}/${id}/decide`, { method: "POST", body: payload });
}

export function revokeQualityInspectionRelease(id, revocationReason) {
  return apiRequest(`${ENDPOINT}/${id}/revoke`, { method: "POST", body: { revocationReason } });
}

export function listQualityInspectionReports(params = {}) {
  return apiRequest(`/quality-inspections${buildQueryString(params)}`);
}

export function listImportBatches(params = {}) {
  return apiRequest(`/p1/import-batches${buildQueryString(params)}`);
}

export function listBatchCodes(params = {}) {
  return apiRequest(`/batch-codes${buildQueryString(params)}`);
}

export { listExportBatches, listSalesOrderExportRoutes, listUsers };
