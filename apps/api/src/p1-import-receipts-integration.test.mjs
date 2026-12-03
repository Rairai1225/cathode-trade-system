import assert from "node:assert/strict";
import test from "node:test";
import { withIsolatedCaseApi } from "../scripts/verify-manual-case-operations.mjs";
import { createConfirmInboundForm, mapConfirmInboundFormToPayload } from "../../web/src/p1/import-batch-utils.mjs";

test("web receipts, legacy cumulative calls and retries account for each delivery once", async () => {
  await withIsolatedCaseApi({}, async ({ base, editorPassword }) => {
    let token = "";
    async function request(method, path, body, status = 200) {
      const response = await fetch(base + path, { method,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
        body: body ? JSON.stringify(body) : undefined });
      const json = await response.json();
      assert.equal(response.status, status, path + " " + json.message);
      return status === 200 ? json.data : json;
    }
    const post = (path, body, status) => request("POST", path, body, status);
    const get = path => request("GET", path);
    token = (await post("/auth/login", { email: "editor@example.test", password: editorPassword })).token;
    const manual = (await get("/manuals?keyword=DEMO-MAN-01")).items.find(x => x.manualNo === "DEMO-MAN-01");
    const material = (await get("/materials?keyword=DEMO-RAW-02")).items.find(x => x.code === "DEMO-RAW-02");
    async function create(code) {
      const batch = await post("/p1/import-batches", { importBatchNo: code, manualId: manual.id,
        materialId: material.id, supplierName: "虚构收货供方", unit: "kg", plannedQuantity: 100 });
      const path = "/p1/import-batches/" + batch.id;
      await post(path + "/confirm-declared", { declarationNo: code + "-D", declaredQuantity: 100 });
      return path;
    }
    async function currentStock() {
      const { items } = await get("/p1/manual-balances?manualId=" + manual.id);
      return Number(items.find(row => row.materialId === material.id).currentStockQuantity);
    }
    function receipt(batch, number, quantity, location) {
      const form = createConfirmInboundForm(batch);
      return mapConfirmInboundFormToPayload({ ...form, receiptNo: number, inboundQuantity: quantity, stockLocation: location });
    }
    const start = await currentStock();
    const path = await create("DEMO-DUAL-RCV");
    const action = path + "/confirm-inbound";
    const initial = await get(path);
    const first = receipt(initial, "RCV-A", 40, "样本甲");
    const secondOperator = receipt(initial, "RCV-B", 60, "样本乙");
    const firstResult = await post(action, first);
    assert.equal(firstResult.importBatch.inboundQuantity, 40);
    await post(action, secondOperator, 409);
    const second = receipt(await get(path), "RCV-B", 60, "样本乙");
    const responses = await Promise.all([post(action, second), post(action, second)]);
    assert.deepEqual(responses.map(x => x.replayed).sort(), [false, true]);
    assert.ok((await post(action, first)).replayed);
    await post(action, { ...first, stockLocation: "样本丙" }, 409);
    await post(action, { ...first, receiptQuantity: 41 }, 409);
    await request("PATCH", path, { inboundQuantity: 55 }, 409);
    const closing = await get(path);
    assert.equal(closing.inboundQuantity, 100);
    assert.equal(closing.inboundStatus, "已入库");
    assert.deepEqual(closing.receipts.map(r => [r.receiptNo, r.quantity, r.location, r.unit]).sort(),
      [["RCV-A", 40, "样本甲", "kg"], ["RCV-B", 60, "样本乙", "kg"]]);
    assert.equal(await currentStock() - start, 100);

    const mixedPath = await create("DEMO-MIXED-RCV");
    const endpoint = mixedPath + "/confirm-inbound";
    const legacy = { inboundQuantity: 25, stockLocation: "既有库位" };
    await post(endpoint, legacy);
    await post(endpoint, receipt(await get(mixedPath), "RCV-C", 40, "样本甲"));
    const scanner = { inboundQuantity: 100, stockLocation: "样本乙" };
    await post(endpoint, scanner);
    assert.ok((await post(endpoint, scanner)).replayed);
    await post(endpoint, legacy, 409);
    const mixed = await get(mixedPath);
    assert.equal(mixed.inboundQuantity, 100);
    assert.deepEqual(mixed.receipts.map(r => [r.location, r.quantity, r.kind]).sort(),
      [["既有库位", 25, "既有入库记录"], ["样本乙", 35, "分次收货"], ["样本甲", 40, "分次收货"]].sort());
    assert.equal(await currentStock() - start, 200);
  });
});
