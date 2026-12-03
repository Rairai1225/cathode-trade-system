function cleanText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

export const PDA_WORK_REQUEST_STATUS_OPTIONS = [
  { value: "draft", label: "草稿" },
  { value: "submitted", label: "待审核" },
  { value: "supplement_required", label: "要求补充" },
  { value: "approved", label: "已通过" },
  { value: "rejected", label: "已驳回" },
  { value: "executed", label: "已执行" },
  { value: "voided", label: "已作废" },
  { value: "failed", label: "执行失败" },
];

export const PDA_WORK_REQUEST_WORK_TYPE_OPTIONS = [
  { value: "inbound", label: "原料入库" },
  { value: "outsource_issue", label: "外发出库" },
  { value: "outsource_return", label: "返还入库" },
  { value: "production_issue", label: "生产领用" },
  { value: "production_output", label: "生产产出" },
  { value: "export_outbound", label: "出口出库" },
  { value: "query", label: "异常数据：查询" },
];

export const PDA_WORK_REQUEST_PRIORITY_OPTIONS = [
  { value: "low", label: "低" },
  { value: "normal", label: "普通" },
  { value: "high", label: "加急" },
  { value: "urgent", label: "异常" },
];

export const PDA_WORK_REQUEST_EXECUTION_STATUS_OPTIONS = [
  { value: "pending", label: "待执行" },
  { value: "executing", label: "执行中" },
  { value: "validation_failed", label: "执行前校验未通过" },
  { value: "success", label: "执行成功" },
  { value: "executed", label: "已执行" },
  { value: "failed", label: "执行失败" },
];

export const PDA_WORK_REQUEST_ACTIONS = {
  approveAndExecute: "approve-and-execute",
  requireSupplement: "require-supplement",
  reject: "reject",
  void: "void",
};

export const PDA_WORK_REQUEST_EXECUTION_WARNING_TEXT =
  "本操作会先将关联扫码确认置为已确认，再调用现有库存联动服务。执行后将正式影响库存、手册余额和二维码状态：系统会按现有库存联动规则生成库存流水、重算手册余额并更新二维码状态。";

const PDA_WORK_REQUEST_STATUS_HELP = {
  draft: "草稿尚未提交，不进入管理员审核。",
  submitted: "现场已提交，等待管理员处理；可要求补充、驳回、作废，或审核通过并执行。",
  supplement_required: "管理员已要求现场补充信息；现场补充后可重新提交审核，当前可继续驳回、作废或审核通过并执行。",
  approved: "已通过但未执行的中间状态，当前版本不主动停留在该状态。",
  rejected: "管理员判断不应进入正式业务，当前只读。",
  executed: "已成功进入正式库存联动，当前只读，可查看库存流水关联。",
  voided: "该申请不再处理，当前只读。",
  failed: "已尝试进入库存联动但执行失败，需要管理员复核；后续需单独设计重试。",
};

const PDA_WORK_REQUEST_EXECUTION_STATUS_HELP = {
  pending: "尚未执行库存联动。",
  executing: "库存联动处理中，请等待结果。",
  validation_failed: "执行前校验未通过，未进入正式库存联动；请确认资料或条件修复后再处理。",
  success: "执行成功，已生成或关联库存流水。",
  executed: "执行成功，已生成或关联库存流水。",
  failed: "已尝试进入库存联动但执行失败，不能当作成功；后续重试需单独设计。",
};

const EXECUTABLE_STATUSES = ["submitted", "supplement_required"];
const EXECUTABLE_WORK_TYPES = [
  "inbound",
  "outsource_issue",
  "outsource_return",
  "production_issue",
  "production_output",
  "export_outbound",
];

export function getPdaWorkRequestStatusLabel(status) {
  return PDA_WORK_REQUEST_STATUS_OPTIONS.find((item) => item.value === status)?.label || status || "-";
}

export function getPdaWorkRequestStatusHelp(status) {
  return PDA_WORK_REQUEST_STATUS_HELP[status] || "未知状态，请管理员复核后处理。";
}

export function getPdaWorkRequestStatusBadgeClass(status) {
  if (status === "executed" || status === "approved") return "status-badge success";
  if (status === "rejected" || status === "voided" || status === "failed") return "status-badge danger";
  if (status === "submitted" || status === "supplement_required") return "status-badge warning";
  return "status-badge";
}

export function getPdaWorkRequestWorkTypeLabel(workType) {
  return PDA_WORK_REQUEST_WORK_TYPE_OPTIONS.find((item) => item.value === workType)?.label || workType || "-";
}

export function getPdaWorkRequestPriorityLabel(priority) {
  return PDA_WORK_REQUEST_PRIORITY_OPTIONS.find((item) => item.value === priority)?.label || priority || "-";
}

export function getPdaWorkRequestExecutionStatusLabel(status) {
  return PDA_WORK_REQUEST_EXECUTION_STATUS_OPTIONS.find((item) => item.value === status)?.label || status || "-";
}

export function getPdaWorkRequestExecutionStatusHelp(status) {
  if (!status) return "尚未执行库存联动。";
  return PDA_WORK_REQUEST_EXECUTION_STATUS_HELP[status] || "未知执行状态，请管理员复核。";
}

export function getPdaWorkRequestExecutionStatusBadgeClass(status) {
  if (status === "success" || status === "executed") return "status-badge success";
  if (status === "validation_failed" || status === "pending" || status === "executing") return "status-badge warning";
  if (status === "failed") return "status-badge danger";
  return "status-badge";
}

export function buildPdaWorkRequestFilterPayload(filters = {}) {
  return {
    status: cleanText(filters.status),
    workType: cleanText(filters.workType),
    requestCode: cleanText(filters.requestCode),
    internalQrCode: cleanText(filters.internalQrCode),
    submittedByName: cleanText(filters.submittedByName),
    priority: cleanText(filters.priority),
    executionStatus: cleanText(filters.executionStatus),
    submittedAtFrom: cleanText(filters.submittedAtFrom),
    submittedAtTo: cleanText(filters.submittedAtTo),
  };
}

export function canApproveAndExecutePdaWorkRequest(item = {}) {
  return (
    EXECUTABLE_STATUSES.includes(item.status) &&
    EXECUTABLE_WORK_TYPES.includes(item.workType) &&
    !cleanText(item.inventoryMovementId) &&
    !["success", "executed"].includes(item.executionStatus)
  );
}

export function getAllowedPdaWorkRequestActions(item = {}) {
  if (item.status === "submitted") {
    return [
      ...(canApproveAndExecutePdaWorkRequest(item) ? [PDA_WORK_REQUEST_ACTIONS.approveAndExecute] : []),
      PDA_WORK_REQUEST_ACTIONS.requireSupplement,
      PDA_WORK_REQUEST_ACTIONS.reject,
      PDA_WORK_REQUEST_ACTIONS.void,
    ];
  }
  if (item.status === "supplement_required") {
    return [
      ...(canApproveAndExecutePdaWorkRequest(item) ? [PDA_WORK_REQUEST_ACTIONS.approveAndExecute] : []),
      PDA_WORK_REQUEST_ACTIONS.reject,
      PDA_WORK_REQUEST_ACTIONS.void,
    ];
  }
  return [];
}

export function canRunPdaWorkRequestAction(item, action) {
  return getAllowedPdaWorkRequestActions(item).includes(action);
}

export function getPdaWorkRequestActionBoundaryText(action) {
  if (action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute) {
    return PDA_WORK_REQUEST_EXECUTION_WARNING_TEXT;
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.requireSupplement) {
    return "要求补充不会影响库存、手册余额或二维码状态，只是请现场补充资料。当前 PDA 端补充入口将在后续任务完善。";
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.reject) {
    return "驳回不会影响库存、手册余额或二维码状态；驳回后通常不可恢复，请确认该申请不应进入正式业务。";
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.void) {
    return "作废不会影响库存、手册余额或二维码状态；作废后通常不可恢复，请确认该申请不再处理。";
  }
  return "本操作只处理 PDA 作业申请状态，不会生成库存流水，不会重算手册余额，不会修改二维码状态。";
}

export function getPdaWorkRequestActionModalTitle(action) {
  const titles = {
    [PDA_WORK_REQUEST_ACTIONS.approveAndExecute]: "审核通过并执行库存联动",
    [PDA_WORK_REQUEST_ACTIONS.requireSupplement]: "要求补充",
    [PDA_WORK_REQUEST_ACTIONS.reject]: "驳回作业申请",
    [PDA_WORK_REQUEST_ACTIONS.void]: "作废作业申请",
  };
  return titles[action] || "处理 PDA 作业申请";
}

export function getPdaWorkRequestActionSubmitLabel(action) {
  const labels = {
    [PDA_WORK_REQUEST_ACTIONS.approveAndExecute]: "确认执行",
    [PDA_WORK_REQUEST_ACTIONS.requireSupplement]: "提交补充要求",
    [PDA_WORK_REQUEST_ACTIONS.reject]: "确认驳回",
    [PDA_WORK_REQUEST_ACTIONS.void]: "确认作废",
  };
  return labels[action] || "确认提交";
}

export function getPdaWorkRequestActionSubmittingText(action) {
  const labels = {
    [PDA_WORK_REQUEST_ACTIONS.approveAndExecute]: "正在执行库存联动，请勿重复点击",
    [PDA_WORK_REQUEST_ACTIONS.requireSupplement]: "正在提交要求补充",
    [PDA_WORK_REQUEST_ACTIONS.reject]: "正在提交驳回",
    [PDA_WORK_REQUEST_ACTIONS.void]: "正在提交作废",
  };
  return labels[action] || "正在提交";
}

function displayValue(value) {
  const text = cleanText(value);
  return text || "-";
}

function formatSummaryQuantity(item = {}) {
  return [item.quantity, item.unit].map(cleanText).filter(Boolean).join(" ") || "-";
}

export function buildPdaWorkRequestActionModalSummary(item = {}) {
  const scanEventLabel = cleanText(item.scanEventCode || item.scanEventNo || item.scanEventId);
  const importBatchLabel = cleanText(item.importBatchNo || item.importBatchCode || item.batchNo || item.importBatchId);
  return [
    { label: "申请编号", value: displayValue(item.requestCode) },
    { label: "作业类型", value: getPdaWorkRequestWorkTypeLabel(item.workType) },
    { label: "当前状态", value: getPdaWorkRequestStatusLabel(item.status) },
    { label: "二维码", value: displayValue(item.internalQrCode || item.rawScanContent) },
    { label: "扫码流水", value: displayValue(scanEventLabel) },
    { label: "数量", value: formatSummaryQuantity(item) },
    { label: "库位", value: displayValue(item.warehouseLocation || item.siteLocation) },
    { label: "提交人", value: displayValue(item.submittedByName || item.submittedByEmail) },
    { label: "进口批次", value: displayValue(importBatchLabel) },
  ];
}

export function validatePdaWorkRequestReviewForm(action, form = {}) {
  const errors = [];
  if (action === PDA_WORK_REQUEST_ACTIONS.requireSupplement && !cleanText(form.supplementRequest)) {
    errors.push("请填写补充要求");
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.reject && !cleanText(form.rejectReason)) {
    errors.push("请填写驳回原因");
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.void && !cleanText(form.voidReason)) {
    errors.push("请填写作废原因");
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute && !cleanText(form.reviewComment)) {
    errors.push("请填写审核备注");
  }
  return errors;
}

export function buildPdaWorkRequestReviewPayload(action, form = {}) {
  if (action === PDA_WORK_REQUEST_ACTIONS.requireSupplement) {
    return {
      supplementRequest: cleanText(form.supplementRequest),
      reviewComment: cleanText(form.reviewComment),
    };
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.reject) {
    return {
      rejectReason: cleanText(form.rejectReason),
      reviewComment: cleanText(form.reviewComment),
    };
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.void) {
    return {
      voidReason: cleanText(form.voidReason),
    };
  }
  if (action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute) {
    return {
      reviewComment: cleanText(form.reviewComment),
      executionRemark: cleanText(form.executionRemark),
      confirmedQuantity: cleanText(form.confirmedQuantity),
      confirmedUnit: cleanText(form.confirmedUnit),
      confirmedWarehouseLocation: cleanText(form.confirmedWarehouseLocation),
    };
  }
  return {};
}

function collectInventoryMovementLabels(payload = {}) {
  const labels = [];
  const addMovement = (movement) => {
    if (!movement || typeof movement !== "object") return;
    const label = cleanText(movement.movementNo || movement.movementCode || movement.inventoryMovementNo || movement.id);
    if (label) labels.push(label);
  };

  addMovement(payload.inventoryMovement);
  if (Array.isArray(payload.inventoryMovements)) {
    payload.inventoryMovements.forEach(addMovement);
  }
  const request = payload.request || payload;
  const directMovement = cleanText(request.inventoryMovementNo || request.inventoryMovementCode || request.inventoryMovementId);
  if (directMovement) labels.push(directMovement);

  try {
    const related = cleanText(request.relatedInventoryMovementIdsJson);
    if (related) {
      const parsed = JSON.parse(related);
      if (Array.isArray(parsed)) {
        parsed.forEach((item) => {
          const label = typeof item === "string" ? cleanText(item) : cleanText(item?.movementNo || item?.id);
          if (label) labels.push(label);
        });
      }
    }
  } catch {
    // 关联流水展示只是页面提示，解析失败时保留其它可读信息。
  }

  return [...new Set(labels)].slice(0, 3);
}

export function buildPdaWorkRequestActionSuccessMessage(action, payload = {}) {
  if (action !== PDA_WORK_REQUEST_ACTIONS.approveAndExecute) {
    const labels = {
      [PDA_WORK_REQUEST_ACTIONS.requireSupplement]: "已要求补充；本操作不会影响库存。",
      [PDA_WORK_REQUEST_ACTIONS.reject]: "已驳回；本操作不会影响库存。",
      [PDA_WORK_REQUEST_ACTIONS.void]: "已作废；本操作不会影响库存。",
    };
    return labels[action] || "PDA 作业申请已处理。";
  }

  const request = payload.request || payload;
  const requestCode = cleanText(request.requestCode);
  const movements = collectInventoryMovementLabels(payload);
  const movementText = movements.length ? `库存流水：${movements.join("、")}。` : "库存流水已生成或关联。";
  return `${requestCode ? `${requestCode} ` : ""}已执行成功。${movementText}扫码确认已确认，二维码状态已按规则更新。`;
}

export function buildPdaWorkRequestActionFailureMessage(action, error = {}) {
  const code = cleanText(error.code);
  const message = cleanText(error.message) || "处理失败";
  if (action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute) {
    const codeText = code ? `错误码：${code}。` : "";
    return `审核执行失败。${codeText}原因：${message}。请先复核申请详情；系统不会把失败伪装成成功。`;
  }
  return `${message}。本次状态操作不会影响库存。`;
}

export function buildPdaWorkRequestActionResult(action, outcome, payload = {}) {
  if (outcome === "success") {
    const successTitles = {
      [PDA_WORK_REQUEST_ACTIONS.approveAndExecute]: "已执行",
      [PDA_WORK_REQUEST_ACTIONS.requireSupplement]: "已要求补充",
      [PDA_WORK_REQUEST_ACTIONS.reject]: "已驳回",
      [PDA_WORK_REQUEST_ACTIONS.void]: "已作废",
    };
    const nextSteps = {
      [PDA_WORK_REQUEST_ACTIONS.approveAndExecute]: "可关闭弹窗查看刷新后的详情；该申请已进入只读状态。",
      [PDA_WORK_REQUEST_ACTIONS.requireSupplement]: "可关闭弹窗查看刷新后的待补充状态；本操作未影响库存。",
      [PDA_WORK_REQUEST_ACTIONS.reject]: "可关闭弹窗查看刷新后的已驳回状态；该申请已进入只读状态。",
      [PDA_WORK_REQUEST_ACTIONS.void]: "可关闭弹窗查看刷新后的已作废状态；该申请已进入只读状态。",
    };
    return {
      tone: "success",
      title: successTitles[action] || "处理成功",
      message: buildPdaWorkRequestActionSuccessMessage(action, payload),
      nextStep: nextSteps[action] || "可关闭弹窗查看刷新后的详情。",
    };
  }

  const failureTitle = action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute ? "执行失败" : "提交失败";
  const nextStep = action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute
    ? "本次未生成库存流水，库存未变化；请查看详情中的执行结果，再决定补充、驳回或作废。"
    : "请根据失败原因修改内容后重试；本次操作未影响库存。";
  return {
    tone: "danger",
    title: failureTitle,
    message: buildPdaWorkRequestActionFailureMessage(action, payload),
    nextStep,
  };
}
