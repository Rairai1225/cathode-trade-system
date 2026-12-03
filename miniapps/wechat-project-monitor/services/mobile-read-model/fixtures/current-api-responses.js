const UPDATED_AT = '2034-04-27T10:00:00.000Z';

function response(data) {
  return {
    success: true,
    data: { ...data, updatedAt: UPDATED_AT },
    meta: {
      dataMode: 'api',
      source: 'main-system',
      version: 'mobile-api-v1',
      generatedAt: UPDATED_AT
    }
  };
}

module.exports = {
  overview: response({
    projectId: 'API-PROJECT-001',
    projectName: '接口项目摘要',
    projectStatus: 'warning',
    productCode: 'API-PRODUCT-001',
    productName: '接口产品',
    todayAlerts: []
  }),
  progress: response({
    projectId: 'API-PROJECT-001',
    productCode: 'API-PRODUCT-001',
    productName: '接口产品',
    status: 'processing',
    currentNodeCode: 'API-NODE-001',
    nodes: [{
      id: 'API-NODE-001',
      nodeCode: 'API-NODE-001',
      nodeName: '接口通用节点',
      sortOrder: 1,
      status: 'processing',
      department: 'API-DEPT-001',
      departmentLabel: '项目管理',
      plannedAt: UPDATED_AT,
      updatedAt: UPDATED_AT
    }]
  }),
  risks: response({
    status: 'warning',
    risks: [{
      id: 'API-ALERT-RISK-001',
      alertId: 'API-ALERT-RISK-001',
      sourceType: 'risk',
      sourceId: 'API-RISK-001',
      title: '接口风险摘要',
      level: 'P1',
      status: 'warning',
      department: 'API-DEPT-001',
      departmentLabel: '项目管理',
      updatedAt: UPDATED_AT
    }]
  }),
  todos: response({
    status: 'warning',
    todos: [{
      id: 'API-ALERT-TODO-001',
      alertId: 'API-ALERT-TODO-001',
      sourceType: 'todo',
      sourceId: 'API-TODO-001',
      title: '接口关注事项',
      level: 'P2',
      status: 'pending',
      department: 'API-DEPT-001',
      departmentLabel: '项目管理',
      updatedAt: UPDATED_AT
    }]
  }),
  'weekly-summary': response({
    period: {
      startAt: '2034-04-24T00:00:00.000Z',
      endAt: '2034-04-30T23:59:59.000Z'
    },
    completedItems: [],
    inProgressItems: [],
    newRisks: [],
    nextWeekFocus: [],
    coordinationNeeds: [],
    documentSummary: {}
  }),
  'manual-balance': response({
    manualId: 'API-MANUAL-001',
    manualNo: 'API-MANUAL-DISPLAY-001',
    status: 'warning',
    bondedMaterialBalance: { title: '料件摘要', quantity: 0, unit: '项', updatedAt: UPDATED_AT },
    finishedGoodsBalance: { title: '成品摘要', quantity: 0, unit: '项', updatedAt: UPDATED_AT },
    warningItems: []
  }),
  'documents-summary': response({
    totalRequired: 1,
    completed: 0,
    missing: 1,
    status: 'warning',
    missingItems: [{
      id: 'API-DOC-ITEM-001',
      documentItemId: 'API-DOC-ITEM-001',
      title: '接口资料缺口',
      status: 'warning',
      department: 'API-DEPT-001',
      departmentLabel: '项目管理',
      updatedAt: UPDATED_AT
    }]
  })
};
