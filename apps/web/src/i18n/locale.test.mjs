import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LocaleContext } from "./language-menu.mjs";
import { localizedType, originalValue } from "./localized-host.mjs";
import { getLocale, registerCatalogs, setLocale, subscribeLocale, translateUI } from "./locale.mjs";
import { adaptBusinessTable } from "../components/business-record-table.mjs";

test("language selection notifies subscribers, persists the current choice, and rejects unknown locales", () => {
  const seen=[];
  const stop=subscribeLocale(()=>seen.push(getLocale()));
  try {
    setLocale("en"); setLocale("en"); setLocale("xx"); setLocale("ja");
    assert.deepEqual(seen,["en","ja"]);
  } finally { stop();setLocale("zh-CN"); }
});
test("templates reorder arguments, preserve identifiers and do not treat arbitrary text as record counts",()=>{
  registerCatalogs({"手册 {0} 缺少 {1} 份":["{1} documents missing from handbook {0}","手冊 {0} の不足書類は {1} 件です"]});
  assert.equal(translateUI("手册 DEMO-01 缺少 2 份","en"),"2 documents missing from handbook DEMO-01");
  assert.equal(translateUI("共 1 条","en"),"1 record");
  assert.equal(translateUI("共 2 条","en"),"2 records");
  assert.equal(translateUI("共 0 条","ja"),"全 0 件");
  assert.equal(translateUI("这段手写原文以条结尾条","en"),"这段手写原文以条结尾条");
  assert.equal(translateUI("0.500 t","ja"),"0.500 t");
  assert.equal(translateUI("另行核对","en"),"另行核对");
});
test("a translated option retains its original value and author-entered values are preserved",()=>{
  const option=localizedType("option"), span=localizedType("span");
  for (const [lang,word] of [["en","Confirmed"],["ja","確認済み"]]) {
    const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:lang},
      createElement("select",{defaultValue:"已确认"},createElement(option,null,"已确认")),
      createElement(span,null,originalValue("已确认"))));
    assert.match(html,new RegExp('value="已确认" selected="">'+word));
    assert.match(html,/<span>已确认<\/span>/);
  }
});
test("internationalized table elements still expose their mobile record fields",()=>{
  const h=(tag,children)=>createElement(localizedType(tag),null,children);
  const row=h("tr",h("td","CASE-F01"));
  const table=createElement(localizedType("table"),null,h("thead",h("tr",h("th","编号"))),h("tbody",row));
  const adapted=adaptBusinessTable(table,"台账",s=>translateUI(s,"en"));
  assert.ok(adapted);
  const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:"en"},adapted));
  assert.match(html,/record-field-label[^>]*>Reference</);assert.match(html,/CASE-F01/);
});

test("localized options preserve names identical to action labels and composite submission values", () => {
  const name=originalValue("取消");
  const option=createElement(localizedType("option"),null,name," / ","已确认");
  const html=renderToStaticMarkup(createElement(LocaleContext.Provider,{value:"en"},createElement("select",{defaultValue:"取消 / 已确认"}, option)));
  assert.match(html, /value="取消 \/ 已确认" selected="">取消 \/ Confirmed</);
});

test("read-only state badges and action buttons use different grammatical forms",()=>{
  const render=(tag,text,locale)=>renderToStaticMarkup(createElement(LocaleContext.Provider,{value:locale},createElement(localizedType(tag),null,text)));
  assert.match(render("span","停用","en"),/>Inactive</);
  assert.match(render("button","启用","en"),/>Activate</);
  assert.match(render("button","启用","ja"),/>有効にする</);
  assert.match(render("option","启用","ja"),/>有効</);
});
