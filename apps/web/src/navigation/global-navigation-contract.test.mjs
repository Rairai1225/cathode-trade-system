import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const appSource = readFileSync(new URL("../App.jsx", import.meta.url), "utf8");
const componentSource = readFileSync(new URL("./GlobalNavigation.jsx", import.meta.url), "utf8");
const stateSource = readFileSync(new URL("./single-window-navigation-state.mjs", import.meta.url), "utf8");
const styleSource = readFileSync(new URL("./GlobalNavigation.css", import.meta.url), "utf8");
const chromeSource = readFileSync(new URL("../layout/workspace-chrome.css", import.meta.url), "utf8");

test("App delegates navigation without legacy persisted expansion state", () => {
  assert.match(appSource, /useSingleWindowNavigation/);
  assert.match(appSource, /<GlobalNavigation/);
  assert.match(appSource, /currentPageTitle = canViewCurrentRoute \? currentItem\.label : "无权限访问"/);
  assert.match(appSource, /<main className="content-area" ref=\{contentRef\} tabIndex="-1">/);
  assert.doesNotMatch(appSource, /SIDEBAR_EXPANDED_SECTIONS_STORAGE_KEY/);
  assert.doesNotMatch(appSource, /localStorage/);
  assert.doesNotMatch(appSource, /getUnauthorizedMessage/);
});

test("navigation component contains current, focus, inert, and isolated scroll contracts", () => {
  assert.match(componentSource, /aria-current=\{isCurrent \? "page" : undefined\}/);
  assert.match(componentSource, /workspace\.inert = true/);
  assert.match(componentSource, /workspace\.inert = false/);
  assert.match(componentSource, /event\.key === "Escape"/);
  assert.match(componentSource, /event\.key !== "Tab"/);
  assert.match(componentSource, /document\.body\.style\.overflow = "hidden"/);
  assert.match(componentSource, /contentRef\.current/);
  assert.match(componentSource, /triggerRef\.current/);
  assert.match(componentSource, /container\.scrollTop/);
  assert.doesNotMatch(componentSource, /scrollIntoView/);
  assert.doesNotMatch(componentSource, /localStorage|sessionStorage/);
  assert.doesNotMatch(stateSource, /localStorage|sessionStorage/);
});

test("local CSS is namespaced and preserves responsive, target, and motion gates", () => {
  assert.match(styleSource, /grid-template-columns: 248px minmax\(0, 1fr\)/);
  assert.match(styleSource, /@media \(max-width: 860px\)/);
  assert.match(styleSource, /min-height: 44px/);
  assert.match(styleSource, /width: 44px/);
  assert.match(styleSource, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(styleSource, /(^|\n)\s*(body|html|button|a|h1|:root)(\s|,|\{)/);
  assert.doesNotMatch(styleSource, /(^|\n)\s*\.(sidebar|workspace|topbar|nav-item)(\s|,|\{)/);
  assert.doesNotMatch(styleSource, /:root|!important|url\(/);
});

test("the mobile drawer is immediately focusable on open and the toolbar respects reduced transparency", () => {
  const mobileDrawer = styleSource.slice(styleSource.indexOf("@media (max-width: 860px)"));
  assert.match(mobileDrawer, /\.global-navigation-sidebar\s*\{[^}]*display: none/);
  assert.match(mobileDrawer, /\.global-navigation-sidebar--open\s*\{[^}]*display: flex/);
  assert.doesNotMatch(mobileDrawer, /visibility:\s*hidden|transition:[^;]*visibility/);
  assert.match(chromeSource, /prefers-reduced-transparency: reduce/);
  assert.match(chromeSource, /backdrop-filter: none/);
});
