const PAGE_REQUIREMENTS = {
  home: { required: ['overview', 'progress'], optional: ['weeklySummary', 'manualBalance', 'documentsSummary'] },
  progress: { required: ['progress'], optional: [] },
  'path-detail': { required: ['progress'], optional: [] },
  risks: { required: ['risksData', 'todosData', 'progress'], optional: ['overview', 'manualBalance', 'documentsSummary', 'weeklySummary'] },
  alerts: { required: ['risksData', 'todosData', 'progress'], optional: ['overview', 'manualBalance', 'documentsSummary', 'weeklySummary'] },
  documents: { required: ['documentsSummary'], optional: ['manualBalance', 'risksData', 'todosData'] },
  'documents-topic': { required: ['documentsSummary'], optional: [] },
  'manual-topic': { required: ['manualBalance'], optional: ['risksData', 'todosData'] },
  'risk-topic': { required: ['risksData'], optional: [] },
  'todo-topic': { required: ['todosData'], optional: [] },
  'weekly-topic': { required: ['weeklySummary'], optional: ['todosData', 'risksData', 'documentsSummary'] }
};

function getPageRequirement(pageKey) {
  return PAGE_REQUIREMENTS[pageKey] || null;
}

module.exports = {
  PAGE_REQUIREMENTS,
  getPageRequirement
};
