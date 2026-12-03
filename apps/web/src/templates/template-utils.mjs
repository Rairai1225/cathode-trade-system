function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function numberToForm(value, fallback = "") {
  if (value === undefined || value === null || value === "") return fallback;
  return value;
}

function booleanValue(value, fallback = false) {
  return value === undefined || value === null ? fallback : Boolean(value);
}

export const TEMPLATE_DRAFT_NOTICE = "此记录由模板或复制生成，请重新确认关键字段后再保存。";

export const TEMPLATE_BOUNDARY_NOTE =
  "模板和复制上一批仅用于减少重复录入。系统只复制可复用字段，不复制库存流水、不复制已确认状态、不复制报关结果、正式提交状态、异常关闭状态或停用状态。复制生成的新记录仍需人工复核并保存，不会自动生成库存流水，不会自动重算手册余额，不会自动提交海关，也不代表海关正式认定。";

const moduleLabels = {
  import: "进口批次",
  outsourcing: "外发加工",
  production: "生产投入产出",
  export: "出口批次",
  attachment: "资料台账",
  consumption: "单耗",
  manualDocument: "手册资料项",
  task: "任务",
  risk: "风险事项",
};

const draftMessages = {
  import: "已根据原进口批次生成新草稿。请重新确认批次号、数量、预计到货日期、报关信息和入库地点。",
  outsourcing: "已复制外发结构和明细，但不会复制已确认状态和库存流水。请重新确认外发日期、数量、出库地点和返还计划。",
  production: "已复制生产投入和产出结构，但不会复制工艺确认、关务确认和库存流水。请重新确认生产日期、投入产出数量和库存地点。",
  export: "已根据原出口批次生成新草稿。已复制客户、目的地、贸易术语和出口明细，但不会复制出库、报关、出口完成或单证提交状态。请重新确认出口批次号、计划出口日期、数量和出库地点。",
  attachment: "已生成资料台账新草稿。请重新确认文件名称、版本、关联对象和路径 / URL。",
  consumption: "已生成单耗新草稿。请重新确认版本、损耗说明、计算依据和确认状态。",
  manualDocument: "已生成手册资料项新草稿。请重新确认责任人、截止日期和关联附件。",
  task: "已按任务模板生成草稿。请指定责任人、截止时间和处理要求后再保存。",
  risk: "已按风险模板生成草稿。请人工复核风险等级、原因和处理措施后再保存。",
};

const templates = {
  attachment: [
    {
      key: "manualFiling",
      label: "手册备案资料",
      fileName: "手册备案资料 V1.0",
      fileCategory: "手册备案资料",
      entityType: "Manual",
      fileVersion: "V1.0",
      storagePath: "",
      remark: "用于手册备案、变更或核销准备的资料台账。",
    },
    {
      key: "consumptionEvidence",
      label: "单耗依据资料",
      fileName: "单耗依据资料 V1.0",
      fileCategory: "单耗依据资料",
      entityType: "Consumption",
      fileVersion: "V1.0",
      storagePath: "",
      remark: "用于说明单耗测算依据、损耗原因和工艺确认过程。",
    },
    {
      key: "exportDeclaration",
      label: "出口报关资料",
      fileName: "出口报关资料 V1.0",
      fileCategory: "出口报关资料",
      entityType: "ExportBatch",
      fileVersion: "V1.0",
      storagePath: "",
      remark: "用于出口批次报关、单证准备和资料追溯。",
    },
    {
      key: "customsCorrection",
      label: "海关沟通 / 补正资料",
      fileName: "海关沟通补正资料 V1.0",
      fileCategory: "海关沟通 / 补正资料",
      entityType: "ManualDocument",
      fileVersion: "V1.0",
      storagePath: "",
      remark: "用于记录海关沟通、补正说明和内部复核依据。",
    },
  ],
  consumption: [
    {
      key: "demoCathodeGrade",
      label: "NCM-D01 高镍三元正极材料单耗模板",
      declarationVersion: "V1.0",
      lossReason: "按当前工艺路线、物理混合和合理损耗测算，需结合实际批次复核。",
      calculationAttachmentNote: "请关联单耗测算表或工艺说明附件。",
    },
    {
      key: "largeParticleRoute",
      label: "大颗粒路线单耗模板",
      declarationVersion: "V1.0",
      lossReason: "大颗粒路线试算版损耗说明，请关务和工艺复核。",
      calculationAttachmentNote: "请关联大颗粒路线单耗依据资料。",
    },
    {
      key: "outsourcedPrecursor",
      label: "外发前驱体加工路线单耗模板",
      declarationVersion: "V1.0",
      lossReason: "涉及外发加工返还和损耗差异，需结合外发资料复核。",
      calculationAttachmentNote: "请关联外发加工说明和单耗测算依据。",
    },
  ],
  manualDocument: [
    {
      key: "manualBasic",
      label: "手册备案基础资料",
      documentName: "手册备案基础资料",
      documentCategory: "手册备案资料",
      responsibleDepartment: "关务",
      isRequired: true,
      status: "待准备",
      remark: "用于手册备案、变更和核销准备。",
    },
    {
      key: "consumptionEvidence",
      label: "单耗测算依据",
      documentName: "单耗测算依据",
      documentCategory: "单耗依据资料",
      responsibleDepartment: "生产/工艺",
      isRequired: true,
      status: "待准备",
      remark: "用于说明申报单耗、净耗和损耗原因。",
    },
    {
      key: "exportContract",
      label: "出口合同 / 订单",
      documentName: "出口合同 / 订单",
      documentCategory: "出口报关资料",
      responsibleDepartment: "业务",
      isRequired: true,
      status: "待准备",
      remark: "用于出口批次和单证资料追溯。",
    },
  ],
  task: [
    {
      key: "completeConsumptionEvidence",
      label: "补充单耗测算依据",
      title: "补充单耗测算依据",
      taskType: "资料补充",
      priority: "高",
      status: "待处理",
      description: "请补充单耗测算表、工艺说明和损耗原因，便于关务复核。",
      autoSave: false,
    },
    {
      key: "completeExportDocuments",
      label: "补充出口报关单证",
      title: "补充出口报关单证",
      taskType: "资料补充",
      priority: "高",
      status: "待处理",
      description: "请补充出口报关、箱单、发票或运输资料台账。",
      autoSave: false,
    },
    {
      key: "reviewHighAlert",
      label: "处理业务异常提醒",
      title: "复核业务异常提醒",
      taskType: "风险复核",
      priority: "高",
      status: "待处理",
      description: "请核对库存流水、手册余额和业务单据，确认是否存在录入或流程卡点。",
      autoSave: false,
    },
  ],
  risk: [
    {
      key: "manualExpiring",
      label: "手册即将到期",
      title: "手册即将到期",
      riskType: "手册临期",
      riskLevel: "中",
      status: "处理中",
      riskDescription: "手册有效期或核销截止日期临近，请提前准备核销、补正或延期资料。",
      handlingMeasure: "请关务牵头复核手册期限、资料完整性和未闭环数量。",
      autoCreateRisk: false,
    },
    {
      key: "highAlertReview",
      label: "高风险业务异常提醒待复核",
      title: "高风险业务异常提醒待复核",
      riskType: "倒挂预警",
      riskLevel: "高",
      status: "处理中",
      riskDescription: "存在高风险规则型业务异常提醒，请人工确认是否为录入错误、资料缺失或业务未闭环。",
      handlingMeasure: "请关务、仓库和业务共同核对库存流水、手册余额和相关业务单据。",
      autoCreateRisk: false,
    },
  ],
};

export function getModuleLabel(module) {
  return moduleLabels[module] || "业务记录";
}

export function getBusinessTemplates(module) {
  return (templates[module] || []).map((item) => ({ ...item }));
}

export function getTemplateEmptyText(module) {
  return `${getModuleLabel(module)}暂无可用模板；可先使用复制上一批生成草稿。`;
}

export function buildTemplateConfirmText(module) {
  return `将复制为新的${getModuleLabel(module)}草稿。系统不会复制已确认状态、库存流水、正式提交结果、异常关闭或停用状态，原记录不会受影响。`;
}

export function buildTemplateDraftMessage(module) {
  return draftMessages[module] || `已生成${getModuleLabel(module)}新草稿，请重新确认关键字段后再保存。`;
}

function withCopiedRemark(originalRemark, sourceCode) {
  const suffix = sourceCode ? `由 ${sourceCode} 复制生成，请复核后保存。` : "由复制上一批生成，请复核后保存。";
  const remark = cleanText(originalRemark);
  return remark ? `${remark}\n${suffix}` : suffix;
}

export function copyImportBatchAsDraft(batch = {}) {
  return {
    importBatchNo: "",
    manualId: batch.manualId || "",
    materialId: batch.materialId || "",
    projectId: batch.projectId || "",
    supplierId: batch.supplierId || "",
    carrierId: batch.carrierId || "",
    supplierName: batch.supplierName || "",
    carrierNameSnapshot: batch.carrierNameSnapshot || batch.carrier?.carrierName || "",
    sourceCountry: batch.sourceCountry || "",
    transportMode: batch.transportMode || batch.carrier?.transportMode || "",
    logisticsNo: "",
    plannedQuantity: numberToForm(batch.plannedQuantity),
    declaredQuantity: "0",
    inboundQuantity: "0",
    unit: batch.unit || batch.material?.unit || "kg",
    declarationNo: "",
    declaredAt: "",
    expectedArrivalAt: "",
    inboundAt: "",
    status: "计划中",
    inboundStatus: "待入库",
    attachmentStatus: "",
    remark: withCopiedRemark(batch.remark, batch.importBatchNo),
  };
}

export function copyOutsourcingOrderAsDraft(order = {}) {
  return {
    order: {
      outsourcingNo: "",
      manualId: order.manualId || "",
      routeTemplateId: order.routeTemplateId || "",
      outsourcingCompanyName: order.outsourcingCompanyName || "委外工厂",
      outsourcingFilingStatus: order.outsourcingFilingStatus || "已备案",
      issueDate: "",
      expectedReturnDate: "",
      status: "待外发",
      processConfirmStatus: "待确认",
      customsConfirmStatus: "待确认",
      lossReason: order.lossReason || "",
      remark: withCopiedRemark(order.remark, order.outsourcingNo),
    },
    issueItems: (order.issueItems || []).map((item) => ({
      materialId: item.materialId || "",
      issueQuantity: numberToForm(item.issueQuantity),
      unit: item.unit || "kg",
      stockLocation: item.stockLocation || "运营工厂保税仓",
      remark: item.remark || "",
    })),
    returnItems: (order.returnItems || []).map((item) => ({
      productItemId: item.productItemId || "",
      returnQuantity: numberToForm(item.returnQuantity, "0"),
      confirmedLossQuantity: "0",
      pendingDifferenceQuantity: "0",
      unit: item.unit || "kg",
      returnDate: "",
      inboundLocation: item.inboundLocation || "运营工厂中间品仓",
      remark: item.remark || "",
    })),
  };
}

export function copyProductionRecordAsDraft(record = {}) {
  return {
    record: {
      productionNo: "",
      manualId: record.manualId || "",
      routeTemplateId: record.routeTemplateId || "",
      consumptionId: record.consumptionId || "",
      productionStage: record.productionStage || "",
      productionDate: "",
      productionBatchNo: "",
      status: "待工艺确认",
      processConfirmStatus: "待确认",
      customsConfirmStatus: "待确认",
      lossReason: record.lossReason || "",
      remark: withCopiedRemark(record.remark, record.productionNo),
    },
    inputItems: (record.inputItems || []).map((item) => ({
      itemKind: item.itemKind || "material",
      materialId: item.materialId || "",
      productItemId: item.productItemId || "",
      inputQuantity: numberToForm(item.inputQuantity),
      unit: item.unit || "kg",
      sourceStockLocation: item.sourceStockLocation || "运营工厂保税仓",
      remark: item.remark || "",
    })),
    outputItems: (record.outputItems || []).map((item) => ({
      productItemId: item.productItemId || "",
      outputQuantity: numberToForm(item.outputQuantity),
      unit: item.unit || "kg",
      inboundLocation: item.inboundLocation || "运营工厂成品仓",
      isFinalExportProduct: booleanValue(item.isFinalExportProduct, false),
      remark: item.remark || "",
    })),
  };
}

export function copyExportBatchAsDraft(batch = {}) {
  return {
    batch: {
      exportBatchNo: "",
      manualId: batch.manualId || "",
      projectId: batch.projectId || "",
      customerId: batch.customerId || "",
      buyerName: batch.buyerName || "",
      destinationCountryOrRegion: batch.destinationCountryOrRegion || "",
      tradeTerm: batch.tradeTerm || "",
      exportStatus: "待出库",
      customsDeclarationStatus: "待报关",
      documentStatus: "待准备",
      plannedExportDate: "",
      actualExportDate: "",
      outboundDate: "",
      declarationNo: "",
      transportMode: batch.transportMode || "",
      logisticsNo: "",
      stockLocation: batch.stockLocation || "运营工厂成品仓",
      remark: withCopiedRemark(batch.remark, batch.exportBatchNo),
    },
    items: (batch.items || []).map((item) => ({
      productItemId: item.productItemId || "",
      exportQuantity: numberToForm(item.exportQuantity),
      unit: item.unit || "kg",
      stockLocation: item.stockLocation || batch.stockLocation || "运营工厂成品仓",
      grossWeight: numberToForm(item.grossWeight),
      netWeight: numberToForm(item.netWeight),
      packageCount: numberToForm(item.packageCount),
      packageType: item.packageType || "",
      remark: item.remark || "",
    })),
  };
}

export function copyAttachmentAsDraft(attachment = {}) {
  return {
    fileName: attachment.fileName || "",
    fileCategory: attachment.fileCategory || "",
    entityType: attachment.entityType || "",
    entityId: attachment.entityId || "",
    fileVersion: attachment.fileVersion || "V1.0",
    isOfficial: false,
    submittedToCustoms: false,
    submittedAt: "",
    uploadedAt: "",
    uploadedById: "",
    storagePath: attachment.storagePath || "",
    status: "启用",
    remark: withCopiedRemark(attachment.remark, attachment.fileName),
  };
}

export function copyConsumptionAsDraft(consumption = {}) {
  return {
    manualId: consumption.manualId || "",
    productItemId: consumption.productItemId || "",
    materialId: consumption.materialId || "",
    declaredUnitConsumption: numberToForm(consumption.declaredUnitConsumption),
    netConsumption: numberToForm(consumption.netConsumption),
    processLoss: numberToForm(consumption.processLoss),
    visibleLossRate: numberToForm(consumption.visibleLossRate),
    invisibleLossRate: numberToForm(consumption.invisibleLossRate),
    lossReason: consumption.lossReason || "",
    declarationVersion: consumption.declarationVersion || "V1.0",
    calculationAttachmentNote: consumption.calculationAttachmentNote || "",
    processConfirmStatus: "待确认",
    customsConfirmStatus: "待确认",
    processConfirmedBy: "",
    customsConfirmedBy: "",
    customsSubmittedAt: "",
    status: "草稿",
    remark: withCopiedRemark(consumption.remark, consumption.code || consumption.version),
  };
}

export function copyManualDocumentAsDraft(document = {}) {
  return {
    manualId: document.manualId || "",
    documentName: document.documentName || "",
    documentCategory: document.documentCategory || "",
    responsibleDepartment: document.responsibleDepartment || "",
    responsibleUserId: "",
    dueDate: "",
    isRequired: Boolean(document.isRequired),
    status: "待准备",
    relatedAttachmentNote: "",
    remark: withCopiedRemark(document.remark, document.documentName),
  };
}

export function copyTaskAsDraft(task = {}) {
  return {
    title: task.title || "",
    taskType: task.taskType || "",
    priority: task.priority || "中",
    status: "待处理",
    description: task.description || "",
    assigneeId: "",
    dueDate: "",
    relatedEntityType: task.relatedEntityType || "",
    relatedEntityId: task.relatedEntityId || "",
    relatedAttachmentNote: "",
    completionNote: "",
    remark: withCopiedRemark(task.remark, task.title),
  };
}

export function copyRiskAsDraft(risk = {}) {
  return {
    title: risk.title || "",
    riskType: risk.riskType || "",
    riskLevel: risk.riskLevel || "中",
    status: "处理中",
    riskDescription: risk.riskDescription || risk.description || "",
    handlingMeasure: risk.handlingMeasure || risk.mitigationAction || "",
    ownerId: "",
    requiredResolveDate: "",
    relatedEntityType: risk.relatedEntityType || "",
    relatedEntityId: risk.relatedEntityId || "",
    closeNote: "",
    remark: withCopiedRemark(risk.remark, risk.title),
  };
}

export function applyBusinessTemplate(module, templateKey) {
  const template = getBusinessTemplates(module).find((item) => item.key === templateKey || item.label === templateKey);
  if (!template) return {};

  if (module === "attachment") {
    return {
      fileName: template.fileName || "",
      fileCategory: template.fileCategory || "",
      entityType: template.entityType || "",
      entityId: "",
      fileVersion: template.fileVersion || "V1.0",
      isOfficial: false,
      submittedToCustoms: false,
      submittedAt: "",
      uploadedAt: "",
      uploadedById: "",
      storagePath: template.storagePath || "",
      status: "启用",
      remark: template.remark || "",
    };
  }

  if (module === "consumption") {
    return {
      manualId: "",
      productItemId: "",
      materialId: "",
      declaredUnitConsumption: "",
      netConsumption: "",
      processLoss: "",
      visibleLossRate: "",
      invisibleLossRate: "",
      lossReason: template.lossReason || "",
      declarationVersion: template.declarationVersion || "V1.0",
      calculationAttachmentNote: template.calculationAttachmentNote || "",
      processConfirmStatus: "待确认",
      customsConfirmStatus: "待确认",
      processConfirmedBy: "",
      customsConfirmedBy: "",
      customsSubmittedAt: "",
      status: "草稿",
      remark: "",
    };
  }

  if (module === "manualDocument") {
    return {
      manualId: "",
      documentName: template.documentName || "",
      documentCategory: template.documentCategory || "",
      responsibleDepartment: template.responsibleDepartment || "",
      responsibleUserId: "",
      dueDate: "",
      isRequired: Boolean(template.isRequired),
      status: template.status || "待准备",
      relatedAttachmentNote: "",
      remark: template.remark || "",
    };
  }

  if (module === "task") {
    return {
      title: template.title || "",
      taskType: template.taskType || "",
      priority: template.priority || "中",
      status: template.status || "待处理",
      description: template.description || "",
      assigneeId: "",
      dueDate: "",
      relatedEntityType: "",
      relatedEntityId: "",
      relatedAttachmentNote: "",
      completionNote: "",
      remark: "",
      autoSave: false,
    };
  }

  if (module === "risk") {
    return {
      title: template.title || "",
      riskType: template.riskType || "",
      riskLevel: template.riskLevel || "中",
      status: template.status || "处理中",
      riskDescription: template.riskDescription || "",
      handlingMeasure: template.handlingMeasure || "",
      ownerId: "",
      requiredResolveDate: "",
      relatedEntityType: "",
      relatedEntityId: "",
      closeNote: "",
      remark: "",
      autoCreateRisk: false,
    };
  }

  return { ...template };
}
