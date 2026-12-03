const { getShipmentKind } = require("./shipment-kind");
const { returnPlanInclude, returnReversals } = require("./outsourcing-return-plans");
const { buildManualAttachmentOwners, filterManualAttachments } = require("./manual-attachment-scope");
const { prisma } = require("./db");
const { ok } = require("./response");
const { proofTags } = require("./factory-handoff-api");
const { decimalToNumber, requireLogin } = require("./p1-quantity-utils");
const { buildAlertsFromData, loadAlertData, reviewProductionQuantities } = require("./p1-alerts-api");

const CUSTOMS_PACKAGE_BOUNDARY_NOTE =
  "海关资料包为内部资料汇总视图，基于系统已有台账和业务记录生成，只用于内部核对、资料准备和沟通复盘。不代表海关正式认定，不自动生成海关资料，不自动提交海关，不代表资料已被海关认可。涉及正式申报、核销、补正、单证和合规判断时，仍需关务、业务、财务和管理人员结合原始资料人工复核。";

const CUSTOMS_PACKAGE_SECTION_KEYS = [
  "manualBase",
  "consumption",
  "routeProcess",
  "outsourcing",
  "production",
  "export",
  "customsCommunication",
  "alertsRisks",
];

const SECTION_CONFIG = {
  manualBase: {
    title: "手册基础资料",
    attachmentCategories: ["手册备案资料", "手册资料", "危化 / 资质资料"],
  },
  consumption: {
    title: "单耗依据资料",
    attachmentCategories: ["单耗依据资料", "单耗依据", "单耗"],
  },
  routeProcess: {
    title: "加工路径 / 工艺说明资料",
    attachmentCategories: ["加工路径 / 工艺说明", "工艺说明"],
  },
  outsourcing: {
    title: "外发加工资料",
    attachmentCategories: ["外发加工资料", "外发加工"],
  },
  production: {
    title: "生产投入产出资料",
    attachmentCategories: ["生产投入产出资料", "生产资料", "生产台账", "生产投入产出台账", "加工路径 / 工艺说明", "工艺说明"],
  },
  export: {
    title: "出货资料（境内交付或直接出口）",
    attachmentCategories: ["出口报关资料", "出口资料", "客户合同 / 订单资料"],
  },
  customsCommunication: {
    title: "海关沟通 / 补正资料",
    attachmentCategories: ["海关沟通 / 补正资料", "补正材料", "会议纪要 / 内部确认资料", "风险处理资料"],
  },
  alertsRisks: {
    title: "业务异常提醒和风险复核",
    attachmentCategories: ["风险处理资料", "会议纪要 / 内部确认资料"],
  },
};

const COMPLETED_DOCUMENT_STATUSES = ["已完成", "已提交", "已确认", "已齐全", "不适用"];
const COMPLETED_EXPORT_DOCUMENT_STATUSES = ["已齐全", "已提交", "不适用"];
const CLOSED_TASK_STATUSES = ["已完成", "取消", "已取消", "关闭", "已关闭"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解", "关闭", "已处理"];
const CLOSED_MANUAL_STATUSES = ["已核销", "已关闭", "关闭", "作废", "停用"];

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function toBoolean(value) {
  return ["true", "1", "是", true].includes(value);
}

function toNumber(value) {
  const numeric = decimalToNumber(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function toDate(value) {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dateOnly(value) {
  const parsed = toDate(value);
  return parsed ? parsed.toISOString().slice(0, 10) : "";
}

function daysUntil(value, now = new Date()) {
  const target = toDate(value);
  if (!target) return null;
  return Math.ceil((target.getTime() - now.getTime()) / 86400000);
}

function pushUnique(set, ...values) {
  for (const value of values) {
    const text = cleanText(value);
    if (text) set.add(text);
  }
}

function createBusinessError(message, code = "VALIDATION_ERROR", statusCode = 400) {
  const error = new Error(message);
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

function normalizeCustomsPackageQuery(url) {
  const manualId = cleanText(url.searchParams.get("manualId"));
  if (!manualId) throw createBusinessError("请选择一本进料加工手册后查看资料包汇总。");

  return {
    manualId,
    projectId: cleanText(url.searchParams.get("projectId")) || null,
    includeInactive: toBoolean(url.searchParams.get("includeInactive")),
    onlyOfficial: toBoolean(url.searchParams.get("onlyOfficial")),
    onlySubmittedToCustoms: toBoolean(url.searchParams.get("onlySubmittedToCustoms")),
  };
}

function serializeManualProject(project) {
  if (!project) return null;
  return {
    id: project.id,
    projectCode: project.code ?? project.projectCode,
    projectName: project.name ?? project.projectName,
    customerId: project.customerId,
    status: project.status,
  };
}

function serializeManual(manual) {
  if (!manual) return null;
  return {
    id: manual.id,
    manualNo: manual.manualNo,
    unifiedNo: manual.unifiedNo,
    supervisingCustoms: manual.supervisingCustoms,
    operatingEnterprise: manual.operatingEnterprise,
    processingEnterprise: manual.processingEnterprise,
    validFrom: manual.validFrom,
    validTo: manual.validTo,
    verificationDeadline: manual.verificationDeadline,
    status: manual.status,
    projectId: manual.projectId,
  };
}

function serializeAttachment(attachment) {
  return {
    id: attachment.id,
    fileName: attachment.fileName,
    fileCategory: attachment.fileCategory,
    relatedEntityType: attachment.relatedEntityType,
    relatedEntityId: attachment.relatedEntityId,
    fileVersion: attachment.fileVersion,
    isOfficial: Boolean(attachment.isOfficial),
    submittedToCustoms: Boolean(attachment.submittedToCustoms),
    submittedAt: attachment.submittedAt,
    uploadedAt: attachment.uploadedAt,
    deletedAt: attachment.deletedAt,
    storagePath: attachment.storagePath,
    remark: attachment.remark,
  };
}

function serializeMovement(movement) {
  if (!movement) return null;
  return {
    id: movement.id,
    movementNo: movement.movementNo,
    movementType: movement.movementType,
    direction: movement.direction,
    quantity: toNumber(movement.quantity),
    unit: movement.unit,
    stockLocation: movement.stockLocation,
    status: movement.status,
    movementAt: movement.movementAt,
  };
}

function getEntityScopes(data) {
  const scope = {
    all: new Set(),
    manualBase: new Set(),
    consumption: new Set(),
    routeProcess: new Set(),
    outsourcing: new Set(),
    production: new Set(),
    export: new Set(),
    customsCommunication: new Set(),
    alertsRisks: new Set(),
  };

  pushUnique(scope.manualBase, data.manual?.id, data.manual?.manualNo, ...(data.manualDocuments || []).map((item) => item.id));
  pushUnique(scope.consumption, ...(data.consumptions || []).map((item) => item.id));
  pushUnique(scope.routeProcess, ...(data.flowRecords || []).map((item) => item.id), ...(data.routeTemplates || []).map((item) => item.id));
  pushUnique(scope.outsourcing, ...(data.outsourcingOrders || []).flatMap((item) => [item.id, item.outsourcingNo]));
  pushUnique(scope.production, ...(data.productionRecords || []).flatMap((item) => [item.id, item.productionNo]));
  pushUnique(scope.export, ...(data.exportBatches || []).flatMap((item) => [item.id, item.exportBatchNo]));
  for (const order of data.outsourcingOrders || []) {
    pushUnique(scope.outsourcing, ...(order.issueItems || []).map(item => item.id), ...(order.returnItems || []).map(item => item.id));
  }
  for (const record of data.productionRecords || []) {
    pushUnique(scope.production, ...(record.inputItems || []).map(item => item.id), ...(record.outputItems || []).map(item => item.id));
  }
  for (const batch of data.exportBatches || []) pushUnique(scope.export, ...(batch.items || []).map(item => item.id));
  pushUnique(scope.customsCommunication, ...(data.tasks || []).map((item) => item.id), ...(data.risks || []).map((item) => item.id));
  pushUnique(scope.alertsRisks, ...(data.tasks || []).map((item) => item.id), ...(data.risks || []).map((item) => item.id));

  for (const key of Object.keys(scope)) {
    if (key === "all") continue;
    for (const value of scope[key]) scope.all.add(value);
  }

  return scope;
}

function matchesCategory(attachment, sectionKey) {
  const categories = SECTION_CONFIG[sectionKey]?.attachmentCategories || [];
  return categories.includes(attachment.fileCategory);
}

function attachmentReference(attachment) {
  // The consumption form stores the selected attachment as “fileName / fileVersion”.
  return [attachment.fileName, attachment.fileVersion].filter(Boolean).join(" / ") || attachment.id;
}

function filterSectionAttachments(attachments, sectionKey, scopes, options, consumptionReferences) {
  return (attachments || [])
    .filter((attachment) => options.includeInactive || !attachment.deletedAt)
    .filter((attachment) => scopes.all.has(cleanText(attachment.relatedEntityId)))
    .filter((attachment) => {
      const entityMatched = scopes[sectionKey]?.has(cleanText(attachment.relatedEntityId));
      return entityMatched || matchesCategory(attachment, sectionKey) ||
        (sectionKey === "consumption" && consumptionReferences.has(attachmentReference(attachment)));
    })
    .map(serializeAttachment);
}

function createMissing(sectionKey, message) {
  return {
    id: `${sectionKey}:missing:${message}`,
    sectionKey,
    sectionTitle: SECTION_CONFIG[sectionKey].title,
    level: "中",
    message,
  };
}

function createRisk(sectionKey, message, level = "中", source = "") {
  return {
    id: `${sectionKey}:risk:${message}`,
    sectionKey,
    sectionTitle: SECTION_CONFIG[sectionKey].title,
    level,
    source,
    message,
  };
}

function hasOfficialAttachment(attachments) {
  return attachments.some((attachment) => attachment.isOfficial);
}

function hasSubmittedAttachment(attachments) {
  return attachments.some((attachment) => attachment.submittedToCustoms);
}

function getSectionStatus(missingItems, riskTips, attachments) {
  if (missingItems.length || !attachments.length) return "missing";
  if (riskTips.some((item) => item.level === "高") || !hasSubmittedAttachment(attachments)) return "warning";
  return "ready";
}

function createSection(sectionKey, { records = [], attachments = [], missingItems = [], riskTips = [], links = [] }) {
  return {
    key: sectionKey,
    title: SECTION_CONFIG[sectionKey].title,
    status: getSectionStatus(missingItems, riskTips, attachments),
    records,
    attachments,
    missingItems,
    riskTips,
    links,
  };
}

function buildManualSection(data, attachments) {
  const missingItems = [];
  const riskTips = [];
  const requiredDocuments = (data.manualDocuments || []).filter((item) => item.isRequired);
  const incompleteDocuments = requiredDocuments.filter((item) => !COMPLETED_DOCUMENT_STATUSES.includes(item.preparationStatus));

  if (!hasOfficialAttachment(attachments)) missingItems.push(createMissing("manualBase", "该手册暂无手册基础资料正式版附件，请在资料库 / 附件中心补充并关联到手册或资料清单。"));
  if (incompleteDocuments.length) riskTips.push(createRisk("manualBase", `存在 ${incompleteDocuments.length} 项必需资料未完成，请先补齐资料清单。`, "中", "manual_document_checklists"));

  const manual = data.manual || {};
  return createSection("manualBase", {
    records: [
      {
        id: manual.id,
        title: manual.manualNo || "进料加工手册",
        description: `主管海关：${manual.supervisingCustoms || "-"}；经营企业：${manual.operatingEnterprise || "-"}；加工企业：${manual.processingEnterprise || "-"}`,
        status: manual.status || "-",
        quantityInfo: `有效期 ${dateOnly(manual.validFrom) || "-"} 至 ${dateOnly(manual.validTo) || "-"}，核销截止 ${dateOnly(manual.verificationDeadline) || "-"}`,
      },
    ],
    attachments,
    missingItems,
    riskTips,
    links: [{ label: "进入进料加工手册", route: "manuals" }, { label: "进入手册资料清单", route: "manual-documents" }],
  });
}

function indexEvidence(attachments, entityTypes) {
  const direct = new Map();
  const references = new Map();
  for (const attachment of attachments) {
    if (attachment.deletedAt) continue;
    const reference = attachmentReference(attachment);
    // Ambiguous legacy names cannot identify a shared attachment.
    references.set(reference, references.has(reference) ? null : attachment);
    const type = cleanText(attachment.relatedEntityType).toLowerCase().replace(/[_-]/g, "");
    if (!entityTypes.includes(type)) continue;
    const key = cleanText(attachment.relatedEntityId);
    if (!direct.has(key)) direct.set(key, []);
    direct.get(key).push(attachment);
  }
  return { direct, references };
}

function createEvidenceSection(key, parts) {
  const section = createSection(key, parts);
  const applicable = section.records.filter((record) => !record.evidenceExempt);
  const covered = applicable.filter((record) => record.hasFormalEvidence).length;
  if (section.missingItems.length) section.status = "missing";
  else if (section.riskTips.length) section.status = "warning";
  else section.status = applicable.length ? "ready" : "notApplicable";
  return { ...section, evidenceCoverage: { covered, applicable: applicable.length } };
}

function buildConsumptionSection(data, attachments) {
  const missingItems = [];
  const riskTips = [];
  const consumptions = data.consumptions || [];
  if (!consumptions.length) {
    missingItems.push(createMissing("consumption", "该手册暂无单耗记录，请先维护单耗依据。"));
    if (!hasOfficialAttachment(attachments)) missingItems.push(createMissing("consumption", "该手册暂无单耗依据正式版资料，请在资料库 / 附件中心补充并关联到单耗记录。"));
  }
  const evidence = indexEvidence(attachments, ["consumption", "consumptions", "单耗", "单耗记录"]);
  const records = consumptions.map((item) => {
    const version = item.declarationVersion || item.id;
    const label = [version, item.productItem?.code || item.productItemId, item.material?.code || item.materialId].filter(Boolean).join(" / ");
    const evidenceExempt = Boolean(item.deletedAt) || ["作废", "停用", "不适用"].includes(item.status);
    const linked = evidence.direct.get(item.id) || [];
    const shared = evidence.references.get(cleanText(item.calculationAttachmentNote));
    const supporting = shared && !linked.includes(shared) ? [...linked, shared] : linked;
    const hasFormalEvidence = hasOfficialAttachment(supporting);
    if (!evidenceExempt) {
      if (!hasFormalEvidence) {
        missingItems.push({ ...createMissing("consumption", `${label} 尚未关联可核对的正式版单耗依据。`), id: `consumption:official:${item.id}` });
      }
      if (!cleanText(item.lossReason)) riskTips.push(createRisk("consumption", `${label} 损耗原因为空，请补充单耗损耗说明。`, "中", "consumptions"));
      if ([item.processConfirmationStatus, item.customsConfirmationStatus].some((status) => !["已确认", "不适用"].includes(status))) {
        riskTips.push(createRisk("consumption", `${label} 工艺或关务确认状态未完成，请复核单耗版本。`, "中", "consumptions"));
      }
      if (item.submittedToCustoms && !supporting.some((attachment) => attachment.isOfficial && attachment.submittedToCustoms)) {
        riskTips.push(createRisk("consumption", `${label} 已标记提交海关，该记录尚未关联标记为已提交的正式版依据。`, "中", "attachments"));
      }
    }
    return {
      id: item.id,
      title: version,
      evidenceExempt,
      hasFormalEvidence,
      description: `成品：${item.productItem?.code || "-"} / ${item.productItem?.name || "-"}；料件：${item.material?.code || "-"} / ${item.material?.name || "-"}`,
      status: `${item.processConfirmationStatus || "-"} / ${item.customsConfirmationStatus || "-"}`,
      quantityInfo: `申报单耗 ${item.declaredUnitConsumption}，净耗 ${item.netConsumption}，损耗 ${item.processLoss ?? "-"}`,
    };
  });

  return createEvidenceSection("consumption", {
    records, attachments, missingItems, riskTips,
    links: [{ label: "进入单耗管理", route: "consumptions" }],
  });
}

function buildRouteSection(data, attachments) {
  const missingItems = [];
  const riskTips = [];
  if (!(data.flowRecords || []).length) missingItems.push(createMissing("routeProcess", "该手册暂无实际物料流向记录，请补充加工路径和手册流向说明。"));
  if (!hasOfficialAttachment(attachments)) missingItems.push(createMissing("routeProcess", "暂无加工路径 / 工艺说明正式版附件，请补充工艺说明资料台账。"));
  if ((data.flowRecords || []).some((item) => item.isOutsourcedProcessing && !cleanText(item.remark))) {
    riskTips.push(createRisk("routeProcess", "存在外发节点但说明不足，请补充外发节点和保税监管说明。", "中", "manual_flow_records"));
  }

  return createSection("routeProcess", {
    records: (data.flowRecords || []).map((item) => ({
      id: item.id,
      title: item.flowStage,
      description: `加工企业：${item.processingEnterprise || "-"}；路径：${item.routeTemplate?.name || "-"}`,
      status: item.involvesBondedSupervision ? "涉及保税监管" : "普通节点",
      quantityInfo: `投入：${item.inputMaterialNote || "-"}；产出：${item.outputMaterialNote || "-"}`,
    })),
    attachments,
    missingItems,
    riskTips,
    links: [{ label: "进入加工路径", route: "route-templates" }],
  });
}

function buildOutsourcingSection(data, attachments) {
  const missingItems = [];
  const riskTips = [];
  const orders = data.outsourcingOrders || [];
  if (!orders.length) missingItems.push(createMissing("outsourcing", "该手册暂无外发加工记录，如实际存在外发，请先维护外发加工单。"));
  if (orders.length && !hasOfficialAttachment(attachments)) missingItems.push(createMissing("outsourcing", "该手册暂无外发加工正式版资料，请补充外发备案、出库或返还资料附件。"));

  for (const order of orders) {
    const issueMissing = (order.issueItems || []).some((item) => !item.inventoryMovementId);
    const returnMissing = (order.returnItems || []).length === 0 || (order.returnItems || []).some((item) => !item.inventoryMovementId);
    if (order.customsConfirmStatus === "已确认" && issueMissing) riskTips.push(createRisk("outsourcing", `${order.outsourcingNo} 外发出库流水缺失，请核对外发确认。`, "中", "outsourcing_orders"));
    if (["已外发", "待返还"].includes(order.status) || returnMissing) riskTips.push(createRisk("outsourcing", `${order.outsourcingNo} 已外发但返还资料或返还流水未完整。`, "中", "outsourcing_orders"));
    if (!cleanText(order.lossReason) && order.status !== "待外发") riskTips.push(createRisk("outsourcing", `${order.outsourcingNo} 损耗 / 差异说明为空，请补充说明。`, "中", "outsourcing_orders"));
  }

  return createSection("outsourcing", {
    records: orders.map((order) => ({
      id: order.id,
      title: order.outsourcingNo,
      description: `外发单位：${order.outsourcingCompanyName || "-"}；备案状态：${order.outsourcingFilingStatus || "-"}`,
      status: order.status,
      quantityInfo: `外发料件 ${order.issueItems?.length || 0} 项，返还 ${order.returnItems?.length || 0} 项`,
    })),
    attachments,
    missingItems,
    riskTips,
    links: [{ label: "进入外发加工", route: "p1-outsourcing-orders" }, { label: "进入库存流水", route: "p1-inventory-movements" }],
  });
}

function buildProductionSection(data, attachments) {
  const missingItems = [];
  const riskTips = [];
  const productionRecords = data.productionRecords || [];
  if (!productionRecords.length) missingItems.push(createMissing("production", "该手册暂无生产投入产出记录，如已有生产，请先维护生产记录。"));
  const evidence = indexEvidence(attachments, ["productionrecord", "productionrecords", "生产记录", "生产投入产出"]);
  const records = productionRecords.map((record) => {
    const label = record.productionNo || record.id;
    const linked = [...(evidence.direct.get(record.id) || []), ...(evidence.direct.get(record.productionNo) || [])];
    const hasFormalEvidence = linked.some((attachment) => attachment.isOfficial && matchesCategory(attachment, "production"));
    const evidenceExempt = Boolean(record.deletedAt) || ["作废", "停用"].includes(record.status);
    const row = {
      id: record.id,
      title: label,
      description: `阶段：${record.productionStage || "-"}；批次：${record.productionBatchNo || "-"}`,
      status: `${record.processConfirmStatus || "-"} / ${record.customsConfirmStatus || "-"}`,
      quantityInfo: `投入 ${record.inputItems?.length || 0} 项，产出 ${record.outputItems?.length || 0} 项`,
      hasFormalEvidence,
      evidenceExempt,
    };
    if (evidenceExempt) return row;
    if (!hasFormalEvidence) {
      const handoff = linked.some((attachment) => attachment.isOfficial && proofTags(attachment.remark));
      let message = `${label} 尚未关联本单正式版生产台账或工艺说明。`;
      if (handoff) message += "已关联交接凭据，可用于核对交接批号、数量及流水。";
      if (linked.some((attachment) => attachment.isOfficial && !matchesCategory(attachment, "production") && !proofTags(attachment.remark))) {
        message += "其他正式附件的生产用途待核。";
      }
      missingItems.push(createMissing("production", message));
    }
    if (record.processConfirmStatus !== "已确认") riskTips.push(createRisk("production", `${record.productionNo} 工艺确认缺失，请生产 / 工艺复核。`, "中", "production_records"));
    if (record.customsConfirmStatus !== "已确认") riskTips.push(createRisk("production", `${record.productionNo} 关务确认缺失，生产库存流水可能尚未形成。`, "中", "production_records"));
    if (record.customsConfirmStatus === "已确认") {
      const inputMissing = (record.inputItems || []).some((item) => !item.inventoryMovementId);
      const outputMissing = (record.outputItems || []).some((item) => !item.inventoryMovementId);
      if (inputMissing || outputMissing) riskTips.push(createRisk("production", `${record.productionNo} 已关务确认但生产流水缺失，请复核投入 / 产出明细。`, "高", "production_records"));
    }
    const review = reviewProductionQuantities(record);
    const explanationMissing = !cleanText(record.lossReason);
    if (review.reason) {
      if (review.missingData || explanationMissing || record.processConfirmStatus !== "已确认" || record.customsConfirmStatus !== "已确认") {
        riskTips.push(createRisk("production", `${record.productionNo} ${review.reason} 暂不计算数量差及比例。`, "中", "production_records"));
      }
    } else if (review.difference.gt(0) && explanationMissing) {
      riskTips.push(createRisk("production", `${record.productionNo} 同一物料、同一单位的投入大于产出，需补充数量差说明。`, "中", "production_records"));
    }
    return row;
  });

  return createEvidenceSection("production", {
    records,
    attachments,
    missingItems,
    riskTips,
    links: [{ label: "进入生产投入产出", route: "p1-production-records" }, { label: "进入库存流水", route: "p1-inventory-movements" }],
  });
}

function buildExportSection(data, attachments) {
  const missingItems = [];
  const riskTips = [];
  const batches = data.exportBatches || [];
  if (!batches.length) missingItems.push(createMissing("export", "这本手册还没有出货记录。若已发货，请登记批次和产品明细。"));
  const evidence = indexEvidence(attachments, ["exportbatch", "exportbatches", "出口批次"]);
  const records = batches.map((batch) => {
    const shipmentKind = getShipmentKind(batch.salesOrderExportRoute?.routeType);
    const source = { exportBatchId: batch.id, shipmentKind };
    const documentName = { domestic: "境内交付资料", direct: "出口资料", unknown: "出货资料" }[shipmentKind];
    const archived = Boolean(batch.deletedAt) || ["作废", "停用"].includes(batch.exportStatus);
    const evidenceExempt = archived || batch.documentStatus === "不适用";
    const label = batch.exportBatchNo || batch.id;
    const hasFormalEvidence = hasOfficialAttachment(evidence.direct.get(batch.id) || []) ||
      hasOfficialAttachment(evidence.direct.get(batch.exportBatchNo) || []);
    if (!evidenceExempt && !hasFormalEvidence) {
      missingItems.push({ ...createMissing("export", `${label} 尚未关联正式版${documentName}，请核对本批次的资料。`), ...source });
    }
    if (!archived) {
      if (["已出库", "已出口"].includes(batch.exportStatus) && !COMPLETED_EXPORT_DOCUMENT_STATUSES.includes(batch.documentStatus)) {
        riskTips.push({ ...createRisk("export", `${label} 已出库，请补齐本批次的${documentName}。`, "中", "export_batches"), ...source });
      }
      if (["已出库", "已出口"].includes(batch.exportStatus) && !["已报关", "不适用"].includes(batch.customsDeclarationStatus)) {
        riskTips.push({ ...createRisk("export", `${label} 已出库，请核对本环节的报关状态。`, "中", "export_batches"), ...source });
      }
      const outboundMissing = (batch.items || []).some((item) => !item.inventoryMovementId);
      if (batch.exportStatus === "已出库" && outboundMissing) riskTips.push({ ...createRisk("export", `${label} 已确认出库，部分明细缺少库存记录。`, "高", "export_batches"), ...source });
    }
    return {
      id: batch.id,
      title: label,
      shipmentKind,
      evidenceExempt,
      hasFormalEvidence,
      description: `买方：${batch.buyerName || "-"}；目的地：${batch.destinationCountryOrRegion || "-"}；贸易术语：${batch.tradeTerm || "-"}`,
      status: `${batch.exportStatus || "-"} / ${batch.customsDeclarationStatus || "-"} / ${batch.documentStatus || "-"}`,
      quantityInfo: `出货明细 ${batch.items?.length || 0} 项；报关单号 ${batch.declarationNo || "-"}`,
    };
  });

  return createEvidenceSection("export", {
    records,
    attachments,
    missingItems,
    riskTips,
    links: [{ label: "查看出货批次", route: "p1-export-batches" }, { label: "进入库存流水", route: "p1-inventory-movements" }],
  });
}

function buildCommunicationSection(data, attachments) {
  const missingItems = [];
  const riskTips = [];
  const openTasks = (data.tasks || []).filter((task) => !CLOSED_TASK_STATUSES.includes(task.status));
  const openRisks = (data.risks || []).filter((risk) => !CLOSED_RISK_STATUSES.includes(risk.status));

  if (!attachments.length && (openTasks.length || openRisks.length)) {
    missingItems.push(createMissing("customsCommunication", "存在任务或风险事项，但暂无海关沟通 / 补正或风险处理资料附件。"));
  }
  if (openTasks.length) riskTips.push(createRisk("customsCommunication", `存在 ${openTasks.length} 项未关闭任务，请补齐处理说明和资料台账。`, "中", "task_items"));
  if (openRisks.length) riskTips.push(createRisk("customsCommunication", `存在 ${openRisks.length} 项未关闭风险，请补充风险处理资料并人工复核。`, "中", "risk_items"));

  return createSection("customsCommunication", {
    records: [
      ...openTasks.map((task) => ({
        id: task.id,
        title: task.title,
        description: `任务类型：${task.taskType || "-"}；优先级：${task.priority || "-"}`,
        status: task.status,
        quantityInfo: `截止日期 ${dateOnly(task.dueDate) || "-"}`,
      })),
      ...openRisks.map((risk) => ({
        id: risk.id,
        title: risk.title,
        description: `风险类型：${risk.riskType || "-"}；等级：${risk.riskLevel || "-"}`,
        status: risk.status,
        quantityInfo: `要求处理 ${dateOnly(risk.requiredResolutionDate) || "-"}`,
      })),
    ],
    attachments,
    missingItems,
    riskTips,
    links: [{ label: "进入任务管理", route: "tasks" }, { label: "进入风险事项", route: "risks" }, { label: "进入资料库 / 附件中心", route: "attachments" }],
  });
}

function buildAlertsSection(data, attachments) {
  const missingItems = [];
  const highAlerts = (data.alerts || []).filter((alert) => alert.alertLevel === "高");
  const riskTips = highAlerts.map((alert) => createRisk("alertsRisks", `该资料包存在高风险业务异常提醒：${alert.title}，请先进行人工复核。`, "高", alert.sourceModule));
  const openTasks = (data.tasks || []).filter((task) => !CLOSED_TASK_STATUSES.includes(task.status));
  const openRisks = (data.risks || []).filter((risk) => !CLOSED_RISK_STATUSES.includes(risk.status));
  if (highAlerts.length && !attachments.length) missingItems.push(createMissing("alertsRisks", "存在高风险预警，但暂无风险处理或人工复核资料附件。"));

  return createSection("alertsRisks", {
    records: [
      ...(data.alerts || []).map((alert) => ({
        id: alert.id,
        title: alert.title,
        description: alert.description,
        status: alert.alertLevel,
        quantityInfo: alert.quantityInfo || "-",
      })),
      ...openTasks.map((task) => ({ id: task.id, title: task.title, description: task.taskType, status: task.status, quantityInfo: `截止 ${dateOnly(task.dueDate) || "-"}` })),
      ...openRisks.map((risk) => ({ id: risk.id, title: risk.title, description: risk.riskType, status: risk.status, quantityInfo: risk.riskLevel })),
    ],
    attachments,
    missingItems,
    riskTips,
    links: [{ label: "进入业务异常提醒", route: "p1-alerts" }, { label: "进入手册余额", route: "p1-manual-balances" }, { label: "进入库存流水", route: "p1-inventory-movements" }],
  });
}

function getManualExpiringStatus(manual, now = new Date()) {
  if (!manual || CLOSED_MANUAL_STATUSES.includes(manual.status)) return "不适用";
  const days = Math.min(
    ...[daysUntil(manual.validTo, now), daysUntil(manual.verificationDeadline, now)].filter((value) => value !== null),
  );
  if (!Number.isFinite(days)) return "未填写期限";
  if (days < 0) return "已逾期";
  if (days <= 15) return "15 天内临期";
  if (days <= 30) return "30 天内临期";
  return "正常";
}

function buildCustomsPackageSummary({ attachments = [], missingItems = [], riskTips = [], openTaskCount = 0, openRiskCount = 0, manualExpiringStatus = "正常", sections = [] }) {
  const applicableSections = sections.filter((section) => section.status !== "notApplicable");
  const validSectionCount = applicableSections.filter((section) => section.status !== "missing").length;
  const completenessPercent = applicableSections.length ? Math.round((validSectionCount / applicableSections.length) * 100) : 0;
  return {
    totalAttachmentCount: attachments.length,
    officialAttachmentCount: attachments.filter((attachment) => attachment.isOfficial).length,
    submittedToCustomsCount: attachments.filter((attachment) => attachment.submittedToCustoms).length,
    missingItemCount: missingItems.length,
    highRiskTipCount: riskTips.filter((tip) => tip.level === "高").length,
    openTaskRiskCount: openTaskCount + openRiskCount,
    manualExpiringStatus,
    completenessPercent,
    completenessNote: "内部资料完整度估算，不代表海关正式认定。",
  };
}

function buildCustomsPackageFromData(data) {
  const options = {
    includeInactive: Boolean(data.includeInactive),
    onlyOfficial: Boolean(data.onlyOfficial),
    onlySubmittedToCustoms: Boolean(data.onlySubmittedToCustoms),
  };
  const scopes = getEntityScopes(data);
  const attachments = filterManualAttachments(data.attachments, buildManualAttachmentOwners(data));
  const consumptionReferences = new Set((data.consumptions || []).map((item) => cleanText(item.calculationAttachmentNote)).filter(Boolean));
  const sectionAttachments = Object.fromEntries(
    CUSTOMS_PACKAGE_SECTION_KEYS.map((key) => [key, filterSectionAttachments(attachments, key, scopes, options, consumptionReferences)]),
  );

  const sections = [
    buildManualSection(data, sectionAttachments.manualBase),
    buildConsumptionSection(data, sectionAttachments.consumption),
    buildRouteSection(data, sectionAttachments.routeProcess),
    buildOutsourcingSection(data, sectionAttachments.outsourcing),
    buildProductionSection(data, sectionAttachments.production),
    buildExportSection(data, sectionAttachments.export),
    buildCommunicationSection(data, sectionAttachments.customsCommunication),
    buildAlertsSection(data, sectionAttachments.alertsRisks),
  ].map((section) => ({
    ...section,
    attachments: section.attachments.filter((attachment) =>
      (!options.onlyOfficial || attachment.isOfficial) &&
      (!options.onlySubmittedToCustoms || attachment.submittedToCustoms)),
  }));
  const missingItems = sections.flatMap((section) => section.missingItems);
  const riskTips = sections.flatMap((section) => section.riskTips);
  const packageAttachments = Array.from(new Map(sections.flatMap((section) => section.attachments).map((attachment) => [attachment.id, attachment])).values());
  const openTaskCount = (data.tasks || []).filter((task) => !CLOSED_TASK_STATUSES.includes(task.status)).length;
  const openRiskCount = (data.risks || []).filter((risk) => !CLOSED_RISK_STATUSES.includes(risk.status)).length;

  return {
    manual: serializeManual(data.manual),
    project: serializeManualProject(data.manual?.project || data.project),
    summary: buildCustomsPackageSummary({
      attachments: packageAttachments,
      missingItems,
      riskTips,
      openTaskCount,
      openRiskCount,
      manualExpiringStatus: getManualExpiringStatus(data.manual, data.now),
      sections,
    }),
    sections,
    missingItems,
    riskTips,
    relatedLinks: [
      { label: "资料库 / 附件中心", route: "attachments" },
      { label: "进料加工手册", route: "manuals" },
      { label: "单耗管理", route: "consumptions" },
      { label: "外发加工", route: "p1-outsourcing-orders" },
      { label: "生产投入产出", route: "p1-production-records" },
      { label: "出货批次", route: "p1-export-batches" },
      { label: "业务异常提醒", route: "p1-alerts" },
      { label: "任务管理", route: "tasks" },
      { label: "风险事项", route: "risks" },
    ],
    boundaryNote: CUSTOMS_PACKAGE_BOUNDARY_NOTE,
    generatedAt: (data.now || new Date()).toISOString(),
  };
}

function filterByRelatedScope(items = [], scopes) {
  return items.filter((item) => scopes.all.has(cleanText(item.relatedEntityId)) || scopes.all.has(cleanText(item.id)));
}

async function loadCustomsPackageData(query) {
  const manual = await prisma.processingManual.findFirst({
    where: { id: query.manualId, ...(query.includeInactive ? {} : { deletedAt: null }) },
    include: { project: true },
  });
  if (!manual) throw createBusinessError("进料加工手册不存在。", "NOT_FOUND", 404);
  if (query.projectId && manual.projectId !== query.projectId) throw createBusinessError("所选手册不属于当前项目。");

  const baseWhere = query.includeInactive ? {} : { deletedAt: null };
  const [
    manualDocuments,
    consumptions,
    flowRecords,
    outsourcingOrders,
    productionRecords,
    exportBatches,
    inventoryMovements,
    importBatches,
    tasks,
    risks,
    alertData,
  ] = await Promise.all([
    prisma.manualDocumentChecklist.findMany({ where: { ...baseWhere, manualId: manual.id } }),
    prisma.consumption.findMany({ where: { ...baseWhere, manualId: manual.id }, include: { productItem: true, material: true } }),
    prisma.manualFlowRecord.findMany({ where: { ...baseWhere, manualId: manual.id }, include: { routeTemplate: true } }),
    prisma.outsourcingOrder.findMany({
      where: { ...baseWhere, manualId: manual.id },
      include: { returnPlans: returnPlanInclude, issueItems: { include: { material: true, inventoryMovement: true } }, returnItems: { include: { productItem: true, inventoryMovement: {include: returnReversals} } } },
    }),
    prisma.productionRecord.findMany({
      where: { ...baseWhere, manualId: manual.id },
      include: {
        inputItems: { include: { material: true, productItem: true, inventoryMovement: true } },
        outputItems: { include: { productItem: true, inventoryMovement: true } },
      },
    }),
    prisma.exportBatch.findMany({
      where: { ...baseWhere, manualId: manual.id },
      include: { salesOrderExportRoute: { select: { routeType: true } }, items: { include: { productItem: true, inventoryMovement: true } } },
    }),
    prisma.inventoryMovement.findMany({ where: { ...baseWhere, manualId: manual.id }, include: { material: true, productItem: true } }),
    prisma.importBatch.findMany({ where: { ...baseWhere, manualId: manual.id }, select: { id: true, importBatchNo: true } }),
    prisma.taskItem.findMany({ where: query.includeInactive ? {} : { deletedAt: null } }),
    prisma.riskItem.findMany({ where: query.includeInactive ? {} : { deletedAt: null } }),
    loadAlertData(),
  ]);

  const routeTemplateIds = Array.from(new Set(flowRecords.map((item) => item.routeTemplateId).filter(Boolean)));
  const routeTemplates = routeTemplateIds.length
    ? await prisma.routeTemplate.findMany({ where: { id: { in: routeTemplateIds }, ...(query.includeInactive ? {} : { deletedAt: null }) }, include: { steps: true } })
    : [];

  const scopedData = {
    manual,
    manualDocuments,
    consumptions,
    flowRecords,
    routeTemplates,
    outsourcingOrders,
    productionRecords,
    exportBatches,
    inventoryMovements,
    importBatches,
    tasks: [],
    risks: [],
    alerts: buildAlertsFromData(alertData).filter((alert) => alert.manualId === manual.id),
    includeInactive: query.includeInactive,
    onlyOfficial: query.onlyOfficial,
    onlySubmittedToCustoms: query.onlySubmittedToCustoms,
    now: new Date(),
  };
  const scopes = getEntityScopes(scopedData);
  scopedData.tasks = filterByRelatedScope(tasks, scopes);
  scopedData.risks = filterByRelatedScope(risks, scopes);
  const attachmentOwners = buildManualAttachmentOwners(scopedData);
  const attachments = await prisma.attachment.findMany({
    where: { ...baseWhere, relatedEntityId: { in: [...attachmentOwners.keys()] } },
  });
  scopedData.attachments = filterManualAttachments(attachments, attachmentOwners);
  return scopedData;
}

async function getCustomsPackage(req, res, url) {
  await requireLogin(req);
  const query = normalizeCustomsPackageQuery(url);
  const data = await loadCustomsPackageData(query);
  ok(res, buildCustomsPackageFromData(data));
}

async function handleCustomsPackageApi(req, res, path, url, readJson, apiPrefix) {
  void readJson;
  const basePath = `${apiPrefix}/p1/customs-package`;
  if (req.method === "GET" && path === basePath) return getCustomsPackage(req, res, url);
  return false;
}

module.exports = {
  CUSTOMS_PACKAGE_BOUNDARY_NOTE,
  CUSTOMS_PACKAGE_SECTION_KEYS,
  buildCustomsPackageFromData,
  buildCustomsPackageSummary,
  handleCustomsPackageApi,
  loadCustomsPackageData,
  serializeManualProject,
  normalizeCustomsPackageQuery,
};
