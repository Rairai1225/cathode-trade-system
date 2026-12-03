const { test, expect } = require("@playwright/test");

async function openDemo(page, route) {
  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("viewer@example.test");
  await page.getByLabel("密码").fill("portfolio-demo");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.locator(".dashboard-page").first()).toBeVisible();
  await page.goto(`/#/${route}`);
}

async function expectListFits(table) {
  const row = table.locator("tbody tr").first();
  await expect(row).toBeVisible();
  const result = await row.evaluate((el) => {
    const wrap = el.closest("table").parentElement;
    const box = wrap.getBoundingClientRect();
    const visibleCells = [...el.cells].map((cell) => cell.getBoundingClientRect());
    return {
      scroll: wrap.scrollWidth - wrap.clientWidth,
      contained: visibleCells.every((r) => r.width > 0 && r.left >= box.left - 1 && r.right <= box.right + 1),
    };
  });
  expect(result.scroll, "记录卡应在列表内完整显示").toBeLessThanOrEqual(1);
  expect(result.contained, "包括操作的每个字段都应在列表边界内").toBe(true);
}

for (const width of [1320, 390, 320]) {
  test(`进口批次的筛选对齐、选择框和记录列表 · ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openDemo(page, "p1-import-batches");
    const form = page.locator(".filter-panel form");
    const table = page.getByRole("table", { name: "进口批次列表" });
    await expect(table.getByRole("button", { name: "详情", exact: true }).first()).toBeVisible();
    const metrics = await form.evaluate((form) => {
      const frame = form.getBoundingClientRect();
      const labels = [...form.querySelectorAll(":scope > label")];
      const fields = labels.map((label) => {
        const control = label.querySelector("input,select");
        const field = label.getBoundingClientRect();
        const rect = control.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, fits:
          rect.width > 0 && rect.left >= field.left - 1 && rect.right <= field.right + 1 &&
          rect.left >= frame.left - 1 && rect.right <= frame.right + 1 };
      });
      const rows = new Map();
      for (const field of fields) {
        const top = Math.round(field.top);
        if (!rows.has(top)) rows.set(top, []);
        rows.get(top).push(field);
      }
      const columnRows = [...rows.values()].filter((row) => row.length > 1);
      return {
        fits: fields.every((f) => f.fits),
        columnCounts: columnRows.map((row) => row.length),
        singleTrackAligned: fields.every((field) => Math.abs(field.left - fields[0].left) <= 1),
        aligns: columnRows.every((row) => row.every((f, i) =>
          i >= columnRows[0].length || Math.abs(f.left - columnRows[0][i].left) <= 1)),
        selects: [...form.querySelectorAll("select")].map((el) => {
          const style = getComputedStyle(el);
          return { height: el.getBoundingClientRect().height, start: parseFloat(style.paddingInlineStart), end: parseFloat(style.paddingInlineEnd) };
        }),
      };
    });
    expect(metrics.fits).toBe(true);
    if (width === 320) {
      expect(metrics.columnCounts.length === 0 ? metrics.singleTrackAligned : metrics.aligns).toBe(true);
    } else {
      expect(metrics.columnCounts.length).toBeGreaterThan(0);
    }
    expect(metrics.aligns).toBe(true);
    expect(metrics.selects.length).toBeGreaterThan(1);
    for (const select of metrics.selects) {
      expect(select.height).toBeGreaterThanOrEqual(44);
      expect(select.start).toBeGreaterThanOrEqual(12);
      expect(select.end).toBeGreaterThanOrEqual(select.start + 14);
    }
    if (width <= 390) await expectListFits(table);
    const keyword = form.locator("input").first();
    const manual = form.locator("select").first();
    await expect.poll(() => manual.locator("option").count()).toBeGreaterThan(1);
    await keyword.focus();
    await page.keyboard.press("Tab");
    await expect(manual).toBeFocused();
    // Native type-ahead selects the seeded DEMO manual; it also works with a closed popup.
    await page.keyboard.press("d");
    await expect(manual).not.toHaveValue("");
    await page.keyboard.press("Tab");
    await expect(form.locator("select").nth(1)).toBeFocused();
  });
}

test("质量放行记录的五组字段在手机上可直接阅读", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page, "quality-inspection-releases");
  const table = page.getByRole("table", { name: "质量放行列表" });
  await expectListFits(table);
  const groups = ["放行记录", "质检报告", "流程 / 决定", "有效期 / 风险", "操作"];
  await expect(table.getByRole("columnheader")).toHaveText(groups);
  const row = table.locator("tbody tr").first();
  await expect(row.getByRole("cell")).toHaveCount(5);
  for (const label of groups.slice(0, 4)) {
    await expect(row.locator(".record-field-label").filter({ hasText: label })).toBeVisible();
  }
  const trigger=row.getByRole("button", { name: "查看", exact: true });
  await trigger.scrollIntoViewIfNeeded();
  const position=await trigger.boundingBox();
  await trigger.click();
  const detail=page.getByRole("dialog",{name:"质量放行详情",exact:true});
  await expect(detail).toBeVisible();
  await expect.poll(()=>detail.evaluate(n=>n.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(Math.abs((await trigger.boundingBox()).y-position.y)).toBeLessThanOrEqual(1);
});

test("生产记录的四个分区支持键盘切换并正确关联内容", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page, "p1-production-records");
  await page.getByRole("button", { name: "详情", exact: true }).first().click();
  const tabs = page.getByRole("tablist", { name: "生产记录详情分区" });
  const labels = ["批次概况", "投入与产出", "库存流水", "损耗与确认"];
  await expect(tabs.getByRole("tab")).toHaveText(labels);
  await tabs.getByRole("tab").first().focus();
  for (let index = 0; index < labels.length; index++) {
    const tab = tabs.getByRole("tab", { name: labels[index] });
    await expect(tab).toBeFocused();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    const panel = page.getByRole("tabpanel", { name: labels[index] });
    await expect(panel).toBeVisible();
    await expect(page.getByRole("tabpanel")).toHaveCount(1);
    await expect(tab).toHaveAttribute("aria-controls", await panel.getAttribute("id"));
    await tab.press("ArrowRight");
  }
  await expect(tabs.getByRole("tab").first()).toBeFocused();
});
