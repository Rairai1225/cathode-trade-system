const { test, expect } = require("@playwright/test");

const cases = ["TEST-LABEL-A", "TEST-LABEL-B"].map((qrCode, i) => ({
  id: String(i + 1), qrCode, objectTypeCode: "YL", itemNameSnapshot: "虚构硫酸镍",
  batchNoSnapshot: "SIM-LOT", sequenceDate: "2026-11-01", status: "已入库",
}));

async function openLabels(page, rows) {
  const writes = [];
  await page.addInitScript(() => {
    localStorage.setItem("p0_web_token", "synthetic-test");
    window.printRequests = 0;
    window.print = () => { window.printRequests++; };
  });
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.method() !== "GET") writes.push(request.method());
    const path = new URL(request.url()).pathname.slice("/api/v1".length);
    let data;
    if (path === "/auth/me") {
      data = { user: { id: "test", name: "测试仓库岗" }, role: { code: "warehouse", name: "仓库" },
        menuKeys: ["p1-label-printing"], permissions: ["page.p1-label-printing"], actionPermissions: [] };
    } else if (path === "/qr-object-codes/options") {
      data = [];
    } else if (path === "/internal-qr-codes") {
      data = { items: rows, total: rows.length, page: 1 };
    } else {
      data = rows.find((row) => path === "/internal-qr-codes/" + row.id);
    }
    return route.fulfill({ headers, json: { data } });
  });
  await page.goto("/#/p1-label-printing");
  await page.getByRole("button", { name: "预览", exact: true }).first().click();
  return writes;
}

for (const count of [1, 2]) {
  test(`${count} 张标签生成 ${count} 页完整打印内容`, async ({ page }) => {
    const writes = await openLabels(page, cases);
    if (count === 2) {
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      for (const row of cases) await page.getByRole("checkbox", { name: "选择 " + row.qrCode }).check();
    }
    const surface=count === 1 ? page.getByRole("dialog") : page;
    await surface.getByRole("button", { name: count === 1 ? "打印当前标签" : "打印选中标签" }).click();
    await expect.poll(() => page.evaluate(() => window.printRequests)).toBe(1);
    await page.emulateMedia({ media: "print" });
    const cards = page.locator("body > .label-print-sheet .label-preview-card");
    await expect(cards).toHaveCount(count);
    for (let i = 0; i < count; i++) {
      await expect(cards.nth(i).locator(".label-preview-footer")).toContainText(cases[i].qrCode);
      await expect(cards.nth(i).locator("img")).toHaveJSProperty("complete", true);
      expect(await cards.nth(i).locator("img").evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
    }
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(count);
    expect(writes).toEqual([]);
  });
}

test("字段超出实体纸张时保留完整预览并提示核对", async ({ page }) => {
  const writes = await openLabels(page, [{ ...cases[0], supplierBatchNoSnapshot: "超长虚构批号".repeat(70) }]);
  await page.getByRole("dialog").getByRole("button", { name: "打印当前标签" }).click();
  await expect(page.getByRole("dialog", { name: "标签预览" }).getByRole("alert")).toContainText("字段超出 80 × 50 mm 纸面");
  expect(await page.evaluate(() => window.printRequests)).toBe(0);
  expect(writes).toEqual([]);
});
