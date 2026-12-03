export const ACTION_VISUAL_KINDS = {
  normal: "normal",
  primary: "primary",
  inventory: "inventory",
  state: "state",
  danger: "danger",
};

export const MOTION_ACCESSIBILITY_NOTE =
  "CSS 动效需兼容 prefers-reduced-motion；用户开启减少动画时，应关闭或弱化位移、缩放和过渡效果。";

const ACTION_KIND_MAP = new Map([
  ["详情", ACTION_VISUAL_KINDS.normal],
  ["编辑", ACTION_VISUAL_KINDS.normal],
  ["筛选", ACTION_VISUAL_KINDS.normal],
  ["重置", ACTION_VISUAL_KINDS.normal],
  ["刷新", ACTION_VISUAL_KINDS.normal],
  ["查看", ACTION_VISUAL_KINDS.normal],
  ["新增", ACTION_VISUAL_KINDS.primary],
  ["保存", ACTION_VISUAL_KINDS.primary],
  ["查看本周总结", ACTION_VISUAL_KINDS.primary],
  ["查看领导驾驶舱", ACTION_VISUAL_KINDS.primary],
  ["查看业务异常提醒", ACTION_VISUAL_KINDS.primary],
  ["确认入库", ACTION_VISUAL_KINDS.inventory],
  ["确认外发出库", ACTION_VISUAL_KINDS.inventory],
  ["确认返还入库", ACTION_VISUAL_KINDS.inventory],
  ["关务确认并生成库存流水", ACTION_VISUAL_KINDS.inventory],
  ["确认出口出库并生成库存流水", ACTION_VISUAL_KINDS.inventory],
  ["工艺确认", ACTION_VISUAL_KINDS.state],
  ["确认报关", ACTION_VISUAL_KINDS.state],
  ["确认出口完成", ACTION_VISUAL_KINDS.state],
  ["更新单证状态", ACTION_VISUAL_KINDS.state],
  ["确认损耗/差异", ACTION_VISUAL_KINDS.state],
  ["停用", ACTION_VISUAL_KINDS.danger],
  ["异常关闭", ACTION_VISUAL_KINDS.danger],
  ["作废", ACTION_VISUAL_KINDS.danger],
  ["关闭风险", ACTION_VISUAL_KINDS.danger],
]);

export function getActionVisualKind(actionName) {
  return ACTION_KIND_MAP.get(String(actionName || "").trim()) || ACTION_VISUAL_KINDS.normal;
}

export function getActionVisualClassName(actionName) {
  return `action-visual-${getActionVisualKind(actionName)}`;
}

export function isInventoryAction(actionName) {
  return getActionVisualKind(actionName) === ACTION_VISUAL_KINDS.inventory;
}

export function isDangerAction(actionName) {
  return getActionVisualKind(actionName) === ACTION_VISUAL_KINDS.danger;
}
