import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

const {
  ALERT_LEVELS,
  ALERT_TYPES,
  buildAlertId,
  buildAlertsSummary,
  filterAlerts,
  paginateAlerts,
  sortAlerts,
  createNegativeBalanceAlerts,
  createMovementOverConsumptionAlerts,
  createOverExportAlerts,
  createOutsourcingPendingReturnAlerts,
  createProductionDifferenceAlerts,
  createExportDocumentPendingAlerts,
  createManualExpiryAlerts,
  createDocumentPendingAlerts,
} = require("./p1-alerts-api.js");

test("buildAlertId creates stable virtual ids", () => {
  assert.equal(
    buildAlertId("手册余额为负", "manual_balance_items", "balance-1", "material", "mat-1"),
    "手册余额为负:manual_balance_items:balance-1:material:mat-1",
  );
});

test("negative balance rule creates high alerts for remaining or stock below zero", () => {
  const alerts = createNegativeBalanceAlerts([
    {
      id: "balance-1",
      manualId: "manual-1",
      itemKind: "material",
      materialId: "mat-1",
      remainingQuantity: -1,
      currentStockQuantity: 0,
      manual: { manualNo: "B-001" },
      material: { code: "MAT-1", name: "料件1" },
      updatedAt: "2026-06-13T00:00:00.000Z",
    },
  ]);

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].alertType, ALERT_TYPES.negativeBalance);
  assert.equal(alerts[0].alertLevel, ALERT_LEVELS.high);
  assert.match(alerts[0].quantityInfo, /余额 -1/);
});

test("movement over consumption rule compares decrease and increase quantities", () => {
  const alerts = createMovementOverConsumptionAlerts([
    { manualId: "manual-1", itemKind: "material", materialId: "mat-1", direction: "增加", quantity: 100, unit: "kg", manual: { manualNo: "B-001" }, material: { code: "MAT-1", name: "料件1" }, updatedAt: "2026-06-12T00:00:00.000Z" },
    { manualId: "manual-1", itemKind: "material", materialId: "mat-1", direction: "减少", quantity: 120, unit: "kg", manual: { manualNo: "B-001" }, material: { code: "MAT-1", name: "料件1" }, updatedAt: "2026-06-13T00:00:00.000Z" },
  ]);

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].alertType, ALERT_TYPES.overConsumption);
  assert.match(alerts[0].quantityInfo, /增加 100/);
  assert.match(alerts[0].quantityInfo, /减少 120/);
});

test("outsourcing pending return rule escalates level after fourteen days", () => {
  const alerts = createOutsourcingPendingReturnAlerts(
    [
      {
        id: "out-1",
        outsourcingNo: "OUT-1",
        manualId: "manual-1",
        issueDate: "2026-05-20T00:00:00.000Z",
        expectedReturnDate: "2026-05-27T00:00:00.000Z",
        status: "已外发",
        manual: { manualNo: "B-001" },
        issueItems: [{ inventoryMovementId: "mov-1", issueQuantity: 100 }],
        returnItems: [{ inventoryMovementId: null, returnQuantity: 0, pendingDifferenceQuantity: 0 }],
        updatedAt: "2026-06-13T00:00:00.000Z",
      },
    ],
    new Date("2026-06-13T00:00:00.000Z"),
  );

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].alertLevel, ALERT_LEVELS.high);
  assert.match(alerts[0].description, /缺少约定应返品/);
});

test("production difference rule requires large difference and incomplete confirmation", () => {
  const alerts = createProductionDifferenceAlerts([
    {
      id: "prod-1",
      productionNo: "PROD-1",
      manualId: "manual-1",
      lossReason: "",
      processConfirmStatus: "待确认",
      customsConfirmStatus: "待确认",
      manual: { manualNo: "B-001" },
      inputItems: [{ productItemId: "demo-product", unit: "kg", inputQuantity: 120, deletedAt: null }],
      outputItems: [{ productItemId: "demo-product", unit: "kg", outputQuantity: 100, deletedAt: null }],
      updatedAt: "2026-06-13T00:00:00.000Z",
    },
  ]);

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].alertType, ALERT_TYPES.productionDifference);
  assert.match(alerts[0].quantityInfo, /差异 20/);
  assert.match(alerts[0].quantityInfo, /占投入 16.67%/);
});

test("incomparable units, objects and incomplete rows request evidence without a percentage", () => {
  const input = { productItemId: "demo", unit: "kg", inputQuantity: 10 };
  const output = { productItemId: "demo", unit: "kg", outputQuantity: 8 };
  for (const [inputItems, outputItems, reason] of [
    [[input], [{ ...output, unit: "t" }], /不同计量单位/],
    [[input, { ...input, unit: "箱" }], [output], /不同计量单位/],
    [[input, { ...input, productItemId: "other" }], [output], /不同料件或成品/],
    [[{ materialId: "demo", unit: "kg", inputQuantity: 10 }], [output], /不同料件或成品/],
    [[input], [{ unit: "kg", outputQuantity: 8 }], /未能确定/],
    [[input], [{ ...output, unit: "" }], /缺少计量单位/],
    [[input], [], /缺少有效的产出明细/],
    [[], [output], /缺少有效的投入明细/],
    [[input], [{ ...output, outputQuantity: null }], /正数数量/],
    [[input], [{ ...output, outputQuantity: "无数据" }], /正数数量/],
    [[{ ...input, inputQuantity: 0 }], [output], /正数数量/],
  ]) {
    const [alert] = createProductionDifferenceAlerts([{ productionNo: "DEMO", inputItems, outputItems }]);
    assert.match(alert.description, reason);
    assert.doesNotMatch(alert.quantityInfo, /%/);
  }
});

test("quantity checks respect the strict threshold, archived rows and completed reviews", () => {
  const input = { productItemId: "demo", unit: "kg", inputQuantity: "0.2" };
  const output = { productItemId: "demo", unit: "kg", outputQuantity: "0.19" };
  const record = { productionNo: "DEMO", inputItems: [input, { deletedAt: new Date() }], outputItems: [output] };
  assert.deepEqual(createProductionDifferenceAlerts([record]), []);
  const approved = { ...record, lossReason: "已核对", processConfirmStatus: "已确认", customsConfirmStatus: "已确认" };
  assert.deepEqual(createProductionDifferenceAlerts([{ ...approved, outputItems: [{ ...output, outputQuantity: "0.11" }] }]), []);
  assert.equal(createProductionDifferenceAlerts([{ ...approved, outputItems: [] }]).length, 1);
});

test("document and time rules create medium or high alerts", () => {
  assert.equal(
    createExportDocumentPendingAlerts([
      {
        id: "exp-1",
        exportBatchNo: "EXP-1",
        exportStatus: "已出库",
        customsDeclarationStatus: "待报关",
        documentStatus: "待准备",
        manual: { manualNo: "B-001" },
        manualId: "manual-1",
        updatedAt: "2026-06-13T00:00:00.000Z",
      },
    ])[0].alertType,
    ALERT_TYPES.documentPending,
  );

  assert.equal(
    createManualExpiryAlerts(
      [{ id: "manual-1", manualNo: "B-001", status: "执行中", validTo: "2026-06-20T00:00:00.000Z", verificationDeadline: "2026-07-30T00:00:00.000Z" }],
      new Date("2026-06-13T00:00:00.000Z"),
    )[0].alertLevel,
    ALERT_LEVELS.high,
  );

  assert.equal(
    createDocumentPendingAlerts([
      {
        id: "doc-1",
        documentName: "备案资料",
        isRequired: true,
        preparationStatus: "未开始",
        manual: { id: "manual-1", manualNo: "B-001" },
        updatedAt: "2026-06-13T00:00:00.000Z",
      },
    ])[0].alertType,
    ALERT_TYPES.documentMissing,
  );
});

test("summary counts levels and alert types with zero defaults", () => {
  const summary = buildAlertsSummary([
    { alertType: ALERT_TYPES.negativeBalance, alertLevel: ALERT_LEVELS.high },
    { alertType: ALERT_TYPES.overExport, alertLevel: ALERT_LEVELS.high },
    { alertType: ALERT_TYPES.outsourcingPendingReturn, alertLevel: ALERT_LEVELS.medium },
  ]);

  assert.equal(summary.totalAlertCount, 3);
  assert.equal(summary.highAlertCount, 2);
  assert.equal(summary.mediumAlertCount, 1);
  assert.equal(summary.lowAlertCount, 0);
  assert.equal(summary.negativeBalanceCount, 1);
  assert.equal(summary.overExportCount, 1);
  assert.equal(summary.outsourcingPendingReturnCount, 1);
  assert.equal(summary.productionDifferenceCount, 0);
});

test("filter, sort, and paginate alerts", () => {
  const alerts = [
    { id: "a", alertLevel: ALERT_LEVELS.low, alertType: "资料/附件缺失", title: "资料", manualId: "manual-1", sourceModule: "manual_documents", relatedItemKind: "document", detectedAt: "2026-06-12T00:00:00.000Z" },
    { id: "b", alertLevel: ALERT_LEVELS.high, alertType: "数量倒挂", title: "倒挂", manualId: "manual-2", sourceModule: "inventory_movements", relatedItemKind: "material", detectedAt: "2026-06-13T00:00:00.000Z" },
  ];

  assert.deepEqual(filterAlerts(alerts, { keyword: "倒挂" }).map((alert) => alert.id), ["b"]);
  assert.deepEqual(sortAlerts(alerts).map((alert) => alert.id), ["b", "a"]);
  assert.deepEqual(paginateAlerts(alerts, { page: 2, pageSize: 1 }), {
    items: [alerts[1]],
    page: 2,
    pageSize: 1,
    total: 2,
  });
});

test("stock alerts normalize units by manual and object and count reconciliation separately", () => {
  const base = { manualId: "D", itemKind: "material", materialId: "Ni-salt", unit: "kg" };
  const receipt = { ...base, direction: "增加", quantity: "1", unit: "t" };
  const issue = { ...base, direction: "减少", quantity: "500" };
  const registered = [{ ...base, registeredUnit: "kg" }];
  const run = (...rows) => createMovementOverConsumptionAlerts(rows, registered);
  assert.deepEqual(run(receipt, issue), []);
  assert.match(run(receipt, { ...issue, quantity: "1200" })[0].quantityInfo, /增加 1000 kg，减少 1200 kg，差异 200 kg/);
  assert.deepEqual(run({ ...receipt, quantity: "0.1", unit: "kg" }, { ...receipt, quantity: "200", unit: "g" }, { ...issue, quantity: "0.3" }), []);
  for (const change of [{ unit: "箱" }, { unit: "" }, { unit: "kg Ni" }, { quantity: null }, { materialId: null }]) {
    const [alert] = run(receipt, { ...issue, ...change });
    assert.equal(alert.alertType, ALERT_TYPES.quantityReview);
    const summary = buildAlertsSummary([alert]);
    assert.equal(summary.overConsumptionCount, 0);
    assert.equal(summary.quantityReviewCount, 1);
    assert.match(alert.quantityInfo, /暂不计算/);
  }
  for (const change of [{ manualId: "other" }, { materialId: "Co-salt" }, { itemKind: "product_item", materialId: null, productItemId: "precursor" }]) {
    assert.match(run(receipt, { ...issue, ...change })[0].quantityInfo, /差异 500 kg/);
  }
  assert.deepEqual(run(receipt, { ...issue, unit: "箱", status: "作废" }, { ...issue, unit: "", affectsManualBalance: false }, { ...issue, unit: "", deletedAt: new Date() }), []);
});

test("export alerts compare to registered units and withhold conclusions without a comparison basis", () => {
  const item = { productItemId: "p", unit: "kg", exportQuantity: 500, inventoryMovementId: "m", exportBatch: { manualId: "D", exportBatchNo: "D-E" } };
  const balance = { manualId: "D", itemKind: "product_item", productItemId: "p", registeredUnit: "t", registeredQuantity: "1", declaredExportQuantity: "1", remainingQuantity: 0, currentStockQuantity: "0.5" };
  const run = (row, balances = [balance]) => createOverExportAlerts([row], balances);
  assert.deepEqual(run(item), []);
  assert.equal(run({ ...item, exportQuantity: 1200 })[0].alertType, ALERT_TYPES.overExport);
  assert.match(run({ ...item, exportQuantity: 1200 })[0].quantityInfo, /出口 1.2 t，备案 1 t/);
  for (const [row, balances] of [[{ ...item, unit: "袋" },[balance]], [item,[]], [item,[{...balance, registeredUnit:null}]], [item,[{...balance, registeredQuantity:null}]]]) {
    assert.equal(run(row, balances)[0].alertType, ALERT_TYPES.quantityReview);
  }
});

test("outsourcing alerts use separate planned products and actual posted receipts on the due date", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const order = {id: "O", manualId: "M", expectedReturnDate: "2026-12-01", issueDate: "2026-11-01", outsourcingNo:"D1",
    status:"已外发", issueItems:[{inventoryMovementId:"issue", inventoryMovement:{status:"已确认"}}],
    returnPlans:[{id:"P",productItemId:"PRE",productItem:{name:"前驱体"},expectedQuantity:"80",unit:"kg"}]};
  const receipt = (id, quantity, unit="kg", productItemId="PRE") => ({productItemId, returnQuantity:quantity, unit, pendingDifferenceQuantity:0, inventoryMovementId:id,
    inventoryMovement:{id,sourceModule:"outsourcing_orders",sourceId:"O",manualId:"M",itemKind:"product_item",productItemId, movementType:"外发返还入库",direction:"增加",quantity,unit,affectsManualBalance:true,status:"已确认"}});
  const a = receipt("a",25), b = receipt("b","0.035","t"), c = receipt("c",20);
  const run = (returnItems, change = {}) => createOutsourcingPendingReturnAlerts([{...order,returnItems,...change}],now);
  assert.match(run([a,b])[0].quantityInfo, /应返 80 kg，已返 60 kg，待返 20 kg/);
  assert.deepEqual(run([a,b,c]), []);
  for (const reversalType of ["部分冲正", "全额冲正"]) {
    const move = {...c.inventoryMovement, originalReversalRecords:[{reversalType,status:"已确认", result:"confirmed",reversalInventoryMovementId:"rev"}]};
    const [alert] = run([a,b,{...c,inventoryMovement:move}]); assert.match(alert.description,/库存冲正/); assert.doesNotMatch(alert.quantityInfo,/待返 \d/);
  }
  for (const status of ["待确认","已驳回","已取消"]) assert.deepEqual(run([a,b,{...c,inventoryMovement:{...c.inventoryMovement,originalReversalRecords:[{status}]}}]),[]);
  const {reconciliation} = require("./outsourcing-return-plans.js");
  assert.equal(reconciliation(order,new Date("2026-11-30T23:59:59Z")).isDue,false);
  assert.equal(reconciliation(order,new Date("2026-12-01T00:00:00Z")).isDue,true);
  assert.deepEqual(run([a,b], {expectedReturnDate:"2026-12-02"}), []);
  for (const status of ["异常关闭","已取消","作废"]) assert.deepEqual(run([a,b],{status}),[]);
  assert.match(run([a,b],{returnPlans:[]})[0].description,/缺少约定应返品/);
  assert.match(run([a,b],{returnPlans:[...order.returnPlans,{id:"Q",productItemId:"X",productItem:{name:"另一品项"},expectedQuantity:6,unit:"kg"}]})[0].quantityInfo,/另一品项 应返 6 kg，已返 0 kg，待返 6 kg/);
  for (const row of [receipt("x",20,"箱"),receipt("x",20,"kg","X"),{...a,inventoryMovement:null},a,{...b,inventoryMovement:{...b.inventoryMovement,id:"x"}},{...c,pendingDifferenceQuantity:1}]) {
    const alert = run([a,row])[0]; assert.match(alert.title,/待核/);assert.doesNotMatch(alert.quantityInfo,/待返 \d/);
  }
  assert.match(run([a,b,{...c,inventoryMovement:{...c.inventoryMovement,status:"作废"}}])[0].quantityInfo,/待返 20 kg/);
  assert.match(run([a,b,{...c,inventoryMovementId:null,inventoryMovement:null}])[0].quantityInfo,/待返 20 kg/);
  assert.deepEqual(run([a,b],{issueItems:[{inventoryMovementId:"d",inventoryMovement:{status:"作废"}}]}),[]);
});

test("only archived internal production evidence matching the exact record and version is exempt from submission prompts", () => {
  const internal = { id: "D-proof", fileVersion: "V1", fileCategory: "单耗依据", relatedEntityType: "ProductionRecord", relatedEntityId: "D-P", isOfficial: true, submittedToCustoms: false };
  const review = { status: "reviewed", productionRecordId: "D-P", snapshot: JSON.stringify({ evidence: { stock: { id: "D-proof", version: "V1" } } }) };
  assert.deepEqual(createDocumentPendingAlerts([], [internal], [review]), []);
  for (const changes of [{ relatedEntityType: "Consumption" }, { relatedEntityType: "ManualDocumentChecklist" }, { relatedEntityId: "other" }, { fileCategory: "出口报关" }, { fileVersion: "V2" }, { isOfficial: false }]) {
    assert.equal(createDocumentPendingAlerts([], [{ ...internal, ...changes }], [review]).length, 1);
  }
  for (const evidence of [[], [{ ...review, snapshot: "invalid" }], [{ ...review, status: "draft" }]]) {
    assert.match(createDocumentPendingAlerts([], [internal], evidence)[0].title, /提交要求待核/);
  }
});
