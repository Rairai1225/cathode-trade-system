import assert from "node:assert/strict";
import test from "node:test";

import {
  MASTER_DATA_PAGE_CONFIGS,
  createMasterDataForm,
  filterStorageLocationsByWarehouse,
  getMasterDataActionPermission,
  getMasterDataEndpoint,
  getMasterDataPageTitle,
  getMasterDataStatusClass,
  mapMasterDataFormToPayload,
  validateMasterDataForm,
} from "./master-data-utils.mjs";

test("master data page configs expose five real pages", () => {
  assert.deepEqual(Object.keys(MASTER_DATA_PAGE_CONFIGS), [
    "suppliers",
    "carriers",
    "warehouses",
    "storage-locations",
    "batch-codes",
  ]);

  assert.equal(getMasterDataPageTitle("suppliers"), "供应商档案");
  assert.equal(getMasterDataPageTitle("carriers"), "承运商档案");
  assert.equal(getMasterDataPageTitle("warehouses"), "仓库档案");
  assert.equal(getMasterDataPageTitle("storage-locations"), "货位档案");
  assert.equal(getMasterDataPageTitle("batch-codes"), "批次号档案");
});

test("master data endpoints match backend API paths", () => {
  assert.equal(getMasterDataEndpoint("suppliers"), "/suppliers");
  assert.equal(getMasterDataEndpoint("storage-locations"), "/storage-locations");
  assert.equal(getMasterDataEndpoint("batch-codes"), "/batch-codes");
});

test("master data action permissions follow task 61 permission naming", () => {
  assert.equal(getMasterDataActionPermission("suppliers", "create"), "action.suppliers.create");
  assert.equal(getMasterDataActionPermission("warehouses", "edit"), "action.warehouses.edit");
  assert.equal(getMasterDataActionPermission("storage-locations", "disable"), "action.storageLocations.disable");
  assert.equal(getMasterDataActionPermission("batch-codes", "disable"), "action.batchCodes.disable");
});

test("createMasterDataForm builds defaults for status and booleans", () => {
  const supplier = createMasterDataForm("suppliers");
  const warehouse = createMasterDataForm("warehouses");
  const batchCode = createMasterDataForm("batch-codes");

  assert.equal(supplier.status, "启用");
  assert.equal(supplier.isBondedMaterialSupplier, false);
  assert.equal(warehouse.bondedFlag, true);
  assert.equal(batchCode.qualityStatus, "待检");
  assert.equal(batchCode.bondedStatus, "待确认");
});

test("validateMasterDataForm blocks required fields", () => {
  assert.match(validateMasterDataForm("suppliers", createMasterDataForm("suppliers")).join("\n"), /请填写供应商编码/);
  assert.match(validateMasterDataForm("carriers", { carrierCode: "CAR-001" }).join("\n"), /请填写承运商名称/);
  assert.match(validateMasterDataForm("warehouses", { warehouseName: "运营工厂保税仓" }).join("\n"), /请填写仓库编码/);
  assert.match(validateMasterDataForm("storage-locations", { locationCode: "A-01", locationName: "A 区" }).join("\n"), /请选择所属仓库/);
  assert.match(validateMasterDataForm("batch-codes", { batchName: "进口批次" }).join("\n"), /请填写批次号/);
});

test("mapMasterDataFormToPayload preserves optional references and booleans", () => {
  const payload = mapMasterDataFormToPayload("batch-codes", {
    batchCode: "BATCH-001",
    batchName: "进口硫酸镍批次",
    manualId: "manual-1",
    materialId: "",
    productItemId: "product-1",
    supplierId: "",
    sourceType: "进口",
    qualityStatus: "合格",
    bondedStatus: "保税",
    status: "启用",
  });

  assert.equal(payload.manualId, "manual-1");
  assert.equal(payload.materialId, null);
  assert.equal(payload.productItemId, "product-1");
  assert.equal(payload.supplierId, null);
});

test("storage locations filter by selected warehouse", () => {
  const locations = [
    { id: "l1", warehouseId: "w1", locationCode: "A-01" },
    { id: "l2", warehouseId: "w2", locationCode: "B-01" },
  ];

  assert.deepEqual(filterStorageLocationsByWarehouse(locations, "w1").map((item) => item.id), ["l1"]);
  assert.deepEqual(filterStorageLocationsByWarehouse(locations, "").map((item) => item.id), []);
});

test("status class distinguishes disabled records", () => {
  assert.equal(getMasterDataStatusClass("启用"), "status-badge");
  assert.equal(getMasterDataStatusClass("停用"), "status-badge danger");
});
