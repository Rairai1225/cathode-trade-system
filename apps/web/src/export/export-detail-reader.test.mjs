import assert from "node:assert/strict";
import test from "node:test";
import { createExportDetailReader } from "./export-detail-reader.mjs";

function deferred() {
  return Promise.withResolvers();
}

function setup(reads = {}) {
  const updates = [];
  const reader = createExportDetailReader({
    readBatch: async (id) => ({ id, exportBatchNo: "EXPORT-" + id }),
    readQuality: async (id) => ({ id }),
    readShipping: async (id) => ({ id }),
    ...reads,
    publish: state => updates.push(state),
  });
  return { reader, updates, latest: () => updates.at(-1) };
}

test("switching records immediately removes the prior actions and ignores a late detail response", async () => {
  const slow = deferred();
  const { reader, updates, latest } = setup({ readBatch: (id) => id === "slow" ? slow.promise : Promise.resolve({ id }) });
  await reader.select({ id: "first" });
  const old = reader.select({ id: "slow" });
  assert.deepEqual(latest(), { target: { id: "slow" }, status: "loading" });
  await reader.select({ id: "last" });
  const beforeLate = updates.length;
  slow.resolve({ id: "slow" });
  await old;
  assert.equal(updates.length, beforeLate);
  assert.deepEqual([latest().batch.id, latest().quality.id, latest().shipping.id], ["last", "last", "last"]);
});

test("a late summary cannot replace the current record, including after closing and reopening the same ID", async () => {
  const lateShipping = deferred();
  const summaryStarted = deferred();
  let reads = 0;
  const { reader, updates, latest } = setup({
    readShipping(id) {
      if (++reads > 1) return Promise.resolve({ id, revision: 2 });
      summaryStarted.resolve();
      return lateShipping.promise;
    },
  });
  const first = reader.select({ id: "same" });
  await summaryStarted.promise;
  assert.equal(latest().summariesPending, true);
  reader.cancel();
  assert.equal(reader.refresh({ id: "same" }), undefined);
  await reader.select({ id: "same" });
  const beforeLate = updates.length;
  lateShipping.resolve({ id: "same", revision: 1 });
  await first;
  assert.equal(updates.length, beforeLate);
  assert.equal(latest().shipping.revision, 2);
});

test("detail failure removes writable data, retry uses the original target and cannot refresh a different batch", async () => {
  let available = false;
  const { reader, updates, latest } = setup({
    readBatch: async (id) => {
      if (id === "B" && !available) throw new Error("offline");
      return { id };
    },
  });
  await reader.select({ id: "A" });
  await reader.select({ id: "B" });
  assert.deepEqual(latest(), { target: { id: "B" }, status: "error", error: "offline" });
  const count = updates.length;
  assert.equal(reader.refresh({ id: "A" }), undefined);
  assert.equal(reader.cancel({ id: "A" }), false);
  assert.equal(updates.length, count);
  available = true;
  await reader.refresh(latest().target);
  assert.equal(latest().batch.id, "B");
  assert.equal(reader.cancel({ id: "B" }), true);
});

test("a mismatched API response is never actionable, and a failed optional summary cannot reuse old data", async () => {
  const { reader, latest } = setup({
    readBatch: async id => ({ id: id === "wrong" ? "other" : id }),
    readQuality: async id => { if (id === "B") throw new Error("offline"); return { id }; },
  });
  await reader.select({ id: "wrong" });
  assert.equal(latest().status, "error");
  assert.equal(latest().batch, undefined);
  await reader.select({ id: "A" });
  await reader.select({ id: "B" });
  assert.equal(latest().quality, null);
  assert.equal(latest().qualityFailed, true);
  assert.equal(latest().shipping.id, "B");
});
