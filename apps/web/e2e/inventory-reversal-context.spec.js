const { test, expect } = require("@playwright/test");

test("从已确认流水只读查冲正，读取失败后重试仍定位到原流水", async ({ page }) => {
  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("viewer@example.test");
  await page.getByLabel("密码").fill("portfolio-demo");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.locator(".dashboard-page").first()).toBeVisible();
  await page.goto("/#/p1-inventory-movements");
  await page.getByRole("row").filter({ hasText: "已确认" }).first()
    .getByRole("button", { name: "详情" }).click();
  const detail = page.getByRole("region", { name: "所选库存流水详情" });
  const link = detail.getByRole("link", { name: "查看本笔冲正记录" });
  const movementNo = await detail.getByRole("heading", { level: 3 }).innerText();
  const href = await link.getAttribute("href");
  const movementId = new URLSearchParams(href.split("?")[1]).get("originalInventoryMovementId");
  expect(movementId).toBeTruthy();

  const sourceRequest = url => url.pathname === `/api/v1/p1/inventory-movements/${movementId}`;
  await page.route(sourceRequest, route => route.abort("connectionrefused"));
  await link.click();
  const origin = page.getByRole("region", { name: "原库存流水" });
  await expect(origin.getByRole("button", { name: "重新读取" })).toBeVisible();
  await page.unroute(sourceRequest);
  await origin.getByRole("button", { name: "重新读取" }).click();
  await expect(origin).toContainText(movementNo);
  await expect(page.getByLabel("原库存流水 ID", { exact: true })).toHaveValue(movementId);
  await expect(page.getByRole("button", { name: "新增冲正申请" })).toHaveCount(0);
});
