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
      description: "维护后续手册、进口、外发、生产和出口都要引用的基础数据。",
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
      description: "维护手册、资料、单耗依据和资料库 / 附件中心台账。",
      owner: "关务主责，业务和工艺配合",
      actions: ["建手册", "维护资料清单", "维护单耗", "维护资料库台账"],
      notice: "资料库 / 附件中心当前是资料台账，不代表真实文件上传。",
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
      notice: "确认入库会影响库存流水和手册余额。",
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
      description: "记录运营工厂保税料件外发委外工厂及返还过程。",
      owner: "关务、仓库、生产/工艺",
      actions: ["建外发单", "维护外发料件", "确认外发出库", "登记返还", "确认返还入库", "确认损耗/差异"],
      notice: "确认外发出库和确认返还入库会生成库存流水并重算手册余额。",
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
      description: "记录生产领用和产出入库。",
      owner: "生产/工艺、关务、仓库",
      actions: ["建生产记录", "维护投入明细", "维护产出明细", "工艺确认", "关务确认并生成库存流水", "确认损耗/差异"],
      notice: "工艺确认不生成库存流水；关务确认才生成生产领用出库和生产产出入库库存流水。",
      tags: ["createsInventory", "noInventory", "recalculatesBalance"],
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
      actions: ["建出口批次", "维护出口明细", "确认出口出库生成出口出库库存流水", "确认报关", "确认出口完成", "更新单证状态"],
      notice: "确认出口出库会生成出口出库库存流水；确认报关、确认出口完成、更新单证状态不生成库存流水。",
      tags: ["createsInventory", "noInventory", "recalculatesBalance", "statusOnly"],
      primaryLink: { label: "进入出口批次", hash: "#/p1-export-batches" },
      secondaryLinks: [
        { label: "库存流水", hash: "#/p1-inventory-movements" },
        { label: "手册余额", hash: "#/p1-manual-balances" },
      ],
    },
    {
      key: "alerts",
      title: "倒挂预警",
      description: "基于现有数据生成规则型内部提醒。",
      owner: "关务、业务、管理人员",
      actions: ["查看预警摘要", "筛选预警", "查看预警详情", "人工判断是否需要登记风险或任务"],
      notice: "倒挂预警只提示，不自动修改业务数据，不自动冲正，不自动生成风险事项，也不代表海关正式认定。",
      tags: ["criticalReview", "customsBoundary"],
      primaryLink: { label: "进入倒挂预警", hash: "#/p1-alerts" },
      secondaryLinks: [
        { label: "手册余额", hash: "#/p1-manual-balances" },
        { label: "库存流水", hash: "#/p1-inventory-movements" },
        { label: "任务管理", hash: "#/tasks" },
        { label: "风险事项", hash: "#/risks" },
      ],
    },
    {
      key: "workItems",
      title: "任务和风险闭环",
      description: "对资料、单耗、异常、倒挂、逾期事项进行人工跟进。",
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
  { source: "alertsSummary", key: "totalAlertCount", label: "倒挂预警", tone: "warning" },
  { source: "alertsSummary", key: "highAlertCount", label: "高风险预警", tone: "danger" },
];

export function buildFlowStatusCards(summaries = {}) {
  return STATUS_CARDS.map((card) => {
    const count = summaries[card.source]?.[card.key];
    const value = Number.isSafeInteger(count) && count >= 0 ? count : null;
    return { ...card, value };
  });
}
