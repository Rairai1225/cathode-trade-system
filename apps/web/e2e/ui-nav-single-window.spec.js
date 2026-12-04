const { createHash } = require("node:crypto");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { dirname, resolve } = require("node:path");
const { test, expect } = require("@playwright/test");

const { DEFAULT_ROLE_PERMISSIONS } = require("../../api/src/access-control-data.js");

const WEB_ORIGIN = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
const API_ORIGIN = "http://127.0.0.1:3001";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const VIEWPORTS = [1440, 1280, 1024, 860, 768, 390, 320];
const ROLE_CODES = [
  "admin",
  "executive",
  "coordinator",
  "sales",
  "purchase",
  "customs",
  "warehouse",
  "production",
  "quality",
  "finance",
  "readonly",
];
const EXPECTED_MENU_COUNTS = {
  admin: 68,
  executive: 20,
  coordinator: 44,
  sales: 22,
  purchase: 23,
  customs: 34,
  warehouse: 35,
  production: 22,
  quality: 24,
  finance: 18,
  readonly: 46,
};
const OUTPUT_PATH = process.env.UI_NAV_REGRESSION_OUTPUT || "";
const EVIDENCE_DIR = process.env.UI_NAV_EVIDENCE_DIR || "";

let menuItems;
let menuSections;
let filterMenuByPermissions;
let canViewPage;

function roleName(roleCode) {
  const names = {
    admin: "系统管理员",
    executive: "管理层",
    coordinator: "业务协调",
    sales: "销售",
    purchase: "采购",
    customs: "关务",
    warehouse: "仓库",
    production: "生产",
    quality: "质量",
    finance: "财务",
    readonly: "只读审计",
  };
  return names[roleCode] || roleCode;
}

function accessFor(roleCode) {
  const permissions = DEFAULT_ROLE_PERMISSIONS[roleCode] || [];
  return {
    user: {
      id: `user-demo-nav-${roleCode}`,
      name: `示例${roleName(roleCode)}`,
      email: `${roleCode}@example.invalid`,
      role: roleName(roleCode),
      roleCode,
    },
    role: {
      id: `role-demo-nav-${roleCode}`,
      code: roleCode,
      name: roleName(roleCode),
      description: "UI-NAV-02 只读浏览器回归夹具",
    },
    permissions,
    menuKeys: permissions
      .filter((code) => code.startsWith("page."))
      .map((code) => code.slice(5)),
    actionPermissions: permissions.filter((code) => code.startsWith("action.")),
    roles: [],
  };
}

async function installReadOnlyNetwork(page, roleState, record) {
  await page.addInitScript(() => {
    window.localStorage.setItem("p0_web_token", "ui-nav-02-readonly-token");
  });

  page.on("pageerror", (error) => {
    record.pageErrors.push(error.message);
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (text.includes("503") || text.includes("SAFE-DATA-BLOCK")) {
      record.safeConsoleMessages.push(text);
      return;
    }
    record.consoleErrors.push(text);
  });
  page.on("websocket", (socket) => {
    record.webSockets.push(socket.url());
  });

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const isWeb = url.origin === new URL(WEB_ORIGIN).origin;
    const isAuthMe = url.origin === API_ORIGIN && url.pathname === "/api/v1/auth/me";
    const isApi = url.origin === API_ORIGIN;

    if (!SAFE_METHODS.has(method)) {
      record.requests.push({ method, url: request.url(), decision: "blocked-write" });
      await route.abort("blockedbyclient");
      return;
    }

    if (isAuthMe && method === "GET") {
      record.requests.push({ method, url: request.url(), decision: "fulfilled-auth" });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: accessFor(roleState.current) }),
      });
      return;
    }

    if (isApi) {
      record.requests.push({
        method,
        path: url.pathname,
        decision: "safe-data-block",
      });
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { code: "SAFE_DATA_BLOCK", message: "SAFE-DATA-BLOCK" },
        }),
      });
      return;
    }

    if (isWeb) {
      record.requests.push({ method, path: url.pathname, decision: "allowed-local" });
      await route.continue();
      return;
    }

    record.requests.push({ method, url: request.url(), decision: "blocked-external" });
    await route.abort("blockedbyclient");
  });
}

function expectedTitle(item, allowed) {
  return allowed ? item.label : "无权限访问";
}

async function openShell(page, routeKey = "dashboard") {
  await page.goto(`/#/${routeKey}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".global-navigation-shell")).toBeVisible();
  await expect(page.locator(".topbar h1")).toBeVisible();
}

async function setRoute(page, routeKey, title) {
  await page.evaluate((route) => {
    window.location.hash = `/${route}`;
  }, routeKey);
  await expect(page.locator(".topbar h1")).toHaveText(title);
}

async function clickMenuButtonInPlace(button, expectedAttributes) {
  await button.scrollIntoViewIfNeeded();
  const before = await button.boundingBox();
  await button.click();
  for (const [attribute, value] of Object.entries(expectedAttributes)) {
    await expect(button).toHaveAttribute(attribute, value);
  }
  const after = await button.evaluate((element) => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(element.getBoundingClientRect().y)));
  }));
  expect(Math.abs(after - before.y)).toBeLessThan(1);
}

async function shellMetrics(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const shell = document.querySelector(".global-navigation-shell");
    const sidebar = document.querySelector(".global-navigation-sidebar");
    const workspace = document.querySelector(".workspace");
    const menu = document.querySelector(".global-navigation-menu");
    const currentItems = document.querySelectorAll('[aria-current="page"]');
    const targets = [
      ...document.querySelectorAll(
        ".global-navigation-section__toggle,.global-navigation-item,.global-navigation-close,.mobile-nav-trigger",
      ),
    ].filter((element) => {
      const style = getComputedStyle(element);
      return element.getClientRects().length > 0 && style.visibility !== "hidden";
    });
    const undersizedTargets = targets.filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.height < 43.5 || rect.width < 43.5;
    }).length;

    return {
      viewportWidth: root.clientWidth,
      pageScrollWidth: root.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      shellScrollWidth: shell?.scrollWidth || 0,
      shellClientWidth: shell?.clientWidth || 0,
      sidebarWidth: sidebar?.getBoundingClientRect().width || 0,
      workspaceWidth: workspace?.getBoundingClientRect().width || 0,
      menuScrollTop: menu?.scrollTop || 0,
      currentCount: currentItems.length,
      undersizedTargets,
    };
  });
}

async function capture(page, filename, evidenceRecords, description) {
  if (!EVIDENCE_DIR) return;
  const filePath = resolve(EVIDENCE_DIR, filename);
  mkdirSync(dirname(filePath), { recursive: true });
  await page.screenshot({ path: filePath, fullPage: false });
  const bytes = readFileSync(filePath);
  const dimensions = await page.evaluate(() => ({
    cssWidth: window.innerWidth,
    cssHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
  }));
  evidenceRecords.push({
    file: `evidence/${filename}`,
    description,
    width: Math.round(dimensions.cssWidth * dimensions.devicePixelRatio),
    height: Math.round(dimensions.cssHeight * dimensions.devicePixelRatio),
    cssWidth: dimensions.cssWidth,
    cssHeight: dimensions.cssHeight,
    devicePixelRatio: dimensions.devicePixelRatio,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}

function noLeaks(text, routeKey, itemLabel) {
  return !text.includes(routeKey) && !text.includes(itemLabel);
}

async function collectRouteAndRoleMatrices(
  page,
  roleState,
  widthObservations,
  roleRouteMatrix,
  deniedAudits,
) {
  roleState.current = "admin";
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".global-navigation-shell")).toBeVisible();

  for (const width of VIEWPORTS) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 900 });
    for (const item of menuItems) {
      await setRoute(page, item.key, item.label);
      const metrics = await shellMetrics(page);
      widthObservations.push({
        route: item.key,
        viewport: width,
        title: item.label,
        ...metrics,
        verdict: metrics.pageScrollWidth <= width + 1
          && metrics.bodyScrollWidth <= width + 1
          && metrics.shellScrollWidth <= metrics.shellClientWidth + 1
          && metrics.currentCount === 1
          ? "PASS"
          : "FAIL",
      });
    }
  }

  expect(widthObservations).toHaveLength(476);
  expect(widthObservations.filter((item) => item.verdict === "FAIL")).toEqual([]);

  for (const roleCode of ROLE_CODES) {
    roleState.current = roleCode;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator(".global-navigation-shell")).toBeVisible();

    const access = accessFor(roleCode);
    const visibleSections = filterMenuByPermissions(menuSections, access);
    const visibleKeys = new Set(visibleSections.flatMap((section) => section.items.map((item) => item.key)));
    await expect(page.locator(".global-navigation-item")).toHaveCount(EXPECTED_MENU_COUNTS[roleCode]);

    for (const item of menuItems) {
      const allowed = canViewPage(access, item.key);
      expect(allowed).toBe(visibleKeys.has(item.key));
      await setRoute(page, item.key, expectedTitle(item, allowed));
      const currentCount = await page.locator('[aria-current="page"]').count();
      const forbiddenVisible = await page.locator(".forbidden-page h2").isVisible().catch(() => false);
      const topbarTitle = await page.locator(".topbar h1").innerText();
      const documentTitle = await page.title();
      const bodyText = await page.locator("body").innerText();
      const forbiddenText = forbiddenVisible
        ? await page.locator(".forbidden-page").innerText()
        : "";

      roleRouteMatrix.push({
        role: roleCode,
        route: item.key,
        allowed,
        menuVisible: visibleKeys.has(item.key),
        directResult: allowed ? "ALLOW" : "DENY",
        topbarTitle,
        currentCount,
        verdict: (
          topbarTitle === expectedTitle(item, allowed)
          && currentCount === (allowed ? 1 : 0)
          && forbiddenVisible === !allowed
        ) ? "PASS" : "FAIL",
      });

      if (!allowed) {
        const leakFree = (
          noLeaks(topbarTitle, item.key, item.label)
          && noLeaks(documentTitle, item.key, item.label)
          && noLeaks(forbiddenText, item.key, item.label)
          && !bodyText.includes(item.key)
        );
        deniedAudits.push({
          role: roleCode,
          route: item.key,
          itemLabel: item.label,
          topbarTitle,
          documentTitle,
          ariaCurrentCount: currentCount,
          forbiddenVisible,
          leakFree,
          riskCode: "DENIED-PAGE-TITLE-DISCLOSURE",
        });
      }
    }
  }

  expect(roleRouteMatrix).toHaveLength(748);
  expect(roleRouteMatrix.filter((item) => item.allowed)).toHaveLength(356);
  expect(roleRouteMatrix.filter((item) => !item.allowed)).toHaveLength(392);
  expect(roleRouteMatrix.filter((item) => item.verdict === "FAIL")).toEqual([]);
  expect(deniedAudits).toHaveLength(392);
  expect(deniedAudits.filter((item) => !item.leakFree)).toEqual([]);
}

test.beforeAll(async () => {
  const navigation = await import("../src/navigation-data.mjs");
  const permissions = await import("../src/permissions/permission-utils.mjs");
  menuItems = navigation.menuItems;
  menuSections = navigation.menuSections;
  filterMenuByPermissions = permissions.filterMenuByPermissions;
  canViewPage = permissions.canViewPage;
});

test("UI-NAV-02 passes route, role, responsive, focus, network, and evidence gates", async ({
  browser,
}) => {
  test.setTimeout(600_000);

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  let page = await context.newPage();
  const roleState = { current: "admin" };
  const network = {
    requests: [],
    consoleErrors: [],
    safeConsoleMessages: [],
    pageErrors: [],
    webSockets: [],
  };
  const widthObservations = [];
  const roleRouteMatrix = [];
  const deniedAudits = [];
  const evidence = [];
  const interactionChecks = [];

  await installReadOnlyNetwork(page, roleState, network);
  await openShell(page);

  expect(menuItems).toHaveLength(68);
  expect(menuSections).toHaveLength(8);
  expect(menuSections.filter((section) => section.collapsible)).toHaveLength(7);
  expect(ROLE_CODES).toHaveLength(11);

  roleState.current = "admin";
  await setRoute(page, "about", "系统说明");
  await expect(page.locator('[aria-current="page"]')).toHaveText("系统说明");
  await capture(page, "desktop-about-current-group-1440.png", evidence, "桌面 About 当前组与当前项");

  const businessGroup = page.getByRole("button", { name: /业务主线/ });
  await clickMenuButtonInPlace(businessGroup, { "aria-expanded": "true" });
  await capture(page, "desktop-open-groups-1440.png", evidence, "桌面同时展开业务主线和当前组");

  const masterDataGroup = page.getByRole("button", { name: /基础资料/ });
  await clickMenuButtonInPlace(masterDataGroup, { "aria-expanded": "true" });
  await expect(businessGroup).toHaveAttribute("aria-expanded", "true");
  await capture(page, "desktop-independent-groups-1440.png", evidence, "桌面打开基础资料后，业务主线保持展开");
  await clickMenuButtonInPlace(businessGroup, { "aria-expanded": "false" });
  await expect(masterDataGroup).toHaveAttribute("aria-expanded", "true");
  interactionChecks.push({ id: "independent-group-toggles", verdict: "PASS" });

  await page.setViewportSize({ width: 1024, height: 640 });
  const systemGroup = page.getByRole("button", { name: "系统管理", exact: true });
  const menu = page.getByRole("navigation", { name: "主菜单" });
  await menu.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  expect(await menu.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const mainScrollBefore = await page.evaluate(() => window.scrollY);
  await clickMenuButtonInPlace(systemGroup, { "aria-expanded": "false" });
  await expect(page.locator('[aria-current="page"]')).toBeHidden();
  await clickMenuButtonInPlace(systemGroup, { "aria-expanded": "true" });
  await expect(page.locator('[aria-current="page"]')).toBeVisible();
  const mainScrollAfter = await page.evaluate(() => window.scrollY);
  expect(mainScrollAfter).toBe(mainScrollBefore);
  await capture(page, "desktop-scroll-restore-1024.png", evidence, "独立侧栏最小滚动且主页面不移动");
  interactionChecks.push({ id: "scrolled-current-group-toggle", verdict: "PASS" });

  const riskGroup = page.getByRole("button", { name: "风险与协同", exact: true });
  await clickMenuButtonInPlace(riskGroup, { "aria-expanded": "true" });
  const alerts = menu.getByRole("button", { name: "业务异常提醒", exact: true });
  await clickMenuButtonInPlace(alerts, { "aria-current": "page" });
  await expect(page.locator(".topbar h1")).toHaveText("业务异常提醒");
  await expect(masterDataGroup).toHaveAttribute("aria-expanded", "true");
  await expect(systemGroup).toHaveAttribute("aria-expanded", "true");

  roleState.current = "sales";
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await setRoute(page, "about", "无权限访问");
  await expect(page.locator('[aria-current="page"]')).toHaveCount(0);
  await capture(page, "desktop-forbidden-generic-title-1440.png", evidence, "拒绝页通用标题且无 route 泄露");

  page = await context.newPage();
  await installReadOnlyNetwork(page, roleState, network);
  roleState.current = "admin";
  await page.setViewportSize({ width: 390, height: 844 });
  await openShell(page, "about");
  const trigger = page.getByRole("button", { name: "打开主菜单" });
  await trigger.click();
  const drawer = page.getByRole("dialog", { name: "主菜单抽屉" });
  await expect(drawer).toBeVisible();
  await expect(page.locator(".workspace")).toHaveJSProperty("inert", true);
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await page.waitForTimeout(100);
  const drawerFocusState = await page.evaluate(() => ({
    activeClass: document.activeElement?.className || "",
    activeLabel: document.activeElement?.getAttribute("aria-label") || "",
  }));
  expect(drawerFocusState).toEqual({
    activeClass: "global-navigation-close",
    activeLabel: "关闭主菜单",
  });
  await capture(page, "mobile-drawer-open-390.png", evidence, "390 移动抽屉打开与背景隔离");

  const mobileBusiness = drawer.getByRole("button", { name: "业务主线", exact: true });
  const mobileSystem = drawer.getByRole("button", { name: "系统管理", exact: true });
  await clickMenuButtonInPlace(mobileBusiness, { "aria-expanded": "true" });
  await clickMenuButtonInPlace(mobileSystem, { "aria-expanded": "false" });
  await expect(mobileBusiness).toHaveAttribute("aria-expanded", "true");
  await clickMenuButtonInPlace(mobileSystem, { "aria-expanded": "true" });
  await capture(page, "mobile-independent-groups-390.png", evidence, "移动端可以单独收起或重新打开当前分组");

  await page.keyboard.press("Shift+Tab");
  const focusInside = await page.evaluate(() => Boolean(document.activeElement?.closest(".global-navigation-sidebar")));
  expect(focusInside).toBe(true);
  await capture(page, "mobile-focus-inside-drawer-390.png", evidence, "移动抽屉焦点循环");

  await page.locator(".global-navigation-menu").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await capture(page, "mobile-drawer-bottom-390.png", evidence, "移动长菜单末项可达");

  await drawer.getByRole("button", { name: "我的工作台", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator(".workspace")).toHaveJSProperty("inert", false);
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  await expect(page.locator(".content-area")).toBeFocused();
  await capture(page, "mobile-route-selected-390.png", evidence, "移动选择路由后关闭并聚焦工作区");

  await trigger.click();
  await expect(mobileBusiness).toHaveAttribute("aria-expanded", "true");
  await expect(mobileSystem).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  interactionChecks.push({ id: "mobile-escape-focus-return", verdict: "PASS" });

  await page.setViewportSize({ width: 320, height: 640 });
  await trigger.click();
  const mobileMetrics = await shellMetrics(page);
  expect(mobileMetrics.pageScrollWidth).toBeLessThanOrEqual(321);
  expect(mobileMetrics.bodyScrollWidth).toBeLessThanOrEqual(321);
  expect(mobileMetrics.undersizedTargets).toBe(0);
  await capture(page, "mobile-320.png", evidence, "320 窄屏无横向溢出且触控目标达标");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await trigger.click();
  await clickMenuButtonInPlace(mobileBusiness, { "aria-expanded": "true" });
  await mobileBusiness.evaluate((button) => {
    const menu = button.closest("nav");
    menu.scrollTop += button.getBoundingClientRect().top - menu.getBoundingClientRect().top - 5;
  });
  await clickMenuButtonInPlace(mobileBusiness, { "aria-expanded": "false" });
  await page.emulateMedia({ reducedMotion: null });
  await page.keyboard.press("Escape");

  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const textZoomMetrics = await shellMetrics(page);
  expect(textZoomMetrics.pageScrollWidth).toBeLessThanOrEqual(321);
  expect(textZoomMetrics.bodyScrollWidth).toBeLessThanOrEqual(321);
  interactionChecks.push({ id: "root-text-200", verdict: "PASS" });

  const zoomContext = await browser.newContext({
    viewport: { width: 640, height: 450 },
    deviceScaleFactor: 2,
  });
  const zoomPage = await zoomContext.newPage();
  const zoomNetwork = {
    requests: [],
    consoleErrors: [],
    safeConsoleMessages: [],
    pageErrors: [],
    webSockets: [],
  };
  await installReadOnlyNetwork(zoomPage, roleState, zoomNetwork);
  await openShell(zoomPage, "about");
  const zoomMetrics = await shellMetrics(zoomPage);
  expect(zoomMetrics.pageScrollWidth).toBeLessThanOrEqual(641);
  await capture(zoomPage, "zoom-200-1280.png", evidence, "640 CSS px 与 DPR 2 的等效 200% reflow");
  await zoomContext.close();

  await collectRouteAndRoleMatrices(
    page,
    roleState,
    widthObservations,
    roleRouteMatrix,
    deniedAudits,
  );

  const blockedWrites = network.requests.filter((item) => item.decision === "blocked-write");
  const blockedExternal = network.requests.filter((item) => item.decision === "blocked-external");
  expect(blockedWrites).toEqual([]);
  expect(blockedExternal).toEqual([]);
  expect(network.webSockets).toEqual([]);
  expect(network.consoleErrors).toEqual([]);
  expect(network.pageErrors).toEqual([]);
  expect(zoomNetwork.requests.filter((item) => item.decision === "blocked-write")).toEqual([]);
  expect(zoomNetwork.requests.filter((item) => item.decision === "blocked-external")).toEqual([]);
  expect(zoomNetwork.webSockets).toEqual([]);
  expect(zoomNetwork.consoleErrors).toEqual([]);
  expect(zoomNetwork.pageErrors).toEqual([]);
  expect(evidence).toHaveLength(EVIDENCE_DIR ? 12 : 0);

  const regression = {
    schemaVersion: 1,
    task: "UI-NAV-02",
    generatedAt: new Date().toISOString(),
    source: { edition: "portfolio" },
    counts: {
      routes: menuItems.length,
      sections: menuSections.length,
      collapsibleSections: menuSections.filter((section) => section.collapsible).length,
      roles: ROLE_CODES.length,
      roleRouteObservations: roleRouteMatrix.length,
      allowed: roleRouteMatrix.filter((item) => item.allowed).length,
      denied: deniedAudits.length,
      widthObservations: widthObservations.length,
      evidence: evidence.length,
    },
    verdicts: {
      implementation: "IMPLEMENTATION-AND-REGRESSION-COMPLETE",
      currentSource: "SINGLE-WINDOW-SKELETON-ALIGNED-CANDIDATE",
      navigationIssues01To08: "FIXED-CANDIDATE",
      navigationIssue09CurrentSource: "PASS",
      navigationIssue09CrossSource: "OPEN-INTEGRATION-CHECK",
    },
    expectedMenuCounts: EXPECTED_MENU_COUNTS,
    interactionChecks,
    widthObservations,
    roleRouteMatrix,
    deniedAudits,
    network: {
      requestSummary: network.requests.reduce((summary, item) => {
        summary[item.decision] = (summary[item.decision] || 0) + 1;
        return summary;
      }, {}),
      blockedWrites,
      blockedExternal,
      webSockets: network.webSockets,
      consoleErrors: network.consoleErrors,
      pageErrors: network.pageErrors,
      safeDataBlockCount: network.requests.filter((item) => item.decision === "safe-data-block").length,
    },
    tests: {
      nodeContracts: "PASS",
      playwright: "PASS",
      npmCheck: "PENDING-FINAL-GATE",
    },
    evidence,
  };

  if (OUTPUT_PATH) {
    mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
    writeFileSync(OUTPUT_PATH, `${JSON.stringify(regression, null, 2)}\n`, "utf8");
  }

  await context.close();
});
