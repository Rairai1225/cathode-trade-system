const fs = require("node:fs/promises");
const path = require("node:path");
const { test, expect } = require("@playwright/test");

const webOrigin = "http://127.0.0.1:3000";
const apiOrigin = "http://127.0.0.1:3001";
const pages = ["manuals", "manual-overview", "customs-package", "manual-timeline"];
const access = {
  user: { name: "虚构复核员", role: "readonly" },
  role: { code: "readonly", name: "复核员" },
  menuKeys: pages, permissions: pages.map((key) => "page." + key), actionPermissions: [],
};
const manuals = ["A", "B"].map((code) => ({
  id: "fixture&" + code, manualNo: "SIM-H2030-" + code, unifiedNo: "SIM-U-" + code,
  projectId: "SIM-P-" + code, project: { name: "模拟批次 " + code },
  supervisingCustoms: "虚构监管机构", operatingEnterprise: "虚构材料厂",
  processingEnterprise: "虚构加工厂", validFrom: "2030-01-01", validTo: "2030-11-30",
  verificationDeadline: "2030-12-31", outsourcedFilingStatus: "已备案",
  consumptionDeclarationStatus: "已复核", dataStatus: "已核对", status: "执行中",
}));
const projects = manuals.map((m) => ({ id: m.projectId, code: m.projectId, name: m.project.name }));
const cors = {
  "Access-Control-Allow-Origin": webOrigin,
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
let assets;
test.beforeAll(async () => {
  const { build } = await import("vite");
  const built = await build({
    root: path.resolve(__dirname, ".."), configFile: path.resolve(__dirname, "../vite.config.js"), envDir: false,
    logLevel: "error", build: { write: false },
  });
  assets = new Map(built.output.map((f) => ["/" + f.fileName, f.type === "chunk" ? f.code : f.source]));
});

function overview(manual) {
  return {
    manual, project: { projectName: manual.project.name },
    summary: {
      manualStatus: "执行中", validityStatus: "有效", verificationStatus: "未到期",
      documentCompletionRate: 75, negativeBalanceCount: 0, alertTotalCount: 2, highAlertCount: 1,
      bottleneckTotalCount: 1, overdueBottleneckCount: 0, openTaskCount: 2, openRiskCount: 1,
    },
    sections: [{
      key: "consumption", title: "单耗状态", status: "正常", metrics: [{ label: "复核批次", value: 2 }],
      records: [{ title: manual.manualNo + " · 虚构复核记录", description: "本批凭据已核对", status: "已复核", quantityInfo: "500 kg" }],
    }],
    relatedLinks: [{ label: "海关资料包", route: "customs-package" }],
  };
}

for (const width of [1440, 390, 320]) {
  test(`正式手册详情进入监管视图，延期结果不会覆盖另一本手册 · ${width}px`, async ({ page }) => {
    const [a, b] = manuals;
    const requests = [];
    const faults = [];
    const scopedRequests = [];
    let releaseA;
    let failB = true;
    let holdA = false;
    const delayedA = new Promise((resolve) => { releaseA = resolve; });
    page.on("pageerror", (error) => faults.push(error.message));
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 1000 });
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === webOrigin && request.method() === "GET") {
        const name = url.pathname === "/" ? "/index.html" : url.pathname;
        if (assets.has(name)) {
          const mime = name.endsWith(".js") ? "application/javascript" : name.endsWith(".css") ? "text/css" : "text/html";
          return route.fulfill({ contentType: mime, body: assets.get(name) });
        }
        if (name === "/favicon.ico") return route.fulfill({ status: 204 });
      }
      if (url.origin === apiOrigin && url.pathname.startsWith("/api/v1/")) {
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
        if (request.method() === "POST" && url.pathname === "/api/v1/auth/login") {
          return route.fulfill({ headers: cors, json: { success: true, data: { token: "fixture-session" } } });
        }
        if (request.method() === "GET") {
          const endpoint = decodeURIComponent(url.pathname.slice("/api/v1".length));
          let data;
          if (endpoint === "/auth/me") data = access;
          if (endpoint === "/manuals") data = { items: manuals, total: manuals.length };
          if (endpoint === "/projects") data = { items: projects, total: projects.length };
          if (endpoint.startsWith("/dictionaries/by-type/")) data = [];
          if (endpoint.startsWith("/manuals/")) data = manuals.find((m) => endpoint === "/manuals/" + m.id);
          if (endpoint === "/p1/customs-package" || endpoint === "/p1/manual-timeline") {
            const id = url.searchParams.get("manualId");
            const manual = manuals.find((item) => item.id === id);
            scopedRequests.push([endpoint, id, url.searchParams.get("projectId")]);
            if (manual) data = endpoint === "/p1/customs-package"
              ? { manual, summary: {}, sections: [], missingItems: [], riskTips: [] }
              : { summary: {}, events: [{ id, title: "虚构时间线 " + manual.manualNo, eventTime: "2030-02-02", sourceModule: "manual" }] };
          }
          if (endpoint === "/p1/manual-overview") {
            const id = url.searchParams.get("manualId");
            const manual = manuals.find((m) => m.id === id);
            requests.push([id, url.searchParams.get("projectId")]);
            if (manual === a && holdA) await delayedA;
            if (manual === b && failB) {
              return route.fulfill({ status: 503, headers: cors, json: { success: false, error: { message: "虚构监管记录暂不可用" } } });
            }
            if (manual) data = overview(manual);
          }
          if (data !== undefined) return route.fulfill({ headers: cors, json: { success: true, data } });
        }
      }
      faults.push(request.method() + " " + url.pathname);
      return route.abort("blockedbyclient");
    });

    const sharedManual = webOrigin + "/#/manual-overview?manualId=" + encodeURIComponent(a.id);
    await page.goto(sharedManual);
    const signIn = page.getByRole("button", { name: "登录", exact: true });
    await expect(signIn).toBeVisible();
    await page.reload();
    await expect(signIn).toBeVisible();
    expect(requests).toEqual([]);
    await signIn.click();
    await expect(page.getByRole("heading", { name: a.manualNo, exact: true })).toBeVisible();
    await expect(page).toHaveURL(sharedManual);
    await page.goto(webOrigin + "/#/manuals");
    await page.getByRole("row").filter({ hasText: a.manualNo }).getByRole("button", { name: "详情" }).click();
    const link = page.getByRole("link", { name: "查看本手册监管记录" });
    await expect(link).toHaveAttribute("href", "#/manual-overview?manualId=" + encodeURIComponent(a.id));
    await link.click();
    const selector = page.getByLabel("选择手册");
    const refresh = page.getByRole("button", { name: "刷新监管视图" });
    const heading = (manual) => page.getByRole("heading", { name: manual.manualNo, exact: true });
    await expect(selector).toHaveValue(a.id);
    await expect(heading(a)).toBeVisible();
    await expect(page.getByText(a.manualNo + " · 虚构复核记录")).toBeVisible();
    expect(requests[0]).toEqual([a.id, null]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const summary = page.getByRole("region", { name: "手册监管总览" });
    const stat = (label) => summary.locator("dt", { hasText: label }).locator("..").locator("dd");
    await expect(stat("余额异常")).toHaveText("0");
    await expect(stat("资料完成率")).toHaveText("75%");
    await expect(stat("海关资料包完整度")).toHaveText("待补");
    const positions = await page.locator(".supervision-snapshot .detail-grid > div").evaluateAll((fields) =>
      fields.map((field) => field.getBoundingClientRect().y));
    expect(new Set(positions).size).toBe(width === 1440 ? 2 : 4);
    const selectorBox = await selector.boundingBox();
    expect(selectorBox.x).toBeGreaterThanOrEqual(0);
    expect(selectorBox.x + selectorBox.width).toBeLessThanOrEqual(width);
    if (process.env.MANUAL_SCOPE_SCREENSHOT && width === 1440) {
      await fs.mkdir(path.dirname(process.env.MANUAL_SCOPE_SCREENSHOT), { recursive: true });
      await page.evaluate(() => window.scrollTo(0, 0));
      const png = await page.screenshot({ animations: "disabled" });
      await fs.writeFile(process.env.MANUAL_SCOPE_SCREENSHOT, png, { flag: "wx" });
    }

    // Force A's earlier response to arrive after B has already failed.
    holdA = true;
    const requestedA = page.waitForRequest((r) =>
      r.method() === "GET" && new URL(r.url()).pathname.endsWith("/manual-overview"));
    await refresh.click();
    await requestedA;
    const pendingManualRequests = requests.filter(([id]) => id === a.id).length;
    await page.keyboard.press("Escape");
    await expect(refresh).toBeFocused();
    await expect(refresh).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await selector.selectOption(b.id);
    await expect(heading(a)).toHaveCount(0);
    await expect(page.getByLabel("所属项目")).toHaveValue(b.projectId);
    await refresh.click();
    await expect(page.getByRole("dialog").getByText("虚构监管记录暂不可用")).toBeVisible();
    expect(requests.filter(([id]) => id === a.id)).toHaveLength(pendingManualRequests);
    const staleResponse = page.waitForResponse((r) =>
      new URL(r.url()).pathname.endsWith("/manual-overview") && new URL(r.url()).searchParams.get("manualId") === a.id);
    releaseA();
    await (await staleResponse).finished();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(heading(a)).toHaveCount(0);
    await expect(page.getByRole("dialog").getByText("虚构监管记录暂不可用")).toBeVisible();

    failB = false;
    await page.keyboard.press("Escape");
    await expect(refresh).toBeFocused();
    await refresh.click();
    await expect(page.locator("form select").first()).toHaveValue(b.id);
    await expect(heading(b)).toBeVisible();
    await expect(page.getByText(b.manualNo + " · 虚构复核记录")).toBeVisible();
    await expect(heading(a)).toHaveCount(0);
    expect(requests.at(-1)).toEqual([b.id, b.projectId]);
    await page.getByRole("dialog", { name: "手册监管视图" }).getByRole("button", { name: "海关资料包", exact: true }).click();
    await expect(page).toHaveURL(webOrigin + "/#/customs-package?manualId=" + encodeURIComponent(b.id));
    await expect(page.getByText("海关资料包已刷新", { exact: true })).toBeVisible();
    const packageSelector = page.getByLabel("选择手册");
    await expect(packageSelector).toHaveValue(b.id);
    await expect(heading(b)).toBeVisible();
    expect(scopedRequests.at(-1)).toEqual(["/p1/customs-package", b.id, null]);
    await packageSelector.selectOption(a.id);
    await expect(heading(b)).toHaveCount(0);
    await page.getByRole("button", { name: "查看资料包" }).click();
    await expect(heading(a)).toBeVisible();

    await page.goto(webOrigin + "/#/manual-timeline?manualId=" + encodeURIComponent(b.id));
    const timelineSelector = page.getByRole("combobox", { name: "手册", exact: true });
    const projectOptions = page.getByRole("combobox", { name: "项目", exact: true });
    await expect(projectOptions.locator("option").filter({ hasText: b.projectId })).toHaveText(b.projectId + " · " + b.project.name);
    await expect(timelineSelector).toHaveValue(b.id);
    await expect(page.getByRole("heading", { name: "虚构时间线 " + b.manualNo })).toBeVisible();
    expect(scopedRequests.at(-1)).toEqual(["/p1/manual-timeline", b.id, null]);
    await timelineSelector.selectOption(a.id);
    await expect(page.getByRole("heading", { name: "虚构时间线 " + a.manualNo })).toBeVisible();
    await expect(page.getByRole("heading", { name: "虚构时间线 " + b.manualNo })).toHaveCount(0);
    await page.locator("main").getByRole("button", { name: "手册监管视图", exact: true }).click();
    await expect(page).toHaveURL(webOrigin + "/#/manual-overview?manualId=" + encodeURIComponent(a.id));
    await expect(heading(a)).toBeVisible();
    await page.getByRole("button", { name: "退出", exact: true }).click();
    await page.goto(webOrigin + "/#/system-users");
    await signIn.click();
    await expect(page.locator("main").getByRole("heading", { name: "无权限访问" })).toBeVisible();
    expect(faults).toEqual([]);
  });
}
