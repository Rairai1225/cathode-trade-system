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

import aboutCatalog from "../i18n/catalog-admin.mjs";
import { registerCatalogs, translateUI } from "../i18n/locale.mjs";

registerCatalogs(aboutCatalog);

test("system branding uses the approved name, subtitle and version", () => {
  assert.equal(SYSTEM_NAME, "三元正极进料加工系统");
  assert.match(SYSTEM_SUBTITLE, /电池正极材料等化工企业/);
  assert.equal(BRANDING_VERSION, "公开演示版");
  assert.equal(getShortSystemName(), "三元正极进料加工系统");
});

test("the demo identifies its audience and fictional data", () => {
  assert.equal(getContributionText(), CONTRIBUTION_TEXT);
  assert.match(CONTRIBUTION_TEXT, /订单、工厂和数量都是虚构的/);
  assert.match(SYSTEM_ABOUT_CONTENT.collaboration, /采购、仓库、生产、质量和关务/);
  assert.match(getBrandingBoundaryText(), /原始单据办理/);
});

test("the introduction explains the audience, the two stages and the records in every language", () => {
  const about = buildAboutSystemContent();
  assert.deepEqual(about.capabilities, SYSTEM_CAPABILITIES);
  assert.equal(about.name, SYSTEM_NAME);
  assert.equal(about.version, BRANDING_VERSION);
  assert.equal(getBrandingIntroText(), about.positioning);
  const fields = [about.positioning, about.goal, about.contribution, about.collaboration,
    about.subtitle, about.version, about.boundary, ...about.capabilities];
  for (const [language, concepts] of [
    ["zh-CN", [/化工企业/, /三元锂电池正极材料/, /前驱体/, /虚构/]],
    ["en", [/chemical manufacturers/, /ternary cathode materials/, /precursor/, /fictional/]],
    ["ja", [/化学メーカー/, /三元系正極材/, /前駆体/, /架空/]],
  ]) {
    const translated = fields.map(field => translateUI(field, language));
    for (const concept of concepts) assert.match(translated.join(" "), concept);
    if (language !== "zh-CN") translated.forEach((field, i) => assert.notEqual(field, fields[i]));
  }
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
