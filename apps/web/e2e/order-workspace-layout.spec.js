const { test, expect } = require("@playwright/test");

// Run against the initialized synthetic app. Set E2E_BASE_URL for a preview server.
const workspaces = [
  { route: "sales-orders", detail: "订单详情", summary: "手册成品占用提示", lines: "订单明细" },
  { route: "import-procurements", detail: "采购详情", summary: "采购 / 在途风险提示", lines: "采购明细" },
  { route: "sales-order-export-routes" },
];

function panel(page, title) {
  return page.locator(".section-heading-row").filter({has: page.getByRole("heading", {name:title, exact:true})}).locator("xpath=ancestor::section[1]");
}

async function verifyPanelFlow(surface, bodySelector) {
  await expect(surface.locator(bodySelector)).toBeVisible();
  const layout = await surface.evaluate((el, selector) => {
    const heading = el.querySelector(".section-heading-row").getBoundingClientRect();
    const content = el.querySelector(selector).getBoundingClientRect();
    return { gap: content.top - heading.bottom, widthDifference: content.width - heading.width };
  }, bodySelector);
  expect(layout.gap, "面板内容应从标题下方开始").toBeGreaterThanOrEqual(-1);
  expect(layout.widthDifference, "面板内容应使用整行可用宽度").toBeGreaterThanOrEqual(-2);
}

async function firstRowColumns(grid) {
  return grid.evaluate((el) => {
    const cells = Array.from(el.children, (cell) => cell.getBoundingClientRect());
    return cells.filter((cell) => Math.abs(cell.top - cells[0].top) < 2).length;
  });
}

for (const { route, detail, summary, lines } of workspaces) {
  for (const width of [1320, 390]) {
    test(`${route} · ${width}px · 筛选、详情、数量和明细操作`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: width === 1320 ? 660 : 844 });
      await page.goto("/#/login");
      await page.getByLabel("邮箱").fill("viewer@example.test");
      await page.getByLabel("密码").fill("portfolio-demo");
      await page.getByRole("button", { name: "登录", exact: true }).click();
      await expect(page.locator(".dashboard-page").first()).toBeVisible();
      await page.goto(`/#/${route}`);

      const filters = panel(page, "筛选");
      await verifyPanelFlow(filters, ".filters-grid");
      const fieldsFit = await filters.locator(".filters-grid label").evaluateAll((labels) =>
        labels.length > 1 && labels.every((label) => {
          const control = label.querySelector("select, input");
          if (!control) return false;
          const field = label.getBoundingClientRect();
          const input = control.getBoundingClientRect();
          return input.top > field.top + 4 && input.left >= field.left - 1 &&
            input.right <= field.right + 1 && input.width > 110;
        })
      );
      expect(fieldsFit, "每个标签均位于自己的输入框上方，控件不挤到相邻列").toBe(true);

      if (width === 390) {
        const shortFields = await filters.locator(".filters-grid").first().evaluate((grid) => {
          const labels = [...grid.querySelectorAll("label")];
          const [keyword, first, second] = labels.map(el => el.getBoundingClientRect());
          return first.top >= keyword.bottom && Math.abs(second.top - first.top) <= 2 && second.left >= first.right;
        });
        expect(shortFields, "手机关键词独占一行，后续短筛选并排").toBe(true);
      }
      if (route === "sales-order-export-routes") {
        const list = panel(page, "出口路径列表");
        await expect(list.locator(".section-empty, table tbody tr").first()).toBeVisible();
        const search = filters.locator(".filters-grid input").first();
        await search.fill("SIM-NO-MATCH-LAYOUT");
        await filters.getByRole("button", { name: "刷新", exact: true }).click();
        await expect(list.locator(".section-empty")).toBeVisible();
        await verifyPanelFlow(list, ".section-empty");
        return;
      }

      const details = panel(page, detail);
      if (route === "sales-orders") {
        const list = panel(page, "销售订单列表");
        for (const code of ["DEMO-ORDER-01", "DEMO-ORDER-02"]) {
          const row = list.getByRole("row").filter({ hasText: code });
          if (code === "DEMO-ORDER-02") await page.keyboard.press("Escape");
          await row.getByRole("button", { name: "查看", exact: true }).click();
          await expect(details.locator(".detail-grid")).toContainText(code);
        }
      } else {
        await page.getByRole("row").filter({hasText:"DEMO-PURCHASE-01"}).getByRole("button",{name:"查看",exact:true}).click();
        await expect(details.locator(".detail-grid")).toContainText("DEMO-PURCHASE-01");
      }

      await verifyPanelFlow(details, ".detail-grid");
      expect(await firstRowColumns(details.locator(".detail-grid")), "详情应充分利用内容宽度").toBeGreaterThanOrEqual(2);
      const risk = panel(page, summary);
      await verifyPanelFlow(risk, ".p1-summary-grid");
      expect(await firstRowColumns(risk.locator(".p1-summary-grid"))).toBeGreaterThanOrEqual(width === 1320 ? 4 : 2);

      const items = panel(page, lines);
      await verifyPanelFlow(items, ".table-wrap");
      await expect(items.getByRole("button", { name: "新增明细" })).toBeDisabled();
      for (const title of [lines, route === "sales-orders" ? "销售订单列表" : "采购 / 在途列表"]) {
        if(title!==lines) await page.keyboard.press("Escape");
        const table = panel(page, title).locator(".table-wrap");
        const visible = await table.evaluate((wrap) => {
          const bounds = wrap.getBoundingClientRect();
          const actions = [...wrap.querySelectorAll("tbody button")];
          return actions.length > 0 && actions.every((button) => {
            const r = button.getBoundingClientRect();
            return r.width > 0 && r.left >= bounds.left - 1 && r.right <= bounds.right + 1;
          }) && wrap.scrollWidth <= wrap.clientWidth + 1;
        });
        expect(visible, `${title} 操作列无需横滑`).toBe(true);
      }
    });
  }
}
