const { reconciliation } = require("./outsourcing-return-plans");
const { prisma } = require("./db");
const { ok } = require("./response");
const { decimalToNumber, requireLogin } = require("./p1-quantity-utils");
const { buildAlertsFromData, loadAlertData } = require("./p1-alerts-api");
const { buildBottleneckPayload, loadBottleneckData } = require("./bottleneck-api");
const { buildCustomsPackageFromData, loadCustomsPackageData, serializeManualProject } = require("./customs-package-api");

const { isCompanyExportComplete } = require("./shipment-kind");

const MANUAL_OVERVIEW_BOUNDARY_NOTE =
  "手册一页式监管视图为内部监管汇总页面，基于系统已有手册、资料、单耗、进口、库存、外发、生产、出口、业务异常提醒、卡点、任务和风险记录生成。该页面只用于内部复核、领导汇报、海关沟通准备和试用反馈。不代表海关正式认定，不自动生成正式资料，不自动提交海关，不自动修改业务数据，不自动冲正库存流水，也不代表财务、税务或绩效考核结论。";

const MANUAL_OVERVIEW_SECTION_KEYS = [
  "manualBase",
  "documentAttachment",
  "customsPackage",
  "consumption",
  "balanceInventory",
  "import",
  "outsourcing",
  "production",
  "export",
  "alertsBottlenecks",
  "tasksRisks",
];

const CLOSED_TASK_STATUSES = ["已完成", "取消", "已取消", "关闭", "已关闭"];
const CLOSED_RISK_STATUSES = ["已关闭", "已缓解", "关闭", "已处理"];
const COMPLETED_DOCUMENT_STATUSES = ["已完成", "已提交", "已确认", "已齐全", "不适用"];
const COMPLETED_EXPORT_DOCUMENT_STATUSES = ["已齐全", "已提交", "不适用"];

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
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dateOnly(value) {
  const parsed = toDate(value);
  return parsed ? parsed.toISOString().slice(0, 10) : "";
}

function daysUntil(value, now = new Date()) {
  const target = toDate(value);
  if (!target) return null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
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

function normalizeManualOverviewQuery(url) {
  const manualId = cleanText(url.searchParams.get("manualId"));
  if (!manualId) throw businessError("请选择一本进料加工手册后查看一页式监管视图。");

  return {
    manualId,
    projectId: cleanText(url.searchParams.get("projectId")),
    includeInactive: toBoolean(url.searchParams.get("includeInactive")),
    movementLimit: parsePositiveInt(url.searchParams.get("movementLimit"), 20, 100),
    alertLimit: parsePositiveInt(url.searchParams.get("alertLimit"), 20, 100),
    bottleneckLimit: parsePositiveInt(url.searchParams.get("bottleneckLimit"), 20, 100),
  };
}

function validateManualOverviewManual(manual, query = {}) {
  if (!manual) throw businessError("进料加工手册不存在。", "NOT_FOUND", 404);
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
    involvesDomesticMaterials: Boolean(manual.involvesDomesticMaterials),
    involvesOutsourcedProcessing: Boolean(manual.involvesOutsourcedProcessing),
    changeCount: manual.changeCount || 0,
    returnOrCorrectionNotes: manual.returnOrCorrectionNotes || "",
    remark: manual.remark || "",
  };
}

function isDocumentCompleted(document) {
  return COMPLETED_DOCUMENT_STATUSES.includes(document.preparationStatus);
}

function isTaskOpen(task) {
  return !CLOSED_TASK_STATUSES.includes(task.status);
}

function isRiskOpen(risk) {
  return !CLOSED_RISK_STATUSES.includes(risk.status);
}

function calculateRate(done, total) {
  if (!total) return null;
  return Math.round((done / total) * 100);
}

function tip(level, message) {
  return { level, message };
}

function metric(label, value, tone = "") {
  return { label, value, tone };
}

function record(title, description, status = "", quantityInfo = "", route = "", sourceId) {
  return { title, description, status, quantityInfo, route, sourceId };
}

function statusFromTips(tips = [], records = []) {
  if (tips.some((item) => item.level === "高")) return "danger";
  if (tips.length) return "warning";
  return records.length ? "ready" : "empty";
}

function section(key, title, metrics = [], records = [], tips = [], links = []) {
  return {
    key,
    title,
    status: statusFromTips(tips, records),
    metrics,
    records,
    tips,
    links,
  };
}

function manualValidityStatus(manual, now) {
  const diff = daysUntil(manual?.validTo, now);
  if (diff === null) return "未维护有效期";
  if (diff < 0) return "手册已过期";
  if (diff <= 30) return "30 天内临期";
  return "有效期正常";
}

function verificationStatus(manual, now) {
  const diff = daysUntil(manual?.verificationDeadline, now);
  if (diff === null) return "未维护核销截止日期";
  if (diff < 0) return "核销截止已过";
  if (diff <= 30) return "核销截止临近";
  return "核销周期正常";
}

function buildManualBaseSection(manual, now) {
  const tips = [];
  const validity = manualValidityStatus(manual, now);
  const verification = verificationStatus(manual, now);
  if (validity.includes("过期")) tips.push(tip("高", "手册已过期，请关务确认是否需要延期、核销或关闭。"));
  else if (validity.includes("临期")) tips.push(tip("中", "手册 30 天内临期，请提前准备核销或延期资料。"));
  if (verification.includes("已过")) tips.push(tip("高", "核销截止日期已过，请尽快复核手册状态。"));
  else if (verification.includes("临近")) tips.push(tip("中", "核销截止日期临近，请确认资料和数量闭环。"));
  if (/补正|待补/.test(cleanText(manual?.dataStatus))) tips.push(tip("中", "手册数据状态存在补正或待补，请关务跟进。"));
  if (manual?.involvesOutsourcedProcessing && !/已/.test(cleanText(manual?.outsourcedFilingStatus))) {
    tips.push(tip("中", "该手册涉及外发加工，但外发备案状态未完成。"));
  }
  if (!/已/.test(cleanText(manual?.consumptionDeclarationStatus))) tips.push(tip("中", "单耗申报状态未完成，请关务复核。"));

  return section(
    "manualBase",
    "手册基础信息",
    [
      metric("手册状态", manual?.status || "-"),
      metric("有效期状态", validity, validity.includes("过期") ? "danger" : validity.includes("临期") ? "warning" : ""),
      metric("核销截止状态", verification, verification.includes("已过") ? "danger" : verification.includes("临近") ? "warning" : ""),
      metric("变更次数", manual?.changeCount || 0),
    ],
    [
      record(
        manual?.manualNo || "未选择手册",
        `统一编号：${manual?.unifiedNo || "-"}；主管海关：${manual?.supervisingCustoms || "-"}`,
        manual?.status || "-",
        `有效期：${dateOnly(manual?.validFrom) || "-"} 至 ${dateOnly(manual?.validTo) || "-"}`,
        "manuals",
        manual?.id,
      ),
    ],
    tips,
    [{ label: "进入进料加工手册", route: "manuals" }],
  );
}

function buildDocumentSection(documents = [], customsPackage = {}) {
  const required = documents.filter((item) => item.isRequired);
  const completed = documents.filter(isDocumentCompleted);
  const overdue = documents.filter((item) => item.deadline && !isDocumentCompleted(item) && daysUntil(item.deadline) < 0);
  const corrections = documents.filter((item) => /补正/.test(cleanText(item.preparationStatus)));
  const missingOwner = documents.filter((item) => !item.responsibleUserId);
  const missingDeadline = documents.filter((item) => !item.deadline);
  const summary = customsPackage.summary || {};
  const tips = [];
  if (required.length > completed.length) tips.push(tip("中", "存在必需资料未完成，请资料责任部门补齐。"));
  if (overdue.length) tips.push(tip("高", `${overdue.length} 项资料已逾期未完成。`));
  if (corrections.length) tips.push(tip("中", "存在补正或待补正资料，请关务跟进。"));
  if (missingOwner.length) tips.push(tip("中", "存在责任人缺失的资料项。"));
  if (missingDeadline.length) tips.push(tip("中", "存在截止日期缺失的资料项。"));
  if ((summary.totalAttachmentCount || 0) > (summary.officialAttachmentCount || 0)) tips.push(tip("低", "资料库中仍有非正式版资料，请确认是否需要定稿。"));

  return section(
    "documentAttachment",
    "资料和附件状态",
    [
      metric("资料总数", documents.length),
      metric("必需资料", required.length),
      metric("已完成资料", completed.length),
      metric("逾期资料", overdue.length, overdue.length ? "danger" : ""),
      metric("正式版附件", summary.officialAttachmentCount || 0),
      metric("已提交海关附件", summary.submittedToCustomsCount || 0),
    ],
    documents.slice(0, 5).map((item) => record(item.documentName, item.documentCategory, item.preparationStatus, dateOnly(item.deadline), "manual-documents", item.id)),
    tips,
    [
      { label: "进入手册资料清单", route: "manual-documents" },
      { label: "进入资料库 / 附件中心", route: "attachments" },
    ],
  );
}

function buildCustomsPackageSection(customsPackage = {}) {
  const summary = customsPackage.summary || {};
  const tips = [];
  if ((summary.missingItemCount || 0) > 0) tips.push(tip("中", `海关资料包仍有 ${summary.missingItemCount} 项待补资料。`));
  if ((summary.highRiskTipCount || 0) > 0) tips.push(tip("高", `海关资料包存在 ${summary.highRiskTipCount} 条高风险提示。`));
  return section(
    "customsPackage",
    "海关资料包摘要",
    [
      metric("资料完整度估算", summary.completenessPercent == null ? "待补" : `${summary.completenessPercent}%`),
      metric("待补资料", summary.missingItemCount || 0, summary.missingItemCount ? "warning" : ""),
      metric("高风险提示", summary.highRiskTipCount || 0, summary.highRiskTipCount ? "danger" : ""),
      metric("未关闭任务 / 风险", summary.openTaskRiskCount || 0),
    ],
    (customsPackage.sections || []).map((item) => record(item.title, "海关资料包分区", item.status, "", "customs-package", item.key || item.title)),
    tips,
    [{ label: "进入海关资料包", route: "customs-package" }],
  );
}

function buildConsumptionSection(consumptions = []) {
  const processConfirmed = consumptions.filter((item) => item.processConfirmationStatus === "已确认");
  const customsConfirmed = consumptions.filter((item) => item.customsConfirmationStatus === "已确认");
  const submitted = consumptions.filter((item) => item.submittedToCustoms);
  const missingLoss = consumptions.filter((item) => !cleanText(item.lossReason));
  const submittedWithoutDate = consumptions.filter((item) => item.submittedToCustoms && !item.customsSubmittedAt);
  const tips = [];
  if (processConfirmed.length < consumptions.length) tips.push(tip("中", "存在工艺未确认的单耗记录。"));
  if (customsConfirmed.length < consumptions.length) tips.push(tip("中", "存在关务未确认的单耗记录。"));
  if (submittedWithoutDate.length) tips.push(tip("中", "存在已提交海关但未填写提交日期的单耗记录。"));
  if (missingLoss.length) tips.push(tip("中", "存在损耗原因缺失的单耗记录。"));

  return section(
    "consumption",
    "单耗状态",
    [
      metric("单耗记录", consumptions.length),
      metric("工艺已确认", processConfirmed.length),
      metric("关务已确认", customsConfirmed.length),
      metric("已提交海关", submitted.length),
      metric("损耗原因缺失", missingLoss.length, missingLoss.length ? "warning" : ""),
    ],
    consumptions.slice(0, 5).map((item) => record(item.declarationVersion || item.id, `工艺：${item.processConfirmationStatus}；关务：${item.customsConfirmationStatus}`, item.status || "-", item.submittedToCustoms ? "已提交海关" : "未提交海关", "consumptions", item.id)),
    tips,
    [{ label: "进入单耗管理", route: "consumptions" }],
  );
}

function buildBalanceSection(balanceItems = [], inventoryMovements = []) {
  const negative = balanceItems.filter((item) => toNumber(item.remainingQuantity) < 0 || toNumber(item.currentStockQuantity) < 0);
  const abnormal = balanceItems.filter((item) => cleanText(item.balanceStatus) && item.balanceStatus !== "正常");
  const adjustmentMovements = inventoryMovements.filter((item) => /调整/.test(cleanText(item.movementType)));
  const tips = [];
  if (negative.length) tips.push(tip("高", `${negative.length} 个手册余额项为负，请核对进口、领用、外发和出口流水。`));
  if (abnormal.length) tips.push(tip("中", `${abnormal.length} 个手册余额项状态异常。`));
  if (adjustmentMovements.length >= 3) tips.push(tip("中", "近期调整类库存流水较多，建议人工复核。"));

  return section(
    "balanceInventory",
    "数量与手册余额",
    [
      metric("余额项", balanceItems.length),
      metric("负余额项", negative.length, negative.length ? "danger" : ""),
      metric("当前库存项", balanceItems.filter((item) => toNumber(item.currentStockQuantity) !== 0).length),
      metric("最近库存流水", inventoryMovements.length),
    ],
    inventoryMovements.slice(0, 5).map((item) => record(item.movementNo, `${item.movementType} / ${item.direction}`, item.status || "-", `${toNumber(item.quantity)} ${item.unit || ""}`, "p1-inventory-movements", item.id)),
    tips,
    [
      { label: "进入手册余额", route: "p1-manual-balances" },
      { label: "进入库存流水", route: "p1-inventory-movements" },
    ],
  );
}

function buildImportSection(importBatches = []) {
  const declared = importBatches.filter((item) => item.declaredAt);
  const inbound = importBatches.filter((item) => item.inboundStatus === "已入库");
  const partial = importBatches.filter((item) => item.inboundStatus === "部分入库");
  const undeclared = importBatches.filter((item) => !item.declaredAt);
  const declaredNotInbound = importBatches.filter((item) => item.declaredAt && item.inboundStatus !== "已入库");
  const tips = [];
  if (undeclared.length) tips.push(tip("中", `${undeclared.length} 个进口批次待报关。`));
  if (declaredNotInbound.length) tips.push(tip("中", `${declaredNotInbound.length} 个进口批次已报关但未完成入库。`));
  if (partial.length) tips.push(tip("中", `${partial.length} 个进口批次部分入库。`));

  return section(
    "import",
    "进口情况",
    [
      metric("进口批次", importBatches.length),
      metric("已报关", declared.length),
      metric("已入库", inbound.length),
      metric("待入库 / 部分入库", importBatches.length - inbound.length, importBatches.length - inbound.length ? "warning" : ""),
    ],
    importBatches.slice(0, 5).map((item) => record(item.importBatchNo, `报关：${item.declarationNo || "-"}；入库状态：${item.inboundStatus}`, item.status, `${toNumber(item.inboundQuantity)} / ${toNumber(item.plannedQuantity)} ${item.unit || ""}`, "p1-import-batches", item.id)),
    tips,
    [{ label: "进入进口批次", route: "p1-import-batches" }],
  );
}

function buildOutsourcingSection(orders = [], now = new Date()) {
  const states = new Map(orders.map(order => [order, reconciliation(order, now)]));
  const active = orders.filter(order => states.get(order).status !== "closed");
  const issued = active.filter(order => order.issueItems?.some(item => !item.deletedAt && item.inventoryMovement?.status === "已确认" && !item.inventoryMovement.deletedAt));
  const returned = issued.filter(order => states.get(order).status === "complete");
  const overdue = issued.filter(order => states.get(order).isDue && states.get(order).status !== "complete");
  const missingLoss = orders.filter((item) => !cleanText(item.lossReason) && item.returnItems?.some((returnItem) => toNumber(returnItem.confirmedLossQuantity) || toNumber(returnItem.pendingDifferenceQuantity)));
  const tips = [];
  if (active.length > issued.length) tips.push(tip("中", "存在待外发的外发加工单。"));
  if (issued.length > returned.length) tips.push(tip("中", "存在待返或应返依据待核的外发加工单。"));
  if (overdue.length) tips.push(tip("高", `${overdue.length} 个外发单到期后仍有余量或依据待核。`));
  if (missingLoss.length) tips.push(tip("中", "存在损耗 / 差异说明缺失的外发加工单。"));

  return section(
    "outsourcing",
    "外发加工情况",
    [
      metric("外发单", orders.length),
      metric("已外发", issued.length),
      metric("已按约足额返还", returned.length),
      metric("到期待返 / 待核", overdue.length, overdue.length ? "danger" : ""),
    ],
    orders.slice(0, 5).map((item) => record(item.outsourcingNo, `外发单位：${item.outsourcingCompanyName || "-"}；预计返还：${dateOnly(item.expectedReturnDate) || "-"}`, item.status, `料件 ${item.issueItems?.length || 0} / 返还 ${item.returnItems?.length || 0}`, "p1-outsourcing-orders", item.id)),
    tips,
    [{ label: "进入外发加工", route: "p1-outsourcing-orders" }],
  );
}

function buildProductionSection(records = []) {
  const processPending = records.filter((item) => item.processConfirmStatus !== "已确认");
  const customsPending = records.filter((item) => item.customsConfirmStatus !== "已确认");
  const customsConfirmed = records.filter((item) => item.customsConfirmStatus === "已确认");
  const missingDetail = records.filter((item) => !item.inputItems?.length || !item.outputItems?.length);
  const missingLoss = records.filter((item) => !cleanText(item.lossReason));
  const tips = [];
  if (processPending.length) tips.push(tip("中", `${processPending.length} 条生产记录待工艺确认。`));
  if (customsPending.length) tips.push(tip("中", `${customsPending.length} 条生产记录待关务确认。`));
  if (missingDetail.length) tips.push(tip("高", `${missingDetail.length} 条生产记录缺少投入或产出明细。`));
  if (missingLoss.length) tips.push(tip("中", "存在损耗原因缺失的生产记录。"));

  return section(
    "production",
    "生产投入产出情况",
    [
      metric("生产记录", records.length),
      metric("待工艺确认", processPending.length, processPending.length ? "warning" : ""),
      metric("待关务确认", customsPending.length, customsPending.length ? "warning" : ""),
      metric("已关务确认", customsConfirmed.length),
      metric("明细缺失", missingDetail.length, missingDetail.length ? "danger" : ""),
    ],
    records.slice(0, 5).map((item) => record(item.productionNo, `阶段：${item.productionStage || "-"}；工艺：${item.processConfirmStatus}；关务：${item.customsConfirmStatus}`, item.status, `投入 ${item.inputItems?.length || 0} / 产出 ${item.outputItems?.length || 0}`, "p1-production-records", item.id)),
    tips,
    [{ label: "进入生产投入产出", route: "p1-production-records" }],
  );
}

function buildExportSection(batches = []) {
  const outbound = batches.filter((item) => /已出库|已出口/.test(cleanText(item.exportStatus)));
  const declared = batches.filter((item) => item.customsDeclarationStatus === "已报关");
  const exported = batches.filter(isCompanyExportComplete);
  const documentPending = batches.filter((item) => !COMPLETED_EXPORT_DOCUMENT_STATUSES.includes(item.documentStatus));
  const outboundNotDeclared = batches.filter((item) => /已出库|已出口/.test(cleanText(item.exportStatus)) && !["已报关", "不适用"].includes(item.customsDeclarationStatus));
  const tips = [];
  if (batches.length > outbound.length) tips.push(tip("中", "有出货批次尚待确认出库。"));
  if (outboundNotDeclared.length) tips.push(tip("中", `${outboundNotDeclared.length} 个出货批次已出库，报关状态待核对。`));
  if (documentPending.length) tips.push(tip("中", `${documentPending.length} 个出货批次的单证待补。`));

  return section(
    "export",
    "出货批次情况",
    [
      metric("出货批次", batches.length),
      metric("已出库", outbound.length),
      metric("已报关", declared.length),
      metric("本企业已直接出口", exported.length),
      metric("单证待补", documentPending.length, documentPending.length ? "warning" : ""),
    ],
    batches.slice(0, 5).map((item) => record(item.exportBatchNo, `报关：${item.customsDeclarationStatus}；单证：${item.documentStatus}`, item.exportStatus, `明细 ${item.items?.length || 0}`, "p1-export-batches", item.id)),
    tips,
    [{ label: "查看出货批次", route: "p1-export-batches" }],
  );
}

function buildAlertsBottlenecksSection(alerts = [], bottleneckPayload = {}) {
  const highAlerts = alerts.filter((item) => item.alertLevel === "高");
  const bottleneckSummary = bottleneckPayload.summary || {};
  const tips = [];
  if (highAlerts.length) tips.push(tip("高", `${highAlerts.length} 条高风险业务异常提醒待人工复核。`));
  if ((bottleneckSummary.overdue || 0) > 0) tips.push(tip("高", `${bottleneckSummary.overdue} 个卡点已逾期。`));
  if ((bottleneckSummary.unclearOwner || 0) > 0) tips.push(tip("中", `${bottleneckSummary.unclearOwner} 个卡点责任不清。`));

  return section(
    "alertsBottlenecks",
    "业务异常提醒和卡点",
    [
      metric("预警总数", alerts.length),
      metric("高风险预警", highAlerts.length, highAlerts.length ? "danger" : ""),
      metric("卡点总数", bottleneckSummary.total || 0),
      metric("逾期卡点", bottleneckSummary.overdue || 0, bottleneckSummary.overdue ? "danger" : ""),
      metric("责任不清卡点", bottleneckSummary.unclearOwner || 0, bottleneckSummary.unclearOwner ? "warning" : ""),
    ],
    [
      ...alerts.slice(0, 3).map((item) => record(item.title, item.description || item.alertType, item.alertLevel, item.suggestion || "", "p1-alerts", item.id)),
      ...(bottleneckPayload.items || []).slice(0, 3).map((item) => record(item.title, item.reason, item.status, item.suggestedAction, "bottlenecks", item.id)),
    ],
    tips,
    [
      { label: "进入业务异常提醒", route: "p1-alerts" },
      { label: "进入卡点管理", route: "bottlenecks" },
    ],
  );
}

function buildTasksRisksSection(tasks = [], risks = []) {
  const openTasks = tasks.filter(isTaskOpen);
  const openRisks = risks.filter(isRiskOpen);
  const highTasks = openTasks.filter((item) => /高|紧急/.test(cleanText(item.priority)));
  const highRisks = openRisks.filter((item) => /高|重大/.test(cleanText(item.riskLevel)));
  const overdueTasks = openTasks.filter((item) => item.dueDate && daysUntil(item.dueDate) < 0);
  const overdueRisks = openRisks.filter((item) => item.requiredResolutionDate && daysUntil(item.requiredResolutionDate) < 0);
  const tips = [];
  if (overdueTasks.length) tips.push(tip("高", `${overdueTasks.length} 个任务已逾期未完成。`));
  if (highRisks.length) tips.push(tip("高", `${highRisks.length} 个高风险事项未关闭。`));
  if (overdueRisks.length) tips.push(tip("高", `${overdueRisks.length} 个风险事项已逾期。`));

  return section(
    "tasksRisks",
    "任务和风险闭环",
    [
      metric("未完成任务", openTasks.length),
      metric("逾期任务", overdueTasks.length, overdueTasks.length ? "danger" : ""),
      metric("高优先级任务", highTasks.length),
      metric("未关闭风险", openRisks.length),
      metric("高风险事项", highRisks.length, highRisks.length ? "danger" : ""),
    ],
    [
      ...openTasks.slice(0, 3).map((item) => record(item.title, item.taskType || "任务", item.status, dateOnly(item.dueDate), "tasks", item.id)),
      ...openRisks.slice(0, 3).map((item) => record(item.title, item.riskType || "风险", item.status, item.riskLevel, "risks", item.id)),
    ],
    tips,
    [
      { label: "进入任务管理", route: "tasks" },
      { label: "进入风险事项", route: "risks" },
    ],
  );
}

function buildManualOverviewSummary(data, sections) {
  const manual = data.manual || {};
  const documents = data.manualDocuments || [];
  const completedDocuments = documents.filter(isDocumentCompleted);
  const consumptions = data.consumptions || [];
  const balanceItems = data.balanceItems || [];
  const customsSummary = data.customsPackage?.summary || {};
  const bottleneckSummary = data.bottleneckPayload?.summary || {};

  return {
    manualStatus: manual.status || null,
    validityStatus: manualValidityStatus(manual, data.now),
    verificationStatus: verificationStatus(manual, data.now),
    documentCompletionRate: calculateRate(completedDocuments.length, documents.length),
    consumptionConfirmationStatus: `${consumptions.filter((item) => item.customsConfirmationStatus === "已确认").length}/${consumptions.length}`,
    officialAttachmentCount: customsSummary.officialAttachmentCount || 0,
    customsPackageCompletenessPercent: customsSummary.completenessPercent ?? null,
    negativeBalanceCount: data.balanceItems?.filter((item) => toNumber(item.remainingQuantity) < 0 || toNumber(item.currentStockQuantity) < 0).length ?? null,
    currentStockItemCount: balanceItems.filter((item) => toNumber(item.currentStockQuantity) !== 0).length,
    importBatchCount: (data.importBatches || []).length,
    outsourcingOrderCount: (data.outsourcingOrders || []).length,
    productionRecordCount: (data.productionRecords || []).length,
    exportBatchCount: (data.exportBatches || []).length,
    alertTotalCount: data.alerts?.length ?? null,
    highAlertCount: data.alerts?.filter((item) => item.alertLevel === "高").length ?? null,
    bottleneckTotalCount: bottleneckSummary.total ?? null,
    overdueBottleneckCount: bottleneckSummary.overdue ?? null,
    openTaskCount: data.tasks?.filter(isTaskOpen).length ?? null,
    openRiskCount: data.risks?.filter(isRiskOpen).length ?? null,
    sectionWarningCount: sections.filter((item) => item.status === "warning").length,
    sectionDangerCount: sections.filter((item) => item.status === "danger").length,
  };
}

function buildManualOverviewFromData(data = {}) {
  const manual = data.manual || null;
  const now = data.now || new Date();
  const alerts = (data.alerts || []).slice(0, data.alertLimit || 20);
  const bottleneckPayload = {
    ...(data.bottleneckPayload || {}),
    items: (data.bottleneckPayload?.items || []).slice(0, data.bottleneckLimit || 20),
  };
  const inventoryMovements = (data.inventoryMovements || []).slice(0, data.movementLimit || 20);

  const sections = [
    buildManualBaseSection(manual, now),
    buildDocumentSection(data.manualDocuments || [], data.customsPackage || {}),
    buildCustomsPackageSection(data.customsPackage || {}),
    buildConsumptionSection(data.consumptions || []),
    buildBalanceSection(data.balanceItems || [], inventoryMovements),
    buildImportSection(data.importBatches || []),
    buildOutsourcingSection(data.outsourcingOrders || [], now),
    buildProductionSection(data.productionRecords || []),
    buildExportSection(data.exportBatches || []),
    buildAlertsBottlenecksSection(alerts, bottleneckPayload),
    buildTasksRisksSection(data.tasks || [], data.risks || []),
  ];

  return {
    manual: serializeManual(manual),
    project: serializeManualProject(manual?.project || data.project),
    summary: buildManualOverviewSummary({ ...data, now }, sections),
    sections,
    relatedLinks: [
      { label: "进料加工手册", route: "manuals" },
      { label: "海关资料包", route: "customs-package" },
      { label: "卡点管理", route: "bottlenecks" },
      { label: "业务异常提醒", route: "p1-alerts" },
      { label: "手册余额", route: "p1-manual-balances" },
      { label: "库存流水", route: "p1-inventory-movements" },
    ],
    boundaryNote: MANUAL_OVERVIEW_BOUNDARY_NOTE,
    generatedAt: now.toISOString(),
  };
}

async function loadManualOverviewData(query) {
  const customsPackageData = await loadCustomsPackageData({
    manualId: query.manualId,
    projectId: query.projectId,
    includeInactive: query.includeInactive,
    onlyOfficial: false,
    onlySubmittedToCustoms: false,
  });
  validateManualOverviewManual(customsPackageData.manual, query);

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
      include: { material: true, productItem: true },
      orderBy: { movementAt: "desc" },
      take: query.movementLimit,
    }),
    loadAlertData(),
    loadBottleneckData({ manualId: query.manualId, projectId: query.projectId }),
  ]);

  const now = new Date();
  const alerts = buildAlertsFromData(alertData)
    .filter((alert) => alert.manualId === query.manualId);
  const bottleneckPayload = buildBottleneckPayload(
    bottleneckData,
    { manualId: query.manualId, projectId: query.projectId, status: "all", limit: query.bottleneckLimit },
    now,
  );

  return {
    ...customsPackageData,
    balanceItems,
    importBatches,
    inventoryMovements,
    customsPackage: buildCustomsPackageFromData(customsPackageData),
    alerts,
    bottleneckPayload,
    movementLimit: query.movementLimit,
    alertLimit: query.alertLimit,
    bottleneckLimit: query.bottleneckLimit,
    now,
  };
}

async function getManualOverview(req, res, url) {
  await requireLogin(req);
  const query = normalizeManualOverviewQuery(url);
  const data = await loadManualOverviewData(query);
  ok(res, buildManualOverviewFromData(data));
}

async function handleManualOverviewApi(req, res, path, url, readJson, apiPrefix) {
  void readJson;
  if (path !== `${apiPrefix}/p1/manual-overview`) return false;
  if (req.method === "GET") return getManualOverview(req, res, url);
  throw businessError("方法不允许。", "METHOD_NOT_ALLOWED", 405);
}

module.exports = {
  MANUAL_OVERVIEW_BOUNDARY_NOTE,
  MANUAL_OVERVIEW_SECTION_KEYS,
  buildManualOverviewFromData,
  handleManualOverviewApi,
  loadManualOverviewData,
  normalizeManualOverviewQuery,
  validateManualOverviewManual,
};
