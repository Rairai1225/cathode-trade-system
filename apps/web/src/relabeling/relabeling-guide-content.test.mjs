import assert from "node:assert/strict";
import test from "node:test";

import {
  RELABELING_BOUNDARY_TEXT,
  RELABELING_MODULE_RELATIONSHIPS,
  RELABELING_UNSUPPORTED_ITEMS,
  RAW_MATERIAL_RELABELING_STEPS,
  getRelabelingStepTitles,
} from "./relabeling-guide-content.mjs";

test("raw material relabeling guide covers the eight site steps", () => {
  assert.deepEqual(getRelabelingStepTitles(), [
    "到货先核对外包装",
    "保留供应商原标签",
    "确认是否需要生成运营工厂内部标签",
    "确认包装规则",
    "建立供应商原标签与内部标签的对应关系",
    "张贴内部标签",
    "换标完成后再进入入库确认",
    "异常情况处理",
  ]);

  assert.equal(RAW_MATERIAL_RELABELING_STEPS.length, 8);
  assert.match(RAW_MATERIAL_RELABELING_STEPS[0].points.join(" "), /供应商名称/);
  assert.match(RAW_MATERIAL_RELABELING_STEPS[1].points.join(" "), /供应商原标签、二维码、条码、批号、包装号/);
  assert.match(RAW_MATERIAL_RELABELING_STEPS[4].points.join(" "), /运营工厂内部二维码/);
  assert.match(RAW_MATERIAL_RELABELING_STEPS[6].points.join(" "), /换标完成不等于库存已入库/);
});

test("raw material relabeling guide explains current boundaries", () => {
  const text = [RELABELING_BOUNDARY_TEXT, ...RELABELING_UNSUPPORTED_ITEMS].join(" ");

  assert.match(text, /不生成二维码/);
  assert.match(text, /不打印标签/);
  assert.match(text, /不执行扫码/);
  assert.match(text, /不改变库存/);
  assert.match(text, /不上传照片/);
  assert.match(text, /不执行入库/);
  assert.match(text, /不生成库存流水/);
});

test("raw material relabeling guide maps existing modules without adding actions", () => {
  const modules = RELABELING_MODULE_RELATIONSHIPS.map((item) => item.module);

  assert.deepEqual(modules, [
    "标签扫码编码库",
    "物料包装规则",
    "状态流转规则",
    "进口批次",
    "资料库 / 附件中心",
    "库存流水",
    "PDA",
  ]);

  const relationshipText = RELABELING_MODULE_RELATIONSHIPS.map((item) => `${item.module} ${item.description}`).join(" ");
  assert.match(relationshipText, /未来可归档供应商原标签照片/);
  assert.match(relationshipText, /只有入库确认后才生成/);
  assert.match(relationshipText, /未来现场扫码确认/);
});
