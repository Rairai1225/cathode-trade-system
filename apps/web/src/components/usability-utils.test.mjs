import assert from "node:assert/strict";
import test from "node:test";

import {
  buildYearMonthPart,
  generateBusinessCode,
  generateNextBusinessCode,
  getCodePrefixByModule,
} from "./usability-utils.mjs";

test("buildYearMonthPart formats year and month for business codes", () => {
  assert.equal(buildYearMonthPart(new Date("2026-06-04T00:00:00Z")), "202606");
});

test("getCodePrefixByModule maps P0 modules to readable prefixes", () => {
  assert.equal(getCodePrefixByModule("customers"), "CUS");
  assert.equal(getCodePrefixByModule("projects"), "PRJ");
  assert.equal(getCodePrefixByModule("manuals"), "MAN");
  assert.equal(getCodePrefixByModule("materials"), "MAT");
  assert.equal(getCodePrefixByModule("productItems"), "ITEM");
});

test("generateBusinessCode delegates to monthly next code format", () => {
  const code = generateBusinessCode("ITEM", ["ITEM-202606-001", "ITEM-202606-009"], new Date("2026-06-04T00:00:00Z"));

  assert.equal(code, "ITEM-202606-010");
});

test("generateNextBusinessCode creates first monthly code when no existing code matches", () => {
  const code = generateNextBusinessCode("CUS", ["CUS-202605-009"], new Date("2026-06-03T00:00:00Z"));

  assert.equal(code, "CUS-202606-001");
});

test("generateNextBusinessCode increments the largest matching monthly sequence", () => {
  const code = generateNextBusinessCode(
    "PRJ",
    ["PRJ-202606-001", "PRJ-202606-007", "PRJ-202606-002", "PRJ-202605-020"],
    new Date("2026-06-03T00:00:00Z"),
  );

  assert.equal(code, "PRJ-202606-008");
});

test("generateNextBusinessCode ignores unrelated or malformed codes", () => {
  const code = generateNextBusinessCode(
    "MAT",
    ["CUS-202606-099", "MAT-202606-ABC", "MAT-202606-004"],
    new Date("2026-06-03T00:00:00Z"),
  );

  assert.equal(code, "MAT-202606-005");
});
