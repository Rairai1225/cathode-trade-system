import test from "node:test";
import assert from "node:assert/strict";
import { productionReview, nickelTrial } from "./production-review.mjs";

const standard = { id: "c", manualId: "m", productItemId: "p", materialId: "a", declaredUnitConsumption: 1.9, material: { unit: "kg" } };
const input = { itemKind: "material", materialId: "a", inputQuantity: 0.01, unit: "吨", inventoryMovementId: "i" };
const output = { productItemId: "p", outputQuantity: 5000, unit: "g", productItem: { unit: "kg" }, inventoryMovementId: "o" };
const record = { consumptionId: "c", manualId: "m", status: "已确认", customsConfirmStatus: "已确认", inputItems: [input], outputItems: [output] };
const calculate = (changes) => productionReview(standard, { ...record, ...changes });

test("reads recorded posted amounts and normalizes compatible units before division", () => {
  const review = calculate();
  assert.equal(review.inputQuantity, 10);
  assert.equal(review.outputQuantity, 5);
  assert.equal(review.actual, 2);
  assert.ok(Math.abs(review.difference - 0.1) < 1e-10);
  assert.equal(productionReview({ ...standard, declaredUnitConsumption: null }, record).difference, null);
  assert.equal(productionReview({ ...standard, declaredUnitConsumption: null }, record).actual, 2);
});

test("blocks unlinked versions, mixed outputs, invalid units, cancelled and unposted records", () => {
  for (const changes of [
    { consumptionId: "earlier" }, { manualId: "other" }, { status: "异常" }, { customsConfirmStatus: "待确认" },
    { outputItems: [output, { ...output, productItemId: "other" }] }, { outputItems: [] },
    { inputItems: [{ ...input, unit: "件" }] }, { inputItems: [{ ...input, inventoryMovementId: null }] },
    { outputItems: [{ ...output, outputQuantity: 0 }] }, { outputItems: [{ ...output, unit: "" }] },
    { inputItems: [{ ...input, materialId: null, productItemId: "intermediate", itemKind: "product_item" }] },
  ]) {
    assert.equal(calculate(changes).actual, null);
    assert.ok(calculate(changes).issues.length > 0);
  }
  const additional = calculate({ inputItems: [input, { ...input, materialId: "another" }] });
  assert.equal(additional.inputQuantity, 10);
});

test("element trial requires an explicit basis, numeric assay and mass units", () => {
  const review = calculate();
  const sample = { measuredValue: "25", unit: "%" };
  const water = { measuredValue: "10", unit: "%" };
  assert.equal(nickelTrial(review, sample, "wet", water), 2.5);
  assert.equal(nickelTrial(review, sample, "dry", water), 2.25);
  assert.equal(nickelTrial(calculate({ outputItems: [] }), sample, "wet"), 2.5);
  for (const args of [
    [review, sample, "", water], [review, sample, "dry", null],
    [review, { measuredValue: "≤25", unit: "%" }, "wet"], [review, { measuredValue: null, unit: "%" }, "wet"],
    [review, { measuredValue: "105", unit: "%" }, "wet"], [review, { measuredValue: 25, unit: "ppm" }, "wet"],
    [review, { ...sample, itemName: "镍元素含量（原样基）" }, "dry", water],
    [{ ...review, inputUnit: "件" }, sample, "wet"], [calculate({ consumptionId: "other" }), sample, "wet"],
  ]) assert.equal(nickelTrial(...args), null);
});
