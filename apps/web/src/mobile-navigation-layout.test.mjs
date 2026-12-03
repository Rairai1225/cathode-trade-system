import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";

import { menuItems, menuSections } from "./navigation-data.mjs";
import { filterMenuByPermissions } from "./permissions/permission-utils.mjs";

const require = createRequire(import.meta.url);
const { DEFAULT_ROLE_PERMISSIONS } = require("../../api/src/access-control-data.js");
const appSource = readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
const componentSource = readFileSync(new URL("./navigation/GlobalNavigation.jsx", import.meta.url), "utf8");
const styleSource = readFileSync(new URL("./navigation/GlobalNavigation.css", import.meta.url), "utf8");

const expectedMenuCounts = {
  admin: 68,
  coordinator: 44,
  sales: 22,
  customs: 34,
  finance: 18,
  warehouse: 35,
  executive: 20,
  quality: 24,
  production: 22,
  purchase: 23,
  readonly: 46,
};

function access(roleCode) {
  const permissions = DEFAULT_ROLE_PERMISSIONS[roleCode] || [];
  return {
    role: { code: roleCode, name: roleCode },
    permissions,
    menuKeys: permissions.filter((code) => code.startsWith("page.")).map((code) => code.slice(5)),
    actionPermissions: permissions.filter((code) => code.startsWith("action.")),
  };
}

test("mobile drawer source includes controls, close paths, focus, and scroll restoration", () => {
  assert.match(appSource, /aria-controls="primary-navigation-drawer"/);
  assert.match(appSource, /aria-expanded=\{navigation\.drawerOpen\}/);
  assert.match(appSource, /aria-label="打开主菜单"/);
  assert.match(componentSource, /aria-label="关闭主菜单"/);
  assert.match(componentSource, /global-navigation-overlay/);
  assert.match(componentSource, /event\.key === "Escape"/);
  assert.match(componentSource, /document\.body\.style\.overflow = "hidden"/);
  assert.match(componentSource, /document\.body\.style\.overflow = previousBodyOverflowRef\.current/);
  assert.match(componentSource, /closeButtonRef\.current\?\.focus\(\)/);
  assert.match(componentSource, /triggerRef\.current/);
  assert.match(componentSource, /navigateFromMenu\(item\.key\)/);
  assert.match(componentSource, /workspace\.inert = true/);
  assert.match(componentSource, /container\.scrollTop/);
});

test("mobile CSS uses a fixed drawer instead of the old horizontal menu grid", () => {
  const mobileBlock = styleSource.slice(styleSource.indexOf("@media (max-width: 860px)"));
  assert.match(mobileBlock, /position: fixed/);
  assert.match(mobileBlock, /transform: translateX\(-100%\)/);
  assert.match(mobileBlock, /width: min\(320px, calc\(100vw - 32px\)\)/);
  assert.match(mobileBlock, /\.global-navigation-sidebar--open/);
  assert.match(mobileBlock, /\.global-navigation-overlay/);
  assert.match(styleSource, /white-space: normal/);
  assert.doesNotMatch(mobileBlock, /grid-auto-flow: column/);
  assert.match(styleSource, /@media \(prefers-reduced-motion: reduce\)/);
});

test("all 68 menu entries and eleven role visibility counts remain unchanged", () => {
  assert.equal(menuItems.length, 68);
  for (const [roleCode, expectedCount] of Object.entries(expectedMenuCounts)) {
    const count = filterMenuByPermissions(menuSections, access(roleCode)).flatMap((section) => section.items).length;
    assert.equal(count, expectedCount, `${roleCode} menu count`);
  }
});
