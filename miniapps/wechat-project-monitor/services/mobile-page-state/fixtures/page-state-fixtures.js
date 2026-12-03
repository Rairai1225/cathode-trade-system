function dataState(overrides = {}) {
  return {
    sourceType: 'api',
    sourceLabel: 'API / 主系统数据',
    fallbackToMock: false,
    errorMessage: '',
    meta: {
      readModelVersion: 'mobile-read-model-v1',
      sourceSystem: 'mobile-api',
      transportVersion: 'current-mobile-api',
      isFallback: false,
      isPartial: false,
      missingFields: [],
      diagnostics: {
        unknownStatusFields: [],
        normalizationWarnings: []
      }
    },
    ...overrides
  };
}

function resource(overrides = {}) {
  return { dataState: dataState(), ...overrides };
}

module.exports = {
  ready: resource({ tradePaths: [{ id: 'API-PATH-001' }] }),
  partial: resource({
    tradePaths: [{ id: 'API-PATH-001' }],
    dataState: dataState({
      meta: {
        ...dataState().meta,
        isPartial: true,
        missingFields: ['progress.paths[0].department']
      }
    })
  }),
  empty: resource({ tradePaths: [] }),
  pendingSync: resource({
    tradePaths: [],
    dataState: dataState({
      meta: {
        ...dataState().meta,
        isPartial: true,
        missingFields: ['progress.paths']
      }
    })
  }),
  error: resource({
    dataState: dataState({ errorMessage: 'network failure at internal URL' })
  }),
  fallback: resource({
    tradePaths: [{ id: 'SIM-PATH-DIRECT' }],
    dataState: dataState({
      sourceType: 'mock',
      sourceLabel: '演示版',
      fallbackToMock: true,
      errorMessage: 'network failure',
      meta: { ...dataState().meta, sourceSystem: 'personal-demo', transportVersion: 'demo-v1', isFallback: true }
    })
  }),
  unknown: resource({
    tradePaths: [{ id: 'API-PATH-001' }],
    dataState: dataState({
      meta: {
        ...dataState().meta,
        isPartial: true,
        diagnostics: { unknownStatusFields: ['progress.paths[0].status'], normalizationWarnings: [] }
      }
    })
  }),
  noDepartment: resource({ departmentLabel: '' }),
  noPathId: resource({ tradePaths: [{ id: '' }] }),
  noDetailObject: resource({ tradePaths: [] }),
  partialDocuments: resource({
    categorySummary: [{ id: 'export', title: '出口资料', totalCount: 2, missingCount: 1 }],
    dataState: dataState({
      meta: { ...dataState().meta, isPartial: true, missingFields: ['documents.packages.manual'] }
    })
  }),
  emptyAlerts: resource({ risks: [] }),
  emptyPaths: resource({ tradePaths: [] }),
  emptyWeekly: resource({ completedItems: [], inProgressItems: [], newRisks: [], nextWeekFocus: [], coordinationNeeds: [] }),
  invalidTime: resource({ updatedAt: '' })
};
