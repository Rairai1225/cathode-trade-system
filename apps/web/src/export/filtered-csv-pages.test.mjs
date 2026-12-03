import test from "node:test";
import assert from "node:assert/strict";
import { readFilteredCsvPages } from "./filtered-csv-pages.mjs";

test("CSV export includes the last page even if the API caps the requested page size", async () => {
  const pages = [];
  const rows = await readFilteredCsvPages(async page => {
    pages.push(page);
    return { total: 3, items: page === 1 ? [{ id: "a" }, { id: "b" }] : [{ id: "c" }] };
  });
  assert.deepEqual(pages, [1, 2]);
  assert.deepEqual(rows.map(row => row.id), ["a", "b", "c"]);
  assert.deepEqual(await readFilteredCsvPages(async () => ({ total: 0, items: [] })), []);
});

test("a changed or incomplete filtered list never produces a successful partial export", async () => {
  for (const next of [
    { total: 3, items: [] },
    { total: 2, items: [{ id: "c" }] },
    { total: 3, items: [{ id: "b" }] },
  ]) {
    await assert.rejects(() => readFilteredCsvPages(async page => page === 1
      ? { total: 3, items: [{ id: "a" }, { id: "b" }] }
      : next), /请重新导出/);
  }
});
