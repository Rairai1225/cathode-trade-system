import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const targetPaths = [
  "../import-procurements/ImportProcurementManagementPage.jsx",
  "../p1/ImportBatchPage.jsx",
  "../quality-inspections/QualityInspectionManagementPage.jsx",
  "../exception-cases/ExceptionCaseManagementPage.jsx",
  "../shipping-nodes/ShippingNodeManagementPage.jsx",
  "../p1/InventoryMovementPage.jsx",
  "../master-data/MasterDataManagementPage.jsx",
];
const directoryPattern = /apiRequest\([`"]\/(?:suppliers|carriers|batch-codes|warehouses|storage-locations)/;

function source(relativePath) {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

function functionBody(text, name) {
  return text.match(new RegExp(`async function ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n  \\}`))?.[1] || "";
}

test("seven target pages do not preload the five form directories during mount option loading", () => {
  for (const path of targetPaths) {
    const text = source(path);
    assert.doesNotMatch(functionBody(text, "loadOptions"), directoryPattern, path);
  }
});

test("the shared loader owns permission, session, request, and scoped cache guards", () => {
  const hook = source("./useLazyReferenceOptions.js");
  assert.match(hook, /hasPermission\(readPermission\)/);
  assert.match(hook, /loadedScopes: new Set\(\)/);
  assert.match(hook, /requestIds: new Map\(\)/);
  assert.match(hook, /dataByScope: new Map\(\)/);
  assert.match(hook, /latest\.sessionKey !== sessionKey/);
});

test("warehouse-dependent locations require a warehouse and clear the old selection", () => {
  const importBatch = source("../p1/ImportBatchPage.jsx");
  const inventory = source("../p1/InventoryMovementPage.jsx");
  assert.match(importBatch, /warehouseId \? locations\.filter/);
  assert.match(importBatch, /storageLocationId\s*(?::|=)\s*""/);
  assert.match(inventory, /warehouseId \? locations\.filter[\s\S]*: \[\]/);
  assert.match(inventory, /storageLocationId: ""/);
  assert.match(inventory, /scopeKey: warehouseId/);
});

test("master data keeps its current route list while removing unrelated directory preloads", () => {
  const text = source("../master-data/MasterDataManagementPage.jsx");
  assert.match(text, /apiRequest\(`\$\{endpoint\}\$\{query\}`\)/);
  assert.doesNotMatch(functionBody(text, "loadOptions"), directoryPattern);
});
