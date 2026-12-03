import assert from "node:assert/strict";
import test from "node:test";
import { Children, Fragment, createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { adaptBusinessTable } from "./business-record-table.mjs";

const head = (...names) => h("thead", null, h("tr", null, ...names.map((name) => h("th", { key: name }, name))));
const body = (...rows) => h("tbody", null, ...rows);
const row = (...cells) => h("tr", null, ...cells);
const td = (value, props = {}) => h("td", props, value);

test("multiple bodies preserve event targets, input identity, header relationships and custom attributes", () => {
  const onChange = () => {};
  const checkbox = h("input", { type: "checkbox", defaultChecked: true, onChange });
  const onClick = () => {};
  const action = h("button", { onClick }, "查看");
  const record = h("tr", { key: "batch-a", className: "selected-row", onClick },
    td(checkbox, { headers: "selection" }), td("DEMO-01"), td(action, { className: "row-actions" }));
  const source = h("table", { className: "data-table wide-table", "aria-label": "原名称" },
    h("caption", null, "打印记录"), head("选择", "二维码", "操作"), body(record), body(record));
  const adapted = adaptBusinessTable(source, "默认名称");
  assert.equal(adapted.props.className, source.props.className);
  assert.equal(adapted.props["aria-label"], "原名称");
  const groups = Children.toArray(adapted.props.children).filter((item) => item.type === "tbody");
  assert.equal(groups.length, 2);
  for (const group of groups) {
    const [adaptedRow] = Children.toArray(group.props.children);
    assert.equal(adaptedRow.props.onClick, onClick);
    assert.equal(adaptedRow.props.className, "selected-row");
    const [selectCell, idCell, commandCell] = Children.toArray(adaptedRow.props.children);
    assert.equal(selectCell.props.children[1], checkbox);
    assert.equal(selectCell.props.headers, "selection");
    assert.match(idCell.props.className, /business-record-identity/);
    assert.equal(commandCell.props.children[1], action);
    assert.match(commandCell.props.className, /row-actions record-actions-cell/);
  }
  const markup = renderToStaticMarkup(adapted);
  assert.equal((markup.match(/<input/g) || []).length, 2);
  assert.equal((markup.match(/<button/g) || []).length, 2);
  assert.equal((markup.match(/scope="col"/g) || []).length, 3);
  assert.equal((markup.match(/class="record-field-label" aria-hidden="true"/g) || []).length, 6);
  assert.equal((markup.match(/business-record-sticky-action/g) || []).length, 3);
  assert.match(markup, /<caption>打印记录<\/caption>/);
});

test("conditional cells and array children preserve rendered header alignment", () => {
  const table = h("table", {}, head("编号", "操作"),
    body(false, row(td("DEMO-A"), false, td("查看")), row(...["DEMO-B", "查看"].map((v) => td(v)))));
  const rendered = renderToStaticMarkup(adaptBusinessTable(table, "批次列表"));
  assert.match(rendered, /aria-label="批次列表"/);
  assert.equal((rendered.match(/class="record-actions-cell(?: |")/g) || []).length, 2);
});

test("irregular headers, spanning and mismatched rows fall back as a complete table", () => {
  const normal = head("编号", "数量");
  const unusual = [
    h("table", null, normal, body(row(td("本期合计", { colSpan: 2 })))),
    h("table", null, normal, body(row(td("A"), td("B")), row(td("C")))),
    h("table", null, normal, body(row(td("A", { rowSpan: 2 }), td("B")))),
    h("table", null, normal, body(row(td("A", { hidden: true }), td("B")))),
    h("table", null, normal, body(h(Fragment, null, row(td("A"), td("B"))))),
    h("table", null, h("thead", null, row(h("th", { colSpan: 2 }, "分组")), row(h("th"), h("th"))), body()),
    h("table", null, head("编号", ""), body()),
    h("table", null, normal, body(), h("tfoot", null, row(td("合计"), td("10")))),
  ];
  for (const table of unusual) assert.equal(adaptBusinessTable(table, "示例台账"), null);
});

test("empty body and row headers retain table semantics", () => {
  assert.ok(adaptBusinessTable(h("table", null, head("样品"), body()), "样品列表"));
  const table = h("table", null, head("样品"), body(row(h("th", { scope: "row" }, "DEMO-A"))));
  const markup = renderToStaticMarkup(adaptBusinessTable(table, "样品列表"));
  assert.match(markup, /scope="row" role="rowheader"/);
});


test("a single full-width plain loading or empty message stays visible without a fake field label", () => {
  const header = head("记录", "操作");
  const state = (children) => h("table", null, header, body(row(td(children, { colSpan: 2 }))));
  for (const message of ["加载中...", "暂无二维码状态纠正记录。"]) {
    const markup = renderToStaticMarkup(adaptBusinessTable(state(message), "记录列表"));
    assert.match(markup, /colSpan="2"/);
    assert.ok(markup.includes(message));
    assert.ok(!markup.includes("record-field-label"));
  }
  assert.equal(adaptBusinessTable(state(h("button", {}, "暂无记录，新增")), "记录列表"), null);
});


test("only the final action column is pinned on wide tables", () => {
  const bodyRow = body(row(td("A"), td("查看"), td("B")));
  const table = h("table", null, head("编号", "操作", "状态"), bodyRow);
  assert.ok(!renderToStaticMarkup(adaptBusinessTable(table, "明细")).includes("business-record-sticky-action"));
});
