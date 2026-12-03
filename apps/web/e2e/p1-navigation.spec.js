const { test, expect } = require("@playwright/test");

async function loginAsAdmin(page) {
  test.skip(!process.env.PORTFOLIO_EDITOR_PASSWORD, "写入流程需本机显式配置演示编辑账号");
  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("editor@example.test");
  await page.getByLabel("密码").fill(process.env.PORTFOLIO_EDITOR_PASSWORD);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.locator(".topbar h1")).toHaveText("首页工作台");
}

test("管理员可进入 P1 保税闭环管理页面", async ({ page }) => {
  await loginAsAdmin(page);

  await expect(page.getByText("保税闭环管理")).toBeVisible();
  await expect(
    page.getByText("当前已开放保税流程导航、原料到货换标指引、供应商原标签留存、二维码台账、标签预览与打印、扫码流水、扫码确认、PDA 作业审核、车间简化操作、手册余额、进口批次、库存流水、库存冲正、二维码状态纠正、外发加工、生产投入产出、出口批次和倒挂预警"),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "保税流程导航" })).toBeVisible();
  await expect(page.getByRole("button", { name: "原料到货换标指引" })).toBeVisible();
  await expect(page.getByRole("button", { name: "供应商原标签留存" })).toBeVisible();
  await expect(page.getByRole("button", { name: "二维码台账" })).toBeVisible();
  await expect(page.getByRole("button", { name: "标签预览与打印" })).toBeVisible();
  await expect(page.getByRole("button", { name: "扫码流水" })).toBeVisible();
  await expect(page.getByRole("button", { name: "扫码确认" })).toBeVisible();
  await expect(page.getByRole("button", { name: "PDA 作业审核" })).toBeVisible();
  await expect(page.getByRole("button", { name: "库存冲正" })).toBeVisible();
  await expect(page.getByRole("button", { name: "二维码状态纠正" })).toBeVisible();
  await expect(page.getByRole("button", { name: "外发加工" })).toBeVisible();
  await expect(page.getByRole("button", { name: "生产投入产出" })).toBeVisible();
  await expect(page.getByRole("button", { name: "出口批次" })).toBeVisible();
  await expect(page.getByRole("button", { name: "倒挂预警" })).toBeVisible();

  const pages = [
    { menu: "保税流程导航", marker: "P1 主闭环流程" },
    { menu: "原料到货换标指引", marker: "换标流程八步" },
    { menu: "供应商原标签留存", marker: "供应商原标签留存列表" },
    { menu: "二维码台账", marker: "二维码台账列表" },
    { menu: "标签预览与打印", marker: "标签预览" },
    { menu: "扫码流水", marker: "扫码流水列表" },
    { menu: "扫码确认", marker: "扫码确认列表" },
    { menu: "PDA 作业审核", marker: "PDA 作业申请列表" },
    { menu: "手册余额", marker: "手册余额列表" },
    { menu: "进口批次", marker: "进口批次列表" },
    { menu: "库存流水", marker: "库存流水列表" },
    { menu: "库存冲正", marker: "库存冲正列表" },
    { menu: "二维码状态纠正", marker: "二维码状态纠正列表" },
    { menu: "外发加工", marker: "外发加工单列表" },
    { menu: "生产投入产出", marker: "生产记录列表" },
    { menu: "出口批次", marker: "出口批次列表" },
    { menu: "倒挂预警", marker: "预警列表" },
  ];

  for (const item of pages) {
    await page.getByRole("button", { name: item.menu }).click();
    await expect(page.locator(".topbar h1")).toHaveText(item.menu);
    await expect(page.getByText(item.marker).first()).toBeVisible();
  }
});

test("保税闭环分组可以折叠展开且当前页面分组保持展开", async ({ page }) => {
  await loginAsAdmin(page);

  await page.getByRole("button", { name: "保税闭环管理" }).click();
  await expect(page.getByRole("button", { name: "保税流程导航" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "原料到货换标指引" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "供应商原标签留存" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "二维码台账" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "标签预览与打印" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "扫码流水" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "扫码确认" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "PDA 作业审核" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "手册余额" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "进口批次" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "库存流水" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "库存冲正" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "二维码状态纠正" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "外发加工" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "生产投入产出" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "出口批次" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "倒挂预警" })).toHaveCount(0);

  await page.getByRole("button", { name: "保税闭环管理" }).click();
  await expect(page.getByRole("button", { name: "保税流程导航" })).toBeVisible();
  await expect(page.getByRole("button", { name: "原料到货换标指引" })).toBeVisible();
  await expect(page.getByRole("button", { name: "供应商原标签留存" })).toBeVisible();
  await expect(page.getByRole("button", { name: "二维码台账" })).toBeVisible();
  await expect(page.getByRole("button", { name: "标签预览与打印" })).toBeVisible();
  await expect(page.getByRole("button", { name: "扫码流水" })).toBeVisible();
  await expect(page.getByRole("button", { name: "扫码确认" })).toBeVisible();
  await expect(page.getByRole("button", { name: "PDA 作业审核" })).toBeVisible();
  await expect(page.getByRole("button", { name: "手册余额" })).toBeVisible();
  await expect(page.getByRole("button", { name: "库存冲正" })).toBeVisible();
  await expect(page.getByRole("button", { name: "二维码状态纠正" })).toBeVisible();
  await expect(page.getByRole("button", { name: "外发加工" })).toBeVisible();
  await expect(page.getByRole("button", { name: "生产投入产出" })).toBeVisible();
  await expect(page.getByRole("button", { name: "出口批次" })).toBeVisible();
  await expect(page.getByRole("button", { name: "倒挂预警" })).toBeVisible();

  await page.getByRole("button", { name: "手册余额" }).click();
  await expect(page.locator(".topbar h1")).toHaveText("手册余额");
  await expect(page.getByText("手册余额列表").first()).toBeVisible();

  await page.getByRole("button", { name: "保税闭环管理" }).click();
  await expect(page.getByRole("button", { name: "保税流程导航" })).toBeVisible();
  await expect(page.getByRole("button", { name: "原料到货换标指引" })).toBeVisible();
  await expect(page.getByRole("button", { name: "供应商原标签留存" })).toBeVisible();
  await expect(page.getByRole("button", { name: "二维码台账" })).toBeVisible();
  await expect(page.getByRole("button", { name: "标签预览与打印" })).toBeVisible();
  await expect(page.getByRole("button", { name: "扫码流水" })).toBeVisible();
  await expect(page.getByRole("button", { name: "扫码确认" })).toBeVisible();
  await expect(page.getByRole("button", { name: "PDA 作业审核" })).toBeVisible();
  await expect(page.getByRole("button", { name: "手册余额" })).toBeVisible();
  await expect(page.getByRole("button", { name: "库存冲正" })).toBeVisible();
  await expect(page.getByRole("button", { name: "二维码状态纠正" })).toBeVisible();
  await expect(page.getByRole("button", { name: "外发加工" })).toBeVisible();
  await expect(page.getByRole("button", { name: "生产投入产出" })).toBeVisible();
  await expect(page.getByRole("button", { name: "出口批次" })).toBeVisible();
  await expect(page.getByRole("button", { name: "倒挂预警" })).toBeVisible();
});

test("首页工作台展示 P1 保税闭环提醒并可跳转", async ({ page }) => {
  await loginAsAdmin(page);

  await expect(page.getByText("系统推荐操作路径")).toBeVisible();
  await expect(page.getByText("先维护基础档案")).toBeVisible();
  await expect(page.getByText("P1 主闭环已开放")).toBeVisible();

  await expect(page.getByText("P1 保税闭环提醒")).toBeVisible();
  await expect(
    page.getByText("P1 主闭环页面已开放；Dashboard 当前统计仍以进口批次、库存流水和手册余额为主"),
  ).toBeVisible();

  const links = [
    { link: "查看保税流程导航", heading: "保税流程导航", marker: "P1 主闭环流程" },
    { link: "查看手册余额", heading: "手册余额", marker: "手册余额列表" },
    { link: "查看进口批次", heading: "进口批次", marker: "进口批次列表" },
    { link: "查看库存流水", heading: "库存流水", marker: "库存流水列表" },
    { link: "查看外发加工", heading: "外发加工", marker: "外发加工单列表" },
    { link: "查看生产投入产出", heading: "生产投入产出", marker: "生产记录列表" },
    { link: "查看出口批次", heading: "出口批次", marker: "出口批次列表" },
    { link: "查看倒挂预警", heading: "倒挂预警", marker: "预警列表" },
  ];

  for (const item of links) {
    await page.getByRole("link", { name: item.link }).click();
    await expect(page.locator(".topbar h1")).toHaveText(item.heading);
    await expect(page.getByText(item.marker).first()).toBeVisible();
    await page.getByRole("button", { name: "首页工作台" }).click();
    await expect(page.locator(".topbar h1")).toHaveText("首页工作台");
  }
});
