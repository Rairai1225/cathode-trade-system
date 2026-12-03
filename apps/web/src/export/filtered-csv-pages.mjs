// A download represents one filtered list. Never present a partial page set as a complete file.
export async function readFilteredCsvPages(readPage) {
  const rows = [];
  const ids = new Set();
  let page = 1;
  let total;
  do {
    const data = await readPage(page);
    const count = Number(data?.total);
    const batch = data?.items;
    if (!Number.isSafeInteger(count) || count < 0 || !Array.isArray(batch)) {
      throw new Error("导出结果不完整，请刷新后重试。");
    }
    total ??= count;
    if (count !== total || (!batch.length && rows.length < total)) {
      throw new Error("导出期间筛选结果发生变化，请重新导出。");
    }
    for (const row of batch) {
      if (row.id != null && ids.has(row.id)) throw new Error("导出期间筛选结果发生变化，请重新导出。");
      if (row.id != null) ids.add(row.id);
      rows.push(row);
    }
    if (rows.length > total) throw new Error("导出期间筛选结果发生变化，请重新导出。");
    page += 1;
  } while (rows.length < total);
  return rows;
}
