const path = require("node:path");
const { test, expect } = require("@playwright/test");

const origin = "http://popup-regression.example.test";
const emptyList = { items: [], total: 0, page: 1, pageSize: 10 };
const list = items => ({ ...emptyList, items, total: items.length });
const manual = { id: "sample-manual", manualNo: "DEMO-MANUAL-742", status: "启用" };
const batches = ["A", "B"].map(letter => ({
  id: "batch-" + letter, exportBatchNo: "DEMO-EXPORT-" + letter, exportStatus: "待出库", items: [],
}));
const release = {
  id: "sample-release", releaseNo: "DEMO-RELEASE-93", releaseType: "OQC", status: "启用",
  batchCode: { id: "LOT-X", batchCode: "L-17" },
  decidedBy: { id: "U-D", name: "决定人甲" }, responsibleUser: { id: "U-R", name: "责任人乙" },
};
const access = { user: { id: "tester", name: "演练员" }, role: { code: "admin" }, canWriteBusiness: true };
let assets;

test.beforeAll(async () => {
  const { build } = await import("vite");
  const root = path.resolve(__dirname, "..");
  const bundle = await build({ root, envFile: false, logLevel: "error", build: { write: false } });
  assets = new Map(bundle.output.map(file => [
    "/" + file.fileName, file.type === "chunk" ? file.code : file.source,
  ]));
});

async function openPage(page, routeKey, read) {
  const writes = [];
  await page.addInitScript(() => localStorage.setItem("p0_web_token", "synthetic-popup-test"));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "Authorization,Content-Type",
      "Access-Control-Allow-Methods": "GET,OPTIONS",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname.startsWith("/api/v1/")) {
      const key = url.pathname.slice("/api/v1".length);
      if (request.method() !== "GET") {
        writes.push(key);
        return route.fulfill({ status: 405, headers });
      }
      try {
        const data = key === "/auth/me" ? access : await read(key, url.searchParams);
        return route.fulfill({ headers, json: { success: true, data: data ?? emptyList } });
      } catch (failure) {
        return route.fulfill({ status: 503, headers, json: { success: false, error: { message: failure.message } } });
      }
    }
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    if (url.origin !== origin || !assets.has(file)) return route.fulfill({ status: 404 });
    const mime = file.endsWith(".js") ? "application/javascript" : file.endsWith(".css") ? "text/css" : "text/html";
    return route.fulfill({ contentType: mime, body: assets.get(file) });
  });
  await page.goto(origin + "/#/" + routeKey);
  return writes;
}

async function expectInViewport(dialog, page) {
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate(node => {
    const { x, right, top, bottom } = node.getBoundingClientRect();
    return x >= -1 && right <= innerWidth + 1 && top >= -1 && bottom <= innerHeight + 1 &&
      node.scrollWidth <= node.clientWidth + 1;
  })).toBe(true);
  await expect(page.getByRole("dialog")).toHaveCount(1);
}

for (const width of [1320, 390]) {
  test.describe("弹窗 · " + width + "px", () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 660 } });

    test("手册详情在弹窗中显示所点单号，关闭回到原行", async ({ page }) => {
      const writes = await openPage(page, "manuals", key => {
        if (key === "/manuals") return list([manual]);
        if (key === "/manuals/" + manual.id) return manual;
      });
      const trigger = page.getByRole("button", { name: "详情", exact: true });
      await expect(trigger).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "手册详情" });
      await expect(dialog.getByRole("heading", { name: manual.manualNo })).toBeVisible();
      await expectInViewport(dialog, page);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      expect(writes).toEqual([]);
    });

    test("质量放行高级筛选可取消、应用六个条件，并在无结果时保留选项", async ({ page }) => {
      const requests = [];
      const writes = await openPage(page, "quality-inspection-releases", (key, params) => {
        if (key !== "/quality-inspection-releases") return;
        requests.push(Object.fromEntries(params));
        return params.has("batchCodeId") ? emptyList : list([release]);
      });
      await expect(page.getByRole("cell", { name: release.releaseNo })).toBeVisible();
      const trigger = page.getByRole("button", { name: "展开高级筛选" });
      const dialog = page.getByRole("dialog", { name: "更多筛选" });
      const options = [["批次号", "LOT-X"], ["决定人", "U-D"], ["责任人", "U-R"], ["是否关键", "true"]];
      const dates = [["决定时间开始", "2026-06-01T08:15"], ["决定时间结束", "2026-07-01T09:30"]];
      const startCount = requests.length;
      await trigger.click();
      await expectInViewport(dialog, page);
      await dialog.getByRole("combobox", { name: "批次号", exact: true }).selectOption("LOT-X");
      await dialog.getByRole("button", { name: "取消" }).click();
      await expect(trigger).toBeFocused();
      expect(requests).toHaveLength(startCount);
      await trigger.click();
      await expect(dialog.getByRole("combobox", { name: "批次号", exact: true })).toHaveValue("");
      for (const [label, value] of options) await dialog.getByRole("combobox", { name: label, exact: true }).selectOption(value);
      for (const [label, value] of dates) await dialog.getByLabel(label, { exact: true }).fill(value);
      await dialog.getByRole("button", { name: "查询" }).click();
      await expect(dialog).toHaveCount(0);
      await expect.poll(() => requests.length).toBe(startCount + 1);
      expect(requests.at(-1)).toMatchObject({
        page: "1", batchCodeId: "LOT-X", decidedById: "U-D", responsibleUserId: "U-R",
        isCritical: "true", decidedAtFrom: dates[0][1], decidedAtTo: dates[1][1],
      });
      await expect(page.getByRole("cell", { name: release.releaseNo })).toHaveCount(0);
      await trigger.click();
      for (const [label, value] of options) await expect(dialog.getByRole("combobox", { name: label, exact: true })).toHaveValue(value);
      for (const [label, value] of dates) await expect(dialog.getByLabel(label, { exact: true })).toHaveValue(value);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      expect(writes).toEqual([]);
    });

    test("迟到的出口详情不覆盖新选择，失败时隐藏操作，重试恢复本批", async ({ page }) => {
      let completeFirstRead;
      let slow = true;
      let fail = false;
      const writes = await openPage(page, "p1-export-batches", async key => {
        if (key === "/p1/export-batches") return list(batches);
        const batch = batches.find(item => key === "/p1/export-batches/" + item.id);
        if (!batch) return;
        if (batch === batches[0] && slow) await new Promise(resolve => { completeFirstRead = resolve; });
        if (batch === batches[0] && fail) throw Error("演练详情暂时不可用");
        return { ...batch, remark: "详情凭据 " + batch.id };
      });
      const open = batch => page.getByRole("row").filter({ hasText: batch.exportBatchNo }).getByRole("button", { name: "详情", exact: true });
      const dialog = page.getByRole("dialog", { name: "出货单详情", exact: true });
      const outbound = dialog.getByRole("button", { name: "确认成品出库", exact: true });
      await expect(open(batches[0])).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await open(batches[0]).click();
      await expect.poll(() => typeof completeFirstRead).toBe("function");
      await expect(outbound).toHaveCount(0);
      await page.keyboard.press("Escape");
      await open(batches[1]).click();
      await expect(dialog).toContainText("详情凭据 batch-B");
      const lateResponse = page.waitForResponse(r => new URL(r.url()).pathname.endsWith("/p1/export-batches/batch-A"));
      slow = false;
      completeFirstRead();
      await (await lateResponse).finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await expect(dialog).not.toContainText(batches[0].exportBatchNo);
      await expect(dialog).toContainText("详情凭据 batch-B");
      await expect(outbound).toBeEnabled();
      await expectInViewport(dialog, page);
      await page.keyboard.press("Escape");
      await expect(open(batches[1])).toBeFocused();
      fail = true;
      await open(batches[0]).click();
      await expect(dialog.getByRole("alert")).toContainText("演练详情暂时不可用");
      await expect(dialog).not.toContainText(batches[1].exportBatchNo);
      await expect(outbound).toHaveCount(0);
      fail = false;
      await dialog.getByRole("button", { name: "重试详情" }).click();
      await expect(dialog).toContainText("详情凭据 batch-A");
      await expect(outbound).toBeEnabled();
      await page.keyboard.press("Escape");
      await expect(open(batches[0])).toBeFocused();
      expect(writes).toEqual([]);
    });
  });
}
