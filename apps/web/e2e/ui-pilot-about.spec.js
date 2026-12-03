const { test, expect } = require("@playwright/test");

const WEB_ORIGIN = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
const API_ORIGIN = "http://127.0.0.1:3001";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const VIEWPORTS = [1440, 1280, 1024, 860, 768, 390];

function accessFor(roleCode) {
  const names = {
    admin: "系统管理员",
    readonly: "只读审计",
    sales: "业务",
  };
  const permissions =
    roleCode === "admin" ? ["page.about"] : ["page.dashboard"];

  return {
    user: {
      id: `user-demo-${roleCode}`,
      name: `示例${names[roleCode]}`,
      email: `${roleCode}@example.invalid`,
      role: names[roleCode],
      roleCode,
    },
    role: {
      id: `role-demo-${roleCode}`,
      code: roleCode,
      name: names[roleCode],
      description: "UI-PILOT-01 浏览器回归夹具",
    },
    permissions,
    menuKeys: permissions.map((permission) => permission.replace("page.", "")),
    actionPermissions: [],
    roles: [],
  };
}

async function installReadOnlyNetwork(page, roleState) {
  const observations = [];

  await page.addInitScript(() => {
    window.localStorage.setItem("p0_web_token", "ui-pilot-01-readonly-token");
  });

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const isWeb = url.origin === new URL(WEB_ORIGIN).origin;
    const isAuthMe =
      url.origin === API_ORIGIN && url.pathname === "/api/v1/auth/me";

    if (isAuthMe && method === "GET") {
      observations.push({ method, url: request.url(), decision: "fulfilled-auth" });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: accessFor(roleState.current),
        }),
      });
      return;
    }

    if (isWeb && SAFE_METHODS.has(method)) {
      observations.push({ method, url: request.url(), decision: "allowed-local" });
      await route.continue();
      return;
    }

    observations.push({
      method,
      url: request.url(),
      decision: SAFE_METHODS.has(method)
        ? "blocked-business-or-external"
        : "blocked-write",
    });
    await route.abort("blockedbyclient");
  });

  return observations;
}

async function openAbout(page) {
  await page.goto("/#/about", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
}

async function reloadAbout(page) {
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
}

async function layoutMetrics(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".about-system-pilot");
    const purposeGrid = document.querySelector(
      ".about-system-pilot__purpose-grid",
    );
    const rootStyle = root ? getComputedStyle(root) : null;
    const gridStyle = purposeGrid ? getComputedStyle(purposeGrid) : null;

    return {
      viewportWidth: document.documentElement.clientWidth,
      pageScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      rootScrollWidth: root?.scrollWidth || 0,
      rootClientWidth: root?.clientWidth || 0,
      rootPaddingLeft: rootStyle?.paddingLeft || "",
      rootPaddingRight: rootStyle?.paddingRight || "",
      purposeColumns: gridStyle?.gridTemplateColumns || "",
      clippedTextCount: root
        ? [...root.querySelectorAll("h1,h2,h3,p,li,dt,dd,code")].filter(
            (element) =>
              element.scrollWidth > element.clientWidth + 1 ||
              element.scrollHeight > element.clientHeight + 1,
          ).length
        : -1,
    };
  });
}

test("UI-PILOT-01 About page passes layout, role, network, motion and focus gates", async ({
  page,
}) => {
  const roleState = { current: "admin" };
  const observations = await installReadOnlyNetwork(page, roleState);
  await openAbout(page);

  const about = page.locator(".about-system-pilot");
  await expect(about).toBeVisible();
  await expect(about.getByRole("heading", { level: 1 })).toHaveText(
    "三元正极进料加工系统",
  );
  await expect(about.locator("h1")).toHaveCount(1);
  await expect(
    about.getByText(
      "网页、移动端与打印使用虚构业务场景。移动扫码和实物打印可在设备上单独核验。",
    ),
  ).toBeVisible();
  await expect(about.locator("button,a,input,select,textarea")).toHaveCount(0);

  for (const width of VIEWPORTS) {
    await page.setViewportSize({
      width,
      height: width <= 390 ? 844 : 900,
    });
    const metrics = await layoutMetrics(page);
    expect(metrics.pageScrollWidth).toBeLessThanOrEqual(width + 1);
    expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(width + 1);
    expect(metrics.rootScrollWidth).toBeLessThanOrEqual(
      metrics.rootClientWidth + 1,
    );
    expect(metrics.clippedTextCount).toBe(0);

    if (width <= 768) {
      expect(metrics.purposeColumns.trim().split(/\s+/)).toHaveLength(1);
    }
    if (width === 390) {
      expect(metrics.rootPaddingLeft).toBe("16px");
      expect(metrics.rootPaddingRight).toBe("16px");
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await reloadAbout(page);
  await page.keyboard.press("Tab");
  const focus = await page.evaluate(() => ({
    tag: document.activeElement?.tagName || "",
    insideAbout: Boolean(document.activeElement?.closest(".about-system-pilot")),
  }));
  expect(focus.tag).toBe("BUTTON");
  expect(focus.insideAbout).toBe(false);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await reloadAbout(page);
  const motion = await page.locator(".about-system-pilot").evaluate((root) => {
    return {
      animations: root.getAnimations({ subtree: true }).length,
    };
  });
  expect(motion).toEqual({ animations: 0 });

  await page.setViewportSize({ width: 640, height: 450 });
  const zoomMetrics = await layoutMetrics(page);
  expect(zoomMetrics.pageScrollWidth).toBeLessThanOrEqual(641);
  expect(zoomMetrics.bodyScrollWidth).toBeLessThanOrEqual(641);
  expect(zoomMetrics.clippedTextCount).toBe(0);

  for (const roleCode of ["readonly", "sales"]) {
    roleState.current = roleCode;
    await page.setViewportSize({ width: 1440, height: 900 });
    await reloadAbout(page);
    await expect(page.getByRole("heading", { name: "无权限访问" })).toBeVisible();
    await expect(page.locator(".about-system-pilot")).toHaveCount(0);
    await expect(
      page.getByText(
        "本页面未向当前角色开放。请返回已授权菜单继续操作，或联系系统管理员调整角色权限。",
      ),
    ).toBeVisible();
  }

  expect(
    observations.filter((item) => item.decision.startsWith("blocked")),
  ).toEqual([]);
  expect(
    observations.filter((item) => item.decision === "fulfilled-auth"),
  ).not.toHaveLength(0);
});
