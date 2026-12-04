import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";

const origin = new URL(process.env.TRIAL_ORIGIN || "http://127.0.0.1:3000").origin;
if (!["127.0.0.1", "[::1]", "localhost"].includes(new URL(origin).hostname)) {
  throw new Error("Run against the loopback address of your isolated trial.");
}
const screenshots = process.env.TRIAL_SCREENSHOT_DIR;
if (screenshots) await mkdir(screenshots, { recursive: true });

const languages = [
  { locale: "zh-CN", file: "zh", name: "简体中文", signIn: "登录", documents: "海关资料包", ticket: "查看该境内交付单", detail: "境内交付单详情", close: "关闭",
    recipient: "境内收货方或地点", demoPlant: "案例境内收货工厂", exportDate: "台账登记的出口日期" },
  { locale: "en", file: "en", name: "English", signIn: "Sign in", documents: "Customs document pack", ticket: "View this domestic delivery", detail: "Domestic delivery details", close: "Close",
    recipient: "Domestic recipient or delivery location", demoPlant: "Demo receiving plant in China", exportDate: "Export date on record" },
  { locale: "ja", file: "ja", name: "日本語", signIn: "ログイン", documents: "税関提出書類一式", ticket: "この国内引渡伝票を表示", detail: "国内引渡伝票の詳細", close: "閉じる",
    recipient: "中国国内の納入先・納入場所", demoPlant: "架空の中国国内の納入先工場", exportDate: "台帳上の輸出日" },
];
const viewports = [
  { name: "desktop", width: 1320, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];
const manualId = "case-f01-manual";
const delivery = "CASE-F01-DEL-B";
const api = origin + "/api/v1";

async function checkSidebar(page, viewport) {
  if (viewport.name === "mobile") await page.getByRole("button", { name: "打开主菜单", exact: true }).click();
  const menu = page.getByRole("navigation", { name: "主菜单", exact: true });
  const business = menu.getByRole("button", { name: "业务主线", exact: true });
  const risk = menu.getByRole("button", { name: "风险与协同", exact: true });
  const current = menu.getByRole("button", { name: "资料与合规", exact: true });

  async function toggleInPlace(button, expanded) {
    await button.scrollIntoViewIfNeeded();
    const before = await button.boundingBox();
    if (viewport.name === "mobile") await button.tap();
    else await button.click();
    await expect(button).toHaveAttribute("aria-expanded", String(expanded));
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const after = await button.boundingBox();
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  }

  await expect(current).toHaveAttribute("aria-expanded", "true");
  await toggleInPlace(business, true);
  await toggleInPlace(risk, true);
  await expect(business).toHaveAttribute("aria-expanded", "true");
  await toggleInPlace(current, false);
  await expect(risk).toHaveAttribute("aria-expanded", "true");
  await toggleInPlace(current, true);
  await toggleInPlace(risk, false);
  await expect(business).toHaveAttribute("aria-expanded", "true");
  console.log(viewport.name, "independent sidebar groups and stable button positions passed");
}

async function checkDelivery(page, language, viewport) {
  const manualUrl = origin + "/#/manual-overview?manualId=" + manualId;
  const opensBookmark = viewport.name === "mobile";
  await page.goto(opensBookmark ? manualUrl : origin + "/#/login");
  await page.locator(".language-trigger").click();
  await page.getByRole("menuitemradio", { name: language.name, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", language.locale);
  await page.locator('input[type="email"]').fill("viewer@example.test");
  await page.locator('input[type="password"]').fill("portfolio-demo");
  const signedIn = page.waitForResponse(r => r.url() === api + "/auth/login" && r.request().method() === "POST");
  await page.getByRole("button", { name: language.signIn, exact: true }).click();
  const { data: viewer } = await (await signedIn).json();
  expect(viewer.canWriteBusiness).toBe(false);
  await expect(page.locator(".topbar h1")).toBeVisible();
  if (!opensBookmark) await page.goto(manualUrl);
  await expect(page).toHaveURL(manualUrl);
  await expect(page.getByRole("heading", { name: "CASE-F01", exact: true })).toBeVisible();
  await page.locator(".supervision-controls").getByRole("button", { name: language.documents, exact: true }).click();
  const receipt = page.getByRole("listitem").filter({ hasText: delivery });
  const ticket = receipt.getByRole("link", { name: language.ticket, exact: true }).first();
  await expect(ticket).toBeVisible();
  const href = await ticket.getAttribute("href");
  const batchId = new URLSearchParams(href.split("?")[1]).get("exportBatchId");
  expect(batchId).toBeTruthy();
  const detailUrl = api + "/p1/export-batches/" + encodeURIComponent(batchId);
  const loaded = page.waitForResponse(r => r.url() === detailUrl && r.request().method() === "GET");
  const priorUrl = page.url();
  await ticket.click();
  const { data: batch } = await (await loaded).json();
  expect(batch.exportBatchNo).toBe(delivery);
  expect(batch.manualId).toBe(manualId);
  expect(batch.shipmentKind).toBe("domestic");
  expect(batch.items).toHaveLength(1);
  expect(Number(batch.items[0].exportQuantity)).toBe(125);
  expect(batch.items[0].unit).toBe("kg");
  const dialog = page.getByRole("dialog", { name: language.detail, exact: true });
  await expect(dialog).toContainText(delivery);
  const recipientRow = dialog.locator(".detail-grid > div").filter({
    has: page.getByText(language.recipient, { exact: true }),
  });
  await expect(recipientRow).toContainText(language.demoPlant);
  await expect(dialog.getByText(language.exportDate, { exact: true })).toHaveCount(0);
  if (language.locale !== "zh-CN") {
    await expect(dialog).not.toContainText("这张单记录本企业");
    await expect(dialog).not.toContainText("案例境外采购方");
  }
  await expect(dialog.getByText(/^125(?:[.,]0+)?\s*kg$/).first()).toBeVisible();
  await expect(page).toHaveURL(priorUrl);
  if (screenshots) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: resolve(screenshots, language.file + "-delivery-" + viewport.name + ".png"), animations: "disabled" });
  }
  if (viewport.name === "desktop") await page.keyboard.press("Escape");
  else await dialog.getByRole("button", { name: language.close, exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(ticket).toBeFocused();
  await expect(page).toHaveURL(priorUrl);
  const denied = await page.request.patch(detailUrl, {
    headers: { Authorization: "Bearer " + viewer.token },
    data: {},
  });
  expect(denied.status()).toBe(403);
  expect((await denied.json()).error.code).toBe("PORTFOLIO_READ_ONLY");
  console.log(language.locale, viewport.width + "x" + viewport.height, "read-only sign-in, 125 kg delivery and return passed");
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
try {
  for (const language of languages) {
    for (const viewport of viewports) {
      const page = await browser.newPage({
        locale: language.locale,
        hasTouch: viewport.name === "mobile",
        reducedMotion: "reduce",
        viewport: { width: viewport.width, height: viewport.height },
      });
      try {
        await checkDelivery(page, language, viewport);
        if (language.locale === "zh-CN") await checkSidebar(page, viewport);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
