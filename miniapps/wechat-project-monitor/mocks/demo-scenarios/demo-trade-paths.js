const { directExportNodes, transferDeliveryNodes } = require('./node-dictionary');

const demoClock = {
  scenarioDate: '2034-04-26',
  updatedAt: '2034-04-26T09:30:00+08:00',
  generatedAt: '2034-04-26T09:30:00+08:00',
  weekStart: '2034-04-24',
  weekEnd: '2034-04-30',
  timezone: 'Asia/Shanghai'
};

const departments = [
  { departmentCode: 'SIM-DEPT-SALES', departmentLabel: '销售' },
  { departmentCode: 'SIM-DEPT-CUSTOMS', departmentLabel: '关务' },
  { departmentCode: 'SIM-DEPT-PRODUCTION', departmentLabel: '生产' },
  { departmentCode: 'SIM-DEPT-QUALITY', departmentLabel: '品质' },
  { departmentCode: 'SIM-DEPT-WAREHOUSE', departmentLabel: '仓储' },
  { departmentCode: 'SIM-DEPT-PROCUREMENT', departmentLabel: '采购' },
  { departmentCode: 'SIM-DEPT-PROJECT', departmentLabel: '项目管理' }
];

function createDocumentPackage({
  documentPackageId,
  tradePathId,
  documentType,
  departmentCode,
  items,
  updatedAt
}) {
  const missingCount = items.filter((item) => !['complete', 'archived'].includes(item.status)).length;

  return {
    documentPackageId,
    tradePathId,
    documentType,
    status: missingCount > 1 ? 'attention' : missingCount ? 'missing' : documentType === 'archive' ? 'archived' : 'complete',
    totalCount: items.length,
    missingCount,
    departmentCode,
    updatedAt,
    items
  };
}

const documentPackages = [
  createDocumentPackage({
    documentPackageId: 'SIM-DOC-DIRECT-EXPORT-001',
    tradePathId: 'SIM-PATH-DIRECT',
    documentType: 'export',
    departmentCode: 'SIM-DEPT-SALES',
    updatedAt: '2034-04-26T09:05:00+08:00',
    items: [
      {
        documentItemId: 'SIM-DOC-ITEM-DIRECT-EXPORT-001',
        title: '模拟客户资料摘要',
        status: 'missing',
        departmentCode: 'SIM-DEPT-SALES',
        relatedNodeCode: 'SIM-NODE-DIRECT-DOCUMENTS',
        alertId: 'SIM-ALERT-DIRECT-DOCUMENTS',
        summary: '客户资料摘要仍需补齐。',
        updatedAt: '2034-04-26T09:05:00+08:00'
      },
      {
        documentItemId: 'SIM-DOC-ITEM-DIRECT-EXPORT-002',
        title: '出口准备摘要',
        status: 'complete',
        departmentCode: 'SIM-DEPT-CUSTOMS',
        relatedNodeCode: 'SIM-NODE-DIRECT-SHIPMENT',
        alertId: '',
        summary: '出口准备摘要已登记。',
        updatedAt: '2034-04-26T09:05:00+08:00'
      }
    ]
  }),
  createDocumentPackage({
    documentPackageId: 'SIM-DOC-DIRECT-MANUAL-001',
    tradePathId: 'SIM-PATH-DIRECT',
    documentType: 'manual',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    updatedAt: '2034-04-26T08:40:00+08:00',
    items: [{
      documentItemId: 'SIM-DOC-ITEM-DIRECT-MANUAL-001',
      title: '手册摘要记录',
      status: 'complete',
      departmentCode: 'SIM-DEPT-CUSTOMS',
      relatedNodeCode: 'SIM-NODE-DIRECT-DOCUMENTS',
      alertId: '',
      summary: '手册摘要记录已准备。',
      updatedAt: '2034-04-26T08:40:00+08:00'
    }]
  }),
  createDocumentPackage({
    documentPackageId: 'SIM-DOC-DIRECT-QUALITY-001',
    tradePathId: 'SIM-PATH-DIRECT',
    documentType: 'quality',
    departmentCode: 'SIM-DEPT-QUALITY',
    updatedAt: '2034-04-26T08:30:00+08:00',
    items: [{
      documentItemId: 'SIM-DOC-ITEM-DIRECT-QUALITY-001',
      title: '质检计划摘要',
      status: 'complete',
      departmentCode: 'SIM-DEPT-QUALITY',
      relatedNodeCode: 'SIM-NODE-DIRECT-QUALITY',
      alertId: '',
      summary: '质检计划摘要已准备。',
      updatedAt: '2034-04-26T08:30:00+08:00'
    }]
  }),
  createDocumentPackage({
    documentPackageId: 'SIM-DOC-DIRECT-ARCHIVE-001',
    tradePathId: 'SIM-PATH-DIRECT',
    documentType: 'archive',
    departmentCode: 'SIM-DEPT-PROJECT',
    updatedAt: '2034-04-26T09:30:00+08:00',
    items: [{
      documentItemId: 'SIM-DOC-ITEM-DIRECT-ARCHIVE-001',
      title: '项目纪要摘要',
      status: 'archived',
      departmentCode: 'SIM-DEPT-PROJECT',
      relatedNodeCode: 'SIM-NODE-DIRECT-PLAN',
      alertId: '',
      summary: '项目纪要摘要已归档。',
      updatedAt: '2034-04-26T09:30:00+08:00'
    }]
  }),
  createDocumentPackage({
    documentPackageId: 'SIM-DOC-TRANSFER-EXPORT-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    documentType: 'export',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    updatedAt: '2034-04-26T09:05:00+08:00',
    items: [
      {
        documentItemId: 'SIM-DOC-ITEM-TRANSFER-EXPORT-001',
        title: '出口节奏说明摘要',
        status: 'missing',
        departmentCode: 'SIM-DEPT-CUSTOMS',
        relatedNodeCode: 'SIM-NODE-TRANSFER-SHIPMENT',
        alertId: 'SIM-ALERT-TRANSFER-EXPORT-DOCUMENTS',
        summary: '出口节奏说明摘要待补。',
        updatedAt: '2034-04-26T09:05:00+08:00'
      },
      {
        documentItemId: 'SIM-DOC-ITEM-TRANSFER-EXPORT-002',
        title: '发运准备摘要',
        status: 'complete',
        departmentCode: 'SIM-DEPT-CUSTOMS',
        relatedNodeCode: 'SIM-NODE-TRANSFER-SHIPMENT',
        alertId: '',
        summary: '发运准备摘要已登记。',
        updatedAt: '2034-04-26T09:05:00+08:00'
      }
    ]
  }),
  createDocumentPackage({
    documentPackageId: 'SIM-DOC-TRANSFER-MANUAL-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    documentType: 'manual',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    updatedAt: '2034-04-26T08:40:00+08:00',
    items: [{
      documentItemId: 'SIM-DOC-ITEM-TRANSFER-MANUAL-001',
      title: '手册余额复核摘要',
      status: 'stamping',
      departmentCode: 'SIM-DEPT-CUSTOMS',
      relatedNodeCode: 'SIM-NODE-TRANSFER-RETURN',
      alertId: 'SIM-ALERT-MANUAL-BALANCE',
      summary: '手册余额复核摘要待确认。',
      updatedAt: '2034-04-26T08:40:00+08:00'
    }]
  }),
  createDocumentPackage({
    documentPackageId: 'SIM-DOC-TRANSFER-QUALITY-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    documentType: 'quality',
    departmentCode: 'SIM-DEPT-QUALITY',
    updatedAt: '2034-04-26T08:30:00+08:00',
    items: [
      {
        documentItemId: 'SIM-DOC-ITEM-TRANSFER-QUALITY-001',
        title: '品质复核说明摘要',
        status: 'missing',
        departmentCode: 'SIM-DEPT-QUALITY',
        relatedNodeCode: 'SIM-NODE-TRANSFER-QUALITY',
        alertId: 'SIM-ALERT-TRANSFER-QUALITY',
        summary: '品质复核说明摘要仍需补充。',
        updatedAt: '2034-04-26T08:30:00+08:00'
      },
      {
        documentItemId: 'SIM-DOC-ITEM-TRANSFER-QUALITY-002',
        title: '质检计划摘要',
        status: 'complete',
        departmentCode: 'SIM-DEPT-QUALITY',
        relatedNodeCode: 'SIM-NODE-TRANSFER-QUALITY',
        alertId: '',
        summary: '质检计划摘要已准备。',
        updatedAt: '2034-04-26T08:30:00+08:00'
      }
    ]
  }),
  createDocumentPackage({
    documentPackageId: 'SIM-DOC-TRANSFER-ARCHIVE-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    documentType: 'archive',
    departmentCode: 'SIM-DEPT-PROJECT',
    updatedAt: '2034-04-26T09:30:00+08:00',
    items: [{
      documentItemId: 'SIM-DOC-ITEM-TRANSFER-ARCHIVE-001',
      title: '协调纪要摘要',
      status: 'archived',
      departmentCode: 'SIM-DEPT-PROJECT',
      relatedNodeCode: 'SIM-NODE-TRANSFER-PLAN',
      alertId: '',
      summary: '协调纪要摘要已归档。',
      updatedAt: '2034-04-26T09:30:00+08:00'
    }]
  })
];

const alerts = [
  {
    alertId: 'SIM-ALERT-TRANSFER-RETURN-RISK',
    primaryType: 'risk',
    sourceType: 'returnBatch',
    sourceId: 'SIM-RETURN-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    title: '外发返还计划存在超期风险',
    level: 'immediate',
    status: 'attention',
    departmentCode: 'SIM-DEPT-PRODUCTION',
    dueDate: '2034-04-26',
    isOverdue: true,
    summary: '模拟协作方返还日期待确认，可能影响后续生产。',
    impact: '可能影响本周生产启动和后续出口节奏。',
    suggestion: '确认返还批次、数量和预计到厂时间。',
    updatedAt: '2034-04-26T09:20:00+08:00',
    focusRank: 1
  },
  {
    alertId: 'SIM-ALERT-DIRECT-SHIPMENT-RISK',
    primaryType: 'risk',
    sourceType: 'shipment',
    sourceId: 'SIM-SHIP-DIRECT-001',
    tradePathId: 'SIM-PATH-DIRECT',
    title: '直接出口路径出口准备时间需关注',
    level: 'this-week',
    status: 'overdue',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    dueDate: '2034-04-25',
    isOverdue: true,
    summary: '出口准备时间受到资料缺口影响。',
    impact: '可能压缩出口发运前的复核时间。',
    suggestion: '关务结合资料缺口复核出口准备节奏。',
    updatedAt: '2034-04-26T09:05:00+08:00',
    focusRank: 2
  },
  {
    alertId: 'SIM-ALERT-DIRECT-DOCUMENTS',
    primaryType: 'documents',
    sourceType: 'documentItem',
    sourceId: 'SIM-DOC-ITEM-DIRECT-EXPORT-001',
    tradePathId: 'SIM-PATH-DIRECT',
    title: '直接出口路径资料待补',
    level: 'this-week',
    status: 'pending-confirm',
    departmentCode: 'SIM-DEPT-SALES',
    dueDate: '2034-04-28',
    isOverdue: false,
    summary: '模拟客户资料摘要仍需补齐。',
    impact: '资料缺口可能影响出口准备复核。',
    suggestion: '销售补齐资料后交关务复核。',
    updatedAt: '2034-04-26T09:05:00+08:00',
    focusRank: 3
  },
  {
    alertId: 'SIM-ALERT-TRANSFER-EXPORT-DOCUMENTS',
    primaryType: 'documents',
    sourceType: 'documentItem',
    sourceId: 'SIM-DOC-ITEM-TRANSFER-EXPORT-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    title: '结转交付路径出口资料待补',
    level: 'follow',
    status: 'pending-confirm',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    dueDate: '2034-04-30',
    isOverdue: false,
    summary: '出口节奏说明摘要仍需补充。',
    impact: '需在出口准备前完成资料摘要。',
    suggestion: '关务持续跟进出口资料摘要。',
    updatedAt: '2034-04-26T09:05:00+08:00',
    focusRank: 7
  },
  {
    alertId: 'SIM-ALERT-TRANSFER-QUALITY',
    primaryType: 'todo',
    sourceType: 'documentItem',
    sourceId: 'SIM-DOC-ITEM-TRANSFER-QUALITY-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    title: '质检资料需提前准备',
    level: 'follow',
    status: 'pending-confirm',
    departmentCode: 'SIM-DEPT-QUALITY',
    dueDate: '2034-04-30',
    isOverdue: false,
    summary: '品质复核说明摘要仍需补充。',
    impact: '可能影响后续资料闭环。',
    suggestion: '提前确认质检资料口径。',
    updatedAt: '2034-04-26T08:30:00+08:00',
    focusRank: 6
  },
  {
    alertId: 'SIM-ALERT-DIRECT-SALES-FOLLOWUP',
    primaryType: 'todo',
    sourceType: 'salesOrder',
    sourceId: 'SIM-SO-DIRECT-001',
    tradePathId: 'SIM-PATH-DIRECT',
    title: '销售资料交接待确认',
    level: 'this-week',
    status: 'pending-confirm',
    departmentCode: 'SIM-DEPT-SALES',
    dueDate: '2034-04-28',
    isOverdue: false,
    summary: '销售资料补齐后需交关务复核。',
    impact: '交接节奏关系出口准备。',
    suggestion: '销售确认资料交接时间。',
    updatedAt: '2034-04-26T09:05:00+08:00',
    focusRank: 4
  },
  {
    alertId: 'SIM-ALERT-TRANSFER-MANUAL-REVIEW',
    primaryType: 'todo',
    sourceType: 'documentPackage',
    sourceId: 'SIM-DOC-TRANSFER-MANUAL-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    title: '手册摘要复核待确认',
    level: 'follow',
    status: 'in-progress',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    dueDate: '2034-04-29',
    isOverdue: false,
    summary: '手册资料包摘要需要结合返还节奏复核。',
    impact: '仅影响内部管理摘要更新。',
    suggestion: '关务核对手册和返还摘要。',
    updatedAt: '2034-04-26T08:40:00+08:00',
    focusRank: 8
  },
  {
    alertId: 'SIM-ALERT-MANUAL-BALANCE',
    primaryType: 'manual',
    sourceType: 'manual',
    sourceId: 'SIM-MANUAL-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    title: '手册余额需要持续关注',
    level: 'follow',
    status: 'attention',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    dueDate: '2034-04-30',
    isOverdue: false,
    summary: '当前余额可支持本周计划，但需跟踪返还和出口节奏。',
    impact: '节奏变化时需同步更新内部余额摘要。',
    suggestion: '每日核对外发、返还和出口摘要。',
    updatedAt: '2034-04-26T08:40:00+08:00',
    focusRank: 9
  },
  {
    alertId: 'SIM-ALERT-TRANSFER-PRODUCTION-READINESS',
    primaryType: 'progress',
    sourceType: 'productionBatch',
    sourceId: 'SIM-PROD-001',
    tradePathId: 'SIM-PATH-TRANSFER',
    title: '生产准备依赖返还节奏',
    level: 'this-week',
    status: 'attention',
    departmentCode: 'SIM-DEPT-PRODUCTION',
    dueDate: '2034-04-27',
    isOverdue: false,
    summary: '正极生产准备依赖前驱体返还。',
    impact: '返还延后可能影响生产启动。',
    suggestion: '根据返还节奏确认生产准备。',
    updatedAt: '2034-04-26T08:50:00+08:00',
    focusRank: 5
  },
  {
    alertId: 'SIM-ALERT-PROJECT-COORDINATION',
    primaryType: 'coordination',
    sourceType: 'project',
    sourceId: 'SIM-PROJECT-001',
    projectId: 'SIM-PROJECT-001',
    tradePathId: '',
    title: '跨部门确认返还和出口节奏',
    level: 'this-week',
    status: 'attention',
    departmentCode: 'SIM-DEPT-PROJECT',
    dueDate: '2034-04-28',
    isOverdue: false,
    summary: '项目管理需协调生产、销售和关务确认本周节奏。',
    impact: '用于统一两条路径的演示节奏。',
    suggestion: '项目管理汇总各部门反馈。',
    updatedAt: '2034-04-26T09:20:00+08:00',
    focusRank: 10
  }
];

const scenario = {
  scenarioId: 'SIM-SCENARIO-NCM-D01-TWO-PATHS',
  scenarioVersion: 'demo-v1',
  contractStatus: 'provisional-demo-only',
  project: {
    projectId: 'SIM-PROJECT-001',
    projectName: '进料加工项目',
    status: 'attention',
    exportImpact: 'attention',
    updatedAt: demoClock.updatedAt
  },
  product: {
    productCode: 'NCM-D01',
    productName: 'NCM-D01'
  },
  departments,
  businessObjects: {
    salesOrders: [
      { salesOrderId: 'SIM-SO-DIRECT-001', tradePathId: 'SIM-PATH-DIRECT', productCode: 'NCM-D01' },
      { salesOrderId: 'SIM-SO-TRANSFER-001', tradePathId: 'SIM-PATH-TRANSFER', productCode: 'NCM-D01' }
    ],
    materialBatches: [{ materialBatchId: 'SIM-MATERIAL-001', productCode: 'NCM-D01' }],
    externalProcesses: [{ externalProcessId: 'SIM-EXT-001', materialBatchId: 'SIM-MATERIAL-001' }],
    returnBatches: [{ returnBatchId: 'SIM-RETURN-001', externalProcessId: 'SIM-EXT-001' }],
    productionBatches: [{ productionBatchId: 'SIM-PROD-001', returnBatchId: 'SIM-RETURN-001' }],
    qualityRecords: [
      { qualityRecordId: 'SIM-QC-DIRECT-001', tradePathId: 'SIM-PATH-DIRECT' },
      { qualityRecordId: 'SIM-QC-TRANSFER-001', productionBatchId: 'SIM-PROD-001' }
    ],
    shipments: [
      { shipmentId: 'SIM-SHIP-DIRECT-001', tradePathId: 'SIM-PATH-DIRECT' },
      { shipmentId: 'SIM-SHIP-TRANSFER-001', tradePathId: 'SIM-PATH-TRANSFER' }
    ],
    labels: [{
      labelCode: 'SIM-LABEL-001',
      relatedObjectType: 'returnBatch',
      relatedObjectId: 'SIM-RETURN-001',
      integrationStatus: 'demo-placeholder-not-connected'
    }],
    scanEvents: [{
      scanEventId: 'SIM-SCAN-001',
      labelCode: 'SIM-LABEL-001',
      relatedObjectType: 'returnBatch',
      relatedObjectId: 'SIM-RETURN-001',
      integrationStatus: 'demo-placeholder-not-connected'
    }]
  },
  tradePaths: [
    {
      tradePathId: 'SIM-PATH-DIRECT',
      pathType: 'direct-export',
      name: '直接出口',
      counterpart: '示例买方 A',
      productCode: 'NCM-D01',
      salesOrderId: 'SIM-SO-DIRECT-001',
      status: 'attention',
      riskLevel: 'medium',
      currentNodeCode: 'SIM-NODE-DIRECT-DOCUMENTS',
      nextNodeCode: 'SIM-NODE-DIRECT-QUALITY',
      exportImpact: 'attention',
      weeklyAction: '补齐客户资料后交关务复核',
      departmentCode: 'SIM-DEPT-SALES',
      primaryAlertId: 'SIM-ALERT-DIRECT-DOCUMENTS',
      updatedAt: '2034-04-26T09:05:00+08:00',
      nodes: directExportNodes.map((node) => ({ ...node }))
    },
    {
      tradePathId: 'SIM-PATH-TRANSFER',
      pathType: 'transfer-delivery',
      name: '结转交付',
      counterpart: '示例加工方 B',
      productCode: 'NCM-D01',
      salesOrderId: 'SIM-SO-TRANSFER-001',
      status: 'attention',
      riskLevel: 'high',
      currentNodeCode: 'SIM-NODE-TRANSFER-RETURN',
      nextNodeCode: 'SIM-NODE-TRANSFER-PRODUCTION',
      exportImpact: 'possible-impact',
      weeklyAction: '确认返还节奏，避免影响后续生产',
      departmentCode: 'SIM-DEPT-PRODUCTION',
      primaryAlertId: 'SIM-ALERT-TRANSFER-PRODUCTION-READINESS',
      updatedAt: '2034-04-26T09:20:00+08:00',
      nodes: transferDeliveryNodes.map((node) => ({ ...node }))
    }
  ],
  alerts,
  documentPackages,
  manualSummary: {
    manualId: 'SIM-MANUAL-001',
    displayManualNo: 'SIM-MANUAL-NO-001',
    status: 'attention',
    materialBalanceSummary: {
      title: '保税料件余额',
      quantity: 3.75,
      unit: '吨',
      summary: '当前余额可支持本周计划，但需跟踪返还节奏。'
    },
    finishedGoodsBalanceSummary: {
      title: '成品余额',
      quantity: 0,
      unit: '吨',
      summary: '成品尚未形成，待生产节点推进后更新。'
    },
    warningAlertIds: ['SIM-ALERT-MANUAL-BALANCE'],
    updatedAt: '2034-04-26T08:40:00+08:00'
  },
  weeklySummary: {
    completedNodeCodes: [
      'SIM-NODE-DIRECT-PLAN',
      'SIM-NODE-TRANSFER-PLAN',
      'SIM-NODE-TRANSFER-OUTSOURCE'
    ],
    newRiskAlertIds: [
      'SIM-ALERT-TRANSFER-RETURN-RISK',
      'SIM-ALERT-DIRECT-SHIPMENT-RISK'
    ],
    nextWeekAlertIds: [
      'SIM-ALERT-TRANSFER-PRODUCTION-READINESS',
      'SIM-ALERT-DIRECT-DOCUMENTS'
    ],
    coordinationAlertIds: ['SIM-ALERT-PROJECT-COORDINATION']
  },
  demoClock
};

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) {
    return value;
  }

  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

module.exports = deepFreeze(scenario);
