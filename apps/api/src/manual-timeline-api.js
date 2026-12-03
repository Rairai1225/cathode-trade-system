const { buildManualAttachmentOwners, filterManualAttachments } = require("./manual-attachment-scope");
const { prisma } = require("./db");
const { ok } = require("./response");
const { decimalToNumber, requireLogin } = require("./p1-quantity-utils");
const { buildAlertsFromData, loadAlertData } = require("./p1-alerts-api");
const { buildBottleneckPayload, loadBottleneckData } = require("./bottleneck-api");
const { loadCustomsPackageData, serializeManualProject } = require("./customs-package-api");

const { isCompanyExportComplete } = require("./shipment-kind");

const MANUAL_TIMELINE_BOUNDARY_NOTE =
  "手册全链路时间线为内部过程复盘视图，基于系统已有手册、资料、单耗、进口、库存流水、外发、生产、出口、业务异常提醒、卡点、任务和风险记录生成。该页面只做只读汇总和来源跳转，不自动修改业务数据，不自动重算手册余额，不自动冲正库存流水，不自动生成任务或风险，不自动生成正式资料，不自动提交海关，也不代表海关正式认定。业务异常提醒和卡点为当前规则型计算结果，不代表历史预警快照或绩效考核结论。";

const SOURCE_MODULES = [
  "manual",
  "document",
  "attachment",
  "consumption",
  "import",
  "inventory",
  "outsourcing",
  "production",
  "export",
  "alert",
  "bottleneck",
  "task",
  "risk",
];

const EVENT_TYPES = [
  "created",
  "updated",
  "deadline",
  "due-soon",
  "overdue",
  "confirmed",
  "declared",
  "inbound",
  "outbound",
  "returned",
  "produced",
  "exported",
  "document-submitted",
  "warning",
  "high-risk",
  "abnormal-closed",
  "completed",
  "closed",
];

const EVENT_TYPE_LABELS = {
  created: "创建",
  updated: "更新",
  deadline: "截止日期",
  "due-soon": "即将到期",
  overdue: "逾期",
  confirmed: "确认",
  declared: "报关 / 申报",
  inbound: "入库",
  outbound: "出库",
  returned: "返还",
  produced: "产出",
  exported: "出口完成",
  "document-submitted": "资料提交",
  warning: "预警",
  "high-risk": "高风险",
  "abnormal-closed": "异常关闭",
  completed: "完成",
  closed: "关闭",
};

const LEVELS = ["normal", "info", "warning", "danger"];

const TARGET_PATHS = {
  manual: "#/manuals",
  document: "#/manual-documents",
  attachment: "#/attachments",
  consumption: "#/consumptions",
  import: "#/p1-import-batches",
  inventory: "#/p1-inventory-movements",
  outsourcing: "#/p1-outsourcing-orders",
  production: "#/p1-production-records",
  export: "#/p1-export-batches",
  alert: "#/p1-alerts",
  bottleneck: "#/bottlenecks",
  task: "#/tasks",
  risk: "#/risks",
};

const CLOSED_TASK_STATUSES = ["已完成", "取消", "已取消", "关闭", "已关闭"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解", "关闭", "已处理"];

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
  const date = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateOnly(value) {
  const date = toDate(value);
  return date ? date.toISOString().slice(0, 10) : "";
}

function parseDateParam(value) {
  const text = cleanText(value);
  if (!text) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw businessError("日期格式不正确，请使用 YYYY-MM-DD。");
  const date = toDate(`${text}T00:00:00.000Z`);
  if (!date) throw businessError("日期格式不正确，请使用 YYYY-MM-DD。");
  return text;
}

function parsePositiveInt(value, fallback, max) {
  const number = Number(value || fallback);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(Math.max(Math.trunc(number), 1), max);
}

function businessError(message, code = "VALIDATION_ERROR", statusCode = 400) {
  const error = new Error(message);
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

function normalizeManualTimelineQuery(url) {
  const manualId = cleanText(url.searchParams.get("manualId"));
  if (!manualId) throw businessError("请选择一本进料加工手册后查看全链路时间线。");
  const sourceModule = cleanText(url.searchParams.get("sourceModule"));
  const eventType = cleanText(url.searchParams.get("eventType"));
  const level = cleanText(url.searchParams.get("level"));
  const sort = cleanText(url.searchParams.get("sort")) === "asc" ? "asc" : "desc";

  return {
    manualId,
    projectId: cleanText(url.searchParams.get("projectId")),
    includeInactive: toBoolean(url.searchParams.get("includeInactive")),
    sourceModule: SOURCE_MODULES.includes(sourceModule) ? sourceModule : "",
    eventType: EVENT_TYPES.includes(eventType) ? eventType : "",
    level: LEVELS.includes(level) ? level : "",
    dateFrom: parseDateParam(url.searchParams.get("dateFrom")),
    dateTo: parseDateParam(url.searchParams.get("dateTo")),
    sort,
    limit: parsePositiveInt(url.searchParams.get("limit"), 200, 1000),
  };
}

function validateManualTimelineManual(manual, query = {}) {
  if (!manual || (manual.deletedAt && !query.includeInactive)) throw businessError("进料加工手册不存在。", "NOT_FOUND", 404);
  if (query.projectId && manual.projectId !== query.projectId) throw businessError("所选手册不属于当前项目。");
  return manual;
}

function serializeManual(manual) {
  if (!manual) return null;
  return {
    id: manual.id,
    manualNo: manual.manualNo,
    unifiedNo: manual.unifiedNo,
    projectId: manual.projectId,
    supervisingCustoms: manual.supervisingCustoms,
    operatingEnterprise: manual.operatingEnterprise,
    processingEnterprise: manual.processingEnterprise,
    validFrom: manual.validFrom,
    validTo: manual.validTo,
    verificationDeadline: manual.verificationDeadline,
    status: manual.status,
    dataStatus: manual.dataStatus,
    outsourcedFilingStatus: manual.outsourcedFilingStatus,
    consumptionDeclarationStatus: manual.consumptionDeclarationStatus,
  };
}

function itemName(record) {
  if (record?.material) return [record.material.code, record.material.name].filter(Boolean).join(" / ") || record.material.name;
  if (record?.productItem) return [record.productItem.code, record.productItem.name].filter(Boolean).join(" / ") || record.productItem.name;
  return "";
}

function appendEvent(events, input) {
  const eventTime = toDate(input.eventTime);
  if (!eventTime) return;
  const sourceModule = input.sourceModule;
  const eventType = input.eventType;
  const tags = Array.from(new Set((input.tags || []).filter(Boolean)));
  events.push({
    id: [sourceModule, input.sourceId || "", eventType, eventTime.toISOString(), cleanText(input.title)].join(":"),
    eventTime: eventTime.toISOString(),
    eventDate: dateOnly(eventTime),
    title: input.title,
    description: input.description || "",
    sourceModule,
    sourceId: input.sourceId || "",
    sourceCode: input.sourceCode || "",
    eventType,
    eventTypeLabel: EVENT_TYPE_LABELS[eventType] || eventType,
    level: input.level || "normal",
    department: input.department || "",
    ownerName: input.ownerName || "",
    quantity: input.quantity === undefined || input.quantity === null || input.quantity === "" ? null : toNumber(input.quantity),
    unit: input.unit || "",
    stockLocation: input.stockLocation || "",
    relatedPath: input.relatedPath || TARGET_PATHS[sourceModule] || "#/dashboard",
    tags,
  });
}

function addManualEvents(events, manual) {
  appendEvent(events, {
    sourceModule: "manual",
    sourceId: manual.id,
    sourceCode: manual.manualNo,
    eventType: "created",
    eventTime: manual.createdAt,
    title: `手册创建：${manual.manualNo}`,
    description: `主管海关：${manual.supervisingCustoms || "-"}；经营企业：${manual.operatingEnterprise || "-"}`,
    department: "关务",
  });
  appendEvent(events, {
    sourceModule: "manual",
    sourceId: manual.id,
    sourceCode: manual.manualNo,
    eventType: "deadline",
    eventTime: manual.validFrom,
    title: "手册有效期开始",
    description: `有效期开始日期：${dateOnly(manual.validFrom)}`,
    department: "关务",
    tags: ["关键日期"],
  });
  appendEvent(events, {
    sourceModule: "manual",
    sourceId: manual.id,
    sourceCode: manual.manualNo,
    eventType: "deadline",
    eventTime: manual.validTo,
    title: "手册有效期到期",
    description: `有效期截止日期：${dateOnly(manual.validTo)}`,
    level: "warning",
    department: "关务",
    tags: ["关键日期"],
  });
  appendEvent(events, {
    sourceModule: "manual",
    sourceId: manual.id,
    sourceCode: manual.manualNo,
    eventType: "deadline",
    eventTime: manual.verificationDeadline,
    title: "手册核销截止日期",
    description: `核销截止日期：${dateOnly(manual.verificationDeadline)}`,
    level: "warning",
    department: "关务",
    tags: ["关键日期"],
  });
  if (/补正|待补/.test(cleanText(manual.dataStatus))) {
    appendEvent(events, {
      sourceModule: "manual",
      sourceId: manual.id,
      sourceCode: manual.manualNo,
      eventType: "warning",
      eventTime: manual.updatedAt,
      title: "手册数据状态需补正",
      description: `当前数据状态：${manual.dataStatus}`,
      level: "warning",
      department: "关务",
      tags: ["当前状态推导"],
    });
  }
  if (!/已/.test(cleanText(manual.outsourcedFilingStatus))) {
    appendEvent(events, {
      sourceModule: "manual",
      sourceId: manual.id,
      sourceCode: manual.manualNo,
      eventType: "warning",
      eventTime: manual.updatedAt,
      title: "外发备案状态未完成",
      description: `当前外发备案状态：${manual.outsourcedFilingStatus || "-"}`,
      level: "warning",
      department: "关务",
      tags: ["当前状态推导"],
    });
  }
  if (!/已/.test(cleanText(manual.consumptionDeclarationStatus))) {
    appendEvent(events, {
      sourceModule: "manual",
      sourceId: manual.id,
      sourceCode: manual.manualNo,
      eventType: "warning",
      eventTime: manual.updatedAt,
      title: "单耗申报状态未完成",
      description: `当前单耗申报状态：${manual.consumptionDeclarationStatus || "-"}`,
      level: "warning",
      department: "关务",
      tags: ["当前状态推导"],
    });
  }
}

function addDocumentEvents(events, documents = [], now = new Date()) {
  for (const item of documents) {
    appendEvent(events, {
      sourceModule: "document",
      sourceId: item.id,
      sourceCode: item.documentName,
      eventType: "created",
      eventTime: item.createdAt,
      title: `资料项创建：${item.documentName}`,
      description: `类别：${item.documentCategory || "-"}；状态：${item.preparationStatus || "-"}`,
      department: item.responsibleDepartment || "关务",
      ownerName: item.responsibleUser?.name || "",
    });
    appendEvent(events, {
      sourceModule: "document",
      sourceId: item.id,
      sourceCode: item.documentName,
      eventType: "deadline",
      eventTime: item.deadline,
      title: `资料截止：${item.documentName}`,
      description: `准备状态：${item.preparationStatus || "-"}`,
      level: item.deadline && toDate(item.deadline) < now && !/完成|提交|确认|齐全|不适用/.test(cleanText(item.preparationStatus)) ? "danger" : "warning",
      department: item.responsibleDepartment || "关务",
      ownerName: item.responsibleUser?.name || "",
    });
    if (/提交|完成|确认|齐全/.test(cleanText(item.preparationStatus))) {
      appendEvent(events, {
        sourceModule: "document",
        sourceId: item.id,
        sourceCode: item.documentName,
        eventType: "document-submitted",
        eventTime: item.updatedAt,
        title: `资料状态推进：${item.documentName}`,
        description: `当前状态：${item.preparationStatus}`,
        department: item.responsibleDepartment || "关务",
        ownerName: item.responsibleUser?.name || "",
        tags: ["当前状态推导"],
      });
    }
    if (/补正/.test(cleanText(item.preparationStatus))) {
      appendEvent(events, {
        sourceModule: "document",
        sourceId: item.id,
        sourceCode: item.documentName,
        eventType: "warning",
        eventTime: item.updatedAt,
        title: `资料补正：${item.documentName}`,
        description: "资料处于补正或待补正状态。",
        level: "warning",
        department: item.responsibleDepartment || "关务",
        ownerName: item.responsibleUser?.name || "",
        tags: ["当前状态推导"],
      });
    }
  }
}

function addAttachmentEvents(events, attachments = []) {
  for (const item of attachments) {
    appendEvent(events, {
      sourceModule: "attachment",
      sourceId: item.id,
      sourceCode: item.fileName,
      eventType: "created",
      eventTime: item.uploadedAt || item.createdAt,
      title: `资料台账创建：${item.fileName}`,
      description: `类别：${item.fileCategory || "-"}；版本：${item.fileVersion || "-"}`,
      department: "关务",
      ownerName: item.uploader?.name || "",
    });
    if (item.isOfficial) {
      appendEvent(events, {
        sourceModule: "attachment",
        sourceId: item.id,
        sourceCode: item.fileName,
        eventType: "confirmed",
        eventTime: item.updatedAt || item.uploadedAt,
        title: `标记正式版：${item.fileName}`,
        description: `正式版本：${item.fileVersion || "-"}`,
        department: "关务",
        ownerName: item.uploader?.name || "",
        tags: ["当前状态推导"],
      });
    }
    if (item.submittedToCustoms) {
      appendEvent(events, {
        sourceModule: "attachment",
        sourceId: item.id,
        sourceCode: item.fileName,
        eventType: "document-submitted",
        eventTime: item.submittedAt || item.updatedAt || item.uploadedAt,
        title: `资料提交海关：${item.fileName}`,
        description: item.submittedAt ? `提交日期：${dateOnly(item.submittedAt)}` : "已标记提交海关，但提交日期为空。",
        level: item.submittedAt ? "normal" : "warning",
        department: "关务",
        ownerName: item.uploader?.name || "",
        tags: item.submittedAt ? [] : ["当前状态推导"],
      });
    }
    if (!cleanText(item.storagePath)) {
      appendEvent(events, {
        sourceModule: "attachment",
        sourceId: item.id,
        sourceCode: item.fileName,
        eventType: "warning",
        eventTime: item.updatedAt || item.uploadedAt,
        title: `资料路径缺失：${item.fileName}`,
        description: "该资料台账未维护文件路径 / URL。",
        level: "warning",
        department: "关务",
        ownerName: item.uploader?.name || "",
        tags: ["当前状态推导"],
      });
    }
    if (item.deletedAt) {
      appendEvent(events, {
        sourceModule: "attachment",
        sourceId: item.id,
        sourceCode: item.fileName,
        eventType: "closed",
        eventTime: item.deletedAt,
        title: `资料台账停用：${item.fileName}`,
        description: "该资料台账已停用。",
        level: "info",
        department: "关务",
      });
    }
  }
}

function addConsumptionEvents(events, consumptions = []) {
  for (const item of consumptions) {
    const name = [item.productItem?.name || "成品", item.material?.name || "料件"].join(" / ");
    appendEvent(events, {
      sourceModule: "consumption",
      sourceId: item.id,
      sourceCode: item.declarationVersion || item.id,
      eventType: "created",
      eventTime: item.createdAt,
      title: `单耗记录创建：${name}`,
      description: `版本：${item.declarationVersion || "-"}；状态：${item.status || "-"}`,
      department: "关务",
    });
    if (item.processConfirmationStatus === "已确认") {
      appendEvent(events, {
        sourceModule: "consumption",
        sourceId: item.id,
        sourceCode: item.declarationVersion || item.id,
        eventType: "confirmed",
        eventTime: item.updatedAt || item.createdAt,
        title: `单耗工艺确认：${name}`,
        description: `工艺确认人：${item.processConfirmedBy || "-"}`,
        department: "生产/工艺",
        ownerName: item.processConfirmedBy || "",
        tags: ["当前状态推导"],
      });
    }
    if (item.customsConfirmationStatus === "已确认") {
      appendEvent(events, {
        sourceModule: "consumption",
        sourceId: item.id,
        sourceCode: item.declarationVersion || item.id,
        eventType: "confirmed",
        eventTime: item.updatedAt || item.createdAt,
        title: `单耗关务确认：${name}`,
        description: `关务确认人：${item.customsConfirmedBy || "-"}`,
        department: "关务",
        ownerName: item.customsConfirmedBy || "",
        tags: ["当前状态推导"],
      });
    }
    if (item.submittedToCustoms) {
      appendEvent(events, {
        sourceModule: "consumption",
        sourceId: item.id,
        sourceCode: item.declarationVersion || item.id,
        eventType: "declared",
        eventTime: item.customsSubmittedAt || item.updatedAt,
        title: `单耗申报海关：${name}`,
        description: `申报版本：${item.declarationVersion || "-"}`,
        level: item.customsSubmittedAt ? "normal" : "warning",
        department: "关务",
        tags: item.customsSubmittedAt ? [] : ["当前状态推导"],
      });
    }
    if (!cleanText(item.lossReason) || !cleanText(item.calculationAttachmentNote)) {
      appendEvent(events, {
        sourceModule: "consumption",
        sourceId: item.id,
        sourceCode: item.declarationVersion || item.id,
        eventType: "warning",
        eventTime: item.updatedAt || item.createdAt,
        title: `单耗依据待复核：${name}`,
        description: "损耗说明或计算依据附件说明不足。",
        level: "warning",
        department: "关务",
        tags: ["当前状态推导"],
      });
    }
  }
}

function addImportEvents(events, importBatches = []) {
  for (const item of importBatches) {
    appendEvent(events, {
      sourceModule: "import",
      sourceId: item.id,
      sourceCode: item.importBatchNo,
      eventType: "created",
      eventTime: item.createdAt,
      title: `进口批次创建：${item.importBatchNo}`,
      description: `料件：${itemName(item) || "-"}；计划数量：${toNumber(item.plannedQuantity)} ${item.unit || ""}`,
      quantity: item.plannedQuantity,
      unit: item.unit,
      department: "关务",
      ownerName: item.customsOwner?.name || item.purchaseOwner?.name || "",
    });
    appendEvent(events, {
      sourceModule: "import",
      sourceId: item.id,
      sourceCode: item.importBatchNo,
      eventType: "deadline",
      eventTime: item.expectedArrivalAt,
      title: `预计到货：${item.importBatchNo}`,
      description: `当前入库状态：${item.inboundStatus || "-"}`,
      level: item.inboundStatus === "已入库" ? "normal" : "warning",
      department: "仓库",
      ownerName: item.warehouseOwner?.name || "",
    });
    if (item.declaredAt) {
      appendEvent(events, {
        sourceModule: "import",
        sourceId: item.id,
        sourceCode: item.importBatchNo,
        eventType: "declared",
        eventTime: item.declaredAt,
        title: `进口确认报关：${item.importBatchNo}`,
        description: `报关单号：${item.declarationNo || "-"}`,
        department: "关务",
        ownerName: item.customsOwner?.name || "",
      });
    }
    if (item.inboundAt) {
      appendEvent(events, {
        sourceModule: "import",
        sourceId: item.id,
        sourceCode: item.importBatchNo,
        eventType: "inbound",
        eventTime: item.inboundAt,
        title: `进口确认入库：${item.importBatchNo}`,
        description: `入库状态：${item.inboundStatus || "-"}`,
        quantity: item.inboundQuantity,
        unit: item.unit,
        department: "仓库",
        ownerName: item.warehouseOwner?.name || "",
      });
    }
  }
}

function movementEventType(movement) {
  if (/入库|增加/.test(`${movement.movementType}${movement.direction}`)) return "inbound";
  if (/出库|领用|减少/.test(`${movement.movementType}${movement.direction}`)) return "outbound";
  if (/产出/.test(cleanText(movement.movementType))) return "produced";
  return "updated";
}

function addInventoryEvents(events, movements = []) {
  for (const item of movements) {
    appendEvent(events, {
      sourceModule: "inventory",
      sourceId: item.id,
      sourceCode: item.movementNo,
      eventType: movementEventType(item),
      eventTime: item.movementAt || item.confirmedAt || item.createdAt,
      title: `库存流水：${item.movementType}`,
      description: `方向：${item.direction || "-"}；来源：${item.sourceModule || "-"} / ${item.sourceNo || "-"}`,
      level: item.status === "作废" ? "warning" : "normal",
      department: "仓库",
      ownerName: item.confirmedBy?.name || "",
      quantity: item.quantity,
      unit: item.unit,
      stockLocation: item.stockLocation,
      tags: ["库存流水"],
    });
  }
}

function addOutsourcingEvents(events, orders = []) {
  for (const item of orders) {
    appendEvent(events, {
      sourceModule: "outsourcing",
      sourceId: item.id,
      sourceCode: item.outsourcingNo,
      eventType: "created",
      eventTime: item.createdAt,
      title: `外发单创建：${item.outsourcingNo}`,
      description: `外发单位：${item.outsourcingCompanyName || "-"}；备案状态：${item.outsourcingFilingStatus || "-"}`,
      department: "仓库",
    });
    appendEvent(events, {
      sourceModule: "outsourcing",
      sourceId: item.id,
      sourceCode: item.outsourcingNo,
      eventType: "deadline",
      eventTime: item.expectedReturnDate,
      title: `预计返还：${item.outsourcingNo}`,
      description: `当前状态：${item.status || "-"}`,
      level: /返还|完成/.test(cleanText(item.status)) ? "normal" : "warning",
      department: "仓库",
    });
    if (item.issueDate || item.customsConfirmedAt) {
      appendEvent(events, {
        sourceModule: "outsourcing",
        sourceId: item.id,
        sourceCode: item.outsourcingNo,
        eventType: "outbound",
        eventTime: item.issueDate || item.customsConfirmedAt,
        title: `外发出库确认：${item.outsourcingNo}`,
        description: `外发状态：${item.status || "-"}`,
        department: "仓库",
        ownerName: item.customsConfirmedBy?.name || item.processConfirmedBy?.name || "",
      });
    }
    for (const returnItem of item.returnItems || []) {
      appendEvent(events, {
        sourceModule: "outsourcing",
        sourceId: item.id,
        sourceCode: item.outsourcingNo,
        eventType: "returned",
        eventTime: returnItem.returnDate || returnItem.updatedAt || returnItem.createdAt,
        title: `外发返还登记：${item.outsourcingNo}`,
        description: `返还物料：${returnItem.productItem?.name || "-"}；损耗：${toNumber(returnItem.confirmedLossQuantity)}`,
        quantity: returnItem.returnQuantity,
        unit: returnItem.unit,
        stockLocation: returnItem.inboundLocation,
        department: "仓库",
      });
    }
    if (!cleanText(item.lossReason) && (item.returnItems || []).length) {
      appendEvent(events, {
        sourceModule: "outsourcing",
        sourceId: item.id,
        sourceCode: item.outsourcingNo,
        eventType: "warning",
        eventTime: item.updatedAt || item.createdAt,
        title: `外发损耗说明待补：${item.outsourcingNo}`,
        description: "已有返还记录但损耗 / 差异说明为空。",
        level: "warning",
        department: "生产/工艺",
        tags: ["当前状态推导"],
      });
    }
    if (/异常关闭/.test(cleanText(item.status))) {
      appendEvent(events, {
        sourceModule: "outsourcing",
        sourceId: item.id,
        sourceCode: item.outsourcingNo,
        eventType: "abnormal-closed",
        eventTime: item.updatedAt || item.createdAt,
        title: `外发异常关闭：${item.outsourcingNo}`,
        description: item.remark || "外发单已异常关闭。",
        level: "warning",
        department: "关务",
      });
    }
  }
}

function addProductionEvents(events, records = []) {
  for (const item of records) {
    appendEvent(events, {
      sourceModule: "production",
      sourceId: item.id,
      sourceCode: item.productionNo,
      eventType: "created",
      eventTime: item.createdAt || item.productionDate,
      title: `生产记录创建：${item.productionNo}`,
      description: `阶段：${item.productionStage || "-"}；批次：${item.productionBatchNo || "-"}`,
      department: "生产/工艺",
    });
    appendEvent(events, {
      sourceModule: "production",
      sourceId: item.id,
      sourceCode: item.productionNo,
      eventType: "deadline",
      eventTime: item.productionDate,
      title: `生产日期：${item.productionNo}`,
      description: `工艺：${item.processConfirmStatus || "-"}；关务：${item.customsConfirmStatus || "-"}`,
      department: "生产/工艺",
    });
    if (item.processConfirmedAt) {
      appendEvent(events, {
        sourceModule: "production",
        sourceId: item.id,
        sourceCode: item.productionNo,
        eventType: "confirmed",
        eventTime: item.processConfirmedAt,
        title: `生产工艺确认：${item.productionNo}`,
        description: "工艺确认不生成库存流水。",
        department: "生产/工艺",
        ownerName: item.processConfirmedBy?.name || "",
      });
    }
    if (item.customsConfirmedAt) {
      appendEvent(events, {
        sourceModule: "production",
        sourceId: item.id,
        sourceCode: item.productionNo,
        eventType: "confirmed",
        eventTime: item.customsConfirmedAt,
        title: `生产关务确认：${item.productionNo}`,
        description: "关务确认会生成生产领用出库和生产产出入库库存流水。",
        department: "关务",
        ownerName: item.customsConfirmedBy?.name || "",
        tags: ["业务动作"],
      });
    }
    if (!cleanText(item.lossReason)) {
      appendEvent(events, {
        sourceModule: "production",
        sourceId: item.id,
        sourceCode: item.productionNo,
        eventType: "warning",
        eventTime: item.updatedAt || item.createdAt,
        title: `生产损耗说明待补：${item.productionNo}`,
        description: "生产记录损耗原因为空，请生产 / 工艺复核。",
        level: "warning",
        department: "生产/工艺",
        tags: ["当前状态推导"],
      });
    }
    if (/异常关闭/.test(cleanText(item.status))) {
      appendEvent(events, {
        sourceModule: "production",
        sourceId: item.id,
        sourceCode: item.productionNo,
        eventType: "abnormal-closed",
        eventTime: item.updatedAt || item.createdAt,
        title: `生产异常关闭：${item.productionNo}`,
        description: item.remark || "生产记录已异常关闭。",
        level: "warning",
        department: "关务",
      });
    }
  }
}

function addExportEvents(events, batches = []) {
  for (const item of batches) {
    appendEvent(events, {
      sourceModule: "export",
      sourceId: item.id,
      sourceCode: item.exportBatchNo,
      eventType: "created",
      eventTime: item.createdAt,
      title: `登记出货批次：${item.exportBatchNo}`,
      description: `买方：${item.buyerName || "-"}；目的地：${item.destinationCountryOrRegion || "-"}`,
      department: "业务",
    });
    appendEvent(events, {
      sourceModule: "export",
      sourceId: item.id,
      sourceCode: item.exportBatchNo,
      eventType: "deadline",
      eventTime: item.plannedExportDate,
      title: `计划出货：${item.exportBatchNo}`,
      description: `登记状态：${item.exportStatus || "-"}`,
      level: item.exportStatus === "已出口" ? "normal" : "warning",
      department: "业务",
    });
    if (item.outboundDate) {
      appendEvent(events, {
        sourceModule: "export",
        sourceId: item.id,
        sourceCode: item.exportBatchNo,
        eventType: "outbound",
        eventTime: item.outboundDate,
        title: `仓库确认出货：${item.exportBatchNo}`,
        description: "仓库确认出库后，系统记录发出的产品和数量。",
        department: "仓库",
        stockLocation: item.stockLocation,
        tags: ["业务动作"],
      });
    }
    if (item.customsConfirmedAt || item.customsDeclarationStatus === "已报关") {
      appendEvent(events, {
        sourceModule: "export",
        sourceId: item.id,
        sourceCode: item.exportBatchNo,
        eventType: "declared",
        eventTime: item.customsConfirmedAt || item.updatedAt || item.createdAt,
        title: `关务确认报关：${item.exportBatchNo}`,
        description: `报关单号：${item.declarationNo || "-"}`,
        department: "关务",
        ownerName: item.customsConfirmedBy?.name || "",
        tags: item.customsConfirmedAt ? [] : ["当前状态推导"],
      });
    }
    if (isCompanyExportComplete(item)) {
      appendEvent(events, {
        sourceModule: "export",
        sourceId: item.id,
        sourceCode: item.exportBatchNo,
        eventType: "exported",
        eventTime: item.actualExportDate || item.updatedAt || item.createdAt,
        title: `出口完成：${item.exportBatchNo}`,
        description: `单证状态：${item.documentStatus || "-"}`,
        department: "业务",
        tags: item.actualExportDate ? [] : ["当前状态推导"],
      });
    }
    if (/提交|齐全/.test(cleanText(item.documentStatus))) {
      appendEvent(events, {
        sourceModule: "export",
        sourceId: item.id,
        sourceCode: item.exportBatchNo,
        eventType: "document-submitted",
        eventTime: item.updatedAt || item.actualExportDate || item.createdAt,
        title: `更新出货单证：${item.exportBatchNo}`,
        description: `当前单证状态：${item.documentStatus}`,
        department: "关务",
        tags: ["当前状态推导"],
      });
    }
    if (/异常关闭/.test(cleanText(item.exportStatus))) {
      appendEvent(events, {
        sourceModule: "export",
        sourceId: item.id,
        sourceCode: item.exportBatchNo,
        eventType: "abnormal-closed",
        eventTime: item.updatedAt || item.createdAt,
        title: `出货批次异常关闭：${item.exportBatchNo}`,
        description: item.remark || "这批出货已异常关闭。",
        level: "warning",
        department: "业务",
      });
    }
  }
}

function addAlertEvents(events, alerts = [], now = new Date()) {
  for (const item of alerts) {
    appendEvent(events, {
      sourceModule: "alert",
      sourceId: item.id,
      sourceCode: item.sourceNo || item.sourceId,
      eventType: item.alertLevel === "高" ? "high-risk" : "warning",
      eventTime: item.detectedAt || now,
      title: `业务异常提醒：${item.title}`,
      description: item.description || item.alertType,
      level: item.alertLevel === "高" ? "danger" : "warning",
      department: "关务",
      tags: ["当前规则型计算结果"],
    });
  }
}

function addBottleneckEvents(events, payload = {}, now = new Date()) {
  for (const item of payload.items || []) {
    const eventType = item.status === "逾期" ? "overdue" : item.status === "即将到期" ? "due-soon" : item.level === "danger" ? "high-risk" : "warning";
    appendEvent(events, {
      sourceModule: "bottleneck",
      sourceId: item.id,
      sourceCode: item.sourceCode || item.sourceId,
      eventType,
      eventTime: item.deadline || now,
      title: `卡点：${item.title}`,
      description: item.reason || item.suggestedAction,
      level: item.level === "danger" ? "danger" : item.level === "warning" ? "warning" : "info",
      department: item.department || "责任不清",
      ownerName: item.ownerName || "",
      relatedPath: item.targetPath || TARGET_PATHS.bottleneck,
      tags: ["当前规则型计算结果"],
    });
  }
}

function addTaskEvents(events, tasks = []) {
  for (const item of tasks) {
    appendEvent(events, {
      sourceModule: "task",
      sourceId: item.id,
      sourceCode: item.id,
      eventType: "created",
      eventTime: item.createdAt,
      title: `任务创建：${item.title}`,
      description: `类型：${item.taskType || "-"}；优先级：${item.priority || "-"}`,
      level: /高|紧急/.test(cleanText(item.priority)) ? "warning" : "normal",
      department: "责任部门",
      ownerName: item.assignee?.name || "",
    });
    appendEvent(events, {
      sourceModule: "task",
      sourceId: item.id,
      sourceCode: item.id,
      eventType: "deadline",
      eventTime: item.dueDate,
      title: `任务截止：${item.title}`,
      description: `当前状态：${item.status || "-"}`,
      level: CLOSED_TASK_STATUSES.includes(item.status) ? "normal" : "warning",
      ownerName: item.assignee?.name || "",
    });
    if (CLOSED_TASK_STATUSES.includes(item.status)) {
      appendEvent(events, {
        sourceModule: "task",
        sourceId: item.id,
        sourceCode: item.id,
        eventType: "completed",
        eventTime: item.updatedAt || item.createdAt,
        title: `任务完成：${item.title}`,
        description: item.completionNote || "任务已完成或关闭。",
        ownerName: item.assignee?.name || "",
        tags: ["当前状态推导"],
      });
    }
  }
}

function addRiskEvents(events, risks = []) {
  for (const item of risks) {
    appendEvent(events, {
      sourceModule: "risk",
      sourceId: item.id,
      sourceCode: item.id,
      eventType: "created",
      eventTime: item.discoveredAt || item.createdAt,
      title: `风险发现：${item.title}`,
      description: item.description || item.riskType || "",
      level: /高|重大/.test(cleanText(item.riskLevel)) ? "danger" : "warning",
      ownerName: item.owner?.name || "",
    });
    appendEvent(events, {
      sourceModule: "risk",
      sourceId: item.id,
      sourceCode: item.id,
      eventType: "deadline",
      eventTime: item.requiredResolutionDate,
      title: `风险要求解决：${item.title}`,
      description: `当前状态：${item.status || "-"}`,
      level: CLOSED_RISK_STATUSES.includes(item.status) ? "normal" : "warning",
      ownerName: item.owner?.name || "",
    });
    if (CLOSED_RISK_STATUSES.includes(item.status)) {
      appendEvent(events, {
        sourceModule: "risk",
        sourceId: item.id,
        sourceCode: item.id,
        eventType: "closed",
        eventTime: item.updatedAt || item.discoveredAt || item.createdAt,
        title: `风险关闭：${item.title}`,
        description: item.mitigationAction || "风险已关闭或处理。",
        ownerName: item.owner?.name || "",
        tags: ["当前状态推导"],
      });
    }
  }
}

function collectManualTimelineEvents(data = {}) {
  const events = [];
  const now = data.now || new Date();
  addManualEvents(events, data.manual || {});
  addDocumentEvents(events, data.manualDocuments || [], now);
  addAttachmentEvents(events, filterManualAttachments(data.attachments, buildManualAttachmentOwners(data)));
  addConsumptionEvents(events, data.consumptions || []);
  addImportEvents(events, data.importBatches || []);
  addInventoryEvents(events, data.inventoryMovements || []);
  addOutsourcingEvents(events, data.outsourcingOrders || []);
  addProductionEvents(events, data.productionRecords || []);
  addExportEvents(events, data.exportBatches || []);
  addAlertEvents(events, data.alerts || [], now);
  addBottleneckEvents(events, data.bottleneckPayload || {}, now);
  addTaskEvents(events, data.tasks || []);
  addRiskEvents(events, data.risks || []);
  return events;
}

function withinDateRange(event, query = {}) {
  const date = event.eventDate;
  if (query.dateFrom && date < query.dateFrom) return false;
  if (query.dateTo && date > query.dateTo) return false;
  return true;
}

function filterAndSortTimelineEvents(events = [], query = {}) {
  const filtered = events
    .filter((event) => !query.sourceModule || event.sourceModule === query.sourceModule)
    .filter((event) => !query.eventType || event.eventType === query.eventType)
    .filter((event) => !query.level || event.level === query.level)
    .filter((event) => withinDateRange(event, query))
    .sort((left, right) => {
      const diff = new Date(left.eventTime).getTime() - new Date(right.eventTime).getTime();
      return query.sort === "asc" ? diff : -diff;
    });
  return filtered.slice(0, query.limit || 200);
}

function buildSummary(events = []) {
  const sourceCount = (module) => events.filter((event) => event.sourceModule === module).length;
  const earliest = events.length ? events[events.length - 1].eventTime : "";
  const latest = events.length ? events[0].eventTime : "";
  return {
    totalCount: events.length,
    inventoryEventCount: sourceCount("inventory"),
    documentEventCount: events.filter((event) => ["document", "attachment"].includes(event.sourceModule)).length,
    consumptionEventCount: sourceCount("consumption"),
    importEventCount: sourceCount("import"),
    outsourcingEventCount: sourceCount("outsourcing"),
    productionEventCount: sourceCount("production"),
    exportEventCount: sourceCount("export"),
    alertEventCount: sourceCount("alert"),
    bottleneckEventCount: sourceCount("bottleneck"),
    taskRiskEventCount: sourceCount("task") + sourceCount("risk"),
    highRiskEventCount: events.filter((event) => event.level === "danger").length,
    latestEventTime: latest,
    earliestEventTime: earliest,
  };
}

function buildManualTimelineFromData(data = {}) {
  const now = data.now || new Date();
  const query = { sort: "desc", limit: 200, ...(data.query || {}) };
  const allEvents = collectManualTimelineEvents({ ...data, now });
  const events = filterAndSortTimelineEvents(allEvents, query);
  return {
    manual: serializeManual(data.manual),
    project: serializeManualProject(data.manual?.project || data.project),
    summary: buildSummary(events),
    events,
    filters: {
      sourceModule: query.sourceModule || "",
      eventType: query.eventType || "",
      level: query.level || "",
      dateFrom: query.dateFrom || "",
      dateTo: query.dateTo || "",
      sort: query.sort || "desc",
      limit: query.limit || 200,
    },
    boundaryNote: MANUAL_TIMELINE_BOUNDARY_NOTE,
    generatedAt: now.toISOString(),
  };
}

async function loadManualTimelineData(query) {
  const customsPackageData = await loadCustomsPackageData({
    manualId: query.manualId,
    projectId: query.projectId,
    includeInactive: query.includeInactive,
    onlyOfficial: false,
    onlySubmittedToCustoms: false,
  });
  validateManualTimelineManual(customsPackageData.manual, query);

  const baseWhere = query.includeInactive ? {} : { deletedAt: null };
  const [balanceItems, importBatches, inventoryMovements, alertData, bottleneckData] = await Promise.all([
    prisma.manualBalanceItem.findMany({
      where: { ...baseWhere, manualId: query.manualId },
      include: { material: true, productItem: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.importBatch.findMany({
      where: { ...baseWhere, manualId: query.manualId },
      include: { material: true, project: true, purchaseOwner: true, customsOwner: true, warehouseOwner: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.inventoryMovement.findMany({
      where: { ...baseWhere, manualId: query.manualId },
      include: { material: true, productItem: true, confirmedBy: true },
      orderBy: { movementAt: "desc" },
      take: Math.max(query.limit, 200),
    }),
    loadAlertData(),
    loadBottleneckData({ manualId: query.manualId, projectId: query.projectId }),
  ]);

  const now = new Date();
  const alerts = buildAlertsFromData(alertData).filter((alert) => alert.manualId === query.manualId);
  const bottleneckPayload = buildBottleneckPayload(
    bottleneckData,
    { manualId: query.manualId, projectId: query.projectId, status: "all", limit: Math.max(query.limit, 200) },
    now,
  );

  return {
    ...customsPackageData,
    balanceItems,
    importBatches,
    inventoryMovements,
    alerts,
    bottleneckPayload,
    query,
    now,
  };
}

async function getManualTimeline(req, res, url) {
  await requireLogin(req);
  const query = normalizeManualTimelineQuery(url);
  const data = await loadManualTimelineData(query);
  ok(res, buildManualTimelineFromData(data));
}

async function handleManualTimelineApi(req, res, path, url, readJson, apiPrefix) {
  void readJson;
  if (path !== `${apiPrefix}/p1/manual-timeline`) return false;
  if (req.method === "GET") return getManualTimeline(req, res, url);
  throw businessError("方法不允许。", "METHOD_NOT_ALLOWED", 405);
}

module.exports = {
  MANUAL_TIMELINE_BOUNDARY_NOTE,
  SOURCE_MODULES,
  EVENT_TYPES,
  buildManualTimelineFromData,
  filterAndSortTimelineEvents,
  handleManualTimelineApi,
  loadManualTimelineData,
  normalizeManualTimelineQuery,
  validateManualTimelineManual,
};
