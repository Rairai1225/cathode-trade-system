export const CUSTOMS_PACKAGE_BOUNDARY_NOTE =
  "海关资料包为内部资料汇总视图，基于系统已有台账和业务记录生成，只用于内部核对、资料准备和沟通复盘。不代表海关正式认定，不自动生成海关资料，不自动提交海关，不代表资料已被海关认可。涉及正式申报、核销、补正、单证和合规判断时，仍需关务、业务、财务和管理人员结合原始资料人工复核。";

export const CUSTOMS_PACKAGE_EMPTY_TEXT = "请选择一本进料加工手册后查看资料包汇总。";

export const CUSTOMS_PACKAGE_COMPLETENESS_NOTE = "内部资料完整度估算，不代表海关正式认定。";

export const CUSTOMS_PACKAGE_SECTIONS = [
  {
    key: "manualBase",
    title: "手册基础资料",
    description: "核对手册编号、主管海关、企业信息、有效期、核销截止日期、资料清单和基础备案资料。",
    primaryRoute: "manuals",
  },
  {
    key: "consumption",
    title: "单耗依据资料",
    description: "核对单耗版本、料件和成品对应关系、损耗说明、工艺确认、关务确认和单耗附件。",
    primaryRoute: "consumptions",
  },
  {
    key: "routeProcess",
    title: "加工路径 / 工艺说明资料",
    description: "核对标准加工路径、手册实际物料流向、外发节点、保税监管节点和工艺说明资料。",
    primaryRoute: "route-templates",
  },
  {
    key: "outsourcing",
    title: "外发加工资料",
    description: "核对外发单、外发单位、外发出库、返还入库、损耗差异和外发备案资料。",
    primaryRoute: "p1-outsourcing-orders",
  },
  {
    key: "production",
    title: "生产投入产出资料",
    description: "核对生产记录、投入产出明细、工艺确认、关务确认、生产流水和损耗说明资料。",
    primaryRoute: "p1-production-records",
  },
  {
    key: "export",
    title: "出货资料（境内交付或直接出口）",
    description: "按批次核对出货明细、库存记录和单证，并区分境内交付和直接出口。",
    primaryRoute: "p1-export-batches",
  },
  {
    key: "customsCommunication",
    title: "海关沟通 / 补正资料",
    description: "核对补正事项、责任人、截止日期、处理说明和海关沟通资料。",
    primaryRoute: "attachments",
  },
  {
    key: "alertsRisks",
    title: "业务异常提醒和风险复核",
    description: "核对业务异常提醒、手册余额异常、库存流水异常、任务和风险处理资料。",
    primaryRoute: "p1-alerts",
  },
];

const STATUS_LABELS = {
  notApplicable: "本区无适用记录",
  ready: "资料较完整",
  warning: "需复核",
  missing: "待补资料",
};

const STATUS_CLASSES = {
  ready: "status-badge success",
  warning: "status-badge warning",
  missing: "status-badge danger",
};

const RELATED_OBJECT_LABELS = {
  Manual: "进料加工手册",
  ProcessingManual: "进料加工手册",
  ManualDocumentChecklist: "手册资料清单",
  Consumption: "单耗",
  OutsourcingOrder: "外发加工",
  ProductionRecord: "生产投入产出",
  ExportBatch: "出货批次",
  TaskItem: "任务",
  RiskItem: "风险事项",
  Customer: "客户",
  Project: "项目",
  Other: "其他",
};

const LINK_CONFIGS = {
  attachments: { label: "资料库 / 附件中心", route: "attachments" },
  manuals: { label: "进料加工手册", route: "manuals" },
  "manual-documents": { label: "手册资料清单", route: "manual-documents" },
  consumptions: { label: "单耗管理", route: "consumptions" },
  "route-templates": { label: "加工路径", route: "route-templates" },
  "p1-outsourcing-orders": { label: "外发加工", route: "p1-outsourcing-orders" },
  "p1-production-records": { label: "生产投入产出", route: "p1-production-records" },
  "p1-export-batches": { label: "出货批次", route: "p1-export-batches" },
  "p1-alerts": { label: "业务异常提醒", route: "p1-alerts" },
  "p1-manual-balances": { label: "手册余额", route: "p1-manual-balances" },
  "p1-inventory-movements": { label: "库存流水", route: "p1-inventory-movements" },
  tasks: { label: "任务管理", route: "tasks" },
  risks: { label: "风险事项", route: "risks" },
  alerts: { label: "业务异常提醒", route: "p1-alerts" },
};

function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

export function getCustomsPackageSections() {
  return CUSTOMS_PACKAGE_SECTIONS.map((section) => ({ ...section }));
}

export function calculateCompleteness(sections = []) {
  const applicable = sections.filter((section) => section.status !== "notApplicable");
  const total = applicable.length;
  const satisfied = applicable.filter((section) => section.status !== "missing").length;
  return {
    percent: total ? Math.round((satisfied / total) * 100) : 0,
    note: CUSTOMS_PACKAGE_COMPLETENESS_NOTE,
  };
}

export function getCustomsPackageStatusLabel(status) {
  return STATUS_LABELS[status] || cleanText(status) || "-";
}

export function getCustomsPackageStatusClass(status) {
  return STATUS_CLASSES[status] || "status-badge";
}

export function getRelatedObjectTypeLabel(value) {
  return RELATED_OBJECT_LABELS[value] || cleanText(value) || "-";
}

export function getCustomsPackageLinkConfig(route) {
  return LINK_CONFIGS[route] || { label: cleanText(route) || "查看来源", route: cleanText(route) };
}

export function formatPackageDate(value) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toISOString().slice(0, 10);
}

export function formatPackageNumber(value) {
  if (value === undefined || value === null || value === "") return 0;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : value;
}

export function buildCustomsPackageSummaryCards(summary = {}) {
  return [
    { key: "totalAttachmentCount", label: "资料总数", value: formatPackageNumber(summary.totalAttachmentCount) },
    { key: "officialAttachmentCount", label: "正式版资料", value: formatPackageNumber(summary.officialAttachmentCount) },
    { key: "submittedToCustomsCount", label: "已提交海关", value: formatPackageNumber(summary.submittedToCustomsCount) },
    { key: "missingItemCount", label: "待补资料", value: formatPackageNumber(summary.missingItemCount), tone: "warning" },
    { key: "highRiskTipCount", label: "高风险提示", value: formatPackageNumber(summary.highRiskTipCount), tone: "danger" },
    { key: "openTaskRiskCount", label: "未关闭任务 / 风险", value: formatPackageNumber(summary.openTaskRiskCount), tone: "warning" },
    { key: "manualExpiringStatus", label: "手册临期状态", value: summary.manualExpiringStatus || "-" },
    { key: "completenessPercent", label: "资料完整度估算", value: `${formatPackageNumber(summary.completenessPercent)}%` },
  ];
}
