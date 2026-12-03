import assert from "node:assert/strict";
import test from "node:test";
import { withIsolatedCaseApi } from "../scripts/verify-manual-case-operations.mjs";

test("采购行分两批、两仓按实收核对；并发、旧账、权限与共享批次", async (t) => {
  await withIsolatedCaseApi({}, async ({ base, editorPassword }) => {
    let token;
    async function request(method, path, body, status = 200) {
      const response = await fetch(base + path, { method, headers: { "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body && JSON.stringify(body) });
      const result = await response.json();
      assert.equal(response.status, status, method + " " + path + " " + (result.error?.message || result.message));
      return status === 200 ? result.data : result;
    }
    const get = path => request("GET", path);
    const post = (path, body, status) => request("POST", path, body, status);
    const editor = (await post("/auth/login", { email: "editor@example.test", password: editorPassword })).token;
    token = editor;
    const manual = (await get("/manuals?keyword=DEMO-MAN-01")).items[0];
    const material = (await get("/materials?keyword=DEMO-RAW-02")).items[0];
    const otherMaterial = (await get("/materials")).items.find(row => row.id !== material.id);
    const supplier = (await get("/suppliers")).items[0];
    const bins = [(await get("/storage-locations?keyword=DEMO-BIN-01")).items[0]];
    const warehouse = await post("/warehouses", { warehouseCode: "SIM-ALLOC-WH", warehouseName: "示例乙仓", bondedFlag: true });
    bins.push(await post("/storage-locations", { locationCode: "SIM-ALLOC-B", locationName: "乙仓库位",
      warehouseId: warehouse.id, bondedFlag: true }));

    await t.test("货位编码按仓库唯一，允许跨仓同码", async () => {
      const other = { locationCode: bins[0].locationCode, locationName: "乙仓同码库位", warehouseId: warehouse.id };
      const created = await post("/storage-locations", other);
      await post("/storage-locations", other, 409);
      await request("PATCH", "/storage-locations/" + created.id, { warehouseId: bins[0].warehouseId }, 409);
    });
    async function batch(code, quantity, materialId = material.id) {
      const record = await post("/p1/import-batches", { importBatchNo: code, manualId: manual.id, materialId,
        supplierName: "虚构分票供方", plannedQuantity: quantity, unit: "kg" });
      await post("/p1/import-batches/" + record.id + "/confirm-declared", { declarationNo: code + "-D", declaredQuantity: quantity });
      return record;
    }
    const plan = await post("/import-procurements", { planNo: "SIM-ALLOC-PLAN", manualId: manual.id, supplierId: supplier.id });
    const path = "/import-procurements/" + plan.id;
    const newLine = (quantity, extra = {}) => post(path + "/items", { materialId: material.id, plannedQuantity: quantity, unit: "kg", ...extra });
    const line = await newLine(100);
    const lookup = async item => (await get(path + "/allocations")).items.find(row => row.id === item.id);
    const allocate = (item, batch, quantity, unit = "kg", status) => post(path + "/link-import-batch", {
      procurementItemId: item.id, importBatchId: batch.id, quantity, unit }, status);
    async function receive(batch, bin, quantity, cumulative, receiptNo) {
      return post("/p1/import-batches/" + batch.id + "/confirm-inbound", { receiptNo, receiptQuantity: quantity,
        expectedInboundQuantity: cumulative, stockLocation: bin.locationCode, warehouseId: bin.warehouseId, storageLocationId: bin.id });
    }
    async function stock() {
      const balance = await get("/p1/manual-balances?manualId=" + manual.id);
      return Number(balance.items.find(row => row.materialId === material.id).currentStockQuantity);
    }
    const a = await batch("SIM-ALLOC-A", 40), b = await batch("SIM-ALLOC-B", 60);
    const start = await stock();
    await t.test("两笔登记零过账；同一分摊并发重试一次生效", async () => {
      const same = await Promise.all([allocate(line, a, 40), allocate(line, a, 0.04, "t")]);
      assert.deepEqual(same.map(row => row.replayed).sort(), [false, true]);
      assert.equal(same[0].id, same[1].id);
      await allocate(line, a, 39, "kg", 409);
      await allocate(line, b, 0.06, "t");
      const ledger = await lookup(line);
      assert.deepEqual([ledger.allocatedQuantity, ledger.remainingToAllocate, ledger.receivedQuantity, ledger.remainingToReceive], [100, 0, 0, 100]);
      assert.equal(await stock(), start);
    });
    await t.test("40 kg 到甲仓时余60 kg，60 kg 到乙仓时余0，两库流水唯一", async () => {
      await receive(a, bins[0], 40, 0, "SIM-A");
      let ledger = await lookup(line);
      assert.deepEqual([ledger.receivedQuantity, ledger.remainingToReceive], [40, 60]);
      await receive(b, bins[1], 60, 0, "SIM-B");
      assert.ok((await receive(b, bins[1], 60, 0, "SIM-B")).replayed);
      ledger = await lookup(line);
      assert.deepEqual([ledger.receivedQuantity, ledger.remainingToReceive], [100, 0]);
      const receipts = ledger.allocations.flatMap(row => row.receipts);
      assert.deepEqual(receipts.map(row => [row.quantity, row.unit, row.stockLocation]),
        [[40, "kg", bins[0].locationCode], [60, "kg", bins[1].locationCode]]);
      assert.equal(new Set(receipts.map(r => r.warehouseName)).size, 2);
      assert.equal(new Set(receipts.map(r => r.movementNo)).size, 2);
      assert.equal(await stock() - start, 100);
    });
    await t.test("错料、错手册、缺行、超量、不可比单位、改行和停用均拦截", async () => {
      const wrong = await batch("SIM-ALLOC-WRONG", 20, otherMaterial.id);
      await allocate(line, wrong, 1, "kg", 400);
      await post(path + "/link-import-batch", { importBatchId: b.id }, 400);
      const row = await newLine(5);
      const more = await batch("SIM-ALLOC-MORE", 20);
      await allocate(row, more, 6, "kg", 409);
      await allocate(row, more, 1, "箱", 409);
      await allocate(row, a, 1, "kg", 409);
      const otherManual = await post("/manuals", { ...await get("/manuals/" + manual.id), manualNo: "SIM-ALLOC-MAN", unifiedNo: "SIM-ALLOC-MAN-U" });
      const alternate = await post("/import-procurements", { planNo: "SIM-ALLOC-OTHER", manualId: otherManual.id, supplierId: supplier.id });
      const another = await post("/import-procurements/" + alternate.id + "/items", { materialId: material.id, unit: "kg", plannedQuantity: 1 });
      await post("/import-procurements/" + alternate.id + "/link-import-batch", { procurementItemId: another.id, importBatchId: a.id, quantity: 1, unit: "kg" }, 400);
      await request("PATCH", "/import-procurement-items/" + line.id, { unit: "t" }, 409);
      await request("DELETE", path, undefined, 409);
    });
    await t.test("共享批次的两次收货只按各行份额计一次；批次余量并发争用", async () => {
      const shared = await batch("SIM-ALLOC-SHARED", 100);
      const first = await newLine(40), second = await newLine(60), rival = await newLine(60);
      await allocate(first, shared, 40);
      const matches = await Promise.all([second, rival].map(async item => {
        const response = await fetch(base + path + "/link-import-batch", { method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ procurementItemId: item.id, importBatchId: shared.id, quantity: 60, unit: "kg" }) });
        return { status: response.status, item };
      }));
      assert.deepEqual(matches.map(x => x.status).sort(), [200, 409]);
      const winner = matches.find(x => x.status === 200).item;
      await receive(shared, bins[0], 55, 0, "SIM-S1");
      assert.equal((await lookup(first)).receivedQuantity, 40);
      assert.equal((await lookup(winner)).receivedQuantity, 15);
      await receive(shared, bins[1], 45, 55, "SIM-S2");
      const receipts = (await lookup(winner)).allocations[0].receipts;
      assert.deepEqual(receipts.map(r => r.quantity), [15, 45]);
      assert.equal(await stock() - start, 200);
    });
    await t.test("历史手填分量无逐票实收、只读可查且写入被拒", async () => {
      const old = await newLine(100, { linkedImportQuantity: 100 });
      token = (await post("/auth/login", { email: "viewer@example.test", password: "portfolio-demo" })).token;
      const ledger = await lookup(old);
      assert.equal(ledger.legacyLinkedQuantity, 100);
      assert.equal(ledger.allocatedQuantity, 0);
      assert.equal(ledger.receivedQuantity, null);
      assert.equal(ledger.remainingToReceive, null);
      assert.match(ledger.reviewReason, /历史/);
      assert.equal((await lookup(line)).receivedQuantity, 100);
      await allocate(old, a, 1, "kg", 403);
      token = editor;
    });
  });
});
