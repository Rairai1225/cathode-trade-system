import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRiskBusinessTips,
  buildTaskBusinessTips,
  createEmptyRiskForm,
  createEmptyTaskCompleteForm,
  createEmptyTaskForm,
  formatAttachmentOption,
  formatUserOption,
  mapRiskFormToPayload,
  mapTaskCompleteFormToPayload,
  mapTaskFormToPayload,
  riskToForm,
  taskToForm,
  taskSourceTarget,
  validateRiskForm,
  validateTaskCompleteForm,
  validateTaskForm,
} from "./work-item-utils.mjs";

const currentDate = "2026-05-31";

test("task validation requires P0 core fields", () => {
  const errors = validateTaskForm(createEmptyTaskForm());

  assert.deepEqual(errors, [
    "请填写任务标题",
    "请选择关联对象类型",
    "请填写关联对象 ID",
    "请选择任务类型",
    "请选择负责人",
    "请选择截止日期",
    "请选择优先级",
    "请选择任务状态",
  ]);
});

test("task payload trims text and maps selected attachment note", () => {
  const payload = mapTaskFormToPayload(
    {
      title: "  补充资料  ",
      relatedEntityType: "ProcessingManual",
      relatedEntityId: " manual-1 ",
      taskType: "补正",
      assigneeId: "user-1",
      dueDate: "2026-06-10",
      priority: "高",
      status: "进行中",
      completionNote: "",
      attachmentNote: " 手工附件说明 ",
      attachmentId: "att-1",
      remark: " 备注 ",
    },
    [{ id: "att-1", fileName: "补正说明.docx", fileVersion: "V2" }],
  );

  assert.deepEqual(payload, {
    title: "补充资料",
    relatedEntityType: "ProcessingManual",
    relatedEntityId: "manual-1",
    taskType: "补正",
    assigneeId: "user-1",
    dueDate: "2026-06-10",
    priority: "高",
    status: "进行中",
    completionNote: null,
    attachmentNote: "补正说明.docx / V2",
    remark: "备注",
  });
});

test("task completion requires note and maps attachment note", () => {
  assert.deepEqual(validateTaskCompleteForm(createEmptyTaskCompleteForm()), ["请填写完成说明"]);

  const payload = mapTaskCompleteFormToPayload(
    { completionNote: " 已处理 ", attachmentNote: "", attachmentId: "att-2" },
    [{ id: "att-2", fileName: "处理记录.xlsx", fileVersion: "正式版" }],
  );

  assert.deepEqual(payload, {
    completionNote: "已处理",
    attachmentNote: "处理记录.xlsx / 正式版",
  });
});

test("task business tips cover overdue and high priority", () => {
  const tips = buildTaskBusinessTips(
    { dueDate: "2026-05-01", status: "进行中", priority: "高" },
    { currentDate },
  );

  assert.deepEqual(tips, ["任务已逾期，请尽快处理", "高优先级任务，请优先跟进"]);
  assert.deepEqual(buildTaskBusinessTips({ dueDate: "2026-05-01", status: "已完成", priority: "高" }, { currentDate }), [
    "高优先级任务，请优先跟进",
  ]);
});

test("risk validation requires P0 core fields", () => {
  const errors = validateRiskForm(createEmptyRiskForm());

  assert.deepEqual(errors, [
    "请填写风险标题",
    "请选择关联对象类型",
    "请填写关联对象 ID",
    "请选择风险类型",
    "请选择风险等级",
    "请填写风险描述",
    "请选择责任人",
    "请选择发现日期",
    "请选择要求解决日期",
    "请选择风险状态",
  ]);
});

test("risk payload trims text and maps optional fields", () => {
  const payload = mapRiskFormToPayload({
    title: "  单耗风险  ",
    relatedEntityType: "Consumption",
    relatedEntityId: " consumption-1 ",
    riskType: "单耗风险",
    riskLevel: "高",
    description: " 依据不完整 ",
    ownerId: "user-2",
    discoveredAt: "2026-05-20",
    requiredResolutionDate: "2026-06-01",
    mitigationAction: "",
    status: "处理中",
    remark: " 备注 ",
  });

  assert.deepEqual(payload, {
    title: "单耗风险",
    relatedEntityType: "Consumption",
    relatedEntityId: "consumption-1",
    riskType: "单耗风险",
    riskLevel: "高",
    description: "依据不完整",
    ownerId: "user-2",
    discoveredAt: "2026-05-20",
    requiredResolutionDate: "2026-06-01",
    mitigationAction: null,
    status: "处理中",
    remark: "备注",
  });
});

test("risk business tips cover high risk and overdue open risk", () => {
  const tips = buildRiskBusinessTips(
    { requiredResolutionDate: "2026-05-01", status: "处理中", riskLevel: "高" },
    { currentDate },
  );

  assert.deepEqual(tips, ["高风险事项，请优先处理", "风险已逾期且未关闭，请尽快跟进"]);
  assert.deepEqual(
    buildRiskBusinessTips({ requiredResolutionDate: "2026-05-01", status: "已关闭", riskLevel: "高" }, { currentDate }),
    ["高风险事项，请优先处理"],
  );
});

test("backend records map into editable forms and readable option labels", () => {
  assert.equal(formatUserOption({ name: "张三", role: "关务" }), "张三（关务）");
  assert.equal(formatAttachmentOption({ fileName: "单耗依据.xlsx", fileVersion: "V1" }), "单耗依据.xlsx / V1");

  assert.deepEqual(taskToForm({ dueDate: "2026-06-01T00:00:00.000Z", priority: "高", title: "任务" }).dueDate, "2026-06-01");
  assert.deepEqual(
    riskToForm({ discoveredAt: "2026-05-01T00:00:00.000Z", requiredResolutionDate: "2026-06-01T00:00:00.000Z" })
      .requiredResolutionDate,
    "2026-06-01",
  );
});

test("legacy manual names and export tickets retain the exact associated object", () => {
  const id = "one/two?other";
  for (const type of ["manual", "ProcessingManual"]) {
    const link = taskSourceTarget(type, id);
    assert.equal(link.page, "manual-overview");
    assert.equal(new URLSearchParams(link.route.split("?")[1]).get("manualId"), id);
  }
  assert.equal(taskSourceTarget("export_batch", id).field, "exportBatchNo");
  assert.equal(taskSourceTarget("manual", ""), null);
  assert.equal(taskSourceTarget("Other", id), null);
});
