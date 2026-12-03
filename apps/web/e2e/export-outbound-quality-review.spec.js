const path = require("node:path");
const fs = require("node:fs/promises");
const { test, expect } = require("@playwright/test");
const origin = "http://127.0.0.1:3000";
const batch = { id: "case-export", exportBatchNo: "CASE-F01-QA-EXTRA", exportStatus: "待出库", stockLocation: "案例成品仓", items: [{ id: "line", exportQuantity: 1, unit: "kg" }] };
const action = "确认出口出库并生成库存流水";
const conditional = { id: "release", releaseNo: "CASE-F01-QA-REL", exportBatchId: batch.id, releaseType: "OQC", status: "启用", releaseStatus: "已决定", releaseDecision: "有条件放行", validFrom: "2025-01-01T00:00:00Z", validUntil: "2031-01-01T00:00:00Z", conditionalRequirements: "装车前复核标签并签收", qualityResponsibleDepartment: "质检岗" };
const revoked = { ...conditional, releaseStatus: "已撤销", isRevoked: true, revocationReason: "标签复核未通过" };
let assets;
test.beforeAll(async () => {
  const { build } = await import("vite");
  const bundle = await build({ root: path.resolve(__dirname, ".."), configFile: path.resolve(__dirname, "../vite.config.js"), envFile: false, logLevel: "error", build: { write: false } });
  assets = new Map(bundle.output.map((f) => ["/" + f.fileName, f.type === "chunk" ? f.code : f.source]));
});

async function workspace(page, { qualityAccess = true } = {}) {
  const scenario = { record: conditional, fail: false, writes: [], scopedReads: 0 };
  const menu = ["p1-export-batches", ...(qualityAccess ? ["quality-inspection-releases"] : [])];
  const perm = "action.export.confirmOutbound";
  const access = { user: { name: "演练经办人" }, role: { code: "customs", name: "关务" }, menuKeys: menu, permissions: [...menu.map(k => "page." + k), perm], actionPermissions: [perm], canWriteBusiness: true };
  await page.addInitScript(() => localStorage.setItem("p0_web_token", "fictional-browser-sample"));
  await page.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Authorization,Content-Type", "Access-Control-Allow-Methods": "GET,OPTIONS,POST" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname.startsWith("/api/v1/")) {
      const key = url.pathname.slice(7);
      let data = { items: [], total: 0, page: 1, pageSize: 20 };
      if (req.method() !== "GET") {
        scenario.writes.push([req.method(), key]);
        data = { exportBatch: batch, generatedMovements: [] };
      } else if (key === "/auth/me") data = access;
      else if (key === "/p1/export-batches") data = { ...data, items: [batch], total: 1 };
      else if (key === "/p1/export-batches/" + batch.id) data = batch;
      else if (key === "/quality-inspection-releases") {
        if (url.searchParams.get("exportBatchId") === batch.id) scenario.scopedReads++;
        if (scenario.fail) return route.fulfill({ status: 503, headers, json: { success: false, error: { message: "演练断开" } } });
        data = { ...data, items: scenario.record ? [scenario.record] : [], total: scenario.record ? 1 : 0 };
      }
      return route.fulfill({ headers, json: { success: true, data } });
    }
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    if (url.origin === origin && assets.has(file)) return route.fulfill({ contentType: file.endsWith(".js") ? "application/javascript" : file.endsWith(".css") ? "text/css" : "text/html", body: assets.get(file) });
    return route.fulfill({ status: 404 });
  });
  await page.goto(origin + "/#/p1-export-batches");
  await page.getByRole("row").filter({ hasText: batch.exportBatchNo }).getByRole("button", { name: "详情", exact: true }).click();
  await expect(page.getByRole("button", { name: action, exact: true })).toBeVisible();
  return scenario;
}

test("打开、取消、重新打开与重试只读取本批；末次明确提交才调用出库", async ({ page }) => {
  const sample = await workspace(page);
  const open = page.getByRole("button", { name: action, exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: action });
  await expect(dialog.getByText("放行条件：装车前复核标签并签收。")).toBeVisible();
  await expect(dialog.getByText("质检岗", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/2031/)).toBeVisible();
  await dialog.getByRole("button", { name: "取消" }).click();
  sample.record = revoked;
  const reads = sample.scopedReads;
  await open.click();
  await expect(dialog.getByText(/原决定已撤销/)).toBeVisible();
  expect(sample.scopedReads).toBeGreaterThan(reads);
  for (const width of [1320,390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 660 });
    const dir = process.env.OUTBOUND_REVIEW_CAPTURE;
    if (dir) {
      await fs.mkdir(dir, { recursive: true });
      await page.screenshot({ path: path.join(dir, "出口确认质量核对-" + width + ".png"), animations: "disabled" });
    }
  }
  sample.fail = true;
  await dialog.getByRole("button", { name: "重新读取放行记录" }).click();
  await expect(dialog.getByRole("alert")).toContainText("记录未完整读取");
  await expect(dialog.getByText(/原决定已撤销/)).toHaveCount(0);
  sample.fail = false;
  sample.record = null;
  await dialog.getByRole("button", { name: "重新读取放行记录" }).click();
  await expect(dialog.getByText(/本批暂无质量放行记录/)).toBeVisible();
  expect(sample.writes).toEqual([]);
  await dialog.getByRole("button", { name: action }).click();
  await expect(dialog).toHaveCount(0);
  expect(sample.writes).toEqual([["POST", "/p1/export-batches/case-export/confirm-outbound"]]);
});

test("无质量查看权限时显示待人工核对，保持原出库动作权限", async ({ page }) => {
  const sample = await workspace(page, { qualityAccess: false });
  await page.getByRole("button", { name: action, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: action });
  await expect(dialog.getByText(/当前角色无权查看质量放行记录/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: action })).toBeEnabled();
  await dialog.getByRole("button", { name: "取消" }).click();
  expect(sample.scopedReads).toBe(0);
  expect(sample.writes).toEqual([]);
});
