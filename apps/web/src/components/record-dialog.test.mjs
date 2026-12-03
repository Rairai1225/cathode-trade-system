import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DisclosureDialog } from "./record-dialog.mjs";
import { LocaleContext } from "../i18n/language-menu.mjs";
import { localizedType } from "../i18n/localized-host.mjs";
import { registerCatalogs } from "../i18n/locale.mjs";
import ledger from "../i18n/catalog-ledger-dialogs.mjs";
import production from "../i18n/catalog-production.mjs";
import workflow from "../i18n/catalog-work.mjs";

registerCatalogs(ledger, production, workflow);
const summary = localizedType("summary");

function render(locale, ...label) {
  return renderToStaticMarkup(h(LocaleContext.Provider, { value: locale },
    h(DisclosureDialog, { open: true }, h(summary, null, ...label), h("p", null, "SIM-LOT"))));
}

test("a record disclosure starts closed even when an old native details requested open", () => {
  const html = render("zh-CN", "凭据与核算边界");
  assert.doesNotMatch(html, /<details[^>]*\sopen[=> ]/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /role="dialog"/);
  assert.match(html, /hidden=""/);
});

test("count and assay titles match the translated opener in Chinese, English and Japanese", () => {
  for (const [locale, count, metal, receipts] of [
    ["zh-CN", "其余 3 条流水", "按化验报告试算折镍量", "已确认入库流水（0 条）"],
    ["en", "3 more stock movements", "Estimate the mass from the assay report · Nickel", "Confirmed stock receipts (0)"],
    ["ja", "残りの在庫移動 3 件", "分析結果からニッケルの量を試算", "確定済みの入庫記録（0件）"],
  ]) {
    for (const [parts, expected] of [
      [["其余 ", 3, " 条流水"], count],
      [["按化验报告试算折", "镍", "量"], metal],
      [["已确认入库流水（", 0, " 条）"], receipts],
    ]) {
      const html = render(locale, ...parts);
      for (const name of ["summary", "h2"]) {
        const label = html.match(new RegExp("<" + name + "[^>]*>(.*?)</" + name + ">"))[1];
        assert.equal(label, expected, locale + " " + name);
      }
    }
  }
});

test("formatting and synthetic lot references survive translation of a source title", () => {
  const html = render("en", h(localizedType("strong"), null, "SIM-LOT"), " · ", h(localizedType("span"), null, "来源已核对"));
  assert.match(html, /<h2[^>]*><strong>SIM-LOT<[/]strong> · <span>Source verified<[/]span><[/]h2>/);
});
