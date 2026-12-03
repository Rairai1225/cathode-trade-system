export const WORKSHOP_ACTION_TYPES = [
  "importInbound",
  "outsourcingIssue",
  "outsourcingReturn",
  "productionConfirm",
  "exportOutbound",
  "exceptionFeedback",
];

export const WORKSHOP_SEARCH_PLACEHOLDER = "输入批次号、外发单号、生产记录号、出口批次号或物料名称快速查找。";

export const WORKSHOP_BOUNDARY_NOTE =
  "车间入口仅用于查看现场待处理事项、核对关键事实并跳转完整页面复核。页面不直接提交业务确认，不直接生成库存流水，不重算手册余额；复杂的手册、单耗、报关、海关资料包、业务异常提醒和合规判断仍需在完整页面由关务、业务和管理人员处理。当前不接扫码枪 / PDA，不做二维码识别，不做微信小程序，不自动判断海关合规。";

const WORKSHOP_ACTION_CONFIG = {
  importInbound: {
    type: "importInbound",
    label: "进口入库",
    cardTitle: "进口入库待处理",
    description: "查看待入库或部分入库的进口批次，并跳转完整页面复核。",
    primaryActionLabel: "跳转进口批次复核",
    fullPageRoute: "p1-import-batches",
    inventoryAction: true,
    allowSimplifiedConfirm: false,
    createsRisk: false,
    boundaryNote: "正式确认入库需在进口批次完整页面完成，可能生成或更新“进口入库 / 增加”库存流水，并重算手册余额。",
  },
  outsourcingIssue: {
    type: "outsourcingIssue",
    label: "外发出库",
    cardTitle: "外发出库待处理",
    description: "查看已维护外发料件、待生成外发出库流水的外发单，并跳转完整页面复核。",
    primaryActionLabel: "跳转外发加工复核",
    fullPageRoute: "p1-outsourcing-orders",
    inventoryAction: true,
    allowSimplifiedConfirm: false,
    createsRisk: false,
    boundaryNote: "正式确认外发出库需在外发加工完整页面完成，可能生成“外发出库 / 减少”库存流水，并重算手册余额。",
  },
  outsourcingReturn: {
    type: "outsourcingReturn",
    label: "返还入库",
    cardTitle: "返还入库待处理",
    description: "查看已有返还明细、待确认返还入库的外发单，并跳转完整页面复核。",
    primaryActionLabel: "跳转外发加工复核",
    fullPageRoute: "p1-outsourcing-orders",
    inventoryAction: true,
    allowSimplifiedConfirm: false,
    createsRisk: false,
    boundaryNote: "正式确认返还入库需在外发加工完整页面完成，可能生成“外发返还入库 / 增加”库存流水，并重算手册余额。",
  },
  productionConfirm: {
    type: "productionConfirm",
    label: "生产确认",
    cardTitle: "生产待确认",
    description: "查看待关务确认的生产记录，第一版跳转完整页面复核。",
    primaryActionLabel: "跳转完整页面",
    fullPageRoute: "p1-production-records",
    inventoryAction: false,
    allowSimplifiedConfirm: false,
    createsRisk: false,
    boundaryNote:
      "生产关务确认会同时生成生产领用出库和生产产出入库库存流水。若车间只是在反馈生产事实，但尚未完成关务复核，请跳转完整页面处理。",
  },
  exportOutbound: {
    type: "exportOutbound",
    label: "出口出库",
    cardTitle: "出口出库待处理",
    description: "查看待出库出口批次或未生成出口出库流水的明细，并跳转完整页面复核。",
    primaryActionLabel: "跳转出口批次复核",
    fullPageRoute: "p1-export-batches",
    inventoryAction: true,
    allowSimplifiedConfirm: false,
    createsRisk: false,
    boundaryNote: "正式确认出口出库需在出口批次完整页面完成，可能生成“出口出库 / 减少”库存流水，并重算手册余额。",
  },
  exceptionFeedback: {
    type: "exceptionFeedback",
    label: "异常反馈",
    cardTitle: "异常反馈",
    description: "发现数量、地点或实物不一致时，跳转任务 / 风险页面人工登记。",
    primaryActionLabel: "跳转风险事项",
    fullPageRoute: "risks",
    inventoryAction: false,
    allowSimplifiedConfirm: false,
    createsRisk: false,
    boundaryNote: "第一版异常反馈不自动创建风险事项，请到任务管理 / 风险事项人工登记。",
  },
};

export function getWorkshopActionTypes() {
  return [...WORKSHOP_ACTION_TYPES];
}

export function getWorkshopActionConfig(type) {
  return WORKSHOP_ACTION_CONFIG[type] || WORKSHOP_ACTION_CONFIG.exceptionFeedback;
}

export function isWorkshopInventoryAction(type) {
  return Boolean(getWorkshopActionConfig(type).inventoryAction);
}

export function isWorkshopSimplifiedConfirmAllowed(type) {
  return Boolean(getWorkshopActionConfig(type).allowSimplifiedConfirm);
}

export function workshopActionCreatesRisk(type) {
  return Boolean(getWorkshopActionConfig(type).createsRisk);
}

export function buildWorkshopActionCards(summary = {}) {
  return WORKSHOP_ACTION_TYPES.map((type) => {
    const config = getWorkshopActionConfig(type);
    return {
      ...config,
      count: Number(summary[`${type}Count`] || 0),
    };
  });
}

export function workshopQuantityText(item) {
  if (item.quantity == null || item.quantity === "") return "数量待核";
  return `${item.quantity} ${item.unit || "（单位待核）"}`;
}

export function getWorkshopTarget(route, sourceId) {
  const params = {
    "p1-import-batches": "importBatchId",
    "p1-outsourcing-orders": "outsourcingOrderId",
    "p1-export-batches": "exportBatchId",
    "p1-production-records": "productionId",
  };
  const key = params[route];
  return key && sourceId ? `${route}?${new URLSearchParams({ [key]: sourceId })}` : route;
}

export function getWorkshopEmptyText(type) {
  if (!type) return "暂无待处理事项。可以尝试输入批次号、外发单号、生产记录号或出口批次号搜索。";
  return `暂无${getWorkshopActionConfig(type).label}待处理事项。`;
}

export function getWorkshopStatusClass(type) {
  if (type === "exceptionFeedback") return "status-badge warning";
  if (type === "productionConfirm") return "status-badge";
  if (isWorkshopInventoryAction(type)) return "status-badge danger";
  return "status-badge";
}
