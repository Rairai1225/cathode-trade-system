import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const targetPages = [
  "../customers/CustomerManagementPage.jsx",
  "../projects/ProjectManagementPage.jsx",
  "../sales-orders/SalesOrderManagementPage.jsx",
  "../import-procurements/ImportProcurementManagementPage.jsx",
  "../consumptions/ConsumptionManagementPage.jsx",
  "../p1/ImportBatchPage.jsx",
  "../outsourcing/OutsourcingManagementPage.jsx",
  "../quality-inspections/QualityInspectionManagementPage.jsx",
  "../exception-cases/ExceptionCaseManagementPage.jsx",
  "../work-items/TaskManagementPage.jsx",
  "../work-items/RiskManagementPage.jsx",
  "../attachments/AttachmentManagementPage.jsx",
  "../manual-documents/ManualDocumentManagementPage.jsx",
];

test("target pages never request the full user directory during mount", () => {
  for (const path of targetPages) {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.doesNotMatch(source, /apiRequest\(["'`]\/users(?:\?|["'`])/u, path);
    assert.match(source, /useLazyUserOptions/, path);
  }
});

test("the shared hook owns the only first-batch full directory request", () => {
  const source = readFileSync(new URL("./useLazyUserOptions.js", import.meta.url), "utf8");
  assert.match(source, /hasPermission\("system\.users\.manage"\)/);
  assert.match(source, /apiRequest\("\/users\?page=1&pageSize=100"\)/);
  assert.match(source, /stateRef\.current\.loaded = true/);
  assert.match(source, /sessionKey/);
  assert.match(source, /requestId/);
});
