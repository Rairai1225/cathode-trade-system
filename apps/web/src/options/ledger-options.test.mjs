import assert from "node:assert/strict";
import test from "node:test";
import { ledgerDictionaryDefaults } from "packages-shared/business-enums";
import { loadLedgerOptions } from "./ledger-options.mjs";

test("六个台账共用的17类字典在未配置的旧演示库上有默认选项", async () => {
  const categories = Object.keys(ledgerDictionaryDefaults);
  assert.equal(categories.length, 17);
  const sources = Object.fromEntries(categories.map(key => [key, key]));
  const { options, unavailable } = await loadLedgerOptions(sources, async path => {
    assert.ok(path.endsWith("?enabled=all"));
    return { items: [] };
  });
  assert.deepEqual(unavailable, []);
  assert.ok(options["库存动作类型"].some(item => item.value === "出口出库"));
  assert.ok(options["库存动作类型"].some(item => item.value === "库存冲正"));
  for (const key of categories) {
    assert.deepEqual(options[key].map(item => item.value), ledgerDictionaryDefaults[key]);
  }
});

test("字典保留启用项的标签与顺序，全部禁用时不回填，失败不影响成功的来源", async () => {
  const sources = {
    inbound: "入库状态", status: "进口批次状态", direction: "库存方向",
    manuals: { label: "手册", path: "/manuals" },
    projects: { label: "项目", path: "/projects" },
  };
  const disabled = { label: "旧异常", value: "异常", isEnabled: false };
  const request = async path => {
    if (path === "/manuals") return { items: [{ id: "SIM-MANUAL" }] };
    if (path.includes("进口批次状态")) return { items: [disabled] };
    if (path.includes("入库状态")) return { items: [disabled,
      { value: "已入库", label: "收货完成", isEnabled: true },
      { value: "待入库", label: "待收货", isEnabled: true },
    ] };
    if (path.includes("库存方向")) return {};
    throw new Error("读取失败");
  };
  const { options, unavailable } = await loadLedgerOptions(sources, request);
  assert.deepEqual(options, {
    inbound: [{ value: "已入库", label: "收货完成" }, { value: "待入库", label: "待收货" }],
    status: [], direction: [], manuals: [{ id: "SIM-MANUAL" }], projects: [],
  });
  assert.deepEqual(unavailable, ["库存方向", "项目"]);
});
