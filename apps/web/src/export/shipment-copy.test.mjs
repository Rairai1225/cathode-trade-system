import assert from "node:assert/strict";
import test from "node:test";
import { getShipmentCopy, recordedExportDateLabel } from "./shipment-copy.mjs";
import { firstCaseDeliveryView, firstCaseName } from "./first-case-display.mjs";
import { collectExportInventoryMovements, getCustomerLabel, getProjectLabel, getProductItemLabel } from "./export-utils.mjs";
import { formatQualitySummary } from "../quality-inspections/quality-inspection-utils.mjs";
import catalog from "../i18n/catalog-trade.mjs";
import productionCatalog from "../i18n/catalog-production.mjs";
import { registerCatalogs, translateUI } from "../i18n/locale.mjs";

registerCatalogs(catalog, productionCatalog);

test("shipment titles, links and explanations follow the delivery method in all three languages", () => {
  const links = { domestic: "查看该境内交付单", direct: "查看该出口单", unknown: "查看该出货单" };
  for (const [kind, link] of Object.entries(links)) {
    const copy = getShipmentCopy(kind);
    assert.equal(copy.link, link);
    for (const value of Object.values(copy)) {
      assert.equal(translateUI(value, "zh-CN"), value);
      for (const locale of ["en", "ja"]) assert.notEqual(translateUI(value, locale), value);
    }
  }
  assert.equal(getShipmentCopy("future_type"), getShipmentCopy("unknown"));
  assert.equal(getShipmentCopy(undefined), getShipmentCopy("unknown"));
});

test("domestic handovers, direct exports and unclassified records use the appropriate evidence", () => {
  const domestic = getShipmentCopy("domestic");
  assert.equal(domestic.destination, "境内收货方或地点");
  assert.equal(domestic.routeDestination, "路线交接地点");
  assert.equal(domestic.documents, "交接资料状态");
  assert.equal(domestic.logistics, "运输单号");
  assert.match(domestic.documentHelp, /交接凭据/);

  const direct = getShipmentCopy("direct");
  assert.equal(direct.destination, "目的国家/地区");
  assert.match(direct.documentHelp, /提单/);
  assert.equal(recordedExportDateLabel({ shipmentKind: "direct" }), "台账登记的出口日期");
  assert.equal(getShipmentCopy("unknown").destination, "交付目的地");

  for (const shipmentKind of ["domestic", "unknown", undefined]) {
    assert.equal(recordedExportDateLabel({ shipmentKind, outboundDate: "2026-10-24" }), null);
    const historicalLabel = recordedExportDateLabel({ shipmentKind, actualExportDate: "2026-10-25" });
    assert.equal(historicalLabel, "原单登记的出口日期");
    for (const locale of ["en", "ja"]) assert.notEqual(translateUI(historicalLabel, locale), historicalLabel);
  }
});

test("the first handbook demo localizes only the original sample labels, leaving records and quantities intact", () => {
  const batch = {
    manualId: "case-f01-manual", exportBatchNo: "CASE-F01-DEL-B",
    project: { code: "CASE-F01-PROJECT", name: "首册方案 · 三元正极两段加工演练" },
    customer: { code: "CASE-F01-BUY", name: "案例境外采购方" },
    buyerName: "案例境外采购方", destinationCountryOrRegion: "案例境内收货工厂",
    remark: "模拟本环节交接，客户后续出口未验。",
    customsConfirmedBy: { id: "demo-user-customs", name: "关务岗" },
    salesOrderExportRoute: { routeNo: "CASE-F01-TRANSFER", routeName: "演练选定分支 · 境内结转交付",
      tradeTerm: "按案例交接约定", destinationCountry: "案例境内交接点" },
    items: [{ id: "line", productItem: { code: "CASE-F01-CAM", name: "案例三元正极成品" },
      inventoryMovement: { quantity: 125, unit: "kg" } }],
  };
  const source = structuredClone(batch);
  assert.equal(firstCaseDeliveryView(batch, "zh-CN"), batch);
  for (const [locale, buyer, receiver] of [
    ["en", "Demo overseas buyer", "Demo receiving plant in China"],
    ["ja", "架空の海外購入者", "架空の中国国内の納入先工場"],
  ]) {
    const view = firstCaseDeliveryView(batch, locale);
    assert.equal(view.buyerName, buyer);
    assert.equal(view.destinationCountryOrRegion, receiver);
    assert.equal(getCustomerLabel(batch.customer, locale), "CASE-F01-BUY / " + buyer);
    assert.ok(getProjectLabel(batch.project, locale).startsWith("CASE-F01-PROJECT / "));
    assert.ok(!getProjectLabel(batch.project, locale).includes(batch.project.name));
    for (const field of ["routeName", "tradeTerm", "destinationCountry"]) {
      assert.notEqual(view.salesOrderExportRoute[field], batch.salesOrderExportRoute[field]);
    }
    assert.notEqual(view.remark, batch.remark);
    assert.notEqual(view.customsConfirmedBy.name, batch.customsConfirmedBy.name);
    const [movement] = collectExportInventoryMovements(view, locale);
    assert.equal(movement.itemName, getProductItemLabel(batch.items[0].productItem, locale));
    assert.ok(movement.itemName.startsWith("CASE-F01-CAM / "));
    assert.ok(!movement.itemName.includes(batch.items[0].productItem.name));
    assert.equal(movement.quantity, 125);
    assert.equal(movement.unit, "kg");
    const otherBatch = { ...batch, manualId: "another-handbook" };
    assert.equal(firstCaseDeliveryView(otherBatch, locale), otherBatch);
    const otherCustomer = { ...batch.customer, code: "OTHER" };
    assert.equal(firstCaseName(otherCustomer.code, otherCustomer.name, locale), otherCustomer.name);
    const edited = { ...batch, buyerName: "自定义买方", remark: "Case note / 自填备注",
      customsConfirmedBy: { id: "another-user", name: "关务岗" } };
    const editedView = firstCaseDeliveryView(edited, locale);
    assert.equal(editedView.buyerName, edited.buyerName);
    assert.equal(editedView.remark, edited.remark);
    assert.equal(editedView.customsConfirmedBy, edited.customsConfirmedBy);
    const reportNo = "用户报告-123";
    const quality = formatQualitySummary({ reportNo, qualityConclusion: "合格", releaseStatus: "已放行" }, locale);
    assert.equal(quality.label, [reportNo, translateUI("合格", locale), translateUI("已放行", locale)].join(" / "));
  }
  assert.deepEqual(batch, source);
});
