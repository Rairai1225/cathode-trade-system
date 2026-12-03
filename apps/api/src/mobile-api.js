const { prisma } = require("./db");
const { fail, sendJson } = require("./response");
const { decimalToNumber, requireLogin } = require("./p1-quantity-utils");
const { buildAlertsFromData, loadAlertData } = require("./p1-alerts-api");

const MOBILE_TIMEZONE = "Asia/Tokyo";
const MOBILE_VERSION = "mobile-api-v1";

const PROGRESS_NODE_DEFINITIONS = [
  {
    nodeCode: "import_arrival",
    nodeName: "进口到货",
    department: "purchase",
    departmentLabel: "采购",
    owner: "采购/关务",
    ownerRole: "purchase",
    sortOrder: 1,
  },
  {
    nodeCode: "inbound",
    nodeName: "入库",
    department: "warehouse",
    departmentLabel: "仓储",
    owner: "仓储",
    ownerRole: "warehouse",
    sortOrder: 2,
  },
  {
    nodeCode: "outsource_to_partner",
    nodeName: "外发委外工厂",
    department: "production",
    departmentLabel: "生产",
    owner: "生产",
    ownerRole: "production",
    sortOrder: 3,
  },
  {
    nodeCode: "precursor_return",
    nodeName: "返还前驱体",
    department: "production",
    departmentLabel: "生产",
    owner: "生产",
    ownerRole: "production",
    sortOrder: 4,
  },
  {
    nodeCode: "operator_production",
    nodeName: "运营工厂生产",
    department: "production",
    departmentLabel: "生产",
    owner: "生产",
    ownerRole: "production",
    sortOrder: 5,
  },
  {
    nodeCode: "finished_goods_inbound",
    nodeName: "成品入库",
    department: "warehouse",
    departmentLabel: "仓储",
    owner: "仓储/生产",
    ownerRole: "warehouse",
    sortOrder: 6,
  },
  {
    nodeCode: "export_shipment",
    nodeName: "出口发运",
    department: "customs",
    departmentLabel: "关务",
    owner: "关务/销售",
    ownerRole: "customs",
    sortOrder: 7,
  },
];

const STATUS_LABELS = {
  normal: "正常",
  warning: "预警",
  danger: "异常",
  pending: "待处理",
  processing: "进行中",
  completed: "已完成",
  overdue: "已超期",
  blocked: "受阻",
  draft: "待完善",
};

const RISK_LEVEL_LABELS = {
  P0: "立即处理",
  P1: "本周处理",
  P2: "持续跟踪",
  P3: "普通提示",
};

const DEPARTMENT_LABELS = {
  executive: "公司领导",
  coordinator: "项目负责人",
  sales: "销售",
  purchase: "采购",
  warehouse: "仓储",
  production: "生产",
  customs: "关务",
  finance: "财务",
  quality: "品质",
  project: "项目管理",
};

const CLOSED_STATUSES = ["已完成", "取消", "已取消", "关闭", "已关闭", "已处理", "已缓解"];
const COMPLETED_DOCUMENT_STATUSES = ["已完成", "已提交", "已确认", "已齐全", "不适用"];

const TODO_SOURCE_LABELS = {
  task: "任务",
  risk: "风险",
  alert: "系统预警",
  manual_document: "资料缺口",
  progress_node: "业务节点",
};

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toIso(value, fallback) {
  const date = toDate(value) || toDate(fallback) || new Date();
  return date.toISOString();
}

function toDateOnly(value) {
  const date = toDate(value);
  return date ? date.toISOString().slice(0, 10) : "";
}

function toNumber(value) {
  const number = decimalToNumber(value);
  return Number.isFinite(number) ? number : 0;
}

function sum(items = [], field) {
  return (items || []).reduce((total, item) => total + toNumber(item?.[field]), 0);
}

function latestDate(items = [], fallback = new Date()) {
  const dates = (items || [])
    .flatMap((item) => [item?.updatedAt, item?.createdAt, item?.detectedAt, item?.lastCalculatedAt])
    .map(toDate)
    .filter(Boolean);
  if (!dates.length) return toIso(fallback);
  return new Date(Math.max(...dates.map((date) => date.getTime()))).toISOString();
}

function isClosedStatus(status) {
  return CLOSED_STATUSES.some((closed) => String(status || "").includes(closed));
}

function isOverdueDate(value, status, now = new Date()) {
  const date = toDate(value);
  return Boolean(date && date < now && !isClosedStatus(status));
}

function isDueWithinWeek(value, status, now = new Date()) {
  const date = toDate(value);
  if (!date || isClosedStatus(status)) return false;
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  return date >= now && date <= end;
}

function getStatusLabel(status) {
  return STATUS_LABELS[status] || "待确认";
}

function getDepartmentLabel(department) {
  return DEPARTMENT_LABELS[department] || DEPARTMENT_LABELS.project;
}

function getLevelLabel(level) {
  return RISK_LEVEL_LABELS[level] || RISK_LEVEL_LABELS.P3;
}

function createEmptyNode(definition, generatedAt) {
  return {
    ...definition,
    status: "draft",
    statusLabel: getStatusLabel("draft"),
    batchCount: 0,
    quantity: 0,
    unit: "",
    summary: `${definition.nodeName}暂无可汇总记录。`,
    impact: "当前节点数据来源待后续业务记录补齐。",
    suggestedAction: "保持主系统记录完整，后续由只读接口自动汇总。",
    isCurrent: false,
    updatedAt: toIso(generatedAt),
  };
}

function mapRiskLevel(value) {
  const text = String(value || "").toLowerCase();
  if (/p0|高|严重|high/.test(text)) return "P0";
  if (/p1|中|medium/.test(text)) return "P1";
  if (/p2|低|low/.test(text)) return "P2";
  if (/p3|普通|提示/.test(text)) return "P3";
  return "P3";
}

function getRelatedNodeFromText(...values) {
  const text = values.filter(Boolean).join(" ");
  if (/进口|报关到货|import/i.test(text)) return "import_arrival";
  if (/入库|inventory|inbound/i.test(text)) return "inbound";
  if (/外发|outsource|issue/i.test(text)) return "outsource_to_partner";
  if (/返还|return/i.test(text)) return "precursor_return";
  if (/生产|production/i.test(text)) return "operator_production";
  if (/成品/.test(text)) return "finished_goods_inbound";
  if (/出口|发运|export/i.test(text)) return "export_shipment";
  return "";
}

function getRelatedNodeLabel(nodeCode) {
  return PROGRESS_NODE_DEFINITIONS.find((node) => node.nodeCode === nodeCode)?.nodeName || "";
}

function getDepartmentFromText(...values) {
  const text = values.filter(Boolean).join(" ");
  if (/销售|出口|发运/.test(text)) return "sales";
  if (/采购|进口|供应/.test(text)) return "purchase";
  if (/仓储|库存|入库|出库/.test(text)) return "warehouse";
  if (/外发|返还|生产/.test(text)) return "production";
  if (/关务|报关|手册|资料|单证|海关/.test(text)) return "customs";
  if (/财务|余额|结算/.test(text)) return "finance";
  if (/品质|质量|不合格/.test(text)) return "quality";
  return "project";
}

function getNodeByCode(nodes, code) {
  return nodes.find((node) => node.nodeCode === code);
}

function updateCurrentNode(nodes) {
  const current =
    nodes.find((node) => ["blocked", "warning", "overdue"].includes(node.status)) ||
    nodes.find((node) => node.status === "processing") ||
    nodes.find((node) => node.status === "pending") ||
    nodes.find((node) => node.status === "draft") ||
    nodes[nodes.length - 1];

  return nodes.map((node) => ({
    ...node,
    isCurrent: Boolean(current && node.nodeCode === current.nodeCode),
  }));
}

function buildImportArrivalNode(sourceData) {
  const def = PROGRESS_NODE_DEFINITIONS[0];
  const imports = sourceData.importBatches || [];
  if (!imports.length) return createEmptyNode(def, sourceData.generatedAt);

  const declaredQuantity = sum(imports, "declaredQuantity");
  const plannedQuantity = sum(imports, "plannedQuantity");
  const completed = imports.filter((item) => /已报关|已到货|已入库|完成/.test(String(item.status || item.inboundStatus || ""))).length;
  const status = completed > 0 ? "completed" : "processing";
  const unit = imports.find((item) => item.unit)?.unit || "";
  return {
    ...def,
    status,
    statusLabel: getStatusLabel(status),
    batchCount: imports.length,
    quantity: declaredQuantity || plannedQuantity,
    unit,
    summary: `已汇总 ${imports.length} 个进口批次，报关数量 ${declaredQuantity || 0}${unit || ""}。`,
    impact: "进口到货数据用于判断后续入库、外发和手册余额基础。",
    suggestedAction: status === "completed" ? "持续关注入库和资料归档状态。" : "确认预计到货和报关进度。",
    isCurrent: false,
    updatedAt: latestDate(imports, sourceData.generatedAt),
  };
}

function buildInboundNode(sourceData) {
  const def = PROGRESS_NODE_DEFINITIONS[1];
  const imports = sourceData.importBatches || [];
  const inboundQuantity = sum(imports, "inboundQuantity");
  const declaredQuantity = sum(imports, "declaredQuantity");
  if (!imports.length && inboundQuantity === 0) return createEmptyNode(def, sourceData.generatedAt);

  const unit = imports.find((item) => item.unit)?.unit || "";
  let status = "processing";
  if (declaredQuantity > 0 && inboundQuantity >= declaredQuantity) status = "completed";
  if (inboundQuantity === 0) status = "pending";

  return {
    ...def,
    status,
    statusLabel: getStatusLabel(status),
    batchCount: imports.length,
    quantity: inboundQuantity,
    unit,
    summary: `当前入库数量 ${inboundQuantity}${unit || ""}，对应进口批次 ${imports.length} 个。`,
    impact: inboundQuantity < declaredQuantity ? "入库未完成可能影响后续外发和生产领用。" : "入库记录已形成后续链路基础。",
    suggestedAction: inboundQuantity < declaredQuantity ? "确认未入库数量和仓储记录。" : "持续核对库存流水和手册余额。",
    isCurrent: false,
    updatedAt: latestDate(imports, sourceData.generatedAt),
  };
}

function buildOutsourceIssueNode(sourceData) {
  const def = PROGRESS_NODE_DEFINITIONS[2];
  const orders = sourceData.outsourcingOrders || [];
  if (!orders.length) return createEmptyNode(def, sourceData.generatedAt);

  const issueItems = orders.flatMap((order) => order.issueItems || []);
  const issuedQuantity = sum(issueItems, "issueQuantity");
  const unit = issueItems.find((item) => item.unit)?.unit || "";
  const confirmed = issueItems.filter((item) => item.inventoryMovementId).length;
  const status = confirmed > 0 ? "completed" : "processing";
  return {
    ...def,
    status,
    statusLabel: getStatusLabel(status),
    batchCount: orders.length,
    quantity: issuedQuantity,
    unit,
    summary: `已汇总 ${orders.length} 个外发单，外发数量 ${issuedQuantity}${unit || ""}。`,
    impact: "外发数量决定返还和后续生产衔接。",
    suggestedAction: confirmed > 0 ? "持续关注返还计划。" : "确认外发出库记录和加工方接收状态。",
    isCurrent: false,
    updatedAt: latestDate([...orders, ...issueItems], sourceData.generatedAt),
  };
}

function buildPrecursorReturnNode(sourceData) {
  const def = PROGRESS_NODE_DEFINITIONS[3];
  const orders = sourceData.outsourcingOrders || [];
  if (!orders.length) return createEmptyNode(def, sourceData.generatedAt);

  const issueItems = orders.flatMap((order) => order.issueItems || []);
  const returnItems = orders.flatMap((order) => order.returnItems || []);
  const issuedQuantity = sum(issueItems, "issueQuantity");
  const returnedQuantity = sum(returnItems, "returnQuantity");
  const overdue = orders.some((order) => isOverdueDate(order.expectedReturnDate, order.status, sourceData.generatedAt));
  const unit = returnItems.find((item) => item.unit)?.unit || issueItems.find((item) => item.unit)?.unit || "";
  let status = "processing";
  if (issuedQuantity > 0 && returnedQuantity >= issuedQuantity) status = "completed";
  if (overdue && returnedQuantity < issuedQuantity) status = "warning";
  if (returnedQuantity === 0 && issuedQuantity > 0) status = overdue ? "warning" : "pending";

  return {
    ...def,
    status,
    statusLabel: getStatusLabel(status),
    batchCount: orders.length,
    quantity: returnedQuantity,
    unit,
    summary: `已返还 ${returnedQuantity}${unit || ""}，外发数量 ${issuedQuantity}${unit || ""}。`,
    impact: returnedQuantity < issuedQuantity ? "返还不足可能影响运营工厂生产衔接。" : "返还数量已覆盖外发数量。",
    suggestedAction: returnedQuantity < issuedQuantity ? "确认预计返还时间和差异原因。" : "关注返还入库资料闭环。",
    isCurrent: false,
    updatedAt: latestDate([...orders, ...returnItems], sourceData.generatedAt),
  };
}

function buildProductionNode(sourceData) {
  const def = PROGRESS_NODE_DEFINITIONS[4];
  const records = sourceData.productionRecords || [];
  if (!records.length) return createEmptyNode(def, sourceData.generatedAt);

  const inputItems = records.flatMap((record) => record.inputItems || []);
  const outputItems = records.flatMap((record) => record.outputItems || []);
  const inputQuantity = sum(inputItems, "inputQuantity");
  const outputQuantity = sum(outputItems, "outputQuantity");
  const unit = outputItems.find((item) => item.unit)?.unit || inputItems.find((item) => item.unit)?.unit || "";
  const completed = records.filter((record) => /已确认|完成/.test(String(record.customsConfirmStatus || record.status || ""))).length;
  let status = completed === records.length ? "completed" : "processing";
  if (inputQuantity > outputQuantity && outputQuantity > 0) status = "warning";

  return {
    ...def,
    status,
    statusLabel: getStatusLabel(status),
    batchCount: records.length,
    quantity: outputQuantity,
    unit,
    summary: `已汇总 ${records.length} 个生产记录，产出 ${outputQuantity}${unit || ""}。`,
    impact: inputQuantity > outputQuantity ? "投入产出存在差异，需关注生产记录和损耗说明。" : "生产记录用于承接返还和成品入库。",
    suggestedAction: inputQuantity > outputQuantity ? "确认生产差异和关务确认状态。" : "持续关注成品入库和出口衔接。",
    isCurrent: false,
    updatedAt: latestDate([...records, ...inputItems, ...outputItems], sourceData.generatedAt),
  };
}

function buildFinishedGoodsInboundNode(sourceData) {
  const def = PROGRESS_NODE_DEFINITIONS[5];
  const records = sourceData.productionRecords || [];
  const outputItems = records.flatMap((record) => record.outputItems || []);
  if (!records.length && !outputItems.length) return createEmptyNode(def, sourceData.generatedAt);

  const outputQuantity = sum(outputItems, "outputQuantity");
  const inboundQuantity = sum(outputItems.filter((item) => item.inventoryMovementId), "outputQuantity");
  const unit = outputItems.find((item) => item.unit)?.unit || "";
  let status = "pending";
  if (inboundQuantity > 0 && inboundQuantity >= outputQuantity) status = "completed";
  else if (inboundQuantity > 0) status = "processing";

  return {
    ...def,
    status,
    statusLabel: getStatusLabel(status),
    batchCount: records.length,
    quantity: inboundQuantity,
    unit,
    summary: `成品入库 ${inboundQuantity}${unit || ""}，生产产出 ${outputQuantity}${unit || ""}。`,
    impact: inboundQuantity < outputQuantity ? "成品未完全入库可能影响出口发运。" : "成品入库记录已支撑出口节点。",
    suggestedAction: inboundQuantity < outputQuantity ? "确认成品入库记录和库存流水。" : "关注出口批次和发运资料。",
    isCurrent: false,
    updatedAt: latestDate([...records, ...outputItems], sourceData.generatedAt),
  };
}

function buildExportShipmentNode(sourceData) {
  const def = PROGRESS_NODE_DEFINITIONS[6];
  const batches = sourceData.exportBatches || [];
  if (!batches.length) return createEmptyNode(def, sourceData.generatedAt);

  const items = batches.flatMap((batch) => batch.items || []);
  const exportQuantity = sum(items, "exportQuantity");
  const unit = items.find((item) => item.unit)?.unit || "";
  const outboundCount = items.filter((item) => item.inventoryMovementId).length;
  let status = "pending";
  if (batches.some((batch) => /已出口|已发运/.test(String(batch.exportStatus || "")))) status = "completed";
  else if (outboundCount > 0 || batches.some((batch) => /已出库/.test(String(batch.exportStatus || "")))) status = "processing";
  if (batches.some((batch) => /待准备|待报关/.test(`${batch.documentStatus || ""}${batch.customsDeclarationStatus || ""}`))) {
    status = status === "completed" ? status : "warning";
  }

  return {
    ...def,
    status,
    statusLabel: getStatusLabel(status),
    batchCount: batches.length,
    quantity: exportQuantity,
    unit,
    summary: `已汇总 ${batches.length} 个出口批次，出口数量 ${exportQuantity}${unit || ""}。`,
    impact: status === "warning" ? "出口资料或报关状态仍需关注。" : "出口发运状态用于判断交付风险。",
    suggestedAction: status === "warning" ? "确认报关资料和发运计划。" : "持续关注出口放行和资料归档。",
    isCurrent: false,
    updatedAt: latestDate([...batches, ...items], sourceData.generatedAt),
  };
}

function buildMobileProgressFromSourceData(sourceData = {}) {
  const generatedAt = sourceData.generatedAt || new Date();
  const nodes = updateCurrentNode([
    buildImportArrivalNode({ ...sourceData, generatedAt }),
    buildInboundNode({ ...sourceData, generatedAt }),
    buildOutsourceIssueNode({ ...sourceData, generatedAt }),
    buildPrecursorReturnNode({ ...sourceData, generatedAt }),
    buildProductionNode({ ...sourceData, generatedAt }),
    buildFinishedGoodsInboundNode({ ...sourceData, generatedAt }),
    buildExportShipmentNode({ ...sourceData, generatedAt }),
  ]);
  const completedCount = nodes.filter((node) => node.status === "completed").length;
  const processingCount = nodes.filter((node) => node.status === "processing").length;
  const warningCount = nodes.filter((node) => node.status === "warning" || node.status === "overdue").length;
  const blockedCount = nodes.filter((node) => node.status === "blocked").length;
  const currentNode = nodes.find((node) => node.isCurrent) || nodes[0];
  const status = blockedCount > 0 ? "blocked" : warningCount > 0 ? "warning" : completedCount === nodes.length ? "completed" : "processing";

  return {
    title: "进料加工主链路",
    status,
    statusLabel: getStatusLabel(status),
    summary:
      status === "warning"
        ? `当前主链路推进中，${currentNode.nodeName}节点需关注。`
        : `当前主链路已完成 ${completedCount}/${nodes.length} 个节点。`,
    currentNodeCode: currentNode.nodeCode,
    completedCount,
    processingCount,
    warningCount,
    blockedCount,
    nodes,
    updatedAt: latestDate(nodes, generatedAt),
  };
}

function serializeRiskItem(item, now = new Date(), sortOrder = 0) {
  const level = mapRiskLevel(item.riskLevel);
  const relatedNode = getRelatedNodeFromText(item.relatedEntityType, item.riskType, item.title, item.description);
  const department = getDepartmentFromText(item.riskType, item.title, item.description);
  const isOverdue = isOverdueDate(item.requiredResolutionDate, item.status, now);
  const status = isClosedStatus(item.status) ? "completed" : isOverdue ? "overdue" : "warning";

  return {
    id: item.id,
    title: item.title || "未命名风险",
    status,
    statusLabel: getStatusLabel(status),
    level,
    levelLabel: RISK_LEVEL_LABELS[level],
    type: item.riskType || "general",
    typeLabel: item.riskType || "普通风险",
    department,
    departmentLabel: getDepartmentLabel(department),
    owner: item.owner?.name || "责任人待确认",
    ownerRole: department,
    dueDate: toDateOnly(item.requiredResolutionDate),
    isOverdue,
    manualNo: "",
    batchNo: "",
    relatedNode,
    relatedNodeLabel: getRelatedNodeLabel(relatedNode),
    summary: item.description || item.remark || "主系统风险事项。",
    impact: isOverdue ? "已超过要求处理日期，可能影响项目推进。" : "需按风险等级持续跟踪。",
    suggestedAction: item.mitigationAction || "确认责任部门、处理计划和预计完成时间。",
    needExecutiveAttention: ["P0", "P1"].includes(level) || isOverdue,
    isExecutiveConcern: ["P0", "P1"].includes(level) || isOverdue,
    sortOrder,
    updatedAt: toIso(item.updatedAt || item.discoveredAt, now),
  };
}

function serializeAlertRisk(alert, now = new Date(), sortOrder = 0) {
  const level = mapRiskLevel(alert.alertLevel);
  const relatedNode = getRelatedNodeFromText(alert.sourceModule, alert.alertType, alert.title, alert.description);
  const department = getDepartmentFromText(alert.sourceModule, alert.alertType, alert.title);
  const status = level === "P0" ? "warning" : "pending";

  return {
    id: alert.id,
    title: alert.title || alert.alertType || "系统预警",
    status,
    statusLabel: getStatusLabel(status),
    level,
    levelLabel: RISK_LEVEL_LABELS[level],
    type: alert.alertType || "system_alert",
    typeLabel: alert.alertType || "系统预警",
    department,
    departmentLabel: getDepartmentLabel(department),
    owner: getDepartmentLabel(department),
    ownerRole: department,
    dueDate: "",
    isOverdue: false,
    manualNo: alert.manualNo || "",
    batchNo: alert.sourceNo || "",
    relatedNode,
    relatedNodeLabel: getRelatedNodeLabel(relatedNode),
    summary: alert.description || "系统根据现有数据生成的只读预警。",
    impact: alert.quantityInfo || "可能影响手册、库存、资料或出口节点。",
    suggestedAction: alert.suggestion || "请回到主系统核对相关记录。",
    needExecutiveAttention: ["P0", "P1"].includes(level),
    isExecutiveConcern: ["P0", "P1"].includes(level),
    sortOrder,
    updatedAt: toIso(alert.detectedAt, now),
  };
}

function sortMobileRisks(a, b) {
  const levelOrder = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (levelOrder[a.level] !== levelOrder[b.level]) return levelOrder[a.level] - levelOrder[b.level];
  if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
  return String(b.updatedAt).localeCompare(String(a.updatedAt));
}

function buildRiskSummary(risks = []) {
  const levelCounts = { P0: 0, P1: 0, P2: 0, P3: 0 };
  for (const risk of risks) {
    levelCounts[risk.level] += 1;
  }

  return {
    total: risks.length,
    p0: levelCounts.P0,
    p1: levelCounts.P1,
    p2: levelCounts.P2,
    p3: levelCounts.P3,
    overdue: risks.filter((risk) => risk.isOverdue).length,
    executiveConcern: risks.filter((risk) => risk.needExecutiveAttention).length,
    updatedAt: latestDate(risks),
  };
}

function buildLevelSummary(risks = []) {
  const summary = buildRiskSummary(risks);
  return ["P0", "P1", "P2", "P3"].map((level) => ({
    level,
    levelLabel: RISK_LEVEL_LABELS[level],
    count: summary[level.toLowerCase()],
    needExecutiveAttention: level === "P0" || level === "P1",
  }));
}

function buildTypeSummary(risks = []) {
  const groups = new Map();
  for (const risk of risks) {
    const key = risk.typeLabel || risk.type || "普通风险";
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  return Array.from(groups.entries())
    .map(([typeLabel, count]) => ({ type: typeLabel, typeLabel, count }))
    .sort((a, b) => b.count - a.count);
}

function buildMobileRisksFromSourceData(sourceData = {}) {
  const now = sourceData.generatedAt || new Date();
  const riskItems = (sourceData.risks || []).map((item, index) => serializeRiskItem(item, now, index + 1));
  const alertRisks = (sourceData.alerts || []).map((item, index) => serializeAlertRisk(item, now, riskItems.length + index + 1));
  const risks = [...riskItems, ...alertRisks]
    .filter((risk) => !isClosedStatus(risk.statusLabel))
    .sort(sortMobileRisks)
    .map((risk, index) => ({ ...risk, sortOrder: index + 1 }));
  const topRisks = risks
    .filter((risk) => risk.needExecutiveAttention || risk.isOverdue)
    .slice(0, 5);

  return {
    riskSummary: buildRiskSummary(risks),
    levelSummary: buildLevelSummary(risks),
    typeSummary: buildTypeSummary(risks),
    topRisks,
    risks,
    updatedAt: latestDate(risks, now),
  };
}

function buildTodoItem({
  sourceKey,
  sourceType,
  id,
  title,
  status,
  level,
  department,
  owner,
  ownerRole,
  dueDate,
  relatedNode,
  manualNo,
  batchNo,
  summary,
  impact,
  suggestedAction,
  updatedAt,
  now,
}) {
  const normalizedLevel = level || "P3";
  const normalizedStatus = status || "pending";
  const normalizedDepartment = department || "project";
  const normalizedRelatedNode = relatedNode || "";
  const isOverdue = isOverdueDate(dueDate, normalizedStatus, now);
  const isDueThisWeek = isDueWithinWeek(dueDate, normalizedStatus, now);

  return {
    id,
    sourceKey,
    sourceType,
    sourceLabel: TODO_SOURCE_LABELS[sourceType] || "待办来源",
    title: title || "未命名待办",
    status: isOverdue ? "overdue" : normalizedStatus,
    statusLabel: getStatusLabel(isOverdue ? "overdue" : normalizedStatus),
    level: normalizedLevel,
    levelLabel: getLevelLabel(normalizedLevel),
    department: normalizedDepartment,
    departmentLabel: getDepartmentLabel(normalizedDepartment),
    owner: owner || getDepartmentLabel(normalizedDepartment),
    ownerRole: ownerRole || normalizedDepartment,
    dueDate: toDateOnly(dueDate),
    isOverdue,
    isDueThisWeek,
    relatedNode: normalizedRelatedNode,
    relatedNodeLabel: getRelatedNodeLabel(normalizedRelatedNode),
    manualNo: manualNo || "",
    batchNo: batchNo || "",
    summary: summary || "主系统待办式摘要。",
    impact: impact || "请按移动端提示回到主系统核对相关记录。",
    suggestedAction: suggestedAction || "确认责任部门、处理计划和预计完成时间。",
    needExecutiveAttention: ["P0", "P1"].includes(normalizedLevel) || isOverdue,
    updatedAt: toIso(updatedAt, now),
  };
}

function taskToTodo(task, now) {
  const relatedNode = getRelatedNodeFromText(task.relatedEntityType, task.taskType, task.title);
  const department = getDepartmentFromText(task.taskType, task.title, task.relatedEntityType);
  const level = mapRiskLevel(task.priority);
  const sourceKey = task.relatedEntityType === "risk" && task.relatedEntityId
    ? `risk:${task.relatedEntityId}`
    : `task:${task.id}`;

  return buildTodoItem({
    sourceKey,
    sourceType: "task",
    id: task.id,
    title: task.title,
    status: isClosedStatus(task.status) ? "completed" : "pending",
    level,
    department,
    owner: task.assignee?.name || getDepartmentLabel(department),
    ownerRole: department,
    dueDate: task.dueDate,
    relatedNode,
    summary: task.taskType || task.remark || "主系统协同任务。",
    impact: isOverdueDate(task.dueDate, task.status, now) ? "已超过计划完成日期，可能影响项目推进。" : "需按责任部门跟进处理。",
    suggestedAction: task.completionNote || "请责任人回到主系统补充处理结果。",
    updatedAt: task.updatedAt,
    now,
  });
}

function riskToTodo(risk, now) {
  const item = serializeRiskItem(risk, now, 0);

  return buildTodoItem({
    sourceKey: `risk:${risk.id}`,
    sourceType: "risk",
    id: risk.id,
    title: risk.title,
    status: item.status === "completed" ? "completed" : item.isOverdue ? "overdue" : "pending",
    level: item.level,
    department: item.department,
    owner: item.owner,
    ownerRole: item.ownerRole,
    dueDate: risk.requiredResolutionDate,
    relatedNode: item.relatedNode,
    manualNo: item.manualNo,
    batchNo: item.batchNo,
    summary: item.summary,
    impact: item.impact,
    suggestedAction: item.suggestedAction,
    updatedAt: item.updatedAt,
    now,
  });
}

function alertToTodo(alert, now) {
  const risk = serializeAlertRisk(alert, now, 0);

  return buildTodoItem({
    sourceKey: `alert:${alert.id}`,
    sourceType: "alert",
    id: alert.id,
    title: risk.title,
    status: "pending",
    level: risk.level,
    department: risk.department,
    owner: risk.owner,
    ownerRole: risk.ownerRole,
    dueDate: "",
    relatedNode: risk.relatedNode,
    manualNo: risk.manualNo,
    batchNo: risk.batchNo,
    summary: risk.summary,
    impact: risk.impact,
    suggestedAction: risk.suggestedAction,
    updatedAt: risk.updatedAt,
    now,
  });
}

function documentToTodo(document, now) {
  const department = getDepartmentFromText(document.responsibleDepartment, document.documentCategory, document.documentName);
  const relatedNode = getRelatedNodeFromText(document.documentCategory, document.documentName);

  return buildTodoItem({
    sourceKey: `manual_document:${document.id}`,
    sourceType: "manual_document",
    id: document.id,
    title: document.documentName || "资料待补",
    status: isOverdueDate(document.deadline, document.preparationStatus, now) ? "overdue" : "pending",
    level: isOverdueDate(document.deadline, document.preparationStatus, now) ? "P1" : "P2",
    department,
    owner: document.responsibleUser?.name || document.responsibleDepartment || getDepartmentLabel(department),
    ownerRole: department,
    dueDate: document.deadline,
    relatedNode,
    manualNo: document.manual?.manualNo || "",
    batchNo: "",
    summary: `${document.documentCategory || "资料"}当前状态为${document.preparationStatus || "待确认"}。`,
    impact: "资料缺口可能影响内部资料完整性和后续人工复核。",
    suggestedAction: "请责任部门补齐资料状态，并在主系统维护附件台账。",
    updatedAt: document.updatedAt,
    now,
  });
}

function progressNodeToTodo(node, now) {
  const level = node.status === "blocked" || node.status === "overdue" ? "P1" : "P2";

  return buildTodoItem({
    sourceKey: `progress_node:${node.nodeCode}`,
    sourceType: "progress_node",
    id: node.nodeCode,
    title: `${node.nodeName}节点${node.statusLabel || "需关注"}`,
    status: node.status === "blocked" ? "blocked" : "pending",
    level,
    department: node.department,
    owner: node.owner,
    ownerRole: node.ownerRole,
    dueDate: "",
    relatedNode: node.nodeCode,
    manualNo: "",
    batchNo: "",
    summary: node.summary,
    impact: node.impact,
    suggestedAction: node.suggestedAction,
    updatedAt: node.updatedAt,
    now,
  });
}

function sortMobileTodos(a, b) {
  const levelOrder = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
  if (levelOrder[a.level] !== levelOrder[b.level]) return levelOrder[a.level] - levelOrder[b.level];
  if (a.isDueThisWeek !== b.isDueThisWeek) return a.isDueThisWeek ? -1 : 1;
  return String(b.updatedAt).localeCompare(String(a.updatedAt));
}

function dedupeTodos(items = []) {
  const seen = new Map();
  for (const item of items) {
    if (!item.sourceKey || !seen.has(item.sourceKey)) {
      seen.set(item.sourceKey || item.id, item);
      continue;
    }

    const existing = seen.get(item.sourceKey);
    const [preferred] = [existing, item].sort(sortMobileTodos);
    seen.set(item.sourceKey, preferred);
  }

  return Array.from(seen.values());
}

function buildDepartmentSummary(todos = []) {
  const groups = new Map();
  for (const todo of todos) {
    const key = todo.department || "project";
    const current = groups.get(key) || {
      department: key,
      departmentLabel: todo.departmentLabel || getDepartmentLabel(key),
      total: 0,
      overdue: 0,
      highPriority: 0,
    };
    current.total += 1;
    if (todo.isOverdue) current.overdue += 1;
    if (todo.level === "P0" || todo.level === "P1") current.highPriority += 1;
    groups.set(key, current);
  }

  return Array.from(groups.values()).sort((a, b) => b.highPriority - a.highPriority || b.overdue - a.overdue || b.total - a.total);
}

function buildMobileTodosFromSourceData(sourceData = {}) {
  const now = sourceData.generatedAt || new Date();
  const progress = buildMobileProgressFromSourceData(sourceData);
  const missingDocuments = (sourceData.manualDocuments || []).filter(
    (item) => item.isRequired !== false && !COMPLETED_DOCUMENT_STATUSES.includes(String(item.preparationStatus || "")),
  );
  const attentionNodes = progress.nodes.filter((node) => ["warning", "blocked", "overdue"].includes(node.status));
  const allTodos = dedupeTodos([
    ...(sourceData.tasks || []).filter((task) => !isClosedStatus(task.status)).map((task) => taskToTodo(task, now)),
    ...(sourceData.risks || []).filter((risk) => !isClosedStatus(risk.status)).map((risk) => riskToTodo(risk, now)),
    ...(sourceData.alerts || []).map((alert) => alertToTodo(alert, now)),
    ...missingDocuments.map((document) => documentToTodo(document, now)),
    ...attentionNodes.map((node) => progressNodeToTodo(node, now)),
  ])
    .sort(sortMobileTodos)
    .map((todo, index) => ({ ...todo, sortOrder: index + 1 }));

  const overdueTodos = allTodos.filter((todo) => todo.isOverdue).slice(0, 5);
  const weekDueTodos = allTodos.filter((todo) => todo.isDueThisWeek).slice(0, 5);
  const topTodos = allTodos.filter((todo) => todo.needExecutiveAttention || todo.isOverdue).slice(0, 5);

  return {
    todoSummary: {
      total: allTodos.length,
      overdue: allTodos.filter((todo) => todo.isOverdue).length,
      dueThisWeek: allTodos.filter((todo) => todo.isDueThisWeek).length,
      highPriority: allTodos.filter((todo) => todo.level === "P0" || todo.level === "P1").length,
      executiveConcern: allTodos.filter((todo) => todo.needExecutiveAttention).length,
      updatedAt: latestDate(allTodos, now),
    },
    departmentSummary: buildDepartmentSummary(allTodos),
    overdueTodos,
    weekDueTodos,
    topTodos,
    todos: allTodos,
    updatedAt: latestDate(allTodos, now),
  };
}

function createWeeklyItem({ id, title, summary, department, owner, relatedNode, level, suggestedAction, updatedAt }) {
  const normalizedDepartment = department || "project";
  const normalizedRelatedNode = relatedNode || "";
  const normalizedLevel = level || "P3";

  return {
    id,
    title,
    summary,
    department: normalizedDepartment,
    departmentLabel: getDepartmentLabel(normalizedDepartment),
    owner: owner || getDepartmentLabel(normalizedDepartment),
    relatedNode: normalizedRelatedNode,
    relatedNodeLabel: getRelatedNodeLabel(normalizedRelatedNode),
    level: normalizedLevel,
    levelLabel: getLevelLabel(normalizedLevel),
    suggestedAction,
    updatedAt: toIso(updatedAt),
  };
}

function buildMobileWeeklySummaryFromSourceData(sourceData = {}) {
  const now = sourceData.generatedAt || new Date();
  const progress = buildMobileProgressFromSourceData(sourceData);
  const risks = buildMobileRisksFromSourceData(sourceData);
  const todos = buildMobileTodosFromSourceData(sourceData);
  const completedItems = progress.nodes
    .filter((node) => node.status === "completed")
    .slice(0, 3)
    .map((node) =>
      createWeeklyItem({
        id: `completed:${node.nodeCode}`,
        title: `${node.nodeName}已完成`,
        summary: node.summary,
        department: node.department,
        owner: node.owner,
        relatedNode: node.nodeCode,
        level: "P3",
        suggestedAction: "持续维护后续节点资料和库存流水。",
        updatedAt: node.updatedAt,
      }),
    );
  const newRisks = risks.topRisks.slice(0, 3).map((risk) =>
    createWeeklyItem({
      id: `risk:${risk.id}`,
      title: risk.title,
      summary: risk.summary,
      department: risk.department,
      owner: risk.owner,
      relatedNode: risk.relatedNode,
      level: risk.level,
      suggestedAction: risk.suggestedAction,
      updatedAt: risk.updatedAt,
    }),
  );
  const nextWeekFocus = todos.topTodos.slice(0, 3).map((todo) =>
    createWeeklyItem({
      id: `focus:${todo.sourceKey}`,
      title: todo.title,
      summary: todo.summary,
      department: todo.department,
      owner: todo.owner,
      relatedNode: todo.relatedNode,
      level: todo.level,
      suggestedAction: todo.suggestedAction,
      updatedAt: todo.updatedAt,
    }),
  );
  const coordinationNeeds = todos.topTodos
    .filter((todo) => todo.needExecutiveAttention || todo.isOverdue)
    .slice(0, 3)
    .map((todo) =>
      createWeeklyItem({
        id: `coordination:${todo.sourceKey}`,
        title: todo.title,
        summary: todo.impact,
        department: todo.department,
        owner: todo.owner,
        relatedNode: todo.relatedNode,
        level: todo.level,
        suggestedAction: todo.suggestedAction,
        updatedAt: todo.updatedAt,
      }),
    );

  if (!nextWeekFocus.length && progress.currentNodeCode) {
    const currentNode = progress.nodes.find((node) => node.nodeCode === progress.currentNodeCode);
    if (currentNode) {
      nextWeekFocus.push(
        createWeeklyItem({
          id: `focus:${currentNode.nodeCode}`,
          title: `继续关注${currentNode.nodeName}`,
          summary: "内部管理摘要仅提示下周关注方向，不作为流程处理结果。",
          department: currentNode.department,
          owner: currentNode.owner,
          relatedNode: currentNode.nodeCode,
          level: "P3",
          suggestedAction: currentNode.suggestedAction,
          updatedAt: currentNode.updatedAt,
        }),
      );
    }
  }

  return {
    completedItems,
    newRisks,
    nextWeekFocus,
    coordinationNeeds,
    updatedAt: latestDate([...completedItems, ...newRisks, ...nextWeekFocus, ...coordinationNeeds], now),
  };
}

function isBalanceWarning(item) {
  return /超量|接近|异常|负|不足/.test(String(item.balanceStatus || "")) || toNumber(item.remainingQuantity) < 0 || toNumber(item.currentStockQuantity) < 0;
}

function buildBalanceDigest(title, items = [], generatedAt = new Date()) {
  const quantity = items.reduce((total, item) => total + toNumber(item.remainingQuantity), 0);
  const currentStockQuantity = items.reduce((total, item) => total + toNumber(item.currentStockQuantity), 0);

  return {
    title,
    quantity,
    unit: "单位",
    summary: `共 ${items.length} 个项目，剩余数量 ${quantity}，当前库存 ${currentStockQuantity}。该数据为内部管理摘要，正式口径以主系统和人工复核为准。`,
    updatedAt: latestDate(items, generatedAt),
  };
}

function buildMobileManualBalanceFromSourceData(sourceData = {}) {
  const generatedAt = sourceData.generatedAt || new Date();
  const manuals = sourceData.manuals || [];
  const balanceItems = sourceData.balanceItems || [];
  const materialItems = balanceItems.filter((item) => item.itemKind === "material");
  const productItems = balanceItems.filter((item) => item.itemKind === "product_item" || item.itemKind === "product");
  const warningItems = balanceItems.filter(isBalanceWarning);
  const status = warningItems.length ? "warning" : manuals.length || balanceItems.length ? "normal" : "draft";

  return {
    manualNo: manuals[0]?.manualNo || balanceItems[0]?.manual?.manualNo || "",
    status,
    statusLabel: getStatusLabel(status),
    bondedMaterialBalance: buildBalanceDigest("保税料件余额摘要", materialItems, generatedAt),
    finishedGoodsBalance: buildBalanceDigest("成品余额摘要", productItems, generatedAt),
    warningItems: warningItems.slice(0, 5).map((item, index) => ({
      id: item.id || `balance-warning-${index + 1}`,
      title: `${item.manual?.manualNo || manuals[0]?.manualNo || "手册"} ${item.balanceStatus || "余额需关注"}`,
      level: toNumber(item.remainingQuantity) < 0 || toNumber(item.currentStockQuantity) < 0 ? "P1" : "P2",
      levelLabel: getLevelLabel(toNumber(item.remainingQuantity) < 0 || toNumber(item.currentStockQuantity) < 0 ? "P1" : "P2"),
      summary: "该预警为内部管理摘要，请回到主系统核对手册、库存和业务流水。",
      impact: "可能影响内部项目监控和后续人工复核安排。",
      suggestedAction: "请关务、仓储或项目负责人复核相关业务记录。",
      updatedAt: toIso(item.updatedAt || item.lastCalculatedAt, generatedAt),
    })),
    updatedAt: latestDate([...manuals, ...balanceItems], generatedAt),
  };
}

function buildMobileDocumentsSummaryFromSourceData(sourceData = {}) {
  const generatedAt = sourceData.generatedAt || new Date();
  const docs = (sourceData.manualDocuments || []).filter((item) => item.isRequired !== false);
  const missingItems = docs.filter((item) => !COMPLETED_DOCUMENT_STATUSES.includes(String(item.preparationStatus || "")));
  const status = missingItems.length ? "warning" : docs.length ? "normal" : "draft";

  return {
    totalRequired: docs.length,
    completed: docs.length - missingItems.length,
    missing: missingItems.length,
    status,
    statusLabel: getStatusLabel(status),
    missingItems: missingItems.slice(0, 10).map((item) => {
      const department = getDepartmentFromText(item.responsibleDepartment, item.documentCategory, item.documentName);
      const relatedNode = getRelatedNodeFromText(item.documentCategory, item.documentName);

      return {
        id: item.id,
        title: item.documentName || "资料待补",
        type: item.documentCategory || "document",
        typeLabel: item.documentCategory || "资料",
        department,
        departmentLabel: item.responsibleDepartment || getDepartmentLabel(department),
        owner: item.responsibleUser?.name || item.responsibleDepartment || getDepartmentLabel(department),
        relatedNode,
        relatedNodeLabel: getRelatedNodeLabel(relatedNode),
        manualNo: item.manual?.manualNo || "",
        batchNo: "",
        summary: `当前资料状态为${item.preparationStatus || "待确认"}，仅展示资料完整性状态。`,
        suggestedAction: "请责任部门在主系统补齐资料状态并维护附件台账。",
        updatedAt: toIso(item.updatedAt, generatedAt),
      };
    }),
    updatedAt: latestDate(docs, generatedAt),
  };
}

function buildTodoSummary(sourceData = {}) {
  const now = sourceData.generatedAt || new Date();
  const tasks = sourceData.tasks || [];
  const openTasks = tasks.filter((task) => !isClosedStatus(task.status));
  return {
    total: openTasks.length,
    overdue: openTasks.filter((task) => isOverdueDate(task.dueDate, task.status, now)).length,
    highPriority: openTasks.filter((task) => mapRiskLevel(task.priority) === "P0").length,
    updatedAt: latestDate(tasks, now),
  };
}

function buildManualBalanceSummary(sourceData = {}) {
  const manuals = sourceData.manuals || [];
  const balanceItems = sourceData.balanceItems || [];
  const warningItems = balanceItems.filter((item) => /超量|接近|异常|负/.test(String(item.balanceStatus || "")));
  const materialItems = balanceItems.filter((item) => item.itemKind === "material");
  const productItems = balanceItems.filter((item) => item.itemKind === "product_item");
  const status = warningItems.length ? "warning" : manuals.length ? "normal" : "draft";

  return {
    manualNo: manuals[0]?.manualNo || balanceItems[0]?.manual?.manualNo || "",
    manualCount: manuals.length,
    status,
    statusLabel: getStatusLabel(status),
    bondedMaterialBalance: {
      itemCount: materialItems.length,
      remainingQuantity: materialItems.reduce((total, item) => total + toNumber(item.remainingQuantity), 0),
      currentStockQuantity: materialItems.reduce((total, item) => total + toNumber(item.currentStockQuantity), 0),
    },
    finishedGoodsBalance: {
      itemCount: productItems.length,
      remainingQuantity: productItems.reduce((total, item) => total + toNumber(item.remainingQuantity), 0),
      currentStockQuantity: productItems.reduce((total, item) => total + toNumber(item.currentStockQuantity), 0),
    },
    warningItems: warningItems.slice(0, 3).map((item) => ({
      id: item.id,
      title: `${item.manual?.manualNo || "手册"} 余额${item.balanceStatus || "需关注"}`,
      status: "warning",
      statusLabel: getStatusLabel("warning"),
      summary: "手册余额摘要仅用于内部管理监控，不作为正式海关结论。",
      updatedAt: toIso(item.updatedAt || item.lastCalculatedAt, sourceData.generatedAt),
    })),
    updatedAt: latestDate([...manuals, ...balanceItems], sourceData.generatedAt),
  };
}

function buildDocumentsSummary(sourceData = {}) {
  const docs = (sourceData.manualDocuments || []).filter((item) => item.isRequired !== false);
  const completedStatuses = ["已完成", "已提交", "已确认", "已齐全", "不适用"];
  const missingItems = docs.filter((item) => !completedStatuses.includes(String(item.preparationStatus || "")));

  return {
    totalRequired: docs.length,
    completed: docs.length - missingItems.length,
    missing: missingItems.length,
    status: missingItems.length ? "warning" : docs.length ? "normal" : "draft",
    statusLabel: getStatusLabel(missingItems.length ? "warning" : docs.length ? "normal" : "draft"),
    missingItems: missingItems.slice(0, 5).map((item) => ({
      id: item.id,
      title: item.documentName,
      department: getDepartmentFromText(item.responsibleDepartment, item.documentCategory, item.documentName),
      departmentLabel: item.responsibleDepartment || getDepartmentLabel("customs"),
      updatedAt: toIso(item.updatedAt, sourceData.generatedAt),
    })),
    updatedAt: latestDate(docs, sourceData.generatedAt),
  };
}

function buildKeyMetrics({ risksPayload, todoSummary, manualBalanceSummary, progressPayload, documentsSummary }) {
  const p0p1 = risksPayload.riskSummary.p0 + risksPayload.riskSummary.p1;
  return [
    {
      id: "risk_total",
      title: "当前风险",
      value: risksPayload.riskSummary.total,
      unit: "项",
      status: risksPayload.riskSummary.total ? "warning" : "normal",
      statusLabel: risksPayload.riskSummary.total ? "需关注" : "正常",
      summary: "来自风险台账和系统预警的只读汇总。",
    },
    {
      id: "p0_p1_risks",
      title: "P0/P1 风险",
      value: p0p1,
      unit: "项",
      status: p0p1 ? "danger" : "normal",
      statusLabel: p0p1 ? "需优先关注" : "正常",
      summary: "P0/P1 风险建议优先协调。",
    },
    {
      id: "overdue_todos",
      title: "超期待办",
      value: todoSummary.overdue,
      unit: "项",
      status: todoSummary.overdue ? "warning" : "normal",
      statusLabel: todoSummary.overdue ? "已超期" : "正常",
      summary: "W10 先返回任务摘要，W12 继续完善待办接口。",
    },
    {
      id: "manual_status",
      title: "手册状态",
      value: manualBalanceSummary.manualCount,
      unit: "本",
      status: manualBalanceSummary.status,
      statusLabel: manualBalanceSummary.statusLabel,
      summary: "手册余额为内部管理摘要，不代表正式海关结论。",
    },
    {
      id: "progress_completed",
      title: "主链路完成",
      value: progressPayload.completedCount,
      unit: `/ ${progressPayload.nodes.length} 节点`,
      status: progressPayload.status,
      statusLabel: progressPayload.statusLabel,
      summary: "按 7 个固定节点汇总。",
    },
    {
      id: "missing_documents",
      title: "资料缺失",
      value: documentsSummary.missing,
      unit: "项",
      status: documentsSummary.missing ? "warning" : documentsSummary.status,
      statusLabel: documentsSummary.missing ? "需补齐" : documentsSummary.statusLabel,
      summary: "W10 先返回资料摘要，W12 继续完善资料接口。",
    },
  ];
}

function buildMobileOverviewFromSourceData(sourceData = {}) {
  const generatedAt = sourceData.generatedAt || new Date();
  const progressPayload = buildMobileProgressFromSourceData(sourceData);
  const risksPayload = buildMobileRisksFromSourceData(sourceData);
  const todoSummary = buildTodoSummary(sourceData);
  const manualBalanceSummary = buildManualBalanceSummary(sourceData);
  const documentsSummary = buildDocumentsSummary(sourceData);
  const p0p1 = risksPayload.riskSummary.p0 + risksPayload.riskSummary.p1;
  const projectStatus = p0p1 ? "warning" : risksPayload.riskSummary.total || todoSummary.overdue || documentsSummary.missing ? "warning" : "normal";
  const projectSummary =
    projectStatus === "warning"
      ? `当前项目整体需关注，存在 ${risksPayload.riskSummary.total} 项风险、${todoSummary.overdue} 项超期待办和 ${documentsSummary.missing} 项资料缺口。`
      : "当前第一批移动端只读接口未发现高优先级风险，周报和资料细项将在后续阶段继续完善。";
  const coordinationItems = risksPayload.topRisks.slice(0, 3).map((risk) => ({
    id: risk.id,
    title: risk.title,
    impact: risk.impact,
    department: risk.department,
    departmentLabel: risk.departmentLabel,
    suggestedAction: risk.suggestedAction,
    dueDate: risk.dueDate,
    updatedAt: risk.updatedAt,
  }));

  return {
    projectStatus,
    projectStatusLabel: getStatusLabel(projectStatus),
    projectSummary,
    keyMetrics: buildKeyMetrics({ risksPayload, todoSummary, manualBalanceSummary, progressPayload, documentsSummary }),
    todayAlerts: risksPayload.topRisks.slice(0, 3),
    riskSummary: risksPayload.riskSummary,
    todoSummary,
    manualBalanceSummary,
    progressSummary: {
      status: progressPayload.status,
      statusLabel: progressPayload.statusLabel,
      totalNodes: progressPayload.nodes.length,
      completedCount: progressPayload.completedCount,
      processingCount: progressPayload.processingCount,
      warningCount: progressPayload.warningCount,
      blockedCount: progressPayload.blockedCount,
      currentNodeCode: progressPayload.currentNodeCode,
      summary: progressPayload.summary,
      updatedAt: progressPayload.updatedAt,
    },
    weeklySummary: {
      completedItems: [],
      newRisks: risksPayload.topRisks.slice(0, 2),
      nextWeekFocus: ["W10 第一版已接入项目总览、主链路进度和风险聚合；完整周报摘要将在 W12 继续完善。"],
      coordinationNeeds: coordinationItems,
      updatedAt: toIso(generatedAt),
    },
    documentSummary: documentsSummary,
    coordinationItems,
    updatedAt: latestDate(
      [
        ...risksPayload.risks,
        ...progressPayload.nodes,
        ...(sourceData.tasks || []),
        ...(sourceData.manualDocuments || []),
        ...(sourceData.balanceItems || []),
      ],
      generatedAt,
    ),
  };
}

function buildMobileSourceDataSummary(sourceData = {}) {
  return {
    overview: buildMobileOverviewFromSourceData(sourceData),
    progress: buildMobileProgressFromSourceData(sourceData),
    risks: buildMobileRisksFromSourceData(sourceData),
    todos: buildMobileTodosFromSourceData(sourceData),
    weeklySummary: buildMobileWeeklySummaryFromSourceData(sourceData),
    manualBalance: buildMobileManualBalanceFromSourceData(sourceData),
    documentsSummary: buildMobileDocumentsSummaryFromSourceData(sourceData),
  };
}

function buildMobileApiResponse(data, generatedAt = new Date()) {
  return {
    success: true,
    data,
    meta: {
      dataMode: "api",
      source: "main-system",
      generatedAt: toIso(generatedAt),
      timezone: MOBILE_TIMEZONE,
      version: MOBILE_VERSION,
    },
  };
}

async function loadMobileSourceData({ db = prisma, generatedAt = new Date() } = {}) {
  const [
    tasks,
    risks,
    manuals,
    balanceItems,
    manualDocuments,
    attachments,
    importBatches,
    inventoryMovements,
    outsourcingOrders,
    productionRecords,
    exportBatches,
    alertData,
  ] = await Promise.all([
    db.taskItem.findMany({ where: { deletedAt: null }, include: { assignee: true }, orderBy: { updatedAt: "desc" } }),
    db.riskItem.findMany({ where: { deletedAt: null }, include: { owner: true }, orderBy: { updatedAt: "desc" } }),
    db.processingManual.findMany({ where: { deletedAt: null }, orderBy: { updatedAt: "desc" } }),
    db.manualBalanceItem.findMany({
      where: { deletedAt: null },
      include: { manual: true, material: true, productItem: true },
      orderBy: { updatedAt: "desc" },
    }),
    db.manualDocumentChecklist.findMany({ where: { deletedAt: null }, include: { manual: true, responsibleUser: true }, orderBy: { updatedAt: "desc" } }),
    db.attachment.findMany({ where: { deletedAt: null }, select: { id: true, fileName: true, fileCategory: true, relatedEntityType: true, relatedEntityId: true, isOfficial: true, submittedToCustoms: true, uploadedAt: true, updatedAt: true } }),
    db.importBatch.findMany({ where: { deletedAt: null }, orderBy: { updatedAt: "desc" } }),
    db.inventoryMovement.findMany({ where: { deletedAt: null }, orderBy: { updatedAt: "desc" } }),
    db.outsourcingOrder.findMany({
      where: { deletedAt: null },
      include: { issueItems: { where: { deletedAt: null } }, returnItems: { where: { deletedAt: null } } },
      orderBy: { updatedAt: "desc" },
    }),
    db.productionRecord.findMany({
      where: { deletedAt: null },
      include: { inputItems: { where: { deletedAt: null } }, outputItems: { where: { deletedAt: null } } },
      orderBy: { updatedAt: "desc" },
    }),
    db.exportBatch.findMany({
      where: { deletedAt: null },
      include: { items: { where: { deletedAt: null } } },
      orderBy: { updatedAt: "desc" },
    }),
    loadAlertData(),
  ]);

  return {
    generatedAt,
    tasks,
    risks,
    alerts: buildAlertsFromData(alertData),
    manuals,
    balanceItems,
    manualDocuments,
    attachments,
    importBatches,
    inventoryMovements,
    outsourcingOrders,
    productionRecords,
    exportBatches,
  };
}

async function handleMobileApi(req, res, path, url, _readJson, apiPrefix = "/api/v1", deps = {}) {
  void url;
  const base = `${apiPrefix}/mobile`;
  const routeBuilders = {
    [`${base}/overview`]: buildMobileOverviewFromSourceData,
    [`${base}/progress`]: buildMobileProgressFromSourceData,
    [`${base}/risks`]: buildMobileRisksFromSourceData,
    [`${base}/todos`]: buildMobileTodosFromSourceData,
    [`${base}/weekly-summary`]: buildMobileWeeklySummaryFromSourceData,
    [`${base}/manual-balance`]: buildMobileManualBalanceFromSourceData,
    [`${base}/documents-summary`]: buildMobileDocumentsSummaryFromSourceData,
  };
  const builder = routeBuilders[path];
  if (!builder) return false;

  if (req.method !== "GET") {
    fail(res, 405, "METHOD_NOT_ALLOWED", "移动端只读接口仅支持 GET。");
    return true;
  }

  const authenticate = deps.requireLogin || requireLogin;
  await authenticate(req);

  const generatedAt = new Date();
  const loadData = deps.loadMobileSourceData || loadMobileSourceData;
  const sourceData = await loadData({ generatedAt });
  const data = builder({ ...sourceData, generatedAt: sourceData.generatedAt || generatedAt });

  sendJson(res, 200, buildMobileApiResponse(data, generatedAt));
  return true;
}

module.exports = {
  buildMobileApiResponse,
  buildMobileDocumentsSummaryFromSourceData,
  buildMobileManualBalanceFromSourceData,
  buildMobileOverviewFromSourceData,
  buildMobileProgressFromSourceData,
  buildMobileRisksFromSourceData,
  buildMobileSourceDataSummary,
  buildMobileTodosFromSourceData,
  buildMobileWeeklySummaryFromSourceData,
  handleMobileApi,
  loadMobileSourceData,
};
