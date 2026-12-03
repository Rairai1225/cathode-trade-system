import assert from "node:assert/strict";
import test from "node:test";
import {
  P1_TRIAL_DOCUMENT_LINKS,
  P1_TRIAL_FEEDBACK_TYPES,
  P1_TRIAL_FORBIDDEN_ACTIONS,
  P1_TRIAL_PRIORITY_RULES,
  P1_TRIAL_RECOMMENDED_PATH,
  P1_TRIAL_SCOPE_ITEMS,
  P1_TRIAL_VERSION_NAME,
  buildP1TrialSummary,
  getP1TrialBoundaryText,
  getP1TrialChecklistItems,
  getP1TrialDocumentLink,
  getP1TrialPriorityLabel,
} from "./trial-utils.mjs";

test("P1 trial version and boundary are explicit", () => {
  assert.equal(P1_TRIAL_VERSION_NAME, "本地作品集演示版");

  const boundary = getP1TrialBoundaryText();
  assert.match(boundary, /内部管理和试用反馈/);
  assert.match(boundary, /不代表正式生产系统/);
  assert.match(boundary, /不代表海关正式认定/);
  assert.match(boundary, /不自动生成财税结论/);
  assert.match(boundary, /不做真实文件上传/);
  assert.match(boundary, /不建议直接用作正式唯一台账/);
});

test("trial scope covers the current P1 main loop and management views", () => {
  assert.ok(P1_TRIAL_SCOPE_ITEMS.includes("登录和首页工作台"));
  assert.ok(P1_TRIAL_SCOPE_ITEMS.includes("保税流程导航"));
  assert.ok(P1_TRIAL_SCOPE_ITEMS.includes("资料库 / 附件中心"));
  assert.ok(P1_TRIAL_SCOPE_ITEMS.includes("海关资料包"));
  assert.ok(P1_TRIAL_SCOPE_ITEMS.includes("倒挂预警"));
  assert.ok(P1_TRIAL_SCOPE_ITEMS.includes("Dashboard 本周总结"));
  assert.ok(P1_TRIAL_SCOPE_ITEMS.includes("领导驾驶舱"));
  assert.ok(P1_TRIAL_SCOPE_ITEMS.includes("关于系统"));
});

test("recommended path starts from login and ends with feedback", () => {
  assert.equal(P1_TRIAL_RECOMMENDED_PATH[0], "登录系统");
  assert.match(P1_TRIAL_RECOMMENDED_PATH.join(" "), /打开关于系统/);
  assert.match(P1_TRIAL_RECOMMENDED_PATH.join(" "), /确认出口出库、报关、单证状态/);
  assert.equal(P1_TRIAL_RECOMMENDED_PATH.at(-1), "填写试用反馈");
});

test("forbidden actions protect business data and trial boundaries", () => {
  const copy = P1_TRIAL_FORBIDDEN_ACTIONS.join(" ");
  assert.match(copy, /不要把系统提醒直接当作海关正式结论/);
  assert.match(copy, /不要把资料库路径当作真实文件上传/);
  assert.match(copy, /不要在未理解库存影响前反复确认入库、外发、生产、出口动作/);
  assert.match(copy, /不要把本周总结或领导驾驶舱当作正式报告/);
  assert.match(copy, /不要把海关资料包当作正式提交资料/);
});

test("feedback document links and type labels are stable", () => {
  assert.deepEqual(P1_TRIAL_DOCUMENT_LINKS.map((item) => item.label), [
    "P1 内部试用说明",
    "P1 试用反馈模板",
    "P1 反馈汇总表说明",
    "P1 反馈问题分级规则",
    "P1 试用前检查清单",
  ]);
  assert.equal(getP1TrialDocumentLink("feedback").href, "/docs/p1-feedback-template.md");
  assert.ok(P1_TRIAL_FEEDBACK_TYPES.includes("看不懂"));
  assert.ok(P1_TRIAL_FEEDBACK_TYPES.includes("资料归档问题"));
});

test("priority rules use P0 to P3 trial severity labels", () => {
  assert.deepEqual(P1_TRIAL_PRIORITY_RULES.map((rule) => rule.key), ["P0", "P1", "P2", "P3"]);
  assert.equal(getP1TrialPriorityLabel("P0"), "P0 / 阻塞级");
  assert.equal(getP1TrialPriorityLabel("P1"), "P1 / 高优先级");
  assert.equal(getP1TrialPriorityLabel("unknown"), "未分级");
  assert.match(P1_TRIAL_PRIORITY_RULES[0].examples.join(" "), /无法登录/);
  assert.match(P1_TRIAL_PRIORITY_RULES[1].examples.join(" "), /关键业务字段缺失/);
});

test("trial summary and checklist are ready for read-only frontend entry", () => {
  const summary = buildP1TrialSummary();
  assert.equal(summary.version, P1_TRIAL_VERSION_NAME);
  assert.match(summary.goal, /验证三元正极进料加工系统 P1 主闭环/);
  assert.equal(summary.documents.length, 5);
  assert.ok(summary.scope.includes("任务管理"));
  assert.ok(summary.forbiddenActions.length >= 8);

  const checklist = getP1TrialChecklistItems();
  assert.match(checklist.join(" "), /是否能登录/);
  assert.match(checklist.join(" "), /是否已确认 3000\/3001 为当前项目进程/);
  assert.match(checklist.join(" "), /是否已记录本机 Playwright 或 Chromium 环境问题/);
});
