const { test, expect } = require("@playwright/test");

test("只读查看采购分票：读取失败可以重试，旧单缺实收依据时保留待核", async ({ page }) => {
  const endpoint = url => /^\/api\/v1\/import-procurements\/[^/]+\/allocations$/.test(url.pathname);
  await page.route(endpoint, route => route.abort("connectionrefused"));

  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("viewer@example.test");
  await page.getByLabel("密码").fill("portfolio-demo");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.locator(".dashboard-page").first()).toBeVisible();
  await page.goto("/#/import-procurements");
  await page.getByRole("row").filter({hasText:"DEMO-PURCHASE-01"}).getByRole("button",{name:"查看",exact:true}).click();
  const section = page.getByRole("region", { name: "分批到货与收货" });
  await expect(section.getByRole("alert")).toBeVisible();
  await expect(section.locator("dl")).toHaveCount(0);

  await page.unroute(endpoint);
  await page.route(endpoint, route => route.fulfill({
    json: { success: true, data: { legacyBatchNo: "SIM-LEGACY", items: [{
      id: "synthetic-line", materialName: "演练镍盐", unit: "kg", plannedQuantity: 100, allocatedQuantity: 0,
      receivedQuantity: null, remainingToAllocate: 100, remainingToReceive: null,
      allocations: [], legacyLinkedQuantity: 100, reviewReason: "历史单据缺少逐票收货依据。",
    }] } },
  }));
  await section.getByRole("button", { name: "刷新收货记录" }).click();
  await expect(section.getByRole("alert")).toHaveCount(0);
  await expect(section.getByText("历史单据缺少逐票收货依据。")).toBeVisible();
  await expect(section.locator("dt").filter({ hasText: "仓库实收" }).locator("..").locator("dd")).toHaveText("待核");
  await expect(section.locator("dt").filter({ hasText: "待收货" }).locator("..").locator("dd")).toHaveText("待核");
  await expect(section.getByRole("button", { name: "分配进口批次" })).toHaveCount(0);
});
