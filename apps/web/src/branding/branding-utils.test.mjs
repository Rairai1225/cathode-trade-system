import assert from "node:assert/strict";
import test from "node:test";
import {
  BRANDING_FORBIDDEN_PHRASES,
  BRANDING_VERSION,
  CONTRIBUTION_TEXT,
  SYSTEM_ABOUT_CONTENT,
  SYSTEM_CAPABILITIES,
  SYSTEM_NAME,
  SYSTEM_SUBTITLE,
  buildAboutSystemContent,
  getBrandingBoundaryText,
  getBrandingIntroText,
  getContributionText,
  getShortSystemName,
} from "./branding-utils.mjs";

test("system branding uses the approved name, subtitle and version", () => {
  assert.equal(SYSTEM_NAME, "三元正极进料加工系统");
  assert.equal(SYSTEM_SUBTITLE, "三元正极材料的手册、库存与批次追溯");
  assert.equal(BRANDING_VERSION, "本地作品集演示版");
  assert.equal(getShortSystemName(), "三元正极进料加工系统");
});

test("contribution wording is restrained and collaborative", () => {
  assert.equal(CONTRIBUTION_TEXT, "演示范围：手册、库存、工艺与追溯");
  assert.equal(getContributionText(), "演示范围：手册、库存、工艺与追溯");
  assert.match(SYSTEM_ABOUT_CONTENT.collaboration, /适用角色：业务、关务、仓库及生产人员/);
});

test("boundary text keeps customs, finance and business fact limits clear", () => {
  const boundary = getBrandingBoundaryText();
  assert.match(boundary, /内部管理工具/);
  assert.match(boundary, /不代表海关正式认定/);
  assert.match(boundary, /不自动完成海关申报/);
  assert.match(boundary, /不自动生成财税结论|不代表财务或税务结论/);
  assert.match(boundary, /不自动修改业务事实/);
});

test("about system content includes current core capabilities", () => {
  const about = buildAboutSystemContent();
  assert.equal(about.name, SYSTEM_NAME);
  assert.equal(about.version, BRANDING_VERSION);
  assert.ok(about.capabilities.includes("保税流程导航"));
  assert.ok(about.capabilities.includes("P1 主闭环"));
  assert.ok(about.capabilities.includes("倒挂预警"));
  assert.ok(about.capabilities.includes("Dashboard 本周总结"));
  assert.ok(about.capabilities.includes("领导驾驶舱"));
  assert.ok(about.capabilities.includes("资料库 / 附件中心"));
  assert.ok(about.capabilities.includes("海关资料包"));
  assert.ok(about.capabilities.includes("关于系统"));
  assert.ok(about.capabilities.includes("任务和风险闭环"));
  assert.deepEqual(about.capabilities, SYSTEM_CAPABILITIES);
});

test("branding intro explains the platform without personal promotion", () => {
  const intro = getBrandingIntroText();
  assert.match(intro, /进口、外发、生产、出口/);
  assert.match(intro, /数量、资料和流程追溯能力/);
});

test("branding copy excludes exaggerated or sensitive claims", () => {
  const allCopy = JSON.stringify({
    about: buildAboutSystemContent(),
    boundary: getBrandingBoundaryText(),
    intro: getBrandingIntroText(),
  });

  for (const phrase of BRANDING_FORBIDDEN_PHRASES) {
    assert.doesNotMatch(allCopy, new RegExp(phrase));
  }

  assert.doesNotMatch(allCopy, /独立开发|未授权署名|海关认可系统|绝对合规|个人独创|颠覆式系统/);
});
