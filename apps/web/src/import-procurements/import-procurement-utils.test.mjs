import assert from "node:assert/strict";
import test from "node:test";

import {
  IMPORT_PROCUREMENT_DOCUMENT_STATUS_OPTIONS,
  IMPORT_PROCUREMENT_PAGE_CONFIG,
  createImportProcurementForm,
  createImportProcurementItemForm,
  getImportProcurementActionPermission,
  getImportProcurementEmptyText,
  getImportProcurementRiskClass,
  mapImportProcurementFormToPayload,
  mapImportProcurementItemFormToPayload,
  validateImportProcurementForm,
  validateImportProcurementItemForm,
} from "./import-procurement-utils.mjs";

test("import procurement page config matches route, endpoint and permission", () => {
  assert.deepEqual(IMPORT_PROCUREMENT_PAGE_CONFIG, {
    routeKey: "import-procurements",
    title: "进口采购与在途",
    endpoint: "/import-procurements",
    pagePermission: "page.import-procurements",
  });
  assert.equal(getImportProcurementActionPermission("linkImportBatch"), "action.importProcurements.linkImportBatch");
});

test("create forms provide conservative defaults", () => {
  const form = createImportProcurementForm({ planNo: "IP-001" });
  assert.equal(form.planNo, "IP-001");
  assert.equal(form.procurementStatus, "草稿");
  assert.equal(form.transportStatus, "未发运");
  assert.equal(form.customsStatus, "未开始");
  assert.equal(form.documentStatus, "待补充");
  assert.equal(form.priority, "中");

  const itemForm = createImportProcurementItemForm({ unit: "吨" });
  assert.equal(itemForm.unit, "吨");
  assert.equal(itemForm.itemStatus, "待采购");
});

test("form validation requires plan number, manual and supplier", () => {
  assert.deepEqual(validateImportProcurementForm({}), ["请填写采购/在途编号", "请选择关联手册", "请选择供应商"]);
  assert.deepEqual(
    validateImportProcurementForm({ planNo: "IP-001", manualId: "manual-1", supplierId: "supplier-1" }),
    [],
  );
});

test("item validation requires material, planned quantity and unit", () => {
  assert.deepEqual(validateImportProcurementItemForm({}), ["请选择采购料件", "计划采购数量必须大于 0", "请填写单位"]);
  assert.deepEqual(validateImportProcurementItemForm({ materialId: "material-1", plannedQuantity: "1", unit: "千克" }), []);
});

test("payload mapping trims text, nulls optional ids and keeps date fields explicit", () => {
  assert.deepEqual(
    mapImportProcurementFormToPayload({
      planNo: " IP-001 ",
      manualId: "manual-1",
      salesOrderId: "",
      supplierId: "supplier-1",
      carrierId: "",
      logisticsNo: " ",
      transportMode: " 海运 ",
      expectedArrivalPortDate: "2026-07-10",
      expectedFactoryArrivalDate: "",
      procurementStatus: "",
      transportStatus: "",
      customsStatus: "",
      documentStatus: "",
      priority: "",
      remark: " 备注 ",
    }),
    {
      planNo: "IP-001",
      manualId: "manual-1",
      salesOrderId: null,
      supplierId: "supplier-1",
      carrierId: null,
      buyerName: null,
      supplierContractNo: null,
      logisticsNo: null,
      transportMode: "海运",
      departurePort: null,
      destinationPort: null,
      expectedDepartureDate: null,
      actualDepartureDate: null,
      expectedArrivalPortDate: "2026-07-10",
      actualArrivalPortDate: null,
      expectedFactoryArrivalDate: null,
      actualFactoryArrivalDate: null,
      procurementStatus: "草稿",
      transportStatus: "未发运",
      customsStatus: "未开始",
      documentStatus: "待补充",
      ownerId: null,
      customsOwnerId: null,
      warehouseOwnerId: null,
      priority: "中",
      remark: "备注",
      status: "启用",
    },
  );

  assert.deepEqual(
    mapImportProcurementItemFormToPayload({
      materialId: "material-1",
      salesOrderItemId: "",
      batchCodeId: "",
      plannedQuantity: "100",
      shippedQuantity: "",
      arrivedQuantity: "20",
      linkedImportQuantity: "",
      unit: "kg",
      itemStatus: "",
      remark: " 明细 ",
    }),
    {
      materialId: "material-1",
      salesOrderItemId: null,
      batchCodeId: null,
      plannedQuantity: 100,
      shippedQuantity: 0,
      arrivedQuantity: 20,
      unit: "kg",
      supplierBatchNo: null,
      packageCount: null,
      packageSpec: null,
      itemStatus: "待采购",
      remark: "明细",
      status: "启用",
    },
  );
});

test("risk class and empty text support page display", () => {
  assert.equal(getImportProcurementRiskClass("高"), "status-badge danger");
  assert.equal(getImportProcurementRiskClass("中"), "status-badge warning");
  assert.equal(getImportProcurementRiskClass("低"), "status-badge");
  assert.equal(getImportProcurementRiskClass("无"), "status-badge success");
  assert.ok(getImportProcurementEmptyText(false).includes("暂无进口采购与在途记录"));
  assert.ok(getImportProcurementEmptyText(true).includes("没有符合筛选条件"));
  assert.ok(IMPORT_PROCUREMENT_DOCUMENT_STATUS_OPTIONS.includes("基本齐全"));
});

test("allocation preserves the procurement line unit and checks its remaining quantity", async () => {
  const { getAllocationPayload } = await import("./import-procurement-utils.mjs");
  const row = {id: "line-t", unit: "t", remainingToAllocate: 0.06};
  const batch = {id: "batch-kg", unit: "kg", availableQuantity: 60};
  assert.deepEqual(getAllocationPayload(row, batch, "0.06"), {
    procurementItemId: "line-t", importBatchId: "batch-kg", quantity: 0.06, unit: "t",
  });
  for (const amount of ["", "0", "-1", "0.061", "NaN"]) assert.throws(() => getAllocationPayload(row, batch, amount));
  assert.throws(() => getAllocationPayload(row, null, 0.05));
});
