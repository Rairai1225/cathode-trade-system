import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { menuSections } from "../navigation-data.mjs";
import common from "./common.mjs";

const files = readdirSync(new URL(".", import.meta.url)).filter(file => /^catalog-.*\.mjs$/.test(file) && !file.endsWith(".test.mjs"));
const catalogs = await Promise.all(files.map(async file => (await import("./"+file)).default));
const entries = Object.assign({}, ...catalogs, common);

test("every formal navigation label and operating guide has both display languages", () => {
  const labels = menuSections.flatMap(section => section.items.map(item => item.label));
  const guides = Object.values(pageGuideContent).flatMap(guide => Object.values(guide));
  for (const text of [...labels,...guides]) {
    if (typeof text !== "string" || !/\p{Script=Han}/u.test(text)) continue;
    assert.equal(entries[text]?.length,2,text);
  }
});

test("translated messages retain the full set of domain parameters", () => {
  const slots = value => [...new Set(value.match(/\{\d+\}/g)||[])].sort();
  for (const [source, pair] of Object.entries(entries)) {
    for (const text of pair) {
      assert.ok(text.trim(),source);
      assert.deepEqual(slots(text),slots(source),source);
    }
  }
});
