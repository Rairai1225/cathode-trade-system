// Checks the publishable synthetic fixture without changing business records.
import assert from "node:assert/strict";
import { once } from "node:events";
import { verifyElementBatches } from "./verify-element-batches.mjs";
import database from "../src/db.js";
import serverModule from "../src/server.js";

const { prisma } = database;
const server = serverModule.createPortfolioServer();
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  let token = "";
  async function request(method, path, body) {
    const response = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, payload: await response.json() };
  }
  async function get(path) {
    const result = await request("GET", path);
    assert.equal(result.status, 200, path);
    return result.payload.data;
  }

  const login = await request("POST", "/auth/login", {
    email: "viewer@example.test",
    password: "portfolio-demo",
  });
  assert.equal(login.status, 200);
  token = login.payload.data.token;
  assert.equal((await get("/auth/me")).user.roleCode, "readonly");
  const releaseFilter = "?keyword=DEMO-REL-01";
  const releases = await get("/quality-inspection-releases" + releaseFilter);
  const releaseSummary = await get("/quality-inspection-releases/summary" + releaseFilter);
  const seededRelease = releases.items.find(item => item.releaseNo === "DEMO-REL-01");
  assert.equal(seededRelease?.releaseStatus, "已决定");
  assert.equal(seededRelease.releaseDecision, "已放行");
  assert.equal(releaseSummary.releasedCount,
    releases.items.filter(item => item.status === "启用" && item.releaseStatus === "已决定" && item.releaseDecision === "已放行").length);
  const order = (await get("/sales-orders?keyword=DEMO-ORDER-01")).items.find(
    (row) => row.orderNo === "DEMO-ORDER-01",
  );
  assert.ok(order);
  const manual = await prisma.processingManual.findUniqueOrThrow({
    where: { manualNo: "DEMO-MAN-01" },
  });
  assert.equal(order.manualId, manual.id);
  const additive = await prisma.material.findUniqueOrThrow({ where: { code: "DEMO-RAW-02" } });
  const consumption = await prisma.consumption.findFirstOrThrow({
    where: { manualId: manual.id, materialId: additive.id, declarationVersion: "V2" },
  });
  const prodList = await get(
    `/p1/production-records?manualId=${manual.id}&consumptionId=${consumption.id}`,
  );
  const prodRow = prodList.items.find((row) => row.productionNo === "DEMO-PROD-01");
  assert.ok(prodRow);
  assert.equal((await get("/p1/production-records?consumptionId=demo-unmatched")).total, 0);
  const production = await get(`/p1/production-records/${prodRow.id}`);
  const input = production.inputItems.find((row) => row.materialId === additive.id);
  assert.equal(Number(input.inputQuantity), 24);
  assert.equal(Number(production.outputItems[0].outputQuantity), 80);
  assert.ok(
    [...production.inputItems, ...production.outputItems].every((row) => row.inventoryMovementId),
  );
  const qc = await prisma.qualityInspectionReport.findUniqueOrThrow({
    where: { reportNo: "DEMO-QC-02" },
    include: { items: true },
  });
  assert.equal(qc.productionRecordId, production.id);
  assert.equal(qc.materialId, additive.id);
  assert.equal(
    qc.items.find((row) => row.itemName === "镍元素含量（原样基）").measuredValue,
    "14.0",
  );

  const review = await get(`/p1/production-records/${production.id}/material-reviews`);
  assert.ok(review.items.length);
  const initial = review.items.find((row) => row.revision === 1);
  assert.equal(initial.snapshot.pendingKg, 0.03);
  assert.equal(initial.snapshot.values.confirmedLossKg, 0.02);
  await verifyElementBatches(prisma, get);
  const movements = await prisma.inventoryMovement.findMany({
    where: { manualId: manual.id, deletedAt: null },
  });
  const balances = await prisma.manualBalanceItem.findMany({
    where: { manualId: manual.id, deletedAt: null },
  });
  const totals = new Map();
  for (const row of movements) {
    const key = row.materialId || row.productItemId;
    const signed = Number(row.quantity) * (row.direction === "增加" ? 1 : -1);
    totals.set(key, (totals.get(key) || 0) + signed);
  }
  for (const row of balances)
    assert.equal(totals.get(row.materialId || row.productItemId), Number(row.currentStockQuantity));
  const sub = await prisma.outsourcingOrder.findUniqueOrThrow({
    where: { outsourcingNo: "DEMO-OUT-01" },
    include: { issueItems: true, returnItems: true },
  });
  assert.ok(sub.issueItems[0].inventoryMovementId && sub.returnItems[0].inventoryMovementId);
  const preview = await request("POST", "/procurement-calculations/preview", {
    mode: "salesOrder",
    salesOrderId: order.id,
  });
  assert.equal(preview.status, 200, JSON.stringify(preview.payload.error));
  for (const [method, path, body] of [
    ["POST", "/consumptions", {}],
    ["PATCH", `/consumptions/${consumption.id}`, { remark: "should not persist" }],
    ["DELETE", `/sales-orders/${order.id}`],
  ]) {
    const result = await request(method, path, body);
    assert.equal(result.status, 403);
    assert.equal(result.payload.error.code, "PORTFOLIO_READ_ONLY");
  }
  assert.notEqual(
    (await prisma.consumption.findUniqueOrThrow({ where: { id: consumption.id } })).remark,
    "should not persist",
  );
  assert.equal(
    (await prisma.salesOrder.findUniqueOrThrow({ where: { id: order.id } })).deletedAt,
    null,
  );
  assert.equal(
    (
      await request("POST", "/auth/login", {
        email: "editor@example.test",
        password: "portfolio-demo",
      })
    ).status,
    401,
  );
  console.log(
    "通过：只读登录、写入拒绝、订单与手册关联、采购测算、生产实绩、镍钴锂质检与衡算、钴跨期承接和库存逐项配平。",
  );
} finally {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
}
