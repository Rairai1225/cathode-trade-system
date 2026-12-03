import assert from "node:assert/strict";
import test from "node:test";
import { getShipmentCopy } from "./shipment-copy.mjs";
import catalog from "../i18n/catalog-trade.mjs";
import { registerCatalogs, translateUI } from "../i18n/locale.mjs";

registerCatalogs(catalog);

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
