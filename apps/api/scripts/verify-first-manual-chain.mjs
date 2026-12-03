import assert from "node:assert/strict";
import { readFile, realpath } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { withIsolatedCaseApi } from "./verify-manual-case-operations.mjs";

const manualNo = "CASE-F01";
const manualId = "case-f01-manual";
const casePrefix = "CASE-F01-E2E";
const usage =
  "node apps/api/scripts/verify-first-manual-chain.mjs --snapshot <prepared>/apps/api/prisma/dev.db";

async function resolvePreparedSnapshot(file) {
  const snapshot = await realpath(file);
  const preparedRoot = resolve(dirname(snapshot), "../../..");
  assert.equal(
    relative(preparedRoot, snapshot),
    join("apps", "api", "prisma", "dev.db"),
    "请使用首册准备命令生成的 apps/api/prisma/dev.db",
  );
  const marker = await readFile(
    join(preparedRoot, ".synthetic-manual-case"),
    "utf8",
  );
  assert.equal(
    marker.trim(),
    "local synthetic rehearsal only",
    "首册演练目录标记不符",
  );
  return snapshot;
}

function validateFixture(source) {
  const manual = source
    .prepare(
      "SELECT id FROM processing_manuals WHERE manualNo = ? AND deletedAt IS NULL",
    )
    .get(manualNo);
  assert.equal(manual?.id, manualId, "缺少初始化的合成首册");
  const role = source.prepare(
    "SELECT roleCode FROM users WHERE id = ? AND email = ? AND status = '启用'",
  );
  assert.equal(
    role.get("demo-user-viewer", "viewer@example.test")?.roleCode,
    "readonly",
    "缺少启用的演示只读角色",
  );
  assert.equal(
    role.get("demo-user-editor", "editor@example.test")?.roleCode,
    "admin",
    "缺少启用的演练管理角色",
  );
}

async function runTwoStageChain({ base, editorPassword }) {
  const code = (suffix) => `${casePrefix}-${suffix}`;
  const location = "DEMO-BIN-01";
  const unit = "kg";
  let token = "";
  let reads = 0;
  let writes = 0;
  async function api(method, path, body, status = 200) {
    const response = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const envelope = await response.json();
    assert.equal(
      response.status,
      status,
      method + " " + path + " " + (envelope.message || envelope.error?.message),
    );
    if (method === "GET") reads++;
    else writes++;
    return status === 200 ? envelope.data : envelope;
  }
  const get = (path) => api("GET", path);
  const post = (path, body = {}, status) => api("POST", path, body, status);
  token = (
    await post("/auth/login", {
      email: "editor@example.test",
      password: editorPassword,
    })
  ).token;
  const actor = (await get("/auth/me")).user;
  assert.equal(actor.roleCode, "admin");
  async function lookup(resource, field, value) {
    const rows = (
      await get(
        resource +
          "?" +
          new URLSearchParams({ keyword: value, pageSize: "100" }),
      )
    ).items.filter((x) => x[field] === value);
    assert.equal(rows.length, 1, resource + " " + value);
    return rows[0];
  }
  const lookedUpManual = await lookup("/manuals", "manualNo", manualNo);
  assert.equal(lookedUpManual.id, manualId);
  const materials = {};
  const product = {};
  for (const key of ["NI", "CO", "LI"])
    materials[key] = await lookup("/materials", "code", "CASE-F01-" + key);
  for (const key of ["PRE", "CAM"])
    product[key] = await lookup("/product-items", "code", "CASE-F01-" + key);
  const referenceOrder = await lookup(
    "/p1/outsourcing-orders",
    "outsourcingNo",
    "CASE-F01-OUT",
  );
  const referenceOrderDetail = await get(
    "/p1/outsourcing-orders/" + referenceOrder.id,
  );
  const order = await lookup("/sales-orders", "orderNo", "CASE-F01-ORDER");
  const route = await lookup(
    "/sales-order-export-routes",
    "routeNo",
    "CASE-F01-TRANSFER",
  );
  assert.equal(route.salesOrderId, order.id);
  assert.equal(route.manualId, manualId);
  const deliveryPath = "/sales-order-export-routes/" + route.id;
  const firstRoute = await get(deliveryPath);
  assert.equal(firstRoute.unit, "t");
  assert.equal(Number(firstRoute.remainingQuantityCalculated), 0.02);
  const checkpoints = [];
  async function checkStock(stage, expected, expectedMovements) {
    const balances = (
      await get("/p1/manual-balances?manualId=" + manualId + "&pageSize=100")
    ).items;
    const stockKg = {};
    for (const [key, item] of Object.entries({ ...materials, ...product })) {
      const balance = balances.find(
        (x) => x.materialId === item.id || x.productItemId === item.id,
      );
      assert.equal(balance?.registeredUnit, "kg");
      stockKg[key] = Number(balance.currentStockQuantity);
    }
    const rows = (
      await get(
        "/p1/inventory-movements?" +
          new URLSearchParams({
            manualId,
            sourceNo: casePrefix,
            pageSize: "100",
          }),
      )
    ).items;
    assert.deepEqual(stockKg, expected, stage);
    assert.equal(rows.length, expectedMovements, stage);
    checkpoints.push({
      步骤: stage,
      结存_kg: stockKg,
      本轮累计流水_条: rows.length,
    });
    return rows;
  }
  const start = { NI: 80, CO: 12, LI: 20, PRE: 15, CAM: 20 };
  await checkStock("开始", start, 0);

  // Reconcile the two newly issued raw materials with the seeded import receipts.
  const outsourcingNo = code("OUT");
  const outsourcingOrder = await post("/p1/outsourcing-orders", {
    outsourcingNo: outsourcingNo,
    manualId,
    routeTemplateId: referenceOrderDetail.routeTemplateId,
    outsourcingCompanyName: "虚构前驱体加工厂",
    outsourcingFilingStatus: "已备案",
    status: "草稿",
  });
  assert.equal(outsourcingOrder.manualId, manualId);
  const outsourcingPath = "/p1/outsourcing-orders/" + outsourcingOrder.id;
  const issueInputs = [
    ["NI", 10],
    ["CO", 2],
  ];
  const originReceipts = [];
  const attachEvidence = async (name, category, entity, id, remark) =>
    post("/attachments", {
      fileName: name,
      fileCategory: category,
      relatedEntityType: entity,
      relatedEntityId: id,
      fileVersion: "V1",
      isOfficial: true,
      submittedToCustoms: false,
      uploaderId: actor.id,
      remark,
    });
  for (const [key, quantityKg] of issueInputs)
    await post(outsourcingPath + "/issue-items", {
      materialId: materials[key].id,
      issueQuantity: quantityKg,
      stockLocation: location,
      unit,
    });
  await post(outsourcingPath + "/confirm-issue", { stockLocation: location });
  const issued = await get(outsourcingPath);
  for (const [key, quantityKg] of issueInputs) {
    const line = issued.issueItems.find(
      (x) => x.materialId === materials[key].id,
    );
    const original = referenceOrderDetail.issueItems.find(
      (x) => x.materialId === materials[key].id,
    ).importOrigin;
    assert.equal(original.status, "verified", key + " original inbound proof");
    const draft = [
      "进口批次=" + original.importBatchNo,
      "采购单=" + original.procurementNo,
      "原料批号=" + original.lotCode,
      "入库流水=" + original.receiptMovementNo,
      "发料流水=" + line.inventoryMovement.movementNo,
      "入库数量=" + original.receiptQuantity,
      "发料数量=" + quantityKg,
      "单位=kg",
    ].join("\n");
    await attachEvidence(
      code("PICK-" + key),
      "发料批次来源凭据",
      "OutsourcingIssueItem",
      line.id,
      draft,
    );
  }
  const sourced = await get(outsourcingPath);
  for (const [key, quantityKg] of issueInputs) {
    const line = sourced.issueItems.find(
      (x) => x.materialId === materials[key].id,
    );
    const origin = line.importOrigin;
    assert.equal(origin.status, "verified");
    assert.equal(origin.issueQuantity, quantityKg);
    originReceipts.push({
      原料: key,
      进口: origin.importBatchNo,
      原料批: origin.lotCode,
      采购: origin.procurementNo,
      入库流水: origin.receiptMovementNo,
      新发料流水: origin.issueMovementNo,
      发料_kg: quantityKg,
    });
  }
  await checkStock("镍钴外发过账", { ...start, NI: 70, CO: 10 }, 2);
  const returnItem = await post(outsourcingPath + "/return-items", {
    productItemId: product.PRE.id,
    returnQuantity: 8,
    inboundLocation: location,
    unit,
    remark: "演练前驱体，本次收回8 kg",
  });
  await post(outsourcingPath + "/confirm-return", {
    inboundLocation: location,
  });
  const closed = await post(outsourcingPath + "/confirm-loss", {
    lossReason: "虚构加工回单按品项归集，未将加工前后实物量差额认作损耗",
    processConfirmStatus: "已确认",
    customsConfirmStatus: "已确认",
  });
  assert.equal(closed.customsConfirmStatus, "已确认");
  const returnedLine = (await get(outsourcingPath)).returnItems.find(
    (x) => x.id === returnItem.id,
  );
  assert.equal(returnedLine.inventoryMovement.quantity, 8);
  await checkStock("前驱体返厂入库", { ...start, NI: 70, CO: 10, PRE: 23 }, 3);

  // The precursor and finished product have distinct physical lot records.
  const lot = (number, productId, sourceType) =>
    post("/batch-codes", {
      batchCode: number,
      batchName: number,
      manualId,
      productItemId: productId,
      sourceType,
      status: "启用",
      bondedStatus: "保税",
    });
  const precursorLot = await lot(code("LOT-PRE"), product.PRE.id, "委外返厂");
  const finishedLot = await lot(code("LOT-CAM"), product.CAM.id, "生产产出");
  const production = await post("/p1/production-records", {
    productionNo: code("PROD"),
    manualId,
    routeTemplateId: referenceOrderDetail.routeTemplateId,
    productionStage: "前驱体返厂混锂烧结",
    productionBatchNo: finishedLot.batchCode,
    status: "待工艺确认",
  });
  const productionPath = "/p1/production-records/" + production.id;
  const precursorInput = await post(productionPath + "/input-items", {
    itemKind: "product_item",
    productItemId: product.PRE.id,
    inputQuantity: 8,
    unit,
    sourceStockLocation: location,
  });
  await post(productionPath + "/input-items", {
    itemKind: "material",
    materialId: materials.LI.id,
    inputQuantity: 2,
    unit,
    sourceStockLocation: location,
  });
  const produced = await post(productionPath + "/output-items", {
    productItemId: product.CAM.id,
    outputQuantity: 9,
    unit,
    inboundLocation: location,
    isFinalExportProduct: true,
  });
  await post(productionPath + "/confirm-process");
  await checkStock("工艺确认", { ...start, NI: 70, CO: 10, PRE: 23 }, 3);
  await post(productionPath + "/confirm-customs");
  const confirmedProduction = await get(productionPath);
  const receiving = confirmedProduction.inputItems.find(
    (x) => x.id === precursorInput.id,
  ).inventoryMovement;
  const outputMovement = confirmedProduction.outputItems.find(
    (x) => x.id === produced.id,
  ).inventoryMovement;
  assert.equal(confirmedProduction.productionBatchNo, finishedLot.batchCode);
  assert.equal(receiving.sourceId, production.id);
  assert.equal(outputMovement.sourceId, production.id);
  const afterProduction = {
    ...start,
    NI: 70,
    CO: 10,
    PRE: 15,
    LI: 18,
    CAM: 29,
  };
  await checkStock("生产关务过账", afterProduction, 6);

  // Allocate the same precursor only after both confirmed movements have evidence.
  const handoffDocuments = [
    ["OutsourcingOrder", outsourcingOrder.id, returnedLine.inventoryMovement],
    ["ProductionRecord", confirmedProduction.id, receiving],
  ];
  for (const [entity, id, movement] of handoffDocuments)
    await attachEvidence(
      code("HANDOFF-" + entity),
      "业务凭据",
      entity,
      id,
      "批号=" +
        precursorLot.batchCode +
        "\n流水号=" +
        movement.movementNo +
        "\n数量kg=8\n虚构同批交接凭据。",
    );
  const handoffPath = productionPath + "/factory-handoffs";
  const handoff = await get(handoffPath);
  const proof = handoff.options.evidence.find(
    (x) =>
      x.inputItemId === precursorInput.id &&
      x.returnItemId === returnItem.id &&
      x.lotId === precursorLot.id,
  );
  assert.ok(proof, JSON.stringify(handoff.issues));
  assert.equal(proof.remainingKg, 8);
  const allocation = {
    lotId: precursorLot.id,
    inputItemId: precursorInput.id,
    returnItemId: returnItem.id,
    evidenceId: proof.id,
    sourceVersion: handoff.sourceVersion,
    quantityKg: 8,
    targetTotalKg: 8,
    scopeConfirmed: true,
    note: "实测核对两端流水和同一前驱体交接批号",
  };
  await post(handoffPath, allocation);
  await post(handoffPath, allocation, 409);
  const saved = (await get(handoffPath)).items.find(
    (x) =>
      x.inputItemId === precursorInput.id && x.returnItemId === returnItem.id,
  );
  assert.equal(Number(saved.quantityKg), 8);

  // Link one delivery to the sales route, report and released finished lot.
  const outbound = await post("/p1/export-batches", {
    exportBatchNo: code("DEL"),
    manualId,
    projectId: order.projectId,
    customerId: order.customerId,
    salesOrderId: order.id,
    salesOrderExportRouteId: route.id,
    destinationCountryOrRegion: "虚构境内收货工厂",
    stockLocation: location,
  });
  const deliveryBatchPath = "/p1/export-batches/" + outbound.id;
  await post(deliveryBatchPath + "/items", {
    productItemId: product.CAM.id,
    exportQuantity: 6,
    unit,
    stockLocation: location,
  });
  const qualityReport = await post("/quality-inspections", {
    reportNo: code("OQC"),
    inspectionType: "出口前检验",
    inspectionObjectType: "成品",
    manualId,
    productionRecordId: production.id,
    exportBatchId: outbound.id,
    productItemId: product.CAM.id,
    batchCodeId: finishedLot.id,
    inspectionDate: "2026-12-01",
    inspectionStatus: "已完成",
    qualityConclusion: "合格",
    inspectorId: actor.id,
  });
  await post("/quality-inspections/" + qualityReport.id + "/items", {
    itemName: "虚构包装与批号一致性",
    unit: "项",
    measuredValue: "1",
    result: "合格",
  });
  const release = await post("/quality-inspection-releases", {
    releaseNo: code("REL"),
    releaseType: "OQC",
    qualityInspectionReportId: qualityReport.id,
    qualityResponsibleDepartment: "案例质检岗",
    releaseBasis: qualityReport.reportNo,
    exportBatchId: outbound.id,
    salesOrderExportRouteId: route.id,
    batchCodeId: finishedLot.id,
  });
  const releasePath = "/quality-inspection-releases/" + release.id;
  await post(releasePath + "/submit-review");
  const decided = await post(releasePath + "/decide", {
    releaseDecision: "已放行",
    decisionReason: "虚构检验合格，单批与本票相符",
    releaseBasis: qualityReport.reportNo,
  });
  assert.equal(decided.releaseDecision, "已放行");
  assert.equal(decided.exportBatchId, outbound.id);
  assert.equal(decided.batchCodeId, finishedLot.id);
  await checkStock("跨厂分摊与OQC决定", afterProduction, 6);
  const dispatch = await post(deliveryBatchPath + "/confirm-outbound", {
    stockLocation: location,
  });
  assert.equal(dispatch.generatedMovements.length, 1);
  assert.equal(dispatch.generatedMovements[0].sourceId, outbound.id);
  const repeat = await post(deliveryBatchPath + "/confirm-outbound", {
    stockLocation: location,
  });
  assert.equal(repeat.generatedMovements.length, 0);
  const finalRows = await checkStock(
    "境内交付出库",
    { ...afterProduction, CAM: 23 },
    7,
  );
  const afterRoute = await get(deliveryPath);
  assert.equal(Number(afterRoute.remainingQuantityCalculated), 0.014);
  assert.equal(Number(afterRoute.executedQuantityCalculated), 0.226);
  const finalTicket = await get(deliveryBatchPath);
  assert.equal(finalTicket.salesOrderId, order.id);
  assert.equal(finalTicket.salesOrderExportRouteId, route.id);
  assert.equal(finalTicket.exportStatus, "已出库");
  return {
    手册: manualNo,
    执行方式:
      "首册虚构快照只读备份到临时库；所有新增记录通过正式HTTP接口，演练后丢弃副本。",
    权限: "通过授权的虚构管理员完成各岗位动作，未验证不同人员现场签认。",
    库存检查点: checkpoints,
    镍钴来源: originReceipts,
    前驱体交接: {
      委外单: outsourcingNo,
      生产单: confirmedProduction.productionNo,
      前驱体批: precursorLot.batchCode,
      返厂流水: returnedLine.inventoryMovement.movementNo,
      领用流水: receiving.movementNo,
      已分摊_kg: Number(saved.quantityKg),
      相同请求重复提交: 409,
    },
    成品与交付: {
      成品批: finishedLot.batchCode,
      生产产出流水: outputMovement.movementNo,
      合成OQC: qualityReport.reportNo,
      合成放行单: release.releaseNo,
      放行决定: decided.releaseDecision,
      成品出库流水: dispatch.generatedMovements[0].movementNo,
      销售订单: order.orderNo,
      路径: route.routeNo,
      本票: outbound.exportBatchNo,
      出库_kg: 6,
      出库前路径余量_t: firstRoute.remainingQuantityCalculated,
      出库后累计_t: afterRoute.executedQuantityCalculated,
      出库后路径余量_t: afterRoute.remainingQuantityCalculated,
    },
    确认流水: finalRows.map((x) => ({
      流水: x.movementNo,
      来源: x.sourceNo,
      动作: x.movementType,
      方向: x.direction,
      实物量: x.quantity,
      单位: x.unit,
    })),
    请求: { GET: reads, POST: writes },
    边界: [
      "来自已核实的初始进口来源；本轮新增两项外发归属凭据。",
      "前驱体返厂与领用有独立正式分摊关系；销售订单、路径、放行、质检、生产单及成品批有明确关联。",
      "生产锂盐投入按料件过账，未证明具体原料包装码。出库明细没有直接指向生产产出行的外键，成品批依据同票OQC与生产批号核对。",
      "各品项独立核算实物kg，不将盐类、前驱体与正极成品的数量差直接认定为损耗。",
      "实际验证至境内交付出库，没有验证客户后续出口、实物签收、外部申报或实际实验室检测。",
    ],
  };
}

function checkOriginal(source) {
  const fields = {
    outsourcing_orders: "outsourcingNo",
    production_records: "productionNo",
    export_batches: "exportBatchNo",
    quality_inspection_reports: "reportNo",
    quality_inspection_releases: "releaseNo",
    batch_codes: "batchCode",
    inventory_movements: "sourceNo",
  };
  const counts = {};
  for (const [table, field] of Object.entries(fields)) {
    counts[table] = source
      .prepare(`SELECT count(*) AS n FROM ${table} WHERE ${field} LIKE ?`)
      .get(`${casePrefix}-%`).n;
    assert.equal(counts[table], 0, `原浏览库意外出现 ${table} 演练记录`);
  }
  return { 匹配前缀: `${casePrefix}-`, 各表匹配条数: counts };
}

async function main() {
  const { values } = parseArgs({
    options: {
      snapshot: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  if (!values.snapshot) throw new Error("请指定已准备的首册快照。\n" + usage);
  const snapshot = await resolvePreparedSnapshot(values.snapshot);
  const source = new DatabaseSync(snapshot, { readOnly: true });
  try {
    validateFixture(source);
    checkOriginal(source);
    const result = await withIsolatedCaseApi(
      { snapshot, options: { manualNo } },
      runTwoStageChain,
    );
    result.原浏览库只读复核 = checkOriginal(source);
    console.log(JSON.stringify(result, null, 2));
  } finally {
    source.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
