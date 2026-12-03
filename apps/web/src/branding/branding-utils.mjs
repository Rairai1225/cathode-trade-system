export const SYSTEM_NAME = "三元正极进料加工系统";
export const SYSTEM_SUBTITLE = "三元正极材料的手册、库存与批次追溯";
export const SHORT_SYSTEM_NAME = "三元正极进料加工系统";
export const BRANDING_VERSION = "本地作品集演示版";
export const CONTRIBUTION_TEXT = "演示范围：手册、库存、工艺与追溯";
export const COLLABORATION_TEXT = "适用角色：业务、关务、仓库及生产人员";

export const SYSTEM_CAPABILITIES = [
  "保税流程导航",
  "P1 主闭环",
  "手册余额",
  "进口批次",
  "库存流水",
  "外发加工",
  "生产投入产出",
  "出口批次",
  "倒挂预警",
  "Dashboard 本周总结",
  "领导驾驶舱",
  "资料库 / 附件中心",
  "海关资料包",
  "关于系统",
  "任务和风险闭环",
];

export const BRANDING_FORBIDDEN_PHRASES = [
  "独立开发",
  "未授权署名",
  "海关认可系统",
  "绝对合规",
  "个人独创",
  "颠覆式系统",
  "全公司最先进",
];

export const SYSTEM_ABOUT_CONTENT = {
  name: SYSTEM_NAME,
  subtitle: SYSTEM_SUBTITLE,
  version: BRANDING_VERSION,
  positioning:
    "面向新能源三元正极材料进料加工业务的内部协同管理平台，用于支持手册备案、保税进口、外发加工、生产投入产出、出口批次、库存流水、手册余额、倒挂预警、任务风险和资料台账管理。",
  goal:
    "将进料加工业务中的手册、进口、外发、生产、出口、库存流水、手册余额、倒挂预警、任务风险和资料台账形成统一协同视图，减少人工重复整理和信息断点。",
  contribution: CONTRIBUTION_TEXT,
  collaboration: COLLABORATION_TEXT,
};

export function getShortSystemName() {
  return SHORT_SYSTEM_NAME;
}

export function getContributionText() {
  return CONTRIBUTION_TEXT;
}

export function getBrandingBoundaryText() {
  return "本系统为内部管理工具，不代表海关正式认定，不自动完成海关申报，不自动生成财税结论，不代表财务或税务结论，不自动修改业务事实。涉及正式申报、核销、补税、单证和合规判断时，仍需关务、财务、业务和管理人员结合原始资料人工复核。";
}

export function getBrandingIntroText() {
  return "围绕进口、外发、生产、出口、倒挂预警和任务风险闭环，沉淀进料加工业务的数量、资料和流程追溯能力。";
}

export function buildAboutSystemContent() {
  return {
    ...SYSTEM_ABOUT_CONTENT,
    capabilities: [...SYSTEM_CAPABILITIES],
    boundary: getBrandingBoundaryText(),
  };
}
