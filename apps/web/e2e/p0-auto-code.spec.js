const { test, expect } = require("@playwright/test");

async function loginAsAdmin(page) {
  test.skip(!process.env.PORTFOLIO_EDITOR_PASSWORD, "写入流程需本机显式配置演示编辑账号");
  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("editor@example.test");
  await page.getByLabel("密码").fill(process.env.PORTFOLIO_EDITOR_PASSWORD);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.locator(".topbar h1")).toHaveText("首页工作台");
}

async function openCreateModal(page, menuName, addButtonName) {
  await page.getByRole("button", { name: menuName }).click();
  await expect(page.locator(".topbar h1")).toHaveText(menuName);
  await page.getByRole("button", { name: addButtonName }).click();
  const modal = page.locator(".modal-panel");
  await expect(modal).toBeVisible();
  return modal;
}

async function verifyAutoCode(page, modal, fieldLabel, prefix) {
  const input = modal.getByLabel(fieldLabel);
  const generateButton = modal.getByRole("button", { name: "自动生成" });

  await expect(input).toHaveValue("");
  await generateButton.click();
  await expect(input).toHaveValue(new RegExp(`^${prefix}-\\d{6}-\\d{3}$`));

  await input.fill(`${prefix}-MANUAL-001`);
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("覆盖当前编号");
    await dialog.dismiss();
  });
  await generateButton.click();
  await expect(input).toHaveValue(`${prefix}-MANUAL-001`);
}

test("主要新增表单支持自动生成内部编号", async ({ page }) => {
  await loginAsAdmin(page);

  const cases = [
    { menu: "客户管理", add: "新增客户", field: "客户编号", prefix: "CUS" },
    { menu: "项目管理", add: "新增项目", field: "项目编号", prefix: "PRJ" },
    { menu: "进料加工手册", add: "新增手册", field: "手册编号", prefix: "MAN" },
    { menu: "料件管理", add: "新增料件", field: "料件编号", prefix: "MAT" },
    { menu: "成品/中间品", add: "新增成品/中间品", field: "物料编号", prefix: "ITEM" },
  ];

  for (const item of cases) {
    const modal = await openCreateModal(page, item.menu, item.add);
    await verifyAutoCode(page, modal, item.field, item.prefix);
    await modal.getByRole("button", { name: "关闭" }).click();
  }
});

test("新增手册默认带出运营工厂企业信息", async ({ page }) => {
  await loginAsAdmin(page);

  const modal = await openCreateModal(page, "进料加工手册", "新增手册");

  await expect(modal.getByRole("textbox", { name: /^经营企业 / })).toHaveValue("运营工厂");
  await expect(modal.getByRole("textbox", { name: /^加工企业 / })).toHaveValue("运营工厂");
  await expect(modal.getByLabel("经营企业海关编码")).toHaveValue("待确认");
  await expect(modal.getByLabel("加工企业海关编码")).toHaveValue("待确认");
  await expect(modal.getByText("不要把外发单位误填为加工企业")).toBeVisible();
});
