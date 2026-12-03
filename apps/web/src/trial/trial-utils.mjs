import { BRANDING_VERSION } from "../branding/branding-utils.mjs";

export const P1_TRIAL_VERSION_NAME = BRANDING_VERSION;

export const P1_TRIAL_SCOPE_ITEMS = [
  "登录和首页工作台",
  "保税流程导航",
  "基础档案",
  "手册备案",
  "资料库 / 附件中心",
  "海关资料包",
  "进口批次",
  "库存流水",
  "手册余额",
  "外发加工",
  "生产投入产出",
  "出口批次",
  "倒挂预警",
  "Dashboard 本周总结",
  "领导驾驶舱",
  "任务管理",
  "风险事项",
  "关于系统",
];

export const P1_TRIAL_RECOMMENDED_PATH = [
  "登录系统",
  "先看首页工作台",
  "打开关于系统",
  "打开保税流程导航",
  "查看基础档案",
  "查看进料加工手册",
  "查看资料库 / 附件中心",
  "查看海关资料包",
  "查看进口批次并确认入库",
  "查看库存流水和手册余额",
  "查看外发加工并确认外发 / 返还",
  "查看生产投入产出并区分工艺确认和关务确认",
  "查看出口批次并确认出口出库、报关、单证状态",
  "查看倒挂预警",
  "查看任务和风险",
  "回到 Dashboard 查看本周总结和领导驾驶舱",
  "填写试用反馈",
];

export const P1_TRIAL_FORBIDDEN_ACTIONS = [
  "不要把系统提醒直接当作海关正式结论。",
  "不要把资料库路径当作真实文件上传。",
  "不要在未理解库存影响前反复确认入库、外发、生产、出口动作。",
  "不要用测试数据覆盖真实资料。",
  "不要随意停用基础字典。",
  "不要随意停用手册、料件、成品、单耗等基础资料。",
  "不要把本周总结或领导驾驶舱当作正式报告。",
  "不要把海关资料包当作正式提交资料。",
  "如产生临时测试数据，试用结束后需要说明是否执行 db:seed 恢复。",
];

export const P1_TRIAL_DOCUMENT_LINKS = [
  { key: "guide", label: "P1 内部试用说明", href: "/docs/p1-internal-trial-guide.md" },
  { key: "feedback", label: "P1 试用反馈模板", href: "/docs/p1-feedback-template.md" },
  { key: "summary", label: "P1 反馈汇总表说明", href: "/docs/p1-feedback-summary-template.md" },
  { key: "priority", label: "P1 反馈问题分级规则", href: "/docs/p1-feedback-priority-rules.md" },
  { key: "checklist", label: "P1 试用前检查清单", href: "/docs/p1-trial-checklist.md" },
];

export const P1_TRIAL_FEEDBACK_TYPES = [
  "看不懂",
  "不好用",
  "字段不符合实际",
  "流程不符合实际",
  "数据不准确",
  "页面报错",
  "样式显示问题",
  "权限 / 账号问题",
  "资料归档问题",
  "其他",
];

export const P1_TRIAL_PRIORITY_RULES = [
  {
    key: "P0",
    label: "P0 / 阻塞级",
    description: "影响登录、页面打开、关键确认动作、库存流水、手册余额或数据保存，导致试用无法继续。",
    examples: ["无法登录", "首页无法打开", "核心页面无法进入", "关键确认动作报错", "库存流水生成明显错误", "手册余额重算明显错误", "数据保存失败", "页面严重崩溃"],
  },
  {
    key: "P1",
    label: "P1 / 高优先级",
    description: "影响主要试用路径、关键业务字段、核心流程理解或风险判断，需要优先安排修正。",
    examples: ["关键业务字段缺失", "关键流程不符合实际", "各部门无法完成主要试用路径", "倒挂预警明显误导", "海关资料包关键分区缺失", "资料库无法满足基本筛选", "页面文案导致明显误解"],
  },
  {
    key: "P2",
    label: "P2 / 中优先级",
    description: "影响效率、理解或局部体验，但可以通过说明或临时绕开继续试用。",
    examples: ["字段名称不够清楚", "页面操作不够顺手", "筛选项需要补充", "提示文案需要优化", "样式轻微影响阅读", "统计口径需要解释"],
  },
  {
    key: "P3",
    label: "P3 / 低优先级",
    description: "不影响主链路试用，适合进入后续体验优化或增强任务。",
    examples: ["美观建议", "排版优化", "小文案调整", "非核心字段排序", "后续增强建议"],
  },
];

export function getP1TrialBoundaryText() {
  return "当前版本可用于内部管理和试用反馈，不代表正式生产系统，不代表海关正式认定，不自动完成海关申报，不自动生成财税结论，不自动生成正式出口单证，不自动提交资料，不做真实文件上传，不接 ERP/MES/海关单一窗口，不建议直接用作正式唯一台账。";
}

export function getP1TrialDocumentLink(key) {
  return P1_TRIAL_DOCUMENT_LINKS.find((item) => item.key === key) || null;
}

export function getP1TrialPriorityLabel(key) {
  return P1_TRIAL_PRIORITY_RULES.find((item) => item.key === key)?.label || "未分级";
}

export function getP1TrialChecklistItems() {
  return [
    "是否能登录。",
    "菜单是否完整。",
    "基础档案是否有示例数据。",
    "手册是否有示例数据。",
    "进口批次是否可确认入库。",
    "外发加工是否可确认外发和返还。",
    "生产投入产出是否可关务确认。",
    "出口批次是否可确认出口出库。",
    "库存流水是否能看到来源。",
    "手册余额是否能重算。",
    "倒挂预警是否能打开。",
    "任务和风险是否能查看。",
    "页面说明是否清楚。",
    "是否有明显过期文案。",
    "是否执行 npm run check。",
    "是否执行 db:seed 恢复示例数据。",
    "是否已记录本机 Playwright 或 Chromium 环境问题。",
    "是否已确认 3000/3001 为当前项目进程。",
  ];
}

export function buildP1TrialSummary() {
  return {
    version: P1_TRIAL_VERSION_NAME,
    goal:
      "本次试用用于验证三元正极进料加工系统 P1 主闭环是否能够支撑内部对手册、资料、进口、外发、生产、出口、倒挂预警、资料包、任务和风险的统一管理与追溯。",
    recommendedCycle: "建议 1 到 2 周，小范围试用。",
    recommendedUsers: ["业务 1 人", "关务 1 人", "仓库 1 人", "生产 / 工艺 1 人", "管理人员 1 人", "试用协调人 1 人"],
    scope: [...P1_TRIAL_SCOPE_ITEMS],
    path: [...P1_TRIAL_RECOMMENDED_PATH],
    forbiddenActions: [...P1_TRIAL_FORBIDDEN_ACTIONS],
    documents: [...P1_TRIAL_DOCUMENT_LINKS],
    boundary: getP1TrialBoundaryText(),
  };
}
