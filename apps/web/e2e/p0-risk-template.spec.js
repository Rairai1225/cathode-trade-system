const { test, expect } = require("@playwright/test");

async function loginAsAdmin(page) {
  test.skip(!process.env.PORTFOLIO_EDITOR_PASSWORD, "写入流程需本机显式配置演示编辑账号");
  await page.goto("/#/login");
  await page.getByLabel("邮箱").fill("editor@example.test");
  await page.getByLabel("密码").fill(process.env.PORTFOLIO_EDITOR_PASSWORD);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.locator(".topbar h1")).toHaveText("首页工作台");
}

test("风险事项模板可辅助填充并继续编辑", async ({ page }) => {
  await loginAsAdmin(page);

  await page.getByRole("button", { name: "风险事项" }).click();
  await expect(page.locator(".topbar h1")).toHaveText("风险事项");
  await page.getByRole("button", { name: "新增风险" }).click();

  const modal = page.locator(".modal-panel");
  await expect(modal).toBeVisible();
  await modal.getByLabel("常见风险模板").selectOption("单耗未确认");

  await expect(modal.getByLabel("风险标题")).toHaveValue("单耗尚未完成工艺或关务确认");
  await expect(modal.getByLabel("风险类型")).toHaveValue("单耗风险");
  await expect(modal.getByLabel("风险等级")).toHaveValue("高");
  await expect(modal.getByLabel("风险描述")).toHaveValue(/可能影响手册备案、单耗申报或后续核销/);
  await expect(modal.getByLabel("处理措施")).toHaveValue(/工艺确认净耗/);
  await expect(modal.getByText("已根据模板填充，可继续修改")).toBeVisible();
  await expect(modal.getByText("不是 AI 自动判断结果")).toBeVisible();

  await modal.getByLabel("风险标题").fill("人工调整后的风险标题");
  await expect(modal.getByLabel("风险标题")).toHaveValue("人工调整后的风险标题");
});

test("风险模板可以带出字典以外的 P0 风险类型", async ({ page }) => {
  await loginAsAdmin(page);

  await page.getByRole("button", { name: "风险事项" }).click();
  await page.getByRole("button", { name: "新增风险" }).click();

  const modal = page.locator(".modal-panel");
  await modal.getByLabel("常见风险模板").selectOption("附件未提交海关");

  await expect(modal.getByLabel("风险类型")).toHaveValue("附件风险");
  await expect(modal.getByLabel("风险等级")).toHaveValue("中");
});
