import assert from "node:assert/strict";
import test from "node:test";

import { businessEnums, itemTypes, legacyItemTypes } from "./business-enums.js";

test("item types use P0 product and intermediate item business wording", () => {
  assert.deepEqual(itemTypes, [
    "前驱体",
    "大颗粒烧结成品",
    "小颗粒烧结成品",
    "最终出口成品",
    "其他中间物",
  ]);
  assert.deepEqual(businessEnums.itemTypes, itemTypes);
});

test("legacy item types are kept for seed compatibility but not enabled by default", () => {
  assert.deepEqual(legacyItemTypes, [
    "成品",
    "中间品",
    "烧结成品",
    "最终混合成品",
    "其他",
  ]);
});
