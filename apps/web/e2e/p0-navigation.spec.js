const { test, expect } = require("@playwright/test");

async function loginAsAdmin(page) {
  test.skip(!process.env.PORTFOLIO_EDITOR_PASSWORD, "写入流程需本机显式配置演示编辑账号");
  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("editor@example.test");
  await page.getByLabel("密码").fill(process.env.PORTFOLIO_EDITOR_PASSWORD);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.locator(".topbar h1")).toHaveText("首页工作台");
  await expect(page.locator(".user-chip strong")).toContainText("编辑");
}

test("登录页可打开", async ({ page }) => {
  await page.goto("/#/login");

  await expect(page.getByRole("heading", { name: "三元正极进料加工系统" })).toBeVisible();
  await expect(page.getByLabel("邮箱")).toHaveValue("viewer@example.test");
  await expect(page.getByRole("button", { name: "登录" })).toBeVisible();
});

test("管理员可登录并进入 P0 核心页面", async ({ page }) => {
  await loginAsAdmin(page);
  await expect(page.getByRole("heading", { name: "首页工作台" }).first()).toBeVisible();
  await expect(page.getByText("基础档案")).toBeVisible();
  await expect(page.getByText("手册备案管理")).toBeVisible();
  await expect(page.getByText("协同与异常")).toBeVisible();

  const pages = [
    { menu: "客户管理", marker: "客户列表" },
    { menu: "项目管理", marker: "项目列表" },
    { menu: "进料加工手册", marker: "手册列表" },
    { menu: "手册资料清单", marker: "资料清单列表" },
    { menu: "料件管理", marker: "料件列表" },
    { menu: "成品/中间品", marker: "成品/中间品列表" },
    { menu: "加工路径", marker: "标准路径模板" },
    { menu: "单耗管理", marker: "单耗列表" },
    { menu: "附件中心", marker: "附件列表" },
    { menu: "任务管理", marker: "任务列表" },
    { menu: "风险事项", marker: "风险列表" },
    { menu: "基础字典", marker: "字典列表" },
  ];

  for (const item of pages) {
    await page.getByRole("button", { name: item.menu }).click();
    await expect(page.locator(".topbar h1")).toHaveText(item.menu);
    await expect(page.getByText(item.marker).first()).toBeVisible();
  }

  await expect(page.getByRole("button", { name: "外发加工" })).toBeVisible();
  await expect(page.getByRole("button", { name: "生产投入产出" })).toBeVisible();
  await expect(page.getByRole("button", { name: "出口批次" })).toBeVisible();
  await expect(page.getByRole("button", { name: "倒挂预警" })).toHaveCount(0);
});

test("左侧基础分组可以折叠展开且当前分组保持展开", async ({ page }) => {
  await loginAsAdmin(page);

  await page.getByRole("button", { name: "基础档案" }).click();
  await expect(page.getByRole("button", { name: "客户管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "项目管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "料件管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "成品/中间品" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "加工路径" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "基础字典" })).toHaveCount(0);

  await page.getByRole("button", { name: "基础档案" }).click();
  await expect(page.getByRole("button", { name: "客户管理" })).toBeVisible();
  await expect(page.getByRole("button", { name: "项目管理" })).toBeVisible();
  await expect(page.getByRole("button", { name: "料件管理" })).toBeVisible();
  await expect(page.getByRole("button", { name: "成品/中间品" })).toBeVisible();
  await expect(page.getByRole("button", { name: "加工路径" })).toBeVisible();
  await expect(page.getByRole("button", { name: "基础字典" })).toBeVisible();

  await page.getByRole("button", { name: "手册备案管理" }).click();
  await expect(page.getByRole("button", { name: "进料加工手册" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "手册资料清单" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "单耗管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "附件中心" })).toHaveCount(0);
  await page.getByRole("button", { name: "手册备案管理" }).click();
  await expect(page.getByRole("button", { name: "进料加工手册" })).toBeVisible();

  await page.getByRole("button", { name: "保税闭环管理" }).click();
  await expect(page.getByRole("button", { name: "手册余额" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "进口批次" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "库存流水" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "外发加工" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "生产投入产出" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "出口批次" })).toHaveCount(0);
  await page.getByRole("button", { name: "保税闭环管理" }).click();
  await expect(page.getByRole("button", { name: "手册余额" })).toBeVisible();
  await expect(page.getByRole("button", { name: "生产投入产出" })).toBeVisible();
  await expect(page.getByRole("button", { name: "出口批次" })).toBeVisible();

  await page.getByRole("button", { name: "协同与异常" }).click();
  await expect(page.getByRole("button", { name: "任务管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "风险事项" })).toHaveCount(0);
  await page.getByRole("button", { name: "协同与异常" }).click();
  await expect(page.getByRole("button", { name: "任务管理" })).toBeVisible();

  await page.getByRole("button", { name: "客户管理" }).click();
  await expect(page.locator(".topbar h1")).toHaveText("客户管理");
  await expect(page.getByRole("button", { name: "客户管理" })).toHaveClass(/active/);

  await page.getByRole("button", { name: "基础档案" }).click();
  await expect(page.getByRole("button", { name: "客户管理" })).toBeVisible();
  await expect(page.getByRole("button", { name: "外发加工" })).toBeVisible();
  await expect(page.getByRole("button", { name: "生产投入产出" })).toBeVisible();
  await expect(page.getByRole("button", { name: "出口批次" })).toBeVisible();
  await expect(page.getByRole("button", { name: "倒挂预警" })).toHaveCount(0);
});
