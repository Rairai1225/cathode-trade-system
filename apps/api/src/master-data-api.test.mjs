import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  MASTER_DATA_RESOURCE_CONFIGS,
  buildMasterDataListWhere,
  getMasterDataPermission,
  validateMasterDataPayload,
} = require("./master-data-api.js");
const { DEFAULT_ROLE_PERMISSIONS } = require("./access-control-data.js");

test("master data resources cover supplier, carrier, warehouse, location and batch code", () => {
  assert.deepEqual(Object.keys(MASTER_DATA_RESOURCE_CONFIGS), [
    "suppliers",
    "carriers",
    "warehouses",
    "storage-locations",
    "batch-codes",
  ]);

  assert.equal(MASTER_DATA_RESOURCE_CONFIGS.suppliers.model, "supplier");
  assert.equal(MASTER_DATA_RESOURCE_CONFIGS.carriers.codeField, "carrierCode");
  assert.equal(MASTER_DATA_RESOURCE_CONFIGS.warehouses.codeField, "warehouseCode");
  assert.equal(MASTER_DATA_RESOURCE_CONFIGS["storage-locations"].codeField, "locationCode");
  assert.equal(MASTER_DATA_RESOURCE_CONFIGS["batch-codes"].codeField, "batchCode");
});

test("master data permissions follow task 61 role permission style", () => {
  assert.equal(getMasterDataPermission("suppliers", "view"), "page.suppliers");
  assert.equal(getMasterDataPermission("storage-locations", "create"), "action.storageLocations.create");
  assert.equal(getMasterDataPermission("batch-codes", "disable"), "action.batchCodes.disable");
});

test("default role permissions grant admin full access and keep readonly read-only", () => {
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("page.suppliers"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.admin.includes("action.batchCodes.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.purchase.includes("action.suppliers.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.purchase.includes("action.carriers.edit"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.purchase.includes("action.warehouses.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.warehouses.create"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.storageLocations.edit"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.warehouse.includes("action.batchCodes.disable"));
  assert.ok(DEFAULT_ROLE_PERMISSIONS.readonly.includes("page.batch-codes"));
  assert.ok(!DEFAULT_ROLE_PERMISSIONS.readonly.some((code) => code.startsWith("action.suppliers.")));
});

test("validateMasterDataPayload enforces required fields", () => {
  assert.throws(
    () => validateMasterDataPayload("suppliers", { supplierCode: "", supplierName: "" }),
    /请填写供应商编码/,
  );
  assert.throws(
    () => validateMasterDataPayload("carriers", { carrierCode: "CAR-001" }),
    /请填写承运商名称/,
  );
  assert.throws(
    () => validateMasterDataPayload("warehouses", { warehouseName: "运营工厂保税仓" }),
    /请填写仓库编码/,
  );
  assert.throws(
    () => validateMasterDataPayload("storage-locations", { locationCode: "A-01", locationName: "A 区" }),
    /请选择所属仓库/,
  );
  assert.throws(
    () => validateMasterDataPayload("batch-codes", { batchName: "进口批次" }),
    /请填写批次号/,
  );
});

test("validateMasterDataPayload normalizes booleans and optional dates", () => {
  const supplier = validateMasterDataPayload("suppliers", {
    supplierCode: "SUP-001",
    supplierName: "海外演示前驱原料甲供应商",
    isBondedMaterialSupplier: "是",
  });
  assert.equal(supplier.isBondedMaterialSupplier, true);

  const batch = validateMasterDataPayload("batch-codes", {
    batchCode: "BATCH-001",
    batchName: "进口演示前驱原料甲批次",
    productionDate: "2026-06-01",
    receivedDate: "",
  });
  assert.ok(batch.productionDate instanceof Date);
  assert.equal(batch.receivedDate, null);
});

test("buildMasterDataListWhere supports keyword and common filters", () => {
  const url = new URL("http://localhost/api/v1/suppliers?keyword=镍&supplierType=境外供应商&status=启用&bondedFlag=true");
  const where = buildMasterDataListWhere("suppliers", url);

  assert.equal(where.deletedAt, null);
  assert.equal(where.supplierType, "境外供应商");
  assert.equal(where.status, "启用");
  assert.equal(where.isBondedMaterialSupplier, true);
  assert.ok(Array.isArray(where.OR));
});
