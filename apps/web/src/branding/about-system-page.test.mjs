import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const jsxUrl = new URL("./AboutSystemPage.jsx", import.meta.url);
const cssUrl = new URL("./AboutSystemPage.css", import.meta.url);
const [jsx, css, modal] = await Promise.all([
  readFile(jsxUrl, "utf8"),
  readFile(cssUrl, "utf8"),
  readFile(new URL("./AboutSystemModal.jsx", import.meta.url), "utf8"),
]);

const oldGlobalClasses = [
  "detail-page",
  "page-heading",
  "module-surface",
  "status-badge",
  "about-system-page",
  "about-system-body",
  "about-system-hero",
  "about-system-grid",
  "about-capability-list",
  "about-boundary",
  "about-trial",
  "about-trial-docs",
  "about-contribution",
];

function luminance(hex) {
  const channels = hex
    .replace("#", "")
    .match(/../g)
    .map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) =>
      channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4,
    );

  return (
    0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  );
}

function contrastRatio(first, second) {
  const light = Math.max(luminance(first), luminance(second));
  const dark = Math.min(luminance(first), luminance(second));
  return (light + 0.05) / (dark + 0.05);
}

test("About page uses only the page-local namespace", () => {
  assert.match(jsx, /import "\.\/AboutSystemPage\.css";/);
  assert.match(jsx, /className="about-system-pilot"/);

  for (const className of oldGlobalClasses) {
    assert.doesNotMatch(
      jsx,
      new RegExp(`className=["'][^"']*\\b${className}\\b`),
      `legacy global class remains: ${className}`,
    );
  }

  const classValues = [...jsx.matchAll(/className="([^"]+)"/g)].flatMap(
    (match) => match[1].split(/\s+/),
  );
  assert.ok(classValues.length > 0);
  assert.ok(
    classValues.every((className) => className.startsWith("about-system-pilot")),
  );
});

test("About page keeps a semantic, read-only information hierarchy", () => {
  assert.equal((jsx.match(/<h1\b/g) || []).length, 1);
  assert.ok((jsx.match(/<h2\b/g) || []).length >= 5);
  for (const view of [jsx, modal]) {
    assert.match(view, /<FirstUseGuides \/>/);
    assert.match(view, /about.positioning/);
    assert.match(view, /about.goal/);
    assert.match(view, /about.contribution/);
    assert.doesNotMatch(view, />\s*\{document.href\}\s*</);
    assert.doesNotMatch(view, /<(input|select|textarea)\b/);
  }
  assert.match(jsx, /现场扫码和打印标签需要配套的手持终端和打印机/);
  assert.match(jsx, /getBrandingBoundaryText\(\)/);
  assert.match(jsx, /getP1TrialBoundaryText\(\)/);
});

test("Page-local CSS does not introduce global or motion side effects", () => {
  assert.doesNotMatch(css, /(^|[,{]\s*)(:root|html|body)(?=[\s,{.:#[])/m);
  assert.doesNotMatch(css, /\*/);
  assert.doesNotMatch(css, /!important/);
  assert.doesNotMatch(css, /@font-face|@keyframes|@media\s+print/);
  assert.doesNotMatch(css, /\b(transition|animation|transform)\s*:/);
  assert.doesNotMatch(css, /backdrop-filter|filter\s*:\s*blur|url\s*\(/);
  assert.match(css, /@media \(max-width: 768px\)/);
  assert.match(css, /@media \(max-width: 480px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /--about-pilot-/);
});

test("Page-local text and fact boundaries meet the planned contrast floor", () => {
  assert.ok(contrastRatio("#243238", "#f8f5ef") >= 4.5);
  assert.ok(contrastRatio("#607078", "#fffefb") >= 4.5);
  assert.ok(contrastRatio("#174f7c", "#fffefb") >= 3);
  assert.ok(contrastRatio("#7c8888", "#fffefb") >= 3);
  assert.ok(contrastRatio("#a15c00", "#fffefb") >= 4.5);
});
