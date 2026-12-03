const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");

// Build apps/web before running. Every response comes from dist or this fixture.
const dist = process.env.PORTFOLIO_WEB_DIST || path.resolve(__dirname, "../dist");
const origin = "http://127.0.0.1:3000";
const reviewHash = "#/consumptions";
const material = { id: "mat", name: "演示混配料乙", unit: "kg" };
const product = { id: "prod", name: "NCM-D01", unit: "kg" };
const standard = {
  id: "std", manualId: "handbook", productItemId: product.id, materialId: material.id,
  declarationVersion: "V2", declaredUnitConsumption: 0.25, productItem: product, material,
};
const record = {
  id: "batch", manualId: standard.manualId, consumptionId: standard.id, productionNo: "DEMO-PROD-01",
  productionStage: "演示加工", customsConfirmStatus: "已确认", routeTemplateId: "route",
  inputItems: [{ id: "input", itemKind: "material", materialId: material.id, inputQuantity: 24, unit: "kg", inventoryMovementId: "SIM-IN" }],
  outputItems: [{ id: "output", productItemId: product.id, productItem: product, outputQuantity: 80, unit: "kg", inventoryMovementId: "SIM-OUT" }],
};
const report = {
  id: "lab", reportNo: "DEMO-QC-02", inspectionStatus: "已完成", manualId: standard.manualId,
  productionRecordId: record.id, materialId: material.id,
  items: [{ id: "nickel", itemName: "镍元素含量（原样基）", unit: "%", measuredValue: 14 }],
};
const outsource = {
  id: "handoff", manualId: standard.manualId, routeTemplateId: "route",
  outsourcingNo: "DEMO-OUT-01", outsourcingCompanyName: "委外工厂",
  issueItems: [{
    id: "issue", material, issueQuantity: 42, unit: "kg", inventoryMovementId: "SIM-ISSUE",
    importOrigin: {
      status: "verified", procurementNo: "SIM-BUY", importBatchNo: "SIM-IMPORT", lotCode: "SIM-LOT",
      receiptMovementNo: "SIM-RECEIPT", issueMovementNo: "SIM-ISSUE", unit: "kg",
      receiptQuantity: 60, issueQuantity: 42, evidence: { id: "proof", name: "演示领料凭据", version: "V1" },
    },
  }],
  returnItems: [{id:"return", productItem: product, returnQuantity: 18, unit:"kg", inventoryMovementId:"SIM-RETURN"}],
};
const reviewedClassification = {
  id: "revision-1", revision: 1, status: "reviewed",
  snapshot: {
    materialName: material.name, productionNo: record.productionNo, version: standard.declarationVersion,
    source: { nickelKg: 3.36, inputKg: 24, ratePct: 14, reportNo: report.reportNo, basis: "wet",
      itemName: report.items[0].itemName, movements: [{ movementNo: "SIM-IN", quantity: 24, unit: "kg" }] },
    values: { openingKg: 0.12, closingKg: 0.18, productKg: 3.10, recoveredKg: 0.15, confirmedLossKg: 0.02 },
    evidence: { loss: { id: "proof-loss", name: "演示损耗复核单", version: "V1" } }, pendingKg: 0.03,
  },
};
const list = (items) => ({ items, total: items.length });
const dataByPath = new Map([
  ["/consumptions", list([standard])], ["/consumptions/std", standard],
  ["/materials", list([material])], ["/product-items", list([product])],
  ["/p1/production-records", list([record])], ["/p1/production-records/batch", record],
  ["/p1/outsourcing-orders", list([outsource])], ["/p1/outsourcing-orders/handoff", outsource],
  ["/quality-inspections", list([report])],
  ["/p1/production-records/batch/material-reviews", { items: [reviewedClassification],
    sourceVersion: "revision-source", options: { assays: [], attachments: [] }, currentIssues: [] }],
]);

async function openDashboard(page, canReview) {
  const failures = [];
  const menuKeys = canReview ? ["dashboard", "consumptions", "p1-production-records", "p1-outsourcing-orders", "quality-inspections", "attachments"] : ["dashboard"];
  const access = {
    user: { name: "演示审阅员", role: "演示" },
    role: { code: "readonly", name: "演示" },
    permissions: menuKeys.map((key) => `page.${key}`),
    menuKeys,
    actionPermissions: [],
  };
  page.on("pageerror", (error) => failures.push(error.message));
  await page.addInitScript(() => window.localStorage.setItem("p0_web_token", "synthetic-read-token"));
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization,content-type",
      "Access-Control-Allow-Methods": "GET,OPTIONS",
    };
    if (url.origin === "http://127.0.0.1:3001" && url.pathname.startsWith("/api/")) {
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (request.method() === "GET") {
        const data = url.pathname === "/api/v1/auth/me" ? access : dataByPath.get(url.pathname.slice("/api/v1".length)) || list([]);
        return route.fulfill({ headers, json: { success: true, data } });
      }
    }
    if (url.origin === origin && request.method() === "GET") {
      if (url.pathname === "/") return route.fulfill({ path: path.join(dist, "index.html") });
      if (/^\/assets\/[\w.-]+$/.test(url.pathname)) {
        return route.fulfill({ path: path.join(dist, url.pathname) });
      }
      if (url.pathname === "/favicon.ico") return route.fulfill({ status: 204 });
    }
    failures.push(`${request.method()} ${url.pathname}`);
    await route.abort("blockedbyclient");
  });
  expect(fs.existsSync(path.join(dist, "index.html")), "请先构建网页端").toBeTruthy();
  await page.goto(`${origin}/#/dashboard`);
  await expect(page.getByRole("heading", { name: "首页工作台", exact: true })).toBeVisible();
  return failures;
}

for (const width of [1440, 390]) {
  test(`${width}px 单耗台账关联生产、质检与外发凭据`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const failures = await openDashboard(page, true);
    await page.getByRole("link", { name: "查看单耗台账" }).click();
    await expect(page).toHaveURL(`${origin}/${reviewHash}`);
    const opener = page.getByRole("button", { name: /V2.*NCM-D01.*演示混配料乙/ });
    await opener.click();
    const panel = page.getByRole("dialog", { name: "按生产批次复核单耗", exact: true });
    await expect(panel).toBeVisible();
    await expect(panel.getByLabel("生产记录")).toHaveValue(record.id);
    async function openEvidence(name) {
      const trigger = panel.locator("summary").filter({ hasText: name });
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await trigger.click();
      const dialog = page.getByRole("dialog", { name, exact: true });
      await expect(dialog).toBeVisible();
      return dialog;
    }
    async function closeEvidence(dialog) {
      if (width === 390) await dialog.getByRole("button", { name: "关闭", exact: true }).click();
      else await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(panel).toBeVisible();
    }
    await expect(panel.getByText("本工序实物投入 / 登记产出").locator("..").getByText("0.3", { exact: true })).toBeVisible();
    await expect(panel.getByText(/0\.05/)).toHaveCount(0);
    await panel.getByRole("checkbox", { name: /我已核对本批合格产量/ }).check();
    await expect(panel.getByText(/0\.05/).first()).toBeVisible();
    const evidence = await openEvidence("凭据与核算边界");
    await expect(evidence.getByRole("listitem").filter({ hasText: "SIM-IN" })).toContainText("24 kg");
    await expect(evidence.getByRole("listitem").filter({ hasText: "SIM-OUT" })).toContainText("80 kg");
    await expect(evidence.getByText(report.reportNo, { exact: true })).toBeVisible();
    await closeEvidence(evidence);
    const handoff = await openEvidence("追溯委外发料和前驱体返厂");
    await expect(handoff.getByRole("listitem").filter({ hasText: /外发.*SIM-ISSUE/ })).toContainText("42 kg");
    await expect(handoff.getByRole("listitem").filter({ hasText: /返厂.*SIM-RETURN/ })).toContainText("18 kg");
    await closeEvidence(handoff);
    const assay = await openEvidence("按化验报告试算折镍量");
    await expect(assay.locator("strong")).toHaveText("本批投料折镍量待核");
    await assay.getByLabel("本料件检测报告").selectOption("lab");
    await assay.getByLabel("镍检测项目").selectOption("nickel");
    await assay.getByLabel("报告的计量基准").selectOption("wet");
    await assay.getByRole("checkbox", { name: /已核对镍项目/ }).check();
    await expect(assay.getByText("本批投料折镍量 3.36 kg Ni")).toBeVisible();
    await closeEvidence(assay);
    const snapshot = panel.locator(".mc-snapshot");
    await expect(snapshot.getByText("待核差额", { exact: true }).locator("..")).toContainText("0.03 kg Ni");
    await expect(snapshot.getByText("已确认损耗", { exact: true }).locator("..")).toContainText("0.02 kg Ni");
    const calculation = await openEvidence("计算式与本版凭据");
    await expect(calculation.getByText(/演示损耗复核单/)).toBeVisible();
    await closeEvidence(calculation);
    await expect(panel.getByRole("button", { name: /新建修订|确认复核并保存/ })).toHaveCount(0);
    const bounds = await panel.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(-1);
    expect(bounds.width + bounds.x).toBeLessThanOrEqual(width + 1);
    await panel.getByRole("button", { name: "关闭", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(failures).toEqual([]);
  });
}

for (const [language, heading, pending, verified, elementTest] of [
  ["English", "Estimate the mass from the assay report · Nickel", "Nickel in this batch: awaiting verification", "Nickel in this batch: 3.36 kg Ni", "Nickel test item"],
  ["日本語", "分析結果からニッケルの量を試算", "このロットに投入したニッケルの量は確認待ちです。", "このロットに投入したニッケルの量：3.36 kg Ni", "ニッケルの分析項目"],
]) {
  test(`${language} 化验折算标题、数量单位及返回焦点`, async ({ page }) => {
    const failures = await openDashboard(page, true);
    await page.goto(`${origin}/${reviewHash}`);
    const opener = page.getByRole("button", { name: /V2.*NCM-D01/ });
    await opener.click();
    const parent = page.getByRole("dialog");
    await parent.locator(".language-trigger").first().click();
    await page.getByRole("menuitemradio", { name: language, exact: true }).click();
    const trigger = parent.locator("summary").filter({ hasText: heading });
    await trigger.click();
    const assay = page.getByRole("dialog", { name: heading, exact: true });
    await expect(assay.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    const selects = assay.getByRole("combobox");
    await expect(assay.locator("strong")).toHaveText(pending);
    await selects.nth(0).selectOption("lab");
    await assay.getByRole("combobox", { name: elementTest, exact: true }).selectOption("nickel");
    await selects.nth(2).selectOption("wet");
    const confirmation = assay.getByRole("checkbox", { name: language === "English" ? /^Nickel: I checked/ : /^ニッケルの分析項目、/ });
    await confirmation.check();
    await expect(assay.locator("strong")).toHaveText(verified);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
    expect(failures).toEqual([]);
  });
}

const dialogLabels = [
  { language: "简体中文", details: "详情", title: "外发加工单详情", close: "关闭" },
  { language: "English", details: "Details", title: "Subcontract order details", close: "Close" },
  { language: "日本語", details: "詳細", title: "外注加工指図詳細", close: "閉じる" },
];

for (const { language, details, title, close } of dialogLabels) {
  for (const width of [1440, 390]) {
    test(`${language} ${width}px 外发单首次打开只显示详情，领料来源按层返回原位置`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: width === 390 ? "reduce" : "no-preference" });
      const failures = await openDashboard(page, true);
      await page.goto(`${origin}/#/p1-outsourcing-orders`);
      await page.locator(".language-trigger").first().click();
      await page.getByRole("menuitemradio", { name: language, exact: true }).click();

      const opener = page.getByRole("button", { name: details, exact: true });
      await opener.scrollIntoViewIfNeeded();
      const position = locator => locator.evaluate(node => {
        const { x, y } = node.getBoundingClientRect();
        const scroll = [];
        for (let parent = node.parentElement; parent; parent = parent.parentElement) {
          if (parent.scrollHeight > parent.clientHeight || parent.scrollWidth > parent.clientWidth) {
            scroll.push([parent.scrollLeft, parent.scrollTop]);
          }
        }
        return { x, y, scroll };
      });
      const listPosition = await position(opener);
      await opener.hover();
      await expect(opener).toHaveCSS("transform", "none");
      await expect.poll(() => position(opener)).toEqual(listPosition);
      await opener.click();

      const parent = page.getByRole("dialog", { name: title, exact: true });
      const dialogs = page.locator('main [role="dialog"][aria-modal="true"]');
      const source = parent.locator("summary").filter({ hasText: "SIM-LOT" });
      await expect(source).toBeVisible();
      await expect(source).toHaveAttribute("aria-expanded", "false");
      await expect(dialogs).toHaveCount(1);

      await source.scrollIntoViewIfNeeded();
      const sourcePosition = await position(source);
      await source.click();
      const child = page.getByRole("dialog", { name: /SIM-LOT/ });
      await expect(dialogs).toHaveCount(2);
      await expect(child.getByText("SIM-IMPORT", { exact: true })).toBeVisible();
      const closeDialog = (dialog) => width === 390
        ? dialog.getByRole("button", { name: close, exact: true }).click()
        : page.keyboard.press("Escape");
      await closeDialog(child);
      await expect(dialogs).toHaveCount(1);
      await expect(source).toBeFocused();
      await expect.poll(() => position(source)).toEqual(sourcePosition);

      await closeDialog(parent);
      await expect(dialogs).toHaveCount(0);
      await expect(opener).toBeFocused();
      await expect(opener).toHaveCSS("transform", "none");
      if (width === 1440) await expect(opener).toHaveCSS("outline-style", "solid");
      await expect.poll(() => position(opener)).toEqual(listPosition);
      expect(failures).toEqual([]);
    });
  }
}

test("没有单耗权限时，工作台与深链均遵循原有权限", async ({ page }) => {
  const failures = await openDashboard(page, false);
  await expect(page.getByRole("link", { name: "查看单耗台账" })).toHaveCount(0);
  await page.goto(`${origin}/${reviewHash}`);
  await expect(page.getByRole("heading", { name: "无权限访问", level: 2, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "按生产批次复核单耗" })).toHaveCount(0);
  expect(failures).toEqual([]);
});
