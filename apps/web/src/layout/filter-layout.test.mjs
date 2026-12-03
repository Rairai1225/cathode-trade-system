import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

function getRule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = styles.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  return match?.[1] || "";
}

test("filter rows share column tracks and retain space between fields", () => {
  const rule = getRule(".filter-form");

  assert.match(rule, /display:\s*grid;/);
  assert.match(rule, /repeat\(auto-fit, minmax\(min\(13rem, 100%\), 1fr\)\)/);
  assert.match(rule, /gap:\s*16px 18px/);
  assert.match(rule, /max-width:\s*100%;/);
  assert.match(rule, /min-width:\s*0;/);
});

test("filter labels can fit their column at narrow widths", () => {
  const rule = getRule(".filter-form label");

  assert.match(rule, /min-width:\s*0;/);
});

test("filter inputs and selects can shrink inside wrapped filter fields", () => {
  const rule = styles.match(/\.filter-form input,\s*\.filter-form select\s*\{([\s\S]*?)\}/)?.[1] || "";

  assert.match(rule, /max-width:\s*100%;/);
  assert.match(rule, /min-width:\s*0;/);
  assert.match(rule, /width:\s*100%;/);
});

test("filter buttons stay separated from filter fields", () => {
  const rule = getRule(".filter-form > button");

  assert.match(rule, /justify-self:\s*start;/);
  assert.match(rule, /min-height:\s*44px;/);
  assert.match(rule, /min-width:\s*104px;/);
});
