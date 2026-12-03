import assert from "node:assert/strict";
import test from "node:test";

import { menuSections } from "../navigation-data.mjs";
import {
  canDo,
  canViewPage,
  filterMenuByPermissions,
  getDefaultExpandedSectionLabelsForRole,
  getUnauthorizedMessage,
  hasPermission,
} from "./permission-utils.mjs";

function access(roleCode, permissions) {
  return {
    role: { code: roleCode, name: roleCode },
    permissions,
    menuKeys: permissions.filter((code) => code.startsWith("page.")).map((code) => code.replace("page.", "")),
    actionPermissions: permissions.filter((code) => code.startsWith("action.")),
  };
}

test("admin can see all menu items including planning entries", () => {
  const filtered = filterMenuByPermissions(menuSections, access("admin", []));
  const keys = filtered.flatMap((section) => section.items.map((item) => item.key));

  assert.equal(keys.includes("system-users"), true);
  assert.equal(keys.includes("sales-orders"), true);
  assert.equal(keys.includes("procurement-calculations"), true);
  assert.equal(canViewPage(access("admin", []), "any-route"), true);
});

test("executive can view management pages but cannot run inventory actions", () => {
  const executive = access("executive", [
    "page.dashboard",
    "page.executive-dashboard",
    "page.manual-overview",
    "page.p1-alerts",
    "page.bottlenecks",
  ]);

  assert.equal(canViewPage(executive, "manual-overview"), true);
  assert.equal(canDo(executive, "action.import.confirmInbound"), false);
  assert.equal(canDo(executive, "action.production.customsConfirm"), false);
});

test("warehouse can see workshop and inventory pages and run outbound/inbound actions", () => {
  const warehouse = access("warehouse", [
    "page.p1-workshop-simple",
    "page.p1-label-print-records",
    "page.p1-inventory-movements",
    "page.warehouses",
    "page.storage-locations",
    "page.batch-codes",
    "action.import.confirmInbound",
    "action.outsourcing.confirmIssue",
    "action.outsourcing.confirmReturn",
    "action.export.confirmOutbound",
    "action.warehouses.create",
  ]);
  const filtered = filterMenuByPermissions(menuSections, warehouse);
  const keys = filtered.flatMap((section) => section.items.map((item) => item.key));

  assert.equal(keys.includes("p1-workshop-simple"), true);
  assert.equal(keys.includes("p1-label-print-records"), true);
  assert.equal(keys.includes("p1-inventory-movements"), true);
  assert.equal(keys.includes("warehouses"), true);
  assert.equal(keys.includes("storage-locations"), true);
  assert.equal(keys.includes("batch-codes"), true);
  assert.equal(canDo(warehouse, "action.export.confirmOutbound"), true);
  assert.equal(canDo(warehouse, "action.warehouses.create"), true);
  assert.equal(canDo(warehouse, "action.production.customsConfirm"), false);
});

test("purchase can maintain suppliers and carriers but not warehouses", () => {
  const purchase = access("purchase", [
    "page.suppliers",
    "page.carriers",
    "page.project-materials",
    "page.procurement-calculations",
    "page.import-procurements",
    "action.suppliers.create",
    "action.carriers.edit",
    "action.projectMaterials.create",
    "action.projectMaterials.edit",
    "action.procurementCalculations.preview",
    "action.importProcurements.create",
    "action.importProcurements.linkImportBatch",
  ]);

  assert.equal(canViewPage(purchase, "suppliers"), true);
  assert.equal(canViewPage(purchase, "carriers"), true);
  assert.equal(canViewPage(purchase, "project-materials"), true);
  assert.equal(canViewPage(purchase, "procurement-calculations"), true);
  assert.equal(canViewPage(purchase, "import-procurements"), true);
  assert.equal(canViewPage(purchase, "warehouses"), false);
  assert.equal(canDo(purchase, "action.suppliers.create"), true);
  assert.equal(canDo(purchase, "action.projectMaterials.create"), true);
  assert.equal(canDo(purchase, "action.procurementCalculations.preview"), true);
  assert.equal(canDo(purchase, "action.importProcurements.create"), true);
  assert.equal(canDo(purchase, "action.importProcurements.linkImportBatch"), true);
  assert.equal(canDo(purchase, "action.warehouses.create"), false);
});

test("project material permissions are writable for purchase and readonly for production quality and readonly", () => {
  const production = access("production", ["page.project-materials"]);
  const quality = access("quality", ["page.project-materials"]);
  const readonly = access("readonly", ["page.project-materials"]);

  assert.equal(canViewPage(production, "project-materials"), true);
  assert.equal(canViewPage(quality, "project-materials"), true);
  assert.equal(canViewPage(readonly, "project-materials"), true);
  assert.equal(canDo(production, "action.projectMaterials.edit"), false);
  assert.equal(canDo(quality, "action.projectMaterials.edit"), false);
  assert.equal(canDo(readonly, "action.projectMaterials.disable"), false);
});

test("sales can maintain sales orders while purchase is read only", () => {
  const sales = access("sales", [
    "page.sales-orders",
    "action.salesOrders.create",
    "action.salesOrders.edit",
    "action.salesOrders.itemCreate",
  ]);
  const purchase = access("purchase", ["page.sales-orders", "page.procurement-calculations"]);

  assert.equal(canViewPage(sales, "sales-orders"), true);
  assert.equal(canDo(sales, "action.salesOrders.create"), true);
  assert.equal(canDo(sales, "action.salesOrders.itemCreate"), true);
  assert.equal(canViewPage(purchase, "sales-orders"), true);
  assert.equal(canDo(purchase, "action.salesOrders.edit"), false);
  assert.equal(canViewPage(purchase, "procurement-calculations"), true);
});

test("sales order export route permissions keep write buttons away from readonly roles", () => {
  const sales = access("sales", [
    "page.sales-order-export-routes",
    "action.salesOrderExportRoutes.create",
    "action.salesOrderExportRoutes.edit",
  ]);
  const customs = access("customs", [
    "page.sales-order-export-routes",
    "action.salesOrderExportRoutes.edit",
  ]);
  const readonly = access("readonly", ["page.sales-order-export-routes"]);

  assert.equal(canViewPage(sales, "sales-order-export-routes"), true);
  assert.equal(canDo(sales, "action.salesOrderExportRoutes.create"), true);
  assert.equal(canDo(sales, "action.salesOrderExportRoutes.edit"), true);
  assert.equal(canViewPage(customs, "sales-order-export-routes"), true);
  assert.equal(canDo(customs, "action.salesOrderExportRoutes.edit"), true);
  assert.equal(canDo(customs, "action.salesOrderExportRoutes.disable"), false);
  assert.equal(canViewPage(readonly, "sales-order-export-routes"), true);
  assert.equal(canDo(readonly, "action.salesOrderExportRoutes.create"), false);
  assert.equal(canDo(readonly, "action.salesOrderExportRoutes.edit"), false);
  assert.equal(canDo(readonly, "action.salesOrderExportRoutes.disable"), false);
});

test("shipping node permissions keep role-specific write boundaries", () => {
  const coordinator = access("coordinator", ["page.shipping-nodes", "action.shippingNodes.create", "action.shippingNodes.edit", "action.shippingNodes.disable"]);
  const customs = access("customs", ["page.shipping-nodes", "action.shippingNodes.edit"]);
  const warehouse = access("warehouse", ["page.shipping-nodes", "action.shippingNodes.create", "action.shippingNodes.edit", "action.export.confirmOutbound"]);
  const readonly = access("readonly", ["page.shipping-nodes"]);
  assert.equal(canDo(coordinator, "action.shippingNodes.disable"), true);
  assert.equal(canDo(customs, "action.shippingNodes.create"), false);
  assert.equal(canDo(customs, "action.shippingNodes.edit"), true);
  assert.equal(canDo(warehouse, "action.shippingNodes.create"), true);
  assert.equal(canDo(warehouse, "action.export.confirmOutbound"), true);
  assert.equal(canDo(readonly, "action.shippingNodes.edit"), false);
});

test("insurance record permissions keep role-specific write boundaries", () => {
  const allActions = [
    "page.insurance-records",
    "action.insuranceRecords.create",
    "action.insuranceRecords.edit",
    "action.insuranceRecords.disable",
  ];
  const admin = access("admin", allActions);
  const coordinator = access("coordinator", allActions);
  const sales = access("sales", allActions.slice(0, 3));
  const customs = access("customs", ["page.insurance-records", "action.insuranceRecords.edit"]);
  const finance = access("finance", ["page.insurance-records"]);
  const warehouse = access("warehouse", ["page.insurance-records", "action.export.confirmOutbound"]);
  const readonly = access("readonly", ["page.insurance-records"]);

  assert.equal(canDo(admin, "action.insuranceRecords.disable"), true);
  assert.equal(canDo(coordinator, "action.insuranceRecords.disable"), true);
  assert.equal(canDo(sales, "action.insuranceRecords.create"), true);
  assert.equal(canDo(sales, "action.insuranceRecords.edit"), true);
  assert.equal(canDo(sales, "action.insuranceRecords.disable"), false);
  assert.equal(canDo(customs, "action.insuranceRecords.create"), false);
  assert.equal(canDo(customs, "action.insuranceRecords.edit"), true);
  assert.equal(canDo(finance, "action.insuranceRecords.edit"), false);
  assert.equal(canDo(warehouse, "action.insuranceRecords.create"), false);
  assert.equal(canDo(warehouse, "action.export.confirmOutbound"), true);
  assert.equal(canDo(readonly, "action.insuranceRecords.disable"), false);
});

test("readonly can view procurement calculation but cannot run preview action", () => {
  const readonly = access("readonly", ["page.procurement-calculations"]);

  assert.equal(canViewPage(readonly, "procurement-calculations"), true);
  assert.equal(canDo(readonly, "action.procurementCalculations.preview"), false);
});

test("quality can maintain inspection reports while readonly cannot write them", () => {
  const quality = access("quality", [
    "page.quality-inspections",
    "action.qualityInspections.create",
    "action.qualityInspections.edit",
    "action.qualityInspections.itemCreate",
  ]);
  const readonly = access("readonly", ["page.quality-inspections"]);

  assert.equal(canViewPage(quality, "quality-inspections"), true);
  assert.equal(canDo(quality, "action.qualityInspections.create"), true);
  assert.equal(canDo(quality, "action.qualityInspections.itemCreate"), true);
  assert.equal(canViewPage(readonly, "quality-inspections"), true);
  assert.equal(canDo(readonly, "action.qualityInspections.edit"), false);
});

test("quality and coordinator can maintain exception cases while readonly cannot write them", () => {
  const quality = access("quality", [
    "page.exception-cases",
    "action.exceptionCases.create",
    "action.exceptionCases.edit",
    "action.exceptionCases.addAction",
  ]);
  const coordinator = access("coordinator", [
    "page.exception-cases",
    "action.exceptionCases.assign",
    "action.exceptionCases.close",
  ]);
  const readonly = access("readonly", ["page.exception-cases"]);

  assert.equal(canViewPage(quality, "exception-cases"), true);
  assert.equal(canDo(quality, "action.exceptionCases.create"), true);
  assert.equal(canDo(quality, "action.exceptionCases.addAction"), true);
  assert.equal(canViewPage(coordinator, "exception-cases"), true);
  assert.equal(canDo(coordinator, "action.exceptionCases.assign"), true);
  assert.equal(canDo(coordinator, "action.exceptionCases.close"), true);
  assert.equal(canViewPage(readonly, "exception-cases"), true);
  assert.equal(canDo(readonly, "action.exceptionCases.edit"), false);
});

test("production can run process confirmation but not customs confirmation", () => {
  const production = access("production", [
    "page.p1-production-records",
    "action.production.processConfirm",
    "action.production.confirmLoss",
  ]);

  assert.equal(canViewPage(production, "p1-production-records"), true);
  assert.equal(canDo(production, "action.production.processConfirm"), true);
  assert.equal(canDo(production, "action.production.customsConfirm"), false);
});

test("readonly auditor has read access and no write actions", () => {
  const readonly = access("readonly", ["page.dashboard", "page.audit-login-logs", "log.login.view"]);

  assert.equal(hasPermission(readonly, "log.login.view"), true);
  assert.equal(canDo(readonly, "action.task.complete"), false);
  assert.equal(canDo(readonly, "action.risk.close"), false);
});

test("quality inspection release actions are limited to admin and quality", () => {
  const actions = ["create", "edit", "disable", "submitReview", "decide", "revoke"].map(
    (action) => `action.qualityInspectionReleases.${action}`,
  );
  const quality = access("quality", ["page.quality-inspection-releases", ...actions]);
  const admin = access("admin", []);

  assert.equal(canViewPage(admin, "quality-inspection-releases"), true);
  assert.equal(canViewPage(quality, "quality-inspection-releases"), true);
  for (const action of actions) {
    assert.equal(canDo(admin, action), true);
    assert.equal(canDo(quality, action), true);
  }

  for (const roleCode of ["coordinator", "production", "warehouse", "customs", "sales", "purchase", "executive", "finance", "readonly"]) {
    const readonlyRole = access(roleCode, ["page.quality-inspection-releases"]);
    assert.equal(canViewPage(readonlyRole, "quality-inspection-releases"), true, `${roleCode} should view the release page`);
    for (const action of actions) assert.equal(canDo(readonlyRole, action), false, `${roleCode} should not ${action}`);
  }
});

test("unauthorized message and role default groups are explicit", () => {
  assert.match(getUnauthorizedMessage("p1-import-batches"), /当前角色无权访问/);
  assert.deepEqual(getDefaultExpandedSectionLabelsForRole("warehouse"), ["现场操作", "业务主线"]);
  assert.deepEqual(getDefaultExpandedSectionLabelsForRole("customs"), ["资料与合规", "业务主线", "风险与协同"]);
});
