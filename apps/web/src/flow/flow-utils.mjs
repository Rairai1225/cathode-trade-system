export const FLOW_NAVIGATION_STATUS_UNAVAILABLE_TEXT =
  "部分状态暂时无法读取。你可以重试，也可以继续进入业务页面。";

export const FLOW_STEP_TAG_LABELS = {
  createsInventory: "生成库存流水",
  noInventory: "不生成库存流水",
  recalculatesBalance: "重算手册余额",
  statusOnly: "仅状态更新",
  criticalReview: "需人工复核",
  customsBoundary: "不代表海关正式认定",
};

const FLOW_STEP_TAG_CLASSES = {
  createsInventory: "status-badge warning",
  noInventory: "status-badge",
  recalculatesBalance: "status-badge warning",
  statusOnly: "status-badge",
  criticalReview: "status-badge warning",
  customsBoundary: "status-badge danger",
};

export function getFlowStepTagLabel(tag) {
  return FLOW_STEP_TAG_LABELS[tag] || tag || "-";
}

export function getFlowStepTagClass(tag) {
  return FLOW_STEP_TAG_CLASSES[tag] || "status-badge";
}

export function getFlowSteps() {
  return [
    {
      key: "foundation",
      title: "基础档案",
      description: "先登记客户、产品和原料，后续填单时可以直接选择。",
      owner: "业务、关务、工艺、系统管理员",
      actions: ["建客户", "建项目", "建料件", "建成品/中间品", "建加工路径"],
      notice: "基础档案错误会影响后续所有页面引用。",
      tags: ["criticalReview"],
      primaryLink: { label: "进入客户管理", hash: "#/customers" },
      secondaryLinks: [
        { label: "项目管理", hash: "#/projects" },
        { label: "料件管理", hash: "#/materials" },
        { label: "成品/中间品", hash: "#/product-items" },
        { label: "加工路径", hash: "#/route-templates" },
        { label: "基础字典", hash: "#/dictionaries" },
      ],
    },
    {
      key: "manual",
      title: "手册备案管理",
      description: "登记海关加工贸易手册，并记录生产每单位成品所需的原料数量（单耗）及其依据。",
      owner: "关务主责，业务和工艺配合",
      actions: ["建手册", "维护资料清单", "维护单耗", "维护资料库台账"],
      notice: "资料库记录文件名、状态等信息。原文件仍需另行保管。",
      tags: ["criticalReview"],
      primaryLink: { label: "进入进料加工手册", hash: "#/manuals" },
      secondaryLinks: [
        { label: "资料清单", hash: "#/manual-documents" },
        { label: "单耗管理", hash: "#/consumptions" },
        { label: "资料库 / 附件中心", hash: "#/attachments" },
      ],
    },
    {
      key: "import",
      title: "保税进口",
      description: "记录保税料件进口、报关和入库。",
      owner: "关务、仓库、业务",
      actions: ["维护进口批次", "确认报关", "确认入库", "生成进口入库库存流水", "重算手册余额"],
      notice: "确认入库后，系统按收货数量增加原料库存，并更新手册余额。",
      tags: ["createsInventory", "recalculatesBalance"],
      primaryLink: { label: "进入进口批次", hash: "#/p1-import-batches" },
      secondaryLinks: [
        { label: "库存流水", hash: "#/p1-inventory-movements" },
        { label: "手册余额", hash: "#/p1-manual-balances" },
      ],
    },
    {
      key: "outsourcing",
      title: "外发加工",
      description: "登记发给合作工厂的保税原料，以及加工后收回的前驱体等中间品。",
      owner: "关务、仓库、生产/工艺",
      actions: ["建外发单", "维护外发料件", "确认外发出库", "登记返还", "确认返还入库", "确认损耗/差异"],
      notice: "确认发料出库时，扣减发出的原料；确认加工品返厂入库时，增加收到的加工品，并更新手册余额。",
      tags: ["createsInventory", "recalculatesBalance"],
      primaryLink: { label: "进入外发加工", hash: "#/p1-outsourcing-orders" },
      secondaryLinks: [
        { label: "库存流水", hash: "#/p1-inventory-movements" },
        { label: "手册余额", hash: "#/p1-manual-balances" },
      ],
    },
    {
      key: "production",
      title: "生产投入产出",
      description: "逐批登记生产领了哪些原料、用了多少，以及做出了多少成品或中间品。",
      owner: "生产/工艺、关务、仓库",
      actions: ["建生产记录", "维护投入明细", "维护产出明细", "工艺确认", "关务确认并生成库存流水", "确认损耗/差异"],
      notice: "工艺人员确认投料和产量时，库存不变。关务确认后，系统扣减领用的物料，增加产出的成品或中间品。",
      tags: ["recalculatesBalance"],
      primaryLink: { label: "进入生产投入产出", hash: "#/p1-production-records" },
      secondaryLinks: [
        { label: "库存流水", hash: "#/p1-inventory-movements" },
        { label: "手册余额", hash: "#/p1-manual-balances" },
      ],
    },
    {
      key: "export",
      title: "出口批次",
      description: "记录最终出口成品的出口批次、出库、报关、出口完成和单证状态。",
      owner: "业务、关务、仓库",
      actions: ["建出口批次", "维护出口明细", "确认成品出库", "确认报关", "确认出口完成", "更新单证状态"],
      notice: "确认出口出库后，系统扣减成品库存。随后登记报关、出口完成或单证进度，只更新对应状态。",
      tags: ["recalculatesBalance"],
      primaryLink: { label: "进入出口批次", hash: "#/p1-export-batches" },
      secondaryLinks: [
        { label: "库存流水", hash: "#/p1-inventory-movements" },
        { label: "手册余额", hash: "#/p1-manual-balances" },
      ],
    },
    {
      key: "alerts",
      title: "业务异常提醒",
      description: "查看哪些批次数量对不上、哪些加工品还没收回、哪些单证还没补齐。",
      owner: "关务、业务、管理人员",
      actions: ["查看预警摘要", "筛选预警", "查看预警详情", "人工判断是否需要登记风险或任务"],
      notice: "先用原始单据核对提醒。需要更正时，由有权限的同事在原业务页面处理。",
      tags: ["criticalReview", "customsBoundary"],
      primaryLink: { label: "查看业务异常提醒", hash: "#/p1-alerts" },
      secondaryLinks: [
        { label: "手册余额", hash: "#/p1-manual-balances" },
        { label: "库存流水", hash: "#/p1-inventory-movements" },
        { label: "任务管理", hash: "#/tasks" },
        { label: "风险事项", hash: "#/risks" },
      ],
    },
    {
      key: "workItems",
      title: "跟进待办和风险",
      description: "把待补的资料、需核对的单耗或逾期事项交给负责人，记录处理结果。",
      owner: "各责任部门",
      actions: ["新建任务", "完成任务", "新建风险", "关闭风险"],
      notice: "任务和风险目前由人工创建，不做自动消息推送。",
      tags: ["criticalReview"],
      primaryLink: { label: "进入任务管理", hash: "#/tasks" },
      secondaryLinks: [{ label: "风险事项", hash: "#/risks" }],
    },
  ];
}

const STATUS_CARDS = [
  { source: "p1Summary", key: "manualBalanceAbnormalCount", label: "余额异常", tone: "warning" },
  { source: "p1Summary", key: "importPendingInboundCount", label: "进口待入库", tone: "warning" },
  { source: "p1Summary", key: "recentInventoryMovementCount", label: "近 7 天流水" },
  { source: "alertsSummary", key: "totalAlertCount", label: "业务异常提醒", tone: "warning" },
  { source: "alertsSummary", key: "highAlertCount", label: "高风险预警", tone: "danger" },
];

export function buildFlowStatusCards(summaries = {}) {
  return STATUS_CARDS.map((card) => {
    const count = summaries[card.source]?.[card.key];
    const value = Number.isSafeInteger(count) && count >= 0 ? count : null;
    return { ...card, value };
  });
}
