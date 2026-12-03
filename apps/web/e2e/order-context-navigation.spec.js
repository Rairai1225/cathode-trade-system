const { test, expect } = require("@playwright/test");

for (const viewport of [{ width: 1320, height: 660 }, { width: 390, height: 844 }]) {
  test(`销售订单从手册返回及刷新保留原筛选和选中项 · ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/#/sales-orders");
    await page.getByRole("button", { name: "登录", exact: true }).click();
    const keyword = page.getByRole("textbox", { name: "关键词", exact: true });
    const list = page.getByRole("table", { name: "销售订单列表" });
    const detail = page.getByRole("dialog", { name: "订单详情", exact: true });
    const original = "DEMO-ORDER-01";
    await keyword.fill("DEMO-ORDER");
    await list.getByRole("row").filter({ hasText: original }).getByRole("button", { name: "查看" }).click();
    await expect(detail).toContainText(original);
    await detail.getByRole("link", { name: /查看手册/ }).click();
    await expect(page.getByRole("heading", { name: "DEMO-MAN-01", exact: true })).toBeVisible();
    await page.goBack();
    await expect(keyword).toHaveValue("DEMO-ORDER");
    await expect(detail).toContainText(original);
    await page.reload();
    await expect(keyword).toHaveValue("DEMO-ORDER");
    await expect(detail).toContainText(original);
  });
}

test("从关联批次或路径进入船务，列表与统计查询同一对象", async ({ page }) => {
  async function openShipping(field) {
    function match(endpoint) {
      return (response) => {
        const url = new URL(response.url());
        return response.ok() && response.request().method() === "GET" &&
          url.pathname === "/api/v1/" + endpoint && Boolean(url.searchParams.get(field));
      };
    }
    const [list, summary] = await Promise.all([
      page.waitForResponse(match("shipping-nodes")),
      page.waitForResponse(match("shipping-nodes/summary")),
      page.getByRole("button", { name: "打开船务节点台账", exact: true }).click(),
    ]);
    const target = new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get(field);
    expect(target).toBeTruthy();
    expect(new URL(list.url()).searchParams.get(field)).toBe(target);
    expect(new URL(summary.url()).searchParams.get(field)).toBe(target);
    for (const row of (await list.json()).data.items) expect(row[field]).toBe(target);
    return target;
  }

  await page.goto("/#/sales-orders");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByRole("textbox", { name: "关键词", exact: true }).fill("DEMO-ORDER-01");
  await page.getByRole("row").filter({hasText:"DEMO-ORDER-01"}).getByRole("button",{name:"查看",exact:true}).click();
  const link = page.getByRole("table", { name: "关联出口批次" }).getByRole("link", { name: "DEMO-EXPORT-01" });
  await link.click();
  await expect(page.getByText("当前关联出口批次 · DEMO-EXPORT-01")).toBeVisible();
  const batchId = new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("exportBatchId");
  expect(await openShipping("exportBatchId")).toBe(batchId);

  await page.goto("/#/sales-order-export-routes");
  await page.getByRole("textbox", { name: "关键词", exact: true }).fill("DEMO-ROUTE-01");
  await expect(page.getByRole("table", { name: "出口路径列表" }).locator("tbody tr")).toHaveCount(1);
  await page.getByRole("row").filter({hasText:"DEMO-ROUTE-01"}).getByRole("button",{name:"查看",exact:true}).click();
  await openShipping("salesOrderExportRouteId");
});
