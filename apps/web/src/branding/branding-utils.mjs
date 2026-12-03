export const SYSTEM_NAME = "三元正极进料加工系统";
export const SYSTEM_SUBTITLE = "面向电池正极材料等化工企业，按订单管理进口原料、加工和交付。";
export const SHORT_SYSTEM_NAME = "三元正极进料加工系统";
export const BRANDING_VERSION = "公开演示版";
export const CONTRIBUTION_TEXT = "公开版中的订单、工厂和数量都是虚构的。";
export const COLLABORATION_TEXT = "采购、仓库、生产、质量和关务人员可以按订单或批次查询记录。";

export const SYSTEM_CAPABILITIES = [
  "核对进口原料的到货量和库存",
  "核对发往合作工厂的原料和收回的前驱体",
  "查看每批成品的原料用量和质检结果",
  "查询成品交付情况和待补的海关资料",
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
    "这套系统适合开展加工贸易的化工企业，尤其适合三元锂电池正极材料生产企业。进料加工是指企业自行采购进口原料，再加工成供出口的产品。",
  goal:
    "例如，把硫酸镍、硫酸钴送到合作工厂，制成前驱体（生产正极材料的中间品）。前驱体运回后，与氢氧化锂混合、烧结，制成正极材料。",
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
  return "系统可帮助关务人员整理和核对资料。正式申报、手册核销和税务处理仍由相关人员根据原始单据办理。";
}

export function getBrandingIntroText() {
  return SYSTEM_ABOUT_CONTENT.positioning;
}

export function buildAboutSystemContent() {
  return {
    ...SYSTEM_ABOUT_CONTENT,
    capabilities: [...SYSTEM_CAPABILITIES],
    boundary: getBrandingBoundaryText(),
  };
}
