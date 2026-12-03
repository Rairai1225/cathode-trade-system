const baseProgressData = {
  projectId: 'SIM-PROJECT-001',
  productCode: 'NCM-D01',
  productName: 'NCM-D01',
  title: '两路径进度',
  status: 'attention',
  summary: '固定测试数据。',
  nodes: [],
  totalCount: 0,
  completedCount: 0,
  processingCount: 0,
  pendingCount: 0,
  attentionCount: 0,
  warningCount: 0,
  blockedCount: 0,
  updatedAt: '2034-04-26T09:30:00+08:00'
};

function responseWith(data) {
  return {
    success: true,
    data,
    meta: {
      generatedAt: '2034-04-26T09:30:00+08:00'
    },
    error: null
  };
}

module.exports = {
  explicitEmptyProgress: responseWith({
    ...baseProgressData,
    tradePaths: []
  }),
  missingProgressCollection: responseWith({
    ...baseProgressData
  }),
  nullProgressCollection: responseWith({
    ...baseProgressData,
    tradePaths: null
  }),
  invalidProgressCollection: responseWith({
    ...baseProgressData,
    tradePaths: { invalid: true }
  }),
  failedProgress: {
    success: false,
    data: null,
    meta: null,
    error: {
      code: 'fixture_failure',
      message: '静态失败 fixture。'
    }
  }
};
