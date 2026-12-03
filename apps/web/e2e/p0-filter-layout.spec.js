const { test, expect } = require("@playwright/test");

async function loginAsAdmin(page) {
  test.skip(!process.env.PORTFOLIO_EDITOR_PASSWORD, "写入流程需本机显式配置演示编辑账号");
  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("editor@example.test");
  await page.getByLabel("密码").fill(process.env.PORTFOLIO_EDITOR_PASSWORD);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.locator(".topbar h1")).toHaveText("首页工作台");
}

async function checkCurrentFilterLayout(page, pageName, screenshotName, testInfo) {
  const panels = page.locator(".filter-panel");
  const panelCount = await panels.count();
  expect(panelCount, `${pageName} 应至少有一个筛选区域`).toBeGreaterThan(0);

  const issues = await page.evaluate(() => {
    const minimumGap = 10;
    const result = [];
    const viewportWidth = document.documentElement.clientWidth;
    const bodyOverflow = document.documentElement.scrollWidth - viewportWidth;

    if (bodyOverflow > 2) {
      result.push(`页面整体横向溢出 ${Math.round(bodyOverflow)}px`);
    }

    document.querySelectorAll(".filter-panel").forEach((panel, panelIndex) => {
      const panelRect = panel.getBoundingClientRect();
      const form = panel.querySelector(".filter-form");

      if (panelRect.right > viewportWidth + 1) {
        result.push(`筛选区域 ${panelIndex + 1} 超出页面 ${Math.round(panelRect.right - viewportWidth)}px`);
      }

      if (!form) return;

      const formOverflow = form.scrollWidth - form.clientWidth;
      if (formOverflow > 2) {
        result.push(`筛选表单 ${panelIndex + 1} 横向溢出 ${Math.round(formOverflow)}px`);
      }

      const controls = Array.from(form.querySelectorAll("label, button")).map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          text: (element.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30),
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          width: rect.width,
        };
      });

      controls.forEach((control) => {
        if (control.left < panelRect.left - 1 || control.right > panelRect.right + 1) {
          result.push(`控件“${control.text}”超出筛选区域边界`);
        }
        if (control.width <= 20) {
          result.push(`控件“${control.text}”宽度异常`);
        }
      });

      for (let index = 0; index < controls.length; index += 1) {
        for (let nextIndex = index + 1; nextIndex < controls.length; nextIndex += 1) {
          const current = controls[index];
          const next = controls[nextIndex];
          const verticallyOverlaps = current.bottom > next.top + 1 && next.bottom > current.top + 1;
          const horizontallyTooClose =
            current.left <= next.left ? next.left - current.right < minimumGap : current.left - next.right < minimumGap;

          if (verticallyOverlaps && horizontallyTooClose) {
            result.push(`控件“${current.text}”与“${next.text}”间距不足`);
          }
        }
      }
    });

    return result;
  });

  await testInfo.attach(`${screenshotName}.png`, {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  });

  expect(issues, `${pageName} 筛选栏布局问题：${issues.join("；")}`).toEqual([]);
}

const pages = [
  { menu: "客户管理", marker: "客户列表", slug: "customers" },
  { menu: "项目管理", marker: "项目列表", slug: "projects" },
  { menu: "进料加工手册", marker: "手册列表", slug: "manuals" },
  { menu: "手册资料清单", marker: "资料清单列表", slug: "manual-documents" },
  { menu: "料件管理", marker: "料件列表", slug: "materials" },
  { menu: "成品/中间品", marker: "成品/中间品列表", slug: "product-items" },
  {
    menu: "加工路径",
    marker: "标准路径模板",
    slug: "processing-routes",
    tabs: [
      { name: "标准路径模板", slug: "templates" },
      { name: "路径步骤", slug: "steps" },
      { name: "手册实际物料流向", slug: "flows" },
    ],
  },
  { menu: "单耗管理", marker: "单耗列表", slug: "consumptions" },
  { menu: "附件中心", marker: "附件列表", slug: "attachments" },
  { menu: "任务管理", marker: "任务列表", slug: "tasks" },
  { menu: "风险事项", marker: "风险列表", slug: "risks" },
  { menu: "基础字典", marker: "字典列表", slug: "dictionaries" },
  { menu: "手册余额", marker: "手册余额列表", slug: "p1-manual-balances" },
  { menu: "进口批次", marker: "进口批次列表", slug: "p1-import-batches" },
  { menu: "库存流水", marker: "库存流水列表", slug: "p1-inventory-movements" },
];

test.describe("P0 筛选栏真实页面布局", () => {
  for (const viewport of [
    { width: 1280, height: 900, label: "desktop" },
    { width: 760, height: 900, label: "narrow" },
  ]) {
    test(`${viewport.label} 下筛选栏不粘连且不溢出`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await loginAsAdmin(page);

      for (const item of pages) {
        await page.getByRole("button", { name: item.menu }).click();
        await expect(page.locator(".topbar h1")).toHaveText(item.menu);
        await expect(page.getByText(item.marker).first()).toBeVisible();

        if (item.tabs) {
          for (const tab of item.tabs) {
            await page.getByRole("button", { name: tab.name }).click();
            await expect(page.getByText(tab.name).first()).toBeVisible();
            await checkCurrentFilterLayout(page, `${item.menu}-${tab.name}`, `${viewport.label}-${item.slug}-${tab.slug}`, testInfo);
          }
        } else {
          await checkCurrentFilterLayout(page, item.menu, `${viewport.label}-${item.slug}`, testInfo);
        }
      }
    });
  }
});
