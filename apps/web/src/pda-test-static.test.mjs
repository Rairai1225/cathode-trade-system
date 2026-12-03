import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { renderPdaTestHtml } from "./pda-test-static.mjs";

describe("renderPdaTestHtml", () => {
  test("renders a PDA-compatible page without module scripts", () => {
    const html = renderPdaTestHtml();

    assert.match(html, /PDA 连接测试/);
    assert.match(html, /\/api\/health/);
    assert.match(html, /扫码输入框/);
    assert.doesNotMatch(html, /type=["']module["']/);
    assert.doesNotMatch(html, /\/src\/main\.jsx/);
  });
});
