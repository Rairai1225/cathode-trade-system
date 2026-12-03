const directExportNodes = [
  {
    nodeCode: 'SIM-NODE-DIRECT-PLAN',
    nodeName: '订单 / 计划确认',
    sortOrder: 1,
    status: 'completed',
    departmentCode: 'SIM-DEPT-PROJECT',
    plannedAt: '2034-04-23T09:00:00+08:00',
    actualAt: '2034-04-23T16:20:00+08:00',
    suggestion: '保持计划与路径摘要一致。',
    relatedObjectType: 'salesOrder',
    relatedObjectId: 'SIM-SO-DIRECT-001',
    updatedAt: '2034-04-23T16:20:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-DIRECT-DOCUMENTS',
    nodeName: '资料准备',
    sortOrder: 2,
    status: 'attention',
    departmentCode: 'SIM-DEPT-SALES',
    plannedAt: '2034-04-25T17:00:00+08:00',
    actualAt: '',
    suggestion: '补齐客户资料后交关务复核。',
    relatedObjectType: 'documentPackage',
    relatedObjectId: 'SIM-DOC-DIRECT-EXPORT-001',
    updatedAt: '2034-04-26T09:05:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-DIRECT-QUALITY',
    nodeName: '生产 / 质检',
    sortOrder: 3,
    status: 'in-progress',
    departmentCode: 'SIM-DEPT-QUALITY',
    plannedAt: '2034-04-27T10:00:00+08:00',
    actualAt: '',
    suggestion: '按计划准备质检摘要。',
    relatedObjectType: 'qualityRecord',
    relatedObjectId: 'SIM-QC-DIRECT-001',
    updatedAt: '2034-04-26T08:30:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-DIRECT-SHIPMENT',
    nodeName: '出口发运',
    sortOrder: 4,
    status: 'pending',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    plannedAt: '2034-04-29T09:00:00+08:00',
    actualAt: '',
    suggestion: '资料复核后确认出口准备节奏。',
    relatedObjectType: 'shipment',
    relatedObjectId: 'SIM-SHIP-DIRECT-001',
    updatedAt: '2034-04-26T09:05:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-DIRECT-RECEIPT',
    nodeName: '客户收货',
    sortOrder: 5,
    status: 'pending',
    departmentCode: 'SIM-DEPT-SALES',
    plannedAt: '2034-05-01T17:00:00+08:00',
    actualAt: '',
    suggestion: '等待出口节奏确认。',
    relatedObjectType: 'salesOrder',
    relatedObjectId: 'SIM-SO-DIRECT-001',
    updatedAt: '2034-04-26T09:05:00+08:00'
  }
];

const transferDeliveryNodes = [
  {
    nodeCode: 'SIM-NODE-TRANSFER-PLAN',
    nodeName: '订单 / 计划确认',
    sortOrder: 1,
    status: 'completed',
    departmentCode: 'SIM-DEPT-PROJECT',
    plannedAt: '2034-04-23T09:00:00+08:00',
    actualAt: '2034-04-23T16:20:00+08:00',
    suggestion: '保持计划与路径摘要一致。',
    relatedObjectType: 'salesOrder',
    relatedObjectId: 'SIM-SO-TRANSFER-001',
    updatedAt: '2034-04-23T16:20:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-TRANSFER-OUTSOURCE',
    nodeName: '原料 / 外发衔接',
    sortOrder: 2,
    status: 'completed',
    departmentCode: 'SIM-DEPT-WAREHOUSE',
    plannedAt: '2034-04-25T12:00:00+08:00',
    actualAt: '2034-04-25T14:00:00+08:00',
    suggestion: '继续跟踪返还计划。',
    relatedObjectType: 'externalProcess',
    relatedObjectId: 'SIM-EXT-001',
    updatedAt: '2034-04-25T14:00:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-TRANSFER-RETURN',
    nodeName: '返还前驱体',
    sortOrder: 3,
    status: 'attention',
    departmentCode: 'SIM-DEPT-PRODUCTION',
    plannedAt: '2034-04-26T08:00:00+08:00',
    actualAt: '',
    suggestion: '确认返还批次、数量和预计到厂时间。',
    relatedObjectType: 'returnBatch',
    relatedObjectId: 'SIM-RETURN-001',
    updatedAt: '2034-04-26T09:20:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-TRANSFER-PRODUCTION',
    nodeName: '正极生产',
    sortOrder: 4,
    status: 'pending',
    departmentCode: 'SIM-DEPT-PRODUCTION',
    plannedAt: '2034-04-27T09:00:00+08:00',
    actualAt: '',
    suggestion: '根据返还节奏确认生产准备。',
    relatedObjectType: 'productionBatch',
    relatedObjectId: 'SIM-PROD-001',
    updatedAt: '2034-04-26T08:50:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-TRANSFER-QUALITY',
    nodeName: '质检确认',
    sortOrder: 5,
    status: 'pending',
    departmentCode: 'SIM-DEPT-QUALITY',
    plannedAt: '2034-04-28T13:00:00+08:00',
    actualAt: '',
    suggestion: '提前确认质检资料口径。',
    relatedObjectType: 'qualityRecord',
    relatedObjectId: 'SIM-QC-TRANSFER-001',
    updatedAt: '2034-04-26T08:30:00+08:00'
  },
  {
    nodeCode: 'SIM-NODE-TRANSFER-SHIPMENT',
    nodeName: '出口发运',
    sortOrder: 6,
    status: 'pending',
    departmentCode: 'SIM-DEPT-CUSTOMS',
    plannedAt: '2034-04-30T09:00:00+08:00',
    actualAt: '',
    suggestion: '结合生产和资料状态确认出口准备。',
    relatedObjectType: 'shipment',
    relatedObjectId: 'SIM-SHIP-TRANSFER-001',
    updatedAt: '2034-04-26T09:05:00+08:00'
  }
];

module.exports = {
  directExportNodes,
  transferDeliveryNodes
};
