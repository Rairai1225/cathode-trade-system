const { test, expect } = require("@playwright/test");

test("进口批次可独立加载入库状态并筛选真实演示批次", async ({ page }) => {
  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("viewer@example.test");
  await page.getByLabel("密码").fill("portfolio-demo");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.locator(".dashboard-page").first()).toBeVisible();

  const projects = url => url.pathname === "/api/v1/projects" && url.searchParams.get("pageSize") === "100";
  await page.route(projects, route => route.abort("connectionrefused"));
  await page.goto("/#/p1-import-batches");
  const filter = page.locator(".filter-panel");
  const inbound = filter.getByRole("combobox", { name: "入库状态", exact: true });
  await expect(page.getByRole("alert")).toContainText("项目选项加载失败");
  await expect(inbound).toContainText("部分入库");
  await page.unroute(projects);
  await page.getByRole("button", { name: "重试筛选选项" }).click();
  await expect(page.getByRole("button", { name: "重试筛选选项" })).toHaveCount(0);

  const [response] = await Promise.all([
    page.waitForResponse(response => {
      const url = new URL(response.url());
      return response.ok() && url.pathname === "/api/v1/p1/import-batches" &&
        url.searchParams.get("inboundStatus") === "已入库";
    }),
    inbound.selectOption("已入库"),
  ]);
  const { data } = await response.json();
  expect(data.items.length).toBeGreaterThan(0);
  expect(data.items.every(batch => batch.inboundStatus === "已入库")).toBe(true);
  await expect(page.getByRole("main")).toContainText(data.items[0].importBatchNo);
});
