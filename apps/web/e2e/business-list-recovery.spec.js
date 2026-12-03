const { test, expect } = require("@playwright/test");

// The seeded application supplies every successful response, including zero results.
// Only a GET explicitly under test is interrupted to exercise the network error path.
const pages = [
  { route: "sales-orders", table: "销售订单列表", retry: "重试列表" },
  { route: "sales-order-export-routes", table: "出口路径列表", retry: "重试列表" },
  { route: "project-materials", table: "项目物料列表", retry: "重试" },
];

function endpoint(key) {
  return (url) => url.pathname === "/api/v1/" + key;
}

function waitForList(page, key, keyword = "") {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return response.request().method() === "GET" && response.ok() &&
      endpoint(key)(url) && (url.searchParams.get("keyword") || "") === keyword;
  });
}

async function checkFilters(page, width) {
  const filters = page.getByRole("region", { name: "筛选" });
  const labels = filters.locator(".filters-grid > label");
  await expect(labels).toHaveCount(4);
  const problems = await labels.evaluateAll((elements, viewport) => {
    const issues = [];
    const bounds = elements.map((el) => el.getBoundingClientRect());
    for (let i = 0; i < elements.length; i++) {
      const box = bounds[i];
      const control = elements[i].querySelector("input, select").getBoundingClientRect();
      if (control.y - box.y < 8 || control.width > box.width + 1 || control.right > viewport + 1) {
        issues.push("控件挤压标签或越界");
      }
      for (const other of bounds.slice(i + 1)) {
        const horizontal = Math.max(other.left - box.right, box.left - other.right);
        const vertical = Math.max(other.top - box.bottom, box.top - other.bottom);
        if (horizontal < 8 && vertical < 8) issues.push("相邻字段间距不足");
      }
    }
    if (viewport === 390 && (bounds[1].top < bounds[0].bottom || Math.abs(bounds[1].top - bounds[2].top) > 2)) {
      issues.push("手机关键词及短筛选未分行");
    }
    return issues;
  }, width);
  expect(problems).toEqual([]);
  await expect(filters.getByRole("button", { name: "新增项目物料" })).toBeDisabled();
}

async function checkSummary(page, list, width) {
  const region = page.getByRole("heading", { name: "路径摘要", exact: true }).locator("xpath=ancestor::section[1]");
  const metrics = region.locator(".route-summary-metrics");
  await expect(metrics).toBeVisible();
  const cols = await metrics.evaluate((el) => {
    const boxes = [...el.children].map(child => child.getBoundingClientRect());
    return boxes.filter(box => Math.abs(box.top - boxes[0].top) < 2).length;
  });
  expect(cols).toBeGreaterThanOrEqual(width === 390 ? 2 : 3);
  const summary = endpoint("sales-order-export-routes/summary");
  await page.route(summary, (route) => route.abort("connectionrefused"));
  await page.reload();
  const retry = region.getByRole("button", { name: "重试摘要" });
  await expect(retry).toBeVisible();
  await expect(region.getByRole("alert")).toBeVisible();
  await expect(metrics).toHaveCount(0);
  await expect(list).toBeVisible();
  await page.unroute(summary);
  await retry.click();
  await expect(metrics).toBeVisible();
}

for (const { route, table, retry } of pages) {
  for (const width of [1320, 390]) {
    test(`${route} · ${width}px · 在线、请求失败、重试与真实空结果`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 660 });
      await page.goto("/#/login");
      await page.getByLabel("邮箱").fill("viewer@example.test");
      await page.getByLabel("密码").fill("portfolio-demo");
      await page.getByRole("button", { name: "登录", exact: true }).click();
      await expect(page.locator(".dashboard-page").first()).toBeVisible();

      const [loaded] = await Promise.all([waitForList(page, route), page.goto("/#/" + route)]);
      const initial = (await loaded.json()).data;
      expect(initial.total).toBeGreaterThan(0);
      const list = page.getByRole("table", { name: table, exact: true });
      await expect(list.locator("tbody tr")).toHaveCount(initial.items.length);
      if (route === "project-materials") await checkFilters(page, width);
      if (route === "sales-order-export-routes") await checkSummary(page, list, width);

      const match = endpoint(route);
      await page.route(match, (request) => request.abort("connectionrefused"));
      await page.reload();
      const retryButton = page.getByRole("alert").getByRole("button", { name: retry, exact: true });
      await expect(retryButton).toBeVisible();
      const listPanel = retryButton.locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " module-surface ")][1]');
      await expect(list).toHaveCount(0);
      await expect(listPanel.locator(".section-empty")).toHaveCount(0);
      await expect(listPanel).not.toContainText(/(?:^|\D)0\s*条/);

      await page.unroute(match);
      await Promise.all([waitForList(page, route), retryButton.click()]);
      await expect(list.locator("tbody tr")).toHaveCount(initial.items.length);
      await expect(retryButton).toHaveCount(0);

      const uniqueKeyword = "SIM-ZERO-RESULT-REFLOW";
      const [empty] = await Promise.all([
        waitForList(page, route, uniqueKeyword),
        page.getByRole("textbox", { name: "关键词", exact: true }).fill(uniqueKeyword),
      ]);
      expect((await empty.json()).data).toMatchObject({ items: [], total: 0 });
      await expect(list).toHaveCount(0);
      await expect(page.locator(".section-empty").filter({ hasText: /没有符合|暂无销售订单出口路径/ }).first()).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }
}
