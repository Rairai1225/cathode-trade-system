export const ACTION_LEVELS = Object.freeze({
  readonly: "readonly",
  draft: "draft",
  primary: "primary",
  state: "state",
  inventory: "inventory",
  recalculate: "recalculate",
  danger: "danger",
});

export const ACTION_LEVEL_LABELS = Object.freeze({
  [ACTION_LEVELS.readonly]: "只读",
  [ACTION_LEVELS.draft]: "草稿",
  [ACTION_LEVELS.primary]: "保存",
  [ACTION_LEVELS.state]: "状态动作",
  [ACTION_LEVELS.inventory]: "库存动作",
  [ACTION_LEVELS.recalculate]: "重算动作",
  [ACTION_LEVELS.danger]: "危险动作",
});

export const ACTION_CONFIRM_TEXT = Object.freeze({
  readonly: "本操作只用于查看或跳转，不会修改业务数据。",
  draft: "本操作只生成可编辑草稿，不会自动保存。保存前请重新核对关键字段。",
  primary: "本操作会保存当前表单内容，不会生成库存流水。保存后用于后续页面引用。",
  state: "本操作只更新业务状态或说明，不生成库存流水，也不重算手册余额。",
  inventory: "本操作会生成库存流水并重算手册余额。提交前请确认数量、日期、库存地点和业务事实无误。",
  productionCustoms:
    "生产关务确认会同时生成生产领用出库和生产产出入库库存流水，并重算手册余额。若只是工艺复核，请使用工艺确认。",
  recalculate: "本操作会基于现有库存流水重新计算手册余额，不会新增库存流水。",
  danger:
    "本操作会改变记录状态，需人工确认。已生成的库存流水不会被自动删除，后续如需调整应按业务规则处理。",
});

const ACTION_DEFINITIONS = Object.freeze({
  viewDetail: { level: ACTION_LEVELS.readonly, label: "查看详情" },
  viewSource: { level: ACTION_LEVELS.readonly, label: "查看来源" },
  viewCustomsPackage: { level: ACTION_LEVELS.readonly, label: "查看海关资料包" },
  viewBottlenecks: { level: ACTION_LEVELS.readonly, label: "查看卡点管理" },
  viewManualOverview: { level: ACTION_LEVELS.readonly, label: "查看手册监管视图" },
  viewManualTimeline: { level: ACTION_LEVELS.readonly, label: "查看手册全链路时间线" },
  refresh: { level: ACTION_LEVELS.readonly, label: "刷新" },
  filter: { level: ACTION_LEVELS.readonly, label: "筛选" },
  backToList: { level: ACTION_LEVELS.readonly, label: "返回列表" },

  createRecord: { level: ACTION_LEVELS.draft, label: "新增" },
  editRecord: { level: ACTION_LEVELS.draft, label: "编辑" },
  copyPreviousBatch: { level: ACTION_LEVELS.draft, label: "复制上一批" },
  copyAsDraft: { level: ACTION_LEVELS.draft, label: "复制为新草稿" },
  useTemplate: { level: ACTION_LEVELS.draft, label: "使用模板" },
  generateCode: { level: ACTION_LEVELS.draft, label: "自动生成编号" },
  resetFilters: { level: ACTION_LEVELS.draft, label: "重置筛选" },

  saveRecord: { level: ACTION_LEVELS.primary, label: "保存" },
  saveAttachment: { level: ACTION_LEVELS.primary, label: "保存资料台账" },
  saveConsumption: { level: ACTION_LEVELS.primary, label: "保存单耗" },
  saveTask: { level: ACTION_LEVELS.primary, label: "保存任务" },
  saveRisk: { level: ACTION_LEVELS.primary, label: "保存风险" },
  saveManualDocument: { level: ACTION_LEVELS.primary, label: "保存资料清单" },

  confirmImportDeclared: { level: ACTION_LEVELS.state, label: "进口确认报关" },
  confirmProductionProcess: { level: ACTION_LEVELS.state, label: "生产工艺确认" },
  confirmOutsourcingLoss: { level: ACTION_LEVELS.state, label: "外发确认损耗/差异" },
  confirmProductionLoss: { level: ACTION_LEVELS.state, label: "生产确认损耗/差异" },
  confirmExportDeclared: { level: ACTION_LEVELS.state, label: "出口确认报关" },
  confirmExported: { level: ACTION_LEVELS.state, label: "确认出口完成" },
  updateExportDocuments: { level: ACTION_LEVELS.state, label: "更新单证状态" },
  completeTask: { level: ACTION_LEVELS.state, label: "任务完成" },
  closeRisk: { level: ACTION_LEVELS.state, label: "风险关闭" },

  confirmImportInbound: { level: ACTION_LEVELS.inventory, label: "确认入库并生成库存流水" },
  confirmOutsourcingIssue: { level: ACTION_LEVELS.inventory, label: "确认外发出库并生成库存流水" },
  confirmOutsourcingReturn: { level: ACTION_LEVELS.inventory, label: "确认返还入库并生成库存流水" },
  confirmProductionCustoms: {
    level: ACTION_LEVELS.inventory,
    label: "关务确认并生成生产库存流水",
    confirmText: ACTION_CONFIRM_TEXT.productionCustoms,
  },
  confirmExportOutbound: { level: ACTION_LEVELS.inventory, label: "确认出口出库并生成库存流水" },
  saveInventoryAdjustment: { level: ACTION_LEVELS.inventory, label: "保存调整流水并重算手册余额" },

  manualBalanceRecalculate: { level: ACTION_LEVELS.recalculate, label: "重算手册余额" },

  abnormalClose: { level: ACTION_LEVELS.danger, label: "异常关闭" },
  disableRecord: { level: ACTION_LEVELS.danger, label: "停用" },
  voidRecord: { level: ACTION_LEVELS.danger, label: "作废" },
  cancelTask: { level: ACTION_LEVELS.danger, label: "取消任务" },
  disableAttachment: { level: ACTION_LEVELS.danger, label: "停用资料" },
});

const ACTION_ALIASES = Object.freeze({
  查看详情: "viewDetail",
  详情: "viewDetail",
  查看来源: "viewSource",
  刷新: "refresh",
  查询: "filter",
  筛选: "filter",
  新增: "createRecord",
  编辑: "editRecord",
  复制: "copyPreviousBatch",
  复制上一批: "copyPreviousBatch",
  复制为新草稿: "copyAsDraft",
  使用模板: "useTemplate",
  保存: "saveRecord",
  确认报关: "confirmImportDeclared",
  工艺确认: "confirmProductionProcess",
  确认损耗: "confirmOutsourcingLoss",
  "确认损耗/差异": "confirmOutsourcingLoss",
  确认出口完成: "confirmExported",
  更新单证状态: "updateExportDocuments",
  确认入库: "confirmImportInbound",
  确认外发出库: "confirmOutsourcingIssue",
  确认返还入库: "confirmOutsourcingReturn",
  关务确认: "confirmProductionCustoms",
  关务确认并生成库存流水: "confirmProductionCustoms",
  确认出口出库: "confirmExportOutbound",
  停用: "disableRecord",
  异常关闭: "abnormalClose",
  作废: "voidRecord",
  关闭风险: "closeRisk",
});

function normalizeActionKey(actionKey) {
  if (!actionKey) return "viewDetail";
  return ACTION_DEFINITIONS[actionKey] ? actionKey : ACTION_ALIASES[actionKey] || actionKey;
}

export function getActionDefinition(actionKey) {
  const normalizedKey = normalizeActionKey(actionKey);
  return ACTION_DEFINITIONS[normalizedKey] || { level: ACTION_LEVELS.readonly, label: String(actionKey || "查看") };
}

export function getActionLevel(actionKey) {
  return getActionDefinition(actionKey).level;
}

export function getActionLevelLabel(actionKey) {
  return ACTION_LEVEL_LABELS[getActionLevel(actionKey)] || ACTION_LEVEL_LABELS[ACTION_LEVELS.readonly];
}

export function getActionButtonClassName(actionKey) {
  return `action-button-${getActionLevel(actionKey)}`;
}

export function getActionTag(actionKey) {
  return getActionLevelLabel(actionKey);
}

export function getActionTagClassName(actionKey) {
  return `action-tag action-tag-${getActionLevel(actionKey)}`;
}

export function getActionConfirmText(actionKey) {
  const definition = getActionDefinition(actionKey);
  if (definition.confirmText) return definition.confirmText;
  return ACTION_CONFIRM_TEXT[definition.level] || ACTION_CONFIRM_TEXT.readonly;
}

export function requiresSecondConfirm(actionKey) {
  return [ACTION_LEVELS.inventory, ACTION_LEVELS.recalculate, ACTION_LEVELS.danger].includes(getActionLevel(actionKey));
}

export function createsInventoryMovement(actionKey) {
  return getActionLevel(actionKey) === ACTION_LEVELS.inventory;
}

export function recalculatesManualBalance(actionKey) {
  return [ACTION_LEVELS.inventory, ACTION_LEVELS.recalculate].includes(getActionLevel(actionKey));
}

export function isStateOnlyAction(actionKey) {
  return getActionLevel(actionKey) === ACTION_LEVELS.state;
}

export function isDangerAction(actionKey) {
  return getActionLevel(actionKey) === ACTION_LEVELS.danger;
}

export function isReadonlyAction(actionKey) {
  return getActionLevel(actionKey) === ACTION_LEVELS.readonly;
}

export function isDraftAction(actionKey) {
  return getActionLevel(actionKey) === ACTION_LEVELS.draft;
}

export function getActionBoundaryNote(actionKeyOrLevel = "readonly") {
  const level = ACTION_LEVELS[actionKeyOrLevel] ? actionKeyOrLevel : getActionLevel(actionKeyOrLevel);
  return ACTION_CONFIRM_TEXT[level] || ACTION_CONFIRM_TEXT.readonly;
}

export function getPageActionSummary(pageKey) {
  const summaries = {
    import:
      "确认报关只更新报关状态；确认入库会生成进口入库库存流水并重算手册余额；复制上一批只生成草稿。",
    outsourcing:
      "确认外发出库和返还入库会生成库存流水；损耗/差异只更新状态；异常关闭不会删除已生成库存流水。",
    production:
      "工艺确认不生成库存流水；关务确认会生成生产领用出库和生产产出入库库存流水；复制上一批只生成草稿。",
    export:
      "确认出口出库会生成库存流水；确认报关、出口完成和单证状态只更新状态；异常关闭不会删除历史流水。",
    workshop:
      "车间简化操作中的入库、出库和返还动作会生成库存流水；生产确认仅跳转完整页面；异常反馈不自动创建风险。",
    manualBalance:
      "手册余额重算基于现有库存流水重新计算，不会新增库存流水。",
    readonly:
      "本页以查看、跳转和汇总为主，不会修改业务数据。",
  };
  return summaries[pageKey] || summaries.readonly;
}
