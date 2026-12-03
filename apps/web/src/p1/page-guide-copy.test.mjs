import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const pageFiles = {
  manualBalance: new URL("./ManualBalancePage.jsx", import.meta.url),
  importBatch: new URL("./ImportBatchPage.jsx", import.meta.url),
  inventoryMovement: new URL("./InventoryMovementPage.jsx", import.meta.url),
};

function readPage(key) {
  return readFileSync(pageFiles[key], "utf8");
}

test("P1 manual balance page explains current calculation boundary", () => {
  const source = readPage("manualBalance");
  assert.match(source, /结果汇总/);
  assert.match(source, /进口批次和库存流水为基础/);
  assert.match(source, /外发加工、生产投入产出、出口批次和业务异常提醒页面已开放/);
  assert.match(source, /独立看板实时计算/);
});

test("P1 import batch page explains roles and inventory impact", () => {
  const source = readPage("importBatch");
  assert.match(source, /业务动作/);
  assert.match(source, /采购可先录入批次/);
  assert.match(source, /关务确认报关/);
  assert.match(source, /仓库确认入库/);
  assert.match(source, /确认入库会生成进口入库库存流水并重算手册余额/);
});

test("P1 inventory movement page explains adjustment-only manual entry", () => {
  const source = readPage("inventoryMovement");
  assert.match(source, /结果汇总/);
  assert.match(source, /手工新增仅限调整且必须填写原因/);
  assert.match(source, /进口批次、外发加工、生产关务确认和出口出库确认动作生成/);
});
