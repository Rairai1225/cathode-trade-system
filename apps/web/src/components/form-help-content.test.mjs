import assert from "node:assert/strict";
import test from "node:test";

import { fieldPlaceholders, formHelpText } from "./form-help-content.mjs";

test("form help content covers P0 code examples", () => {
  assert.equal(fieldPlaceholders.customerCode, "例如 CUS-202606-001");
  assert.equal(fieldPlaceholders.projectCode, "例如 PRJ-202606-001");
  assert.equal(fieldPlaceholders.manualNo.includes("MAN-202606-001"), true);
  assert.equal(fieldPlaceholders.materialCode, "例如 MAT-202606-001");
  assert.equal(fieldPlaceholders.productItemCode, "例如 ITEM-202606-001");
});

test("form help content covers key business explanations", () => {
  const requiredKeys = [
    "declaredConsumption",
    "netConsumption",
    "processLoss",
    "visibleLossRate",
    "invisibleLossRate",
    "lossReason",
    "operatingEnterprise",
    "processingEnterprise",
    "routeTemplate",
    "routeStep",
    "taskTitle",
    "completionNote",
    "riskDescription",
    "mitigationAction",
    "dictionaryCategory",
    "dictionaryValue",
  ];

  for (const key of requiredKeys) {
    assert.equal(typeof formHelpText[key], "string");
    assert.ok(formHelpText[key].length > 8, `${key} should have a useful explanation`);
  }
});

test("product item form help explains material type, particle type and export product", () => {
  assert.match(formHelpText.productItemType, /前驱体/);
  assert.match(formHelpText.productItemType, /最终出口成品/);
  assert.match(formHelpText.particleType, /大颗粒/);
  assert.match(formHelpText.particleType, /小颗粒/);
  assert.match(formHelpText.particleType, /混合物料/);
  assert.match(formHelpText.exportProduct, /最终用于对外出口报关/);
  assert.match(formHelpText.exportProduct, /前驱体/);
  assert.match(formHelpText.exportProduct, /大\/小颗粒烧结成品/);
});
