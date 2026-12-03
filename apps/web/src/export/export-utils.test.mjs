import assert from "node:assert/strict";
import test from "node:test";

import {
  applySalesOrderExportRouteSuggestion,
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  canDeleteExportItem,
  canEditExportItemKeyFields,
  collectExportInventoryMovements,
  copyExportBatchAsDraft,
  createAbnormalCloseForm,
  createConfirmDeclaredForm,
  createConfirmExportedForm,
  createConfirmOutboundForm,
  createEmptyExportBatchForm,
  createEmptyExportItemForm,
  createUpdateDocumentsForm,
  exportActionHelpText,
  exportActionSuccessText,
  exportInventoryImpactText,
  exportInventoryEmptyText,
  exportInventoryHelpText,
  exportItemLockDetailText,
  exportLockHelpText,
  exportNotesHelpText,
  exportOutboundRiskText,
  exportStatusSectionHelpText,
  formatSalesOrderExportRouteOptionLabel,
  getExportBatchActionPermissions,
  getExportItemStockLocation,
  generateNextExportBatchNo,
  getActionButtonClassName,
  getActionConfirmText,
  mapExportBatchFormToPayload,
  mapExportItemFormToPayload,
  TEMPLATE_DRAFT_NOTICE,
  validateAbnormalCloseForm,
  validateConfirmDeclaredForm,
  validateConfirmExportedForm,
  validateConfirmOutboundForm,
  validateExportBatchForm,
  validateExportItemForm,
  validateUpdateDocumentsForm,
} from "./export-utils.mjs";

test("export batch validation requires core fields", () => {
  const form = createEmptyExportBatchForm();
  form.exportBatchNo = "";
  form.manualId = "";
  form.exportStatus = "";
  form.customsDeclarationStatus = "";
  form.documentStatus = "";

  assert.deepEqual(validateExportBatchForm(form), [
    "请填写出口批次号",
    "请选择所属手册",
    "请选择出口批次状态",
    "请选择报关状态",
    "请选择单证状态",
  ]);
});

test("generateNextExportBatchNo increments current monthly sequence", () => {
  const now = new Date("2026-06-13T08:00:00.000Z");
  const batches = [
    { exportBatchNo: "EXP-202606-001" },
    { exportBatchNo: "EXP-202606-009" },
    { exportBatchNo: "EXP-202605-099" },
  ];

  assert.equal(generateNextExportBatchNo(batches, now), "EXP-202606-010");
});

test("export batch payload maps optional fields and dates", () => {
  const form = {
    exportBatchNo: " EXP-202606-002 ",
    manualId: "manual-1",
    projectId: "",
    customerId: "customer-1",
    salesOrderId: "",
    salesOrderNoSnapshot: "",
    salesOrderExportRouteId: "route-1",
    salesOrderExportRouteNoSnapshot: "ROUTE-DEMO-DIRECT-001",
    buyerName: " 示例采购商 ",
    destinationCountryOrRegion: "模拟目的地 A",
    tradeTerm: "FCA",
    exportStatus: "待出库",
    customsDeclarationStatus: "待报关",
    documentStatus: "待准备",
    plannedExportDate: "2026-06-28",
    actualExportDate: "",
    outboundDate: "",
    declarationNo: "",
    transportMode: "海运",
    logisticsNo: "",
    stockLocation: "运营工厂成品仓",
    remark: "  test  ",
  };

  assert.deepEqual(mapExportBatchFormToPayload(form), {
    exportBatchNo: "EXP-202606-002",
    manualId: "manual-1",
    projectId: null,
    customerId: "customer-1",
    salesOrderId: null,
    salesOrderNoSnapshot: null,
    salesOrderExportRouteId: "route-1",
    salesOrderExportRouteNoSnapshot: "ROUTE-DEMO-DIRECT-001",
    buyerName: "示例采购商",
    destinationCountryOrRegion: "模拟目的地 A",
    tradeTerm: "FCA",
    exportStatus: "待出库",
    customsDeclarationStatus: "待报关",
    documentStatus: "待准备",
    plannedExportDate: "2026-06-28",
    actualExportDate: null,
    outboundDate: null,
    declarationNo: null,
    transportMode: "海运",
    logisticsNo: null,
    stockLocation: "运营工厂成品仓",
    remark: "test",
  });
});

test("export batch route helper labels and suggestions preserve user-entered values", () => {
  const route = {
    id: "route-1",
    routeNo: "ROUTE-DEMO-DIRECT-001",
    routeName: "直接出口演示路径",
    salesOrderId: "so-1",
    salesOrder: { orderNo: "SO-001" },
    buyerEntity: "境外客户 A",
    destinationCountry: "模拟目的地 A",
    tradeTerm: "CIF",
    plannedQuantity: 800,
    executedQuantityCalculated: 200,
    remainingQuantityCalculated: 600,
    unit: "千克",
  };

  assert.match(formatSalesOrderExportRouteOptionLabel(route), /ROUTE-DEMO-DIRECT-001/);
  assert.match(formatSalesOrderExportRouteOptionLabel(route), /SO-001/);
  assert.match(formatSalesOrderExportRouteOptionLabel(route), /剩余 600 千克/);

  const next = applySalesOrderExportRouteSuggestion(
    {
      ...createEmptyExportBatchForm(),
      buyerName: "已填写买方",
      destinationCountryOrRegion: "",
      tradeTerm: "",
    },
    route,
  );

  assert.equal(next.salesOrderExportRouteId, "route-1");
  assert.equal(next.salesOrderExportRouteNoSnapshot, "ROUTE-DEMO-DIRECT-001");
  assert.equal(next.salesOrderId, "so-1");
  assert.equal(next.salesOrderNoSnapshot, "SO-001");
  assert.equal(next.buyerName, "已填写买方");
  assert.equal(next.destinationCountryOrRegion, "模拟目的地 A");
  assert.equal(next.tradeTerm, "CIF");
});

test("export stock location identifies the source for historical posted lines", () => {
  const inventoryMovement = { stockLocation: "样本流水库位" };
  assert.deepEqual(getExportItemStockLocation({ stockLocation: "原单库位", inventoryMovement }), { value: "原单库位", fromMovement: false });
  assert.deepEqual(getExportItemStockLocation({ stockLocation: null, inventoryMovement }), { value: "样本流水库位", fromMovement: true });
  assert.deepEqual(getExportItemStockLocation({}), { value: "待核", fromMovement: false });
});

test("export item create and edit grants are independent", () => {
  const createOnly = getExportBatchActionPermissions(code => code === "action.common.create");
  const editOnly = getExportBatchActionPermissions(code => code === "action.common.edit");
  assert.equal(createOnly.createRecord, true);
  assert.equal(createOnly.editRecord, false);
  assert.equal(editOnly.createRecord, false);
  assert.equal(editOnly.editRecord, true);
});

test("export batch action permissions hide write buttons for readonly roles", () => {
  const readonlyPermissions = getExportBatchActionPermissions(() => false);
  assert.equal(readonlyPermissions.createRecord, false);
  assert.equal(readonlyPermissions.editRecord, false);
  assert.equal(readonlyPermissions.disableRecord, false);
  assert.equal(readonlyPermissions.copyPreviousBatch, false);
  assert.equal(readonlyPermissions.confirmExportOutbound, false);

  const warehousePermissions = getExportBatchActionPermissions((code) => code === "action.export.confirmOutbound");
  assert.equal(warehousePermissions.createRecord, false);
  assert.equal(warehousePermissions.editRecord, false);
  assert.equal(warehousePermissions.confirmExportOutbound, true);
  assert.equal(warehousePermissions.confirmExportDeclared, false);
});

test("export item validation requires product, positive quantity, unit, and stock location", () => {
  const form = createEmptyExportItemForm();
  form.productItemId = "";
  form.exportQuantity = "0";
  form.unit = "";
  form.stockLocation = "";

  assert.deepEqual(validateExportItemForm(form), [
    "请选择出口产品",
    "出口数量必须大于 0",
    "请填写单位",
    "请填写出库库存地点",
  ]);
});

test("export item payload maps weights, package fields, and remark", () => {
  const form = {
    productItemId: "product-1",
    salesOrderItemId: "",
    salesOrderItemProductSnapshot: "",
    exportQuantity: "800.5",
    unit: "kg",
    stockLocation: "运营工厂成品仓",
    grossWeight: "830",
    netWeight: "",
    packageCount: "40",
    packageType: "托盘",
    remark: "  sample  ",
  };

  assert.deepEqual(mapExportItemFormToPayload(form), {
    productItemId: "product-1",
    salesOrderItemId: null,
    salesOrderItemProductSnapshot: null,
    exportQuantity: 800.5,
    unit: "kg",
    stockLocation: "运营工厂成品仓",
    grossWeight: 830,
    netWeight: null,
    packageCount: 40,
    packageType: "托盘",
    remark: "sample",
  });
});

test("linked export inventory movement locks key fields and delete action", () => {
  const linked = { inventoryMovementId: "mov-1" };

  assert.equal(canEditExportItemKeyFields(linked), false);
  assert.equal(canDeleteExportItem(linked), false);
  assert.deepEqual(validateExportItemForm(createEmptyExportItemForm(), true), []);
  assert.deepEqual(mapExportItemFormToPayload({ remark: " only remark " }, true), { remark: "only remark" });
});

test("posted export supplements preserve untouched values, explicit zero and clearing", () => {
  const original = { grossWeight: 130, netWeight: 125, packageCount: 2, packageType: "托盘", remark: "原备注" };
  const unchanged = { ...original, grossWeight: "130.0", netWeight: "125", packageCount: "2" };
  assert.deepEqual(mapExportItemFormToPayload(unchanged, true, original), {});
  assert.deepEqual(mapExportItemFormToPayload({
    ...unchanged, grossWeight: "0", packageType: "", packageCount: "0", exportQuantity: "500", unit: "t",
  }, true, original), { grossWeight: 0, packageCount: 0, packageType: null });
  assert.deepEqual(mapExportItemFormToPayload({ netWeight: "", remark: " 补录 " }, true, original),
    { netWeight: null, remark: "补录" });
  assert.equal(validateExportItemForm({ grossWeight: "-1", netWeight: "-2", packageCount: "1.5" }, true).length, 3);
});

test("export copy draft helpers keep confirmed facts out of copied batches", () => {
  const draft = copyExportBatchAsDraft({
    exportBatchNo: "EXP-202606-001",
    manualId: "manual-1",
    customerId: "customer-1",
    buyerName: "示例采购商",
    destinationCountryOrRegion: "模拟目的地 A",
    tradeTerm: "FCA",
    exportStatus: "已出库",
    customsDeclarationStatus: "已报关",
    documentStatus: "已提交",
    plannedExportDate: "2026-06-10",
    actualExportDate: "2026-06-12",
    outboundDate: "2026-06-11",
    declarationNo: "DECL-1",
    logisticsNo: "BL-1",
    transportMode: "海运",
    stockLocation: "运营工厂成品仓",
    remark: "原记录备注",
    items: [
      {
        productItemId: "product-1",
        exportQuantity: "800",
        unit: "kg",
        stockLocation: "运营工厂成品仓",
        grossWeight: "820",
        netWeight: "800",
        packageCount: "40",
        packageType: "托盘",
        inventoryMovementId: "mov-1",
      },
    ],
  });

  assert.equal(draft.batch.exportBatchNo, "");
  assert.equal(draft.batch.exportStatus, "待出库");
  assert.equal(draft.batch.customsDeclarationStatus, "待报关");
  assert.equal(draft.batch.documentStatus, "待准备");
  assert.equal(draft.batch.declarationNo, "");
  assert.equal(draft.batch.logisticsNo, "");
  assert.equal(draft.batch.salesOrderExportRouteId, "");
  assert.equal(draft.batch.salesOrderExportRouteNoSnapshot, "");
  assert.match(draft.batch.remark, /EXP-202606-001/);
  assert.deepEqual(draft.items.map((item) => item.productItemId), ["product-1"]);
  assert.equal(draft.items[0].exportQuantity, "800");
  assert.equal(draft.items[0].inventoryMovementId, undefined);
  assert.match(TEMPLATE_DRAFT_NOTICE, /重新确认关键字段/);
  assert.match(buildTemplateConfirmText(), /不会复制已确认状态/);
  assert.match(buildTemplateDraftMessage(), /新草稿/);
});

test("action form validation and help text explain inventory behavior", () => {
  assert.equal(getActionButtonClassName("confirmExportOutbound"), "action-button-inventory");
  assert.equal(getActionButtonClassName("confirmExportDeclared"), "action-button-state");
  assert.equal(getActionButtonClassName("copyPreviousBatch"), "action-button-draft");
  assert.equal(getActionButtonClassName("abnormalClose"), "action-button-danger");
  assert.match(getActionConfirmText("confirmExportOutbound"), /生成库存流水并重算手册余额/);
  assert.match(getActionConfirmText("confirmExportDeclared"), /不生成库存流水/);
  assert.match(getActionConfirmText("abnormalClose"), /需人工确认/);
  assert.match(exportActionHelpText.confirmOutbound, /出口出库/);
  assert.match(exportActionHelpText.confirmOutbound, /重算手册余额/);
  assert.match(exportActionHelpText.confirmDeclared, /不生成库存流水/);
  assert.match(exportActionHelpText.confirmDeclared, /不重算手册余额/);
  assert.match(exportActionHelpText.confirmExported, /不生成库存流水/);
  assert.match(exportActionHelpText.confirmExported, /不重算手册余额/);
  assert.match(exportActionHelpText.updateDocuments, /不生成正式商业发票/);
  assert.match(exportActionHelpText.updateDocuments, /不生成库存流水/);
  assert.match(exportActionHelpText.abnormalClose, /不会删除已生成库存流水/);
  assert.match(exportActionSuccessText.confirmOutbound, /保持不重复/);
  assert.match(exportInventoryImpactText, /只有“确认出口出库并生成库存流水”/);
  assert.match(exportInventoryImpactText, /出口出库 \/ 减少 \/ product_item/);
  assert.match(exportInventoryImpactText, /报关、出口完成和单证状态/);
  assert.match(exportOutboundRiskText, /产品、数量、出库地点和日期无误/);
  assert.match(exportOutboundRiskText, /重复确认不会重复生成库存流水/);
  assert.match(exportInventoryHelpText, /确认出口出库动作生成/);
  assert.match(exportInventoryHelpText, /不建议手工修改/);
  assert.match(exportInventoryEmptyText, /确认出口出库后会显示/);
  assert.match(exportLockHelpText, /避免库存流水和手册余额被手工改乱/);
  assert.match(exportItemLockDetailText, /出口产品、出口数量、单位和出库库存地点不可修改/);
  assert.match(exportItemLockDetailText, /毛重、净重、包装数量、包装方式和备注仍可补充/);
  assert.match(exportStatusSectionHelpText, /只更新业务状态/);
  assert.match(exportStatusSectionHelpText, /不重算手册余额/);
  assert.match(exportNotesHelpText, /不生成正式商业发票/);
  assert.match(exportNotesHelpText, /倒挂预警/);

  assert.deepEqual(validateConfirmOutboundForm(createConfirmOutboundForm({})), []);
  assert.deepEqual(validateConfirmDeclaredForm(createConfirmDeclaredForm({})), []);
  assert.deepEqual(validateConfirmExportedForm(createConfirmExportedForm({})), []);
  assert.deepEqual(validateUpdateDocumentsForm(createUpdateDocumentsForm({ documentStatus: "" })), ["请选择单证状态"]);
  assert.deepEqual(validateAbnormalCloseForm(createAbnormalCloseForm()), ["请填写异常关闭原因"]);
});

test("export outbound confirmation defaults and blocks missing outbound facts", () => {
  const form = createConfirmOutboundForm({});
  assert.match(form.outboundDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(form.stockLocation, "运营工厂成品仓");

  assert.deepEqual(
    validateConfirmOutboundForm({ outboundDate: "", stockLocation: "" }, { itemCount: 0 }),
    ["确认出口出库前请先维护出口明细", "请选择出口出库日期", "请填写出库库存地点"],
  );
});

test("export state actions warn about business-only updates without inventory movement", () => {
  assert.deepEqual(validateConfirmDeclaredForm(createConfirmDeclaredForm({}), { requireDeclarationNo: true }), [
    "请填写报关单号",
  ]);
  assert.deepEqual(validateUpdateDocumentsForm({ documentStatus: "已提交", remark: "" }, { requireAttachmentReminder: true }), [
    "单证状态已提交时，请同步确认资料库 / 附件中心中已有对应海关提交资料台账",
  ]);
});

test("collectExportInventoryMovements returns linked export outbound movement summaries", () => {
  const batch = {
    items: [
      {
        productItem: { code: "ITEM-NCM-D01", name: "最终出口成品 NCM-D01" },
        inventoryMovement: { id: "mov-1", movementNo: "MOV-EXP-OUT-1", movementType: "出口出库", direction: "减少" },
      },
      {
        productItem: { code: "FG-001", name: "最终出口成品 NCM-D02" },
        inventoryMovement: null,
      },
    ],
  };

  assert.deepEqual(
    collectExportInventoryMovements(batch).map((item) => [item.id, item.itemName, item.sourceItemType]),
    [["mov-1", "ITEM-NCM-D01 / 最终出口成品 NCM-D01", "出口明细"]],
  );
});
