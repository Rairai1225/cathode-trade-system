import assert from "node:assert/strict";
import test from "node:test";
import {
  TEMPLATE_BOUNDARY_NOTE,
  TEMPLATE_DRAFT_NOTICE,
  applyBusinessTemplate,
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  copyAttachmentAsDraft,
  copyConsumptionAsDraft,
  copyExportBatchAsDraft,
  copyImportBatchAsDraft,
  copyManualDocumentAsDraft,
  copyOutsourcingOrderAsDraft,
  copyProductionRecordAsDraft,
  copyRiskAsDraft,
  copyTaskAsDraft,
  getBusinessTemplates,
  getTemplateEmptyText,
} from "./template-utils.mjs";

test("import batch copy clears declaration, inbound and inventory result fields", () => {
  const draft = copyImportBatchAsDraft({
    importBatchNo: "IMP-001",
    manualId: "manual-1",
    materialId: "material-1",
    projectId: "project-1",
    supplierName: "供应商 A",
    sourceCountry: "模拟地区 D",
    plannedQuantity: 12,
    declaredQuantity: 10,
    inboundQuantity: 8,
    unit: "kg",
    declarationNo: "DECL-001",
    declaredAt: "2026-06-01",
    inboundAt: "2026-06-02",
    status: "已报关",
    inboundStatus: "部分入库",
    inventoryMovementId: "movement-1",
    remark: "原备注",
  });

  assert.equal(draft.importBatchNo, "");
  assert.equal(draft.manualId, "manual-1");
  assert.equal(draft.materialId, "material-1");
  assert.equal(draft.plannedQuantity, 12);
  assert.equal(draft.declaredQuantity, "0");
  assert.equal(draft.inboundQuantity, "0");
  assert.equal(draft.declarationNo, "");
  assert.equal(draft.declaredAt, "");
  assert.equal(draft.inboundAt, "");
  assert.equal(draft.status, "计划中");
  assert.equal(draft.inboundStatus, "待入库");
  assert.equal(draft.inventoryMovementId, undefined);
  assert.match(draft.remark, /由 IMP-001 复制生成/);
});

test("outsourcing copy clears issue and return confirmations and inventory links", () => {
  const draft = copyOutsourcingOrderAsDraft({
    outsourcingNo: "OUT-001",
    manualId: "manual-1",
    routeTemplateId: "route-1",
    outsourcingCompanyName: "委外工厂",
    outsourcingFilingStatus: "备案中",
    issueDate: "2026-06-01",
    expectedReturnDate: "2026-06-08",
    status: "已外发",
    processConfirmStatus: "已确认",
    customsConfirmStatus: "已确认",
    processConfirmedById: "user-1",
    customsConfirmedById: "user-2",
    issueItems: [{ materialId: "mat-1", issueQuantity: 5, unit: "kg", stockLocation: "A", inventoryMovementId: "mv-1" }],
    returnItems: [{ productItemId: "prod-1", returnQuantity: 4, confirmedLossQuantity: 1, pendingDifferenceQuantity: 2, unit: "kg", returnDate: "2026-06-09", inboundLocation: "B", inventoryMovementId: "mv-2" }],
  });

  assert.equal(draft.order.outsourcingNo, "");
  assert.equal(draft.order.status, "待外发");
  assert.equal(draft.order.processConfirmStatus, "待确认");
  assert.equal(draft.order.customsConfirmStatus, "待确认");
  assert.equal(draft.order.issueDate, "");
  assert.equal(draft.order.expectedReturnDate, "");
  assert.equal(draft.issueItems[0].inventoryMovementId, undefined);
  assert.equal(draft.returnItems[0].inventoryMovementId, undefined);
  assert.equal(draft.returnItems[0].returnDate, "");
  assert.equal(draft.returnItems[0].confirmedLossQuantity, "0");
  assert.equal(draft.returnItems[0].pendingDifferenceQuantity, "0");
});

test("production copy clears process, customs and inventory result fields", () => {
  const draft = copyProductionRecordAsDraft({
    productionNo: "PROD-001",
    manualId: "manual-1",
    routeTemplateId: "route-1",
    consumptionId: "consumption-1",
    productionStage: "混合",
    productionDate: "2026-06-01",
    status: "已关务确认",
    processConfirmStatus: "已确认",
    customsConfirmStatus: "已确认",
    inputItems: [{ itemKind: "material", materialId: "mat-1", inputQuantity: 10, unit: "kg", sourceStockLocation: "A", inventoryMovementId: "mv-1" }],
    outputItems: [{ productItemId: "prod-1", outputQuantity: 9, unit: "kg", inboundLocation: "B", isFinalExportProduct: true, inventoryMovementId: "mv-2" }],
    lossReason: "正常损耗",
  });

  assert.equal(draft.record.productionNo, "");
  assert.equal(draft.record.productionDate, "");
  assert.equal(draft.record.status, "待工艺确认");
  assert.equal(draft.record.processConfirmStatus, "待确认");
  assert.equal(draft.record.customsConfirmStatus, "待确认");
  assert.equal(draft.inputItems[0].inventoryMovementId, undefined);
  assert.equal(draft.outputItems[0].inventoryMovementId, undefined);
});

test("export copy clears outbound, declaration, exported and document result fields", () => {
  const draft = copyExportBatchAsDraft({
    exportBatchNo: "EXP-001",
    manualId: "manual-1",
    projectId: "project-1",
    customerId: "customer-1",
    buyerName: "买方",
    destinationCountryOrRegion: "模拟地区 A",
    tradeTerm: "FOB",
    transportMode: "海运",
    exportStatus: "已出口",
    customsDeclarationStatus: "已报关",
    documentStatus: "已提交",
    plannedExportDate: "2026-06-10",
    actualExportDate: "2026-06-11",
    outboundDate: "2026-06-09",
    declarationNo: "DECL-EXP",
    logisticsNo: "BL-001",
    items: [{ productItemId: "prod-1", exportQuantity: 3, unit: "kg", stockLocation: "A", inventoryMovementId: "mv-1" }],
  });

  assert.equal(draft.batch.exportBatchNo, "");
  assert.equal(draft.batch.exportStatus, "待出库");
  assert.equal(draft.batch.customsDeclarationStatus, "待报关");
  assert.equal(draft.batch.documentStatus, "待准备");
  assert.equal(draft.batch.actualExportDate, "");
  assert.equal(draft.batch.outboundDate, "");
  assert.equal(draft.batch.declarationNo, "");
  assert.equal(draft.batch.logisticsNo, "");
  assert.equal(draft.items[0].inventoryMovementId, undefined);
});

test("attachment templates and copy do not default to official or customs submitted", () => {
  const template = applyBusinessTemplate("attachment", "exportDeclaration");
  const copied = copyAttachmentAsDraft({
    fileName: "报关单.pdf",
    fileCategory: "出口报关资料",
    entityType: "ExportBatch",
    entityId: "export-1",
    fileVersion: "V2.0",
    isOfficial: true,
    submittedToCustoms: true,
    submittedAt: "2026-06-01",
    uploadedAt: "2026-06-02",
    uploadedById: "user-1",
    storagePath: "share://a.pdf",
    status: "启用",
  });

  assert.equal(template.isOfficial, false);
  assert.equal(template.submittedToCustoms, false);
  assert.equal(copied.isOfficial, false);
  assert.equal(copied.submittedToCustoms, false);
  assert.equal(copied.submittedAt, "");
  assert.equal(copied.uploadedAt, "");
  assert.equal(copied.uploadedById, "");
  assert.equal(copied.status, "启用");
});

test("consumption copy clears confirmations and customs declaration states", () => {
  const draft = copyConsumptionAsDraft({
    manualId: "manual-1",
    productItemId: "prod-1",
    materialId: "mat-1",
    declaredUnitConsumption: 1.2,
    netConsumption: 1.1,
    processLoss: 0.1,
    visibleLossRate: 1,
    invisibleLossRate: 2,
    lossReason: "正常损耗",
    declarationVersion: "V2.0",
    processConfirmStatus: "已确认",
    customsConfirmStatus: "已确认",
    processConfirmedBy: "工艺",
    customsConfirmedBy: "关务",
    customsSubmittedAt: "2026-06-01",
    status: "已申报",
  });

  assert.equal(draft.manualId, "manual-1");
  assert.equal(draft.processConfirmStatus, "待确认");
  assert.equal(draft.customsConfirmStatus, "待确认");
  assert.equal(draft.processConfirmedBy, "");
  assert.equal(draft.customsConfirmedBy, "");
  assert.equal(draft.customsSubmittedAt, "");
  assert.equal(draft.status, "草稿");
});

test("manual document template and copy do not carry owner, due date or attachment", () => {
  const template = applyBusinessTemplate("manualDocument", "consumptionEvidence");
  const copied = copyManualDocumentAsDraft({
    manualId: "manual-1",
    documentName: "单耗测算表",
    documentCategory: "单耗依据资料",
    responsibleDepartment: "关务",
    responsibleUserId: "user-1",
    dueDate: "2026-06-01",
    relatedAttachmentNote: "a.pdf / V1.0",
    status: "已提交",
    isRequired: true,
  });

  assert.equal(template.responsibleUserId, "");
  assert.equal(template.dueDate, "");
  assert.equal(copied.responsibleUserId, "");
  assert.equal(copied.dueDate, "");
  assert.equal(copied.relatedAttachmentNote, "");
  assert.equal(copied.status, "待准备");
});

test("task and risk templates fill drafts but never auto save or auto judge risk", () => {
  const task = copyTaskAsDraft({ title: "旧任务", status: "已完成", completedAt: "2026-06-01", completionNote: "完成" });
  const risk = copyRiskAsDraft({ title: "旧风险", status: "已关闭", closedAt: "2026-06-01", mitigationAction: "已处理" });
  const taskTemplate = applyBusinessTemplate("task", "completeExportDocuments");
  const riskTemplate = applyBusinessTemplate("risk", "highAlertReview");

  assert.equal(task.status, "待处理");
  assert.equal(task.completedAt, undefined);
  assert.equal(task.completionNote, "");
  assert.equal(risk.status, "处理中");
  assert.equal(risk.closedAt, undefined);
  assert.ok(taskTemplate.title);
  assert.ok(riskTemplate.title);
  assert.equal(taskTemplate.autoSave, false);
  assert.equal(riskTemplate.autoCreateRisk, false);
});

test("template metadata and boundary copy stay explicit", () => {
  assert.match(TEMPLATE_BOUNDARY_NOTE, /不复制库存流水/);
  assert.match(TEMPLATE_BOUNDARY_NOTE, /不复制已确认状态/);
  assert.match(TEMPLATE_DRAFT_NOTICE, /重新确认关键字段/);
  assert.match(buildTemplateConfirmText("import"), /不会复制已确认状态/);
  assert.match(buildTemplateDraftMessage("export"), /新草稿/);
  assert.match(getTemplateEmptyText("attachment"), /模板/);
  assert.ok(getBusinessTemplates("attachment").length >= 3);
});
