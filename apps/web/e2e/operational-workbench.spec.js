const path = require("node:path");
const fs = require("node:fs/promises");
const { test, expect } = require("@playwright/test");

const origin = "http://127.0.0.1:3000";
const menuKeys = ["dashboard", "consumptions", "p1-inventory-movements"];
const access = {
  user: { name: "只读审阅人", role: "readonly" },
  role: { code: "readonly", name: "只读" },
  menuKeys, permissions: menuKeys.map((key) => "page." + key), actionPermissions: [],
};
const movement = {
  id: "inventory-03", movementNo: "MOVE-003", quantity: 17.25, unit: "kg",
  itemKind: "material", material: { code: "MAT-01", name: "硫酸镍" },
  manual: { manualNo: "BOOK-01" }, movementType: "进口入库",
  direction: "增加", status: "已确认", stockLocation: "仓库",
  warehouseNameSnapshot: "原料区", storageLocationNameSnapshot: "A-01",
  movementAt: "2030-01-01", sourceModule: "进口批次", sourceNo: "SOURCE-003",
};
const task = { id: "task-01", title: "核对回收量", taskType: "复核", status: "待处理", priority: "高", dueDate: "2030-01-02" };
const risk = { id: "risk-02", title: "处理待核差额", riskType: "物料平衡", status: "核对中", riskLevel: "高", owner: { name: "质量复核岗" }, requiredResolutionDate: "2030-01-03", description: "抽查差额来源" };
let staticFiles;

test.beforeAll(async () => {
  const { build } = await import("vite");
  const bundle = await build({ root: path.resolve(__dirname, ".."), configFile: path.resolve(__dirname, "../vite.config.js"), envFile: false,
    logLevel: "error", build: { write: false } });
  staticFiles = new Map(bundle.output.map((file) => ["/" + file.fileName, file.type === "chunk" ? file.code : file.source]));
});

async function capture(page, key, width) {
  const dir = process.env.WORKBENCH_CAPTURE_DIR;
  if (!dir || ![390, 1440].includes(width)) return;
  await fs.mkdir(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, key + "-" + width + ".png"), animations: "disabled" });
}

function dataFor(url) {
  switch (url.pathname.replace("/api/v1", "")) {
    case "/auth/me": return access;
    case "/dashboard/summary": return {
      customerCount: 3, projectCount: 2, manualCount: 2, documentCount: 6, consumptionCount: 3,
      pendingTaskCount: 3, overdueTaskCount: 2, highRiskCount: 1, correctionDocumentCount: 0, pendingConsumptionCount: 0,
    };
    case "/dashboard/p1-summary": return { manualBalanceTotal: 3, inventoryMovementTotal: 1, recentInventoryMovementCount: 1 };
    case "/dashboard/my-tasks": return { items: [task], total: 1 };
    case "/dashboard/overdue-tasks": return { items: [task, { ...task, id: "task-02", title: "追踪逾期任务" }], total: 2 };
    case "/dashboard/high-risks": return { items: [risk], total: 1 };
    case "/p1/inventory-movements": return { items: [movement], total: 1 };
    case "/p1/inventory-movements/inventory-03": return movement;
    default: return { items: [], total: 0 };
  }
}

test("正式工作台和库存流水在四个屏宽可读可用", async ({ page }) => {
  test.setTimeout(60_000);
  const faults = [];
  page.on("pageerror", (error) => faults.push(error.message));
  await page.addInitScript(() => window.localStorage.setItem("p0_web_token", "local-test-session"));
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "http://127.0.0.1:3001" && url.pathname.startsWith("/api/")) {
      const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, OPTIONS" };
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (request.method() === "GET") return route.fulfill({ headers, json: { success: true, data: dataFor(url) } });
    }
    if (url.origin === origin && request.method() === "GET") {
      const filename = url.pathname === "/" ? "/index.html" : url.pathname;
      if (staticFiles.has(filename)) {
        const contentType = filename.endsWith(".js") ? "application/javascript" : filename.endsWith(".css") ? "text/css" : "text/html";
        return route.fulfill({ contentType, body: staticFiles.get(filename) });
      }
      if (filename === "/favicon.ico") return route.fulfill({ status: 204 });
    }
    faults.push(`${request.method()} ${url.pathname}`);
    return route.abort("blockedbyclient");
  });

  for (const width of [1440, 1024, 390, 320]) {
    await test.step(`${width}px`, async () => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(origin + "/#/dashboard");
      const queue = page.getByRole("region", { name: "待办与异常" });
      await expect(queue.getByRole("button", { name: /我的待办任务.*1/ })).toBeInViewport();
      await queue.getByRole("button", { name: /逾期任务.*2/ }).click();
      const overdue = page.getByRole("dialog", { name: "逾期任务" });
      await expect(overdue.getByText("追踪逾期任务")).toBeVisible();
      await overdue.getByRole("button", { name: "关闭" }).click();
      await queue.getByRole("button", { name: /高风险事项.*1/ }).click();
      const risks = page.getByRole("dialog", { name: "高风险事项" });
      const riskButton = risks.getByRole("button", { name: new RegExp(risk.title) });
      await riskButton.focus();
      await page.keyboard.press("Enter");
      const riskDetail = page.getByRole("dialog", { name: "风险详情" });
      await expect(riskDetail.getByText(risk.id, { exact: true })).toBeVisible();
      await expect(riskDetail.getByText(risk.description)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(riskButton).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("link", { name: "查看单耗台账" })).toHaveAttribute("href", "#/consumptions");
      await expect(page.getByRole("button", { name: "查看领导驾驶舱" })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const overview = page.locator(".operations-overview");
      await expect(overview).not.toHaveAttribute("open", "");
      await overview.locator("summary").click();
      await expect(page.getByRole("dialog", { name: "业务概况" }).getByText("客户数量")).toBeVisible();
      await page.keyboard.press("Escape");

      await page.evaluate(() => { window.scrollTo(0, 0); document.activeElement?.blur(); });
      await capture(page, "dashboard", width);
      await page.getByRole("link", { name: "查看库存流水" }).click();
      await expect(page.getByRole("heading", { name: "库存流水列表" })).toBeVisible();
      await page.getByRole("button", { name: "选手册看汇总" }).click();
      const filters = page.getByRole("dialog", { name: "筛选库存流水" });
      await expect(filters.getByLabel("所属手册")).toBeFocused();
      await page.keyboard.press("Escape");
      const table = page.getByRole("table", { name: "库存流水" });
      await expect(table.getByText("MOVE-003", { exact: true })).toBeVisible();
      await expect(table.getByText("已确认", { exact: true })).toBeVisible();
      const qty = table.locator('td[data-mobile="数量"]');
      await expect(qty).toContainText("17.25");
      await expect(qty.locator(".inventory-inline-unit")).toBeVisible();
      const details = table.getByRole("button", { name: "详情" });
      const rect = await details.boundingBox();
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1);
      await expect(table.getByRole("button", { name: /编辑|作废/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "新增调整" })).toHaveCount(0);
      await page.evaluate(() => { window.scrollTo(0, 0); document.activeElement?.blur(); });
      await capture(page, "inventory", width);
      await details.click();
      await expect(page.getByRole("dialog", { name: "库存流水详情" }).getByText("SOURCE-003")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await page.screenshot()).toBeInstanceOf(Buffer);
      expect(faults).toEqual([]);
    });
  }
});
