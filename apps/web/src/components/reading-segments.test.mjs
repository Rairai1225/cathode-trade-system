import assert from "node:assert/strict";
import test from "node:test";
import {readingSegments} from "./reading-segments.mjs";
test("reading breaks preserve the exact text, references and decimal quantities",()=>{
  for(const text of [
    "生产单 DEMO-PROD-CO-02 的登记投入为 16.25 kg。与上一期逐笔核对；请保留对应的库存流水和质检报告。",
    "Post the receipt for this handbook after verifying all of its references. Keep the original quantity of 16.25 kg in the receiving record.",
    "当該ロットについて、対応する在庫受払の記録と品質検査報告書を確認してください。原票の数量は 16.25 kg です。",
  ]){
    const parts=readingSegments(text);assert.ok(parts.length>1);assert.equal(parts.join(""),text);
  }
});
