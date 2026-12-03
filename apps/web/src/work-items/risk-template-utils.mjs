const riskTemplates = [
  {
    key: "手册即将到期",
    label: "手册即将到期",
    title: "手册有效期或核销截止日期临近",
    riskType: "手册风险",
    riskLevel: "高",
    description: "手册有效期或核销截止日期临近，若未及时完成变更、延期或核销，可能影响后续出口或核销处理。",
    mitigationAction: "请关务确认手册剩余有效期、未完成订单和资料状态，必要时提前申请变更、延期或准备核销资料。",
  },
  {
    key: "资料未补正",
    label: "资料未补正",
    title: "手册资料存在补正或缺失",
    riskType: "资料风险",
    riskLevel: "中",
    description: "手册备案或变更所需资料尚未补齐，可能影响海关审核进度。",
    mitigationAction: "请责任部门按资料清单补充文件，并确认附件是否为正式版、是否已提交海关。",
  },
  {
    key: "单耗未确认",
    label: "单耗未确认",
    title: "单耗尚未完成工艺或关务确认",
    riskType: "单耗风险",
    riskLevel: "高",
    description: "单耗尚未完成工艺或关务确认，可能影响手册备案、单耗申报或后续核销。",
    mitigationAction: "请工艺确认净耗、损耗原因和测算依据，关务确认申报口径和附件资料。",
  },
  {
    key: "外发加工备案未完成",
    label: "外发加工备案未完成",
    title: "外发加工备案状态未完成",
    riskType: "外发加工风险",
    riskLevel: "高",
    description: "手册涉及外发加工，但备案状态尚未完成，可能影响保税料件外发加工合规性。",
    mitigationAction: "请关务确认外发加工单位、加工路径、物料流向和备案资料是否完整。",
  },
  {
    key: "附件未提交海关",
    label: "附件未提交海关",
    title: "关键附件尚未提交海关",
    riskType: "附件风险",
    riskLevel: "中",
    description: "关键附件尚未标记为已提交海关，可能导致备案、补正或申报资料留痕不完整。",
    mitigationAction: "请确认附件版本、正式版状态和提交日期，必要时补充提交记录。",
  },
  {
    key: "物料流向不清",
    label: "物料流向不清",
    title: "保税料件或中间品流向不清",
    riskType: "物料流向风险",
    riskLevel: "高",
    description: "保税料件、中间品或最终成品的加工路径和流向记录不清，可能影响外发加工说明、单耗说明和后续核销追溯。",
    mitigationAction: "请工艺和关务共同确认标准路径、路径步骤和手册实际物料流向记录。",
  },
];

export const riskTemplateOptions = riskTemplates.map((template) => ({
  label: template.label,
  value: template.key,
}));

export function getRiskTemplates() {
  return riskTemplates.map((template) => ({ ...template }));
}

export function applyRiskTemplate(templateKey, currentForm) {
  const template = riskTemplates.find((item) => item.key === templateKey);
  if (!template) return currentForm;
  return {
    ...currentForm,
    title: template.title,
    riskType: template.riskType,
    riskLevel: template.riskLevel,
    description: template.description,
    mitigationAction: template.mitigationAction,
  };
}

export function applyRiskTemplateToForm(form, templateLabel) {
  const template = riskTemplates.find((item) => item.key === templateLabel || item.label === templateLabel);
  if (!template) return form;
  return {
    ...form,
    title: template.title,
    riskType: template.riskType,
    riskLevel: template.riskLevel,
    riskDescription: template.description,
    handlingMeasure: template.mitigationAction,
  };
}
