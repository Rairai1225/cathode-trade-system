import FieldRecordDialog from "../scan-events/FieldRecordDialog.jsx";
import useFieldRecordDialog from "../scan-events/useFieldRecordDialog.mjs";
import "../components/field-review-dialog.css";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  PDA_WORK_REQUEST_ACTIONS,
  PDA_WORK_REQUEST_EXECUTION_STATUS_OPTIONS,
  PDA_WORK_REQUEST_PRIORITY_OPTIONS,
  PDA_WORK_REQUEST_STATUS_OPTIONS,
  PDA_WORK_REQUEST_WORK_TYPE_OPTIONS,
  buildPdaWorkRequestActionModalSummary,
  buildPdaWorkRequestActionResult,
  buildPdaWorkRequestActionSuccessMessage,
  buildPdaWorkRequestFilterPayload,
  buildPdaWorkRequestReviewPayload,
  canRunPdaWorkRequestAction,
  getAllowedPdaWorkRequestActions,
  getPdaWorkRequestActionBoundaryText,
  getPdaWorkRequestActionModalTitle,
  getPdaWorkRequestActionSubmitLabel,
  getPdaWorkRequestActionSubmittingText,
  getPdaWorkRequestExecutionStatusBadgeClass,
  getPdaWorkRequestExecutionStatusHelp,
  getPdaWorkRequestExecutionStatusLabel,
  getPdaWorkRequestPriorityLabel,
  getPdaWorkRequestStatusBadgeClass,
  getPdaWorkRequestStatusHelp,
  getPdaWorkRequestStatusLabel,
  getPdaWorkRequestWorkTypeLabel,
  validatePdaWorkRequestReviewForm,
} from "./pda-work-request-utils.mjs";

const PAGE_SIZE = 10;
const ACTION_MODAL_PHASES = {
  form: "form",
  submitting: "submitting",
  success: "success",
  failure: "failure",
};

function display(value) {
  return value === undefined || value === null || value === "" ? "-" : value;
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { hour12: false });
}

function formatQuantity(item) {
  return [item.quantity, item.unit].filter(Boolean).join(" ") || "-";
}

function displayQr(item) {
  return item.internalQrCode || item.rawScanContent || "-";
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function Modal({ title, children, onClose, closeDisabled = false }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal field-review-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="ghost-button compact" disabled={closeDisabled} onClick={onClose} type="button">
            关闭
          </button>
        </div>
        <div className="modal-body">
          {children}
        </div>
      </section>
    </div>
  );
}

function WorkRequestActionButtons({ item, onDetail, onAction }) {
  return (
    <div className="pda-work-request-card-actions">
      <button className="ghost-button compact" onClick={() => onDetail(item)} type="button">
        详情
      </button>
      {canRunPdaWorkRequestAction(item, PDA_WORK_REQUEST_ACTIONS.approveAndExecute) ? (
        <button className="primary-button compact action-button-inventory" onClick={() => onAction(PDA_WORK_REQUEST_ACTIONS.approveAndExecute, item)} type="button">
          通过并执行
        </button>
      ) : null}
      {canRunPdaWorkRequestAction(item, PDA_WORK_REQUEST_ACTIONS.requireSupplement) ? (
        <button className="primary-button compact" onClick={() => onAction(PDA_WORK_REQUEST_ACTIONS.requireSupplement, item)} type="button">
          要求补充
        </button>
      ) : null}
      {canRunPdaWorkRequestAction(item, PDA_WORK_REQUEST_ACTIONS.reject) ? (
        <button className="ghost-button compact" onClick={() => onAction(PDA_WORK_REQUEST_ACTIONS.reject, item)} type="button">
          驳回
        </button>
      ) : null}
      {canRunPdaWorkRequestAction(item, PDA_WORK_REQUEST_ACTIONS.void) ? (
        <button className="danger-button compact" onClick={() => onAction(PDA_WORK_REQUEST_ACTIONS.void, item)} type="button">
          作废
        </button>
      ) : null}
    </div>
  );
}

function WorkRequestListCard({ item, selected, onDetail, onAction }) {
  return (
    <article className={`pda-work-request-card${selected ? " selected" : ""}`}>
      <div className="pda-work-request-card-main">
        <div className="pda-work-request-card-title">
          <strong>{display(item.requestCode)}</strong>
          <span className={getPdaWorkRequestStatusBadgeClass(item.status)}>{getPdaWorkRequestStatusLabel(item.status)}</span>
          <span className={getPdaWorkRequestExecutionStatusBadgeClass(item.executionStatus)}>
            {getPdaWorkRequestExecutionStatusLabel(item.executionStatus)}
          </span>
        </div>
        <div className="pda-work-request-card-grid">
          <div>
            <span>作业类型</span>
            <strong>{getPdaWorkRequestWorkTypeLabel(item.workType)} / {getPdaWorkRequestPriorityLabel(item.priority)}</strong>
          </div>
          <div>
            <span>二维码 / 原始内容</span>
            <strong>{displayQr(item)}</strong>
          </div>
          <div>
            <span>数量</span>
            <strong>{formatQuantity(item)}</strong>
          </div>
          <div>
            <span>库位</span>
            <strong>{display(item.warehouseLocation || item.siteLocation)}</strong>
          </div>
          <div>
            <span>提交人 / 设备</span>
            <strong>{display(item.submittedByName)} / {display(item.submittedDeviceName)}</strong>
          </div>
          <div>
            <span>提交时间</span>
            <strong>{formatDateTime(item.submittedAt)}</strong>
          </div>
        </div>
        {item.executionStatus === "validation_failed" || item.executionStatus === "failed" ? (
          <p className="pda-work-request-card-note">
            {getPdaWorkRequestExecutionStatusHelp(item.executionStatus)}
            {item.executionResult ? ` ${item.executionResult}` : ""}
          </p>
        ) : null}
      </div>
      <WorkRequestActionButtons item={item} onDetail={onDetail} onAction={onAction} />
    </article>
  );
}

function BoundaryCard({ pendingCount }) {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">PDA 作业审核边界</p>
        <h3>PDA 现场提交先进入待审核层</h3>
        <p>
          PDA 作业申请用于承接现场扫码、数量、库位和备注等信息。现场提交后先进入待审核区；管理员审核通过并执行后，才会进入正式库存联动。驳回、作废、要求补充均不会影响库存。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        <li>当前待审核：{pendingCount} 条</li>
        <li>要求补充、驳回、作废只处理申请状态</li>
        <li>管理员可在详情中审核通过并执行库存联动</li>
        <li>PDA 端不能直接触发库存联动</li>
      </ul>
    </section>
  );
}

function InfoGrid({ items }) {
  return (
    <div className="detail-grid">
      {items.map((item) => (
        <div key={item.label}>
          <span>{item.label}</span>
          <strong>{display(item.value)}</strong>
        </div>
      ))}
    </div>
  );
}

function DetailPanel({ detail, loading, onAction }) {
  if (loading) return <section className="detail-panel">加载详情中...</section>;
  if (!detail) return <section className="detail-panel empty-panel">选择一条 PDA 作业申请查看详情。</section>;
  const allowedActions = getAllowedPdaWorkRequestActions(detail);

  return (
    <section className="detail-panel">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">PDA 作业申请详情</p>
          <h3>{detail.requestCode}</h3>
        </div>
        <span className={getPdaWorkRequestStatusBadgeClass(detail.status)}>
          {getPdaWorkRequestStatusLabel(detail.status)}
        </span>
      </div>

      <div className="detail-actions">
        {allowedActions.includes(PDA_WORK_REQUEST_ACTIONS.approveAndExecute) ? (
          <button className="primary-button compact action-button-inventory" onClick={() => onAction(PDA_WORK_REQUEST_ACTIONS.approveAndExecute, detail)} type="button">
            审核通过并执行库存联动
          </button>
        ) : null}
        {allowedActions.includes(PDA_WORK_REQUEST_ACTIONS.requireSupplement) ? (
          <button className="primary-button compact" onClick={() => onAction(PDA_WORK_REQUEST_ACTIONS.requireSupplement, detail)} type="button">
            要求补充
          </button>
        ) : null}
        {allowedActions.includes(PDA_WORK_REQUEST_ACTIONS.reject) ? (
          <button className="ghost-button compact" onClick={() => onAction(PDA_WORK_REQUEST_ACTIONS.reject, detail)} type="button">
            驳回
          </button>
        ) : null}
        {allowedActions.includes(PDA_WORK_REQUEST_ACTIONS.void) ? (
          <button className="danger-button compact" onClick={() => onAction(PDA_WORK_REQUEST_ACTIONS.void, detail)} type="button">
            作废
          </button>
        ) : null}
      </div>

      <div className="detail-note">
        <span>当前状态说明</span>
        <p>{getPdaWorkRequestStatusHelp(detail.status)}</p>
      </div>
      <div className="detail-note">
        <span>审核边界</span>
        <p>审核前不影响库存。只有管理员确认无误后，才能执行库存联动；执行成功后将生成库存流水、重算手册余额，并按规则更新二维码状态。</p>
      </div>
      {detail.executionStatus === "validation_failed" ? (
        <div className="action-warning-box action-boundary-note">
          执行前校验未通过：{display(detail.executionResult)}。未进入正式库存联动，请确认问题已修复后再执行，也可以要求补充、驳回或作废。
        </div>
      ) : null}
      {detail.executionStatus === "failed" ? (
        <div className="action-warning-box action-inventory-warning">
          执行失败：{display(detail.executionResult)}。该申请已尝试进入库存联动，不能当作成功；后续重试需单独设计。
        </div>
      ) : null}

      <div className="sub-panel">
        <h4>基本信息</h4>
        <InfoGrid
          items={[
            { label: "申请编号", value: detail.requestCode },
            { label: "状态", value: getPdaWorkRequestStatusLabel(detail.status) },
            { label: "作业类型", value: getPdaWorkRequestWorkTypeLabel(detail.workType) },
            { label: "优先级", value: getPdaWorkRequestPriorityLabel(detail.priority) },
            { label: "标题", value: detail.title },
            { label: "描述", value: detail.description },
          ]}
        />
      </div>

      <div className="sub-panel">
        <h4>扫码信息</h4>
        <InfoGrid
          items={[
            { label: "扫码流水", value: detail.scanEventId },
            { label: "原始扫码内容", value: detail.rawScanContent },
            { label: "内部二维码", value: detail.internalQrCode },
            { label: "二维码台账 ID", value: detail.internalQrCodeId },
            { label: "命中关键词", value: detail.matchedKeyword },
            { label: "解析摘要", value: detail.parseSummary },
          ]}
        />
      </div>

      <div className="sub-panel">
        <h4>作业信息</h4>
        <InfoGrid
          items={[
            { label: "数量", value: formatQuantity(detail) },
            { label: "库位", value: detail.warehouseLocation },
            { label: "现场位置", value: detail.siteLocation },
            { label: "现场备注", value: detail.siteRemark },
            { label: "照片说明", value: detail.photoEvidenceJson },
            { label: "包装信息", value: detail.packageInfo },
            { label: "批号", value: detail.batchNo },
          ]}
        />
      </div>

      <div className="sub-panel">
        <h4>业务关联</h4>
        <InfoGrid
          items={[
            { label: "手册", value: detail.manualId },
            { label: "料件", value: detail.materialId },
            { label: "成品 / 中间品", value: detail.productItemId },
            { label: "进口批次", value: detail.importBatchId },
            { label: "外发单", value: detail.outsourcingOrderId },
            { label: "生产记录", value: detail.productionRecordId },
            { label: "出口批次", value: detail.exportBatchId },
            { label: "出口明细", value: detail.exportBatchItemId },
          ]}
        />
      </div>

      <div className="sub-panel">
        <h4>提交信息</h4>
        <InfoGrid
          items={[
            { label: "提交人", value: detail.submittedByName },
            { label: "提交邮箱", value: detail.submittedByEmail },
            { label: "提交设备", value: [detail.submittedDeviceCode, detail.submittedDeviceName].filter(Boolean).join(" / ") },
            { label: "提交时间", value: formatDateTime(detail.submittedAt) },
          ]}
        />
      </div>

      <div className="sub-panel">
        <h4>审核信息</h4>
        {detail.status === "supplement_required" ? (
          <div className="action-warning-box action-boundary-note">
            补充要求：{display(detail.supplementRequest)}。当前版本可由管理员要求补充，现场补充入口将在后续任务完善；如现场已补充，可在现场备注、照片说明或描述中查看。
          </div>
        ) : null}
        <InfoGrid
          items={[
            { label: "审核人", value: detail.reviewedByName },
            { label: "审核时间", value: formatDateTime(detail.reviewedAt) },
            { label: "审核备注", value: detail.reviewComment },
            { label: "驳回原因", value: detail.rejectReason },
            { label: "补充要求", value: detail.supplementRequest },
            { label: "作废原因", value: detail.voidReason },
          ]}
        />
      </div>

      <div className="sub-panel">
        <h4>执行信息</h4>
        <div className="detail-note">
          <span>执行状态说明</span>
          <p>
            <span className={getPdaWorkRequestExecutionStatusBadgeClass(detail.executionStatus)}>
              {getPdaWorkRequestExecutionStatusLabel(detail.executionStatus)}
            </span>
            {" "}
            {getPdaWorkRequestExecutionStatusHelp(detail.executionStatus)}
          </p>
        </div>
        <InfoGrid
          items={[
            { label: "执行状态", value: getPdaWorkRequestExecutionStatusLabel(detail.executionStatus) },
            { label: "执行结果", value: detail.executionResult },
            { label: "执行时间", value: formatDateTime(detail.executedAt) },
            { label: "库存流水", value: detail.inventoryMovementId },
            { label: "关联库存流水", value: detail.relatedInventoryMovementIdsJson },
          ]}
        />
      </div>
    </section>
  );
}

function emptyFilters() {
  return {
    status: "",
    workType: "",
    requestCode: "",
    internalQrCode: "",
    submittedByName: "",
    priority: "",
    executionStatus: "",
    submittedAtFrom: "",
    submittedAtTo: "",
  };
}

function emptyActionForm() {
  return {
    supplementRequest: "",
    rejectReason: "",
    voidReason: "",
    reviewComment: "",
    executionRemark: "",
    confirmedQuantity: "",
    confirmedUnit: "",
    confirmedWarehouseLocation: "",
  };
}

function ActionModalSummary({ item }) {
  return (
    <div className="pda-work-request-action-summary">
      {buildPdaWorkRequestActionModalSummary(item).map((entry) => (
        <div key={entry.label}>
          <span>{entry.label}</span>
          <strong>{display(entry.value)}</strong>
        </div>
      ))}
    </div>
  );
}

function ActionModalResult({ result, onClose, onViewDetail }) {
  if (!result) return null;
  return (
    <div className={`modal-result-card ${result.tone}`}>
      <h4>{result.title}</h4>
      <p>{result.message}</p>
      <p>{result.nextStep}</p>
      <div className="modal-actions">
        <button className="primary-button" onClick={onClose} type="button">关闭</button>
        <button className="ghost-button" onClick={onViewDetail} type="button">查看详情</button>
      </div>
    </div>
  );
}

function ActionModalBody({
  actionModal,
  actionForm,
  formErrors,
  phase,
  result,
  onChange,
  onClose,
  onSubmit,
  onViewDetail,
}) {
  const action = actionModal.action;
  const isSubmitting = phase === ACTION_MODAL_PHASES.submitting;
  const isResult = phase === ACTION_MODAL_PHASES.success || phase === ACTION_MODAL_PHASES.failure;

  if (isResult) {
    return (
      <>
        <ActionModalSummary item={actionModal.item} />
        <ActionModalResult result={result} onClose={onClose} onViewDetail={onViewDetail} />
      </>
    );
  }

  return (
    <form className="modal-form" onSubmit={onSubmit}>
      <div className={`action-warning-box ${action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute ? "action-inventory-warning" : "action-boundary-note"}`}>
        {getPdaWorkRequestActionBoundaryText(action)}
      </div>
      <ActionModalSummary item={actionModal.item} />
      {isSubmitting ? (
        <div className="modal-progress-note" aria-live="polite">
          {getPdaWorkRequestActionSubmittingText(action)}
        </div>
      ) : null}
      {action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute ? (
        <>
          <label>
            审核备注
            <textarea disabled={isSubmitting} value={actionForm.reviewComment} onChange={(event) => onChange("reviewComment", event.target.value)} rows={3} />
            {formErrors.includes("请填写审核备注") ? <span className="field-error">请填写审核备注</span> : null}
          </label>
          <label>
            执行备注
            <textarea disabled={isSubmitting} value={actionForm.executionRemark} onChange={(event) => onChange("executionRemark", event.target.value)} rows={3} placeholder="可填写本次库存联动执行说明" />
          </label>
          <div className="form-grid">
            <label>
              确认数量
              <input disabled={isSubmitting} value={actionForm.confirmedQuantity} onChange={(event) => onChange("confirmedQuantity", event.target.value)} />
            </label>
            <label>
              确认单位
              <input disabled={isSubmitting} value={actionForm.confirmedUnit} onChange={(event) => onChange("confirmedUnit", event.target.value)} />
            </label>
            <label>
              确认库位
              <input disabled={isSubmitting} value={actionForm.confirmedWarehouseLocation} onChange={(event) => onChange("confirmedWarehouseLocation", event.target.value)} />
            </label>
          </div>
        </>
      ) : null}
      {action === PDA_WORK_REQUEST_ACTIONS.requireSupplement ? (
        <label>
          补充要求
          <textarea disabled={isSubmitting} value={actionForm.supplementRequest} onChange={(event) => onChange("supplementRequest", event.target.value)} rows={3} />
          {formErrors.includes("请填写补充要求") ? <span className="field-error">请填写补充要求</span> : null}
        </label>
      ) : null}
      {action === PDA_WORK_REQUEST_ACTIONS.reject ? (
        <label>
          驳回原因
          <textarea disabled={isSubmitting} value={actionForm.rejectReason} onChange={(event) => onChange("rejectReason", event.target.value)} rows={3} />
          {formErrors.includes("请填写驳回原因") ? <span className="field-error">请填写驳回原因</span> : null}
        </label>
      ) : null}
      {action === PDA_WORK_REQUEST_ACTIONS.void ? (
        <label>
          作废原因
          <textarea disabled={isSubmitting} value={actionForm.voidReason} onChange={(event) => onChange("voidReason", event.target.value)} rows={3} />
          {formErrors.includes("请填写作废原因") ? <span className="field-error">请填写作废原因</span> : null}
        </label>
      ) : null}
      {action !== PDA_WORK_REQUEST_ACTIONS.void && action !== PDA_WORK_REQUEST_ACTIONS.approveAndExecute ? (
        <label>
          审核备注
          <textarea disabled={isSubmitting} value={actionForm.reviewComment} onChange={(event) => onChange("reviewComment", event.target.value)} rows={3} />
        </label>
      ) : null}
      <div className="modal-actions">
        <button className={action === PDA_WORK_REQUEST_ACTIONS.void ? "danger-button" : "primary-button"} disabled={isSubmitting} type="submit">
          {isSubmitting ? getPdaWorkRequestActionSubmittingText(action) : getPdaWorkRequestActionSubmitLabel(action)}
        </button>
        <button className="ghost-button" disabled={isSubmitting} onClick={onClose} type="button">取消</button>
      </div>
    </form>
  );
}

export default function PdaWorkRequestReviewPage() {
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const viewer = useFieldRecordDialog("/pda-work-requests", "PDA 作业申请详情加载失败");
  const { detail, setDetail, loading: detailLoading } = viewer;
  const [actionModal, setActionModal] = useState(null);
  const [actionModalPhase, setActionModalPhase] = useState(ACTION_MODAL_PHASES.form);
  const [actionModalResult, setActionModalResult] = useState(null);
  const [actionForm, setActionForm] = useState(emptyActionForm);
  const [formErrors, setFormErrors] = useState([]);
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadPendingCount() {
    try {
      const data = await apiRequest("/pda-work-requests?status=submitted&page=1&pageSize=1");
      setPendingCount(data.total || 0);
    } catch {
      setPendingCount(0);
    }
  }

  async function loadRecords(nextPage = page, nextFilters = filters) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...buildPdaWorkRequestFilterPayload(nextFilters) });
      const data = await apiRequest(`/pda-work-requests${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
      await loadPendingCount();
    } catch (error) {
      setListError(error?.message || "PDA 作业申请加载失败");
    } finally {
      setListLoading(false);
    }
  }


  useEffect(() => {
    loadRecords(page);
  }, [page]);

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadRecords(1);
  }

  function resetFilters() {
    const nextFilters = emptyFilters();
    setFilters(nextFilters);
    setPage(1);
    setDetail(null);
    loadRecords(1, nextFilters);
  }

  function openActionModal(action, item) {
    setActionModal({ action, item });
    setActionModalPhase(ACTION_MODAL_PHASES.form);
    setActionModalResult(null);
    setActionForm({
      ...emptyActionForm(),
      reviewComment: action === PDA_WORK_REQUEST_ACTIONS.approveAndExecute ? "审核通过并执行库存联动。" : "",
      confirmedQuantity: item?.quantity || "",
      confirmedUnit: item?.unit || "",
      confirmedWarehouseLocation: item?.warehouseLocation || item?.siteLocation || "",
    });
    setFormErrors([]);
  }

  function closeActionModal() {
    if (actionModalPhase === ACTION_MODAL_PHASES.submitting) return;
    setActionModal(null);
    setActionModalPhase(ACTION_MODAL_PHASES.form);
    setActionModalResult(null);
    setFormErrors([]);
  }

  function updateActionForm(field, value) {
    setActionForm((current) => ({ ...current, [field]: value }));
  }

  async function refreshAfterAction(nextDetail) {
    if (nextDetail) {
      setDetail(nextDetail);
    } else if (actionModal?.item) {
      await viewer.load(actionModal.item);
    }
    await loadRecords(page);
  }

  async function viewActionDetail() {
    if (actionModal?.item) {
      viewer.show(actionModal.item);
    }
    closeActionModal();
  }

  async function submitAction(event) {
    event.preventDefault();
    if (!actionModal) return;
    const errors = validatePdaWorkRequestReviewForm(actionModal.action, actionForm);
    setFormErrors(errors);
    if (errors.length) return;

    setActionModalPhase(ACTION_MODAL_PHASES.submitting);
    setActionModalResult(null);
    setListError("");
    try {
      const data = await apiRequest(`/pda-work-requests/${actionModal.item.id}/${actionModal.action}`, {
        method: "PATCH",
        body: buildPdaWorkRequestReviewPayload(actionModal.action, actionForm),
      });
      setMessage(buildPdaWorkRequestActionSuccessMessage(actionModal.action, data));
      setActionModalResult(buildPdaWorkRequestActionResult(actionModal.action, "success", data));
      setActionModalPhase(ACTION_MODAL_PHASES.success);
      await refreshAfterAction(data.request || data);
    } catch (error) {
      setListError("");
      setMessage("");
      setActionModalResult(buildPdaWorkRequestActionResult(actionModal.action, "failure", error));
      setActionModalPhase(ACTION_MODAL_PHASES.failure);
      await refreshAfterAction(null);
    }
  }

  return (
    <section className="page-stack">
      <PageGuide {...pageGuideContent.pdaWorkRequests} />
      <div className="page-heading">
        <div>
          <p className="eyebrow">PDA 作业审核</p>
          <h2>PDA 作业申请审核工作台</h2>
          <p>查看 PDA 现场提交的待审核作业申请，先复核资料；确认无误后由管理员在网页端执行库存联动。</p>
        </div>
      </div>

      <BoundaryCard pendingCount={pendingCount} />
      <StatusText error={listError} message={message} />

      <form className="filter-panel" onSubmit={applySearch}>
        <div className="filter-row">
          <label className="filter-field">
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部</option>
              {PDA_WORK_REQUEST_STATUS_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            作业类型
            <select value={filters.workType} onChange={(event) => changeFilter("workType", event.target.value)}>
              <option value="">全部</option>
              {PDA_WORK_REQUEST_WORK_TYPE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            申请编号
            <input value={filters.requestCode} onChange={(event) => changeFilter("requestCode", event.target.value)} placeholder="PDAREQ-..." />
          </label>
          <label className="filter-field">
            二维码
            <input value={filters.internalQrCode} onChange={(event) => changeFilter("internalQrCode", event.target.value)} placeholder="SIM-..." />
          </label>
          <label className="filter-field">
            提交人
            <input value={filters.submittedByName} onChange={(event) => changeFilter("submittedByName", event.target.value)} placeholder="姓名" />
          </label>
          <label className="filter-field">
            优先级
            <select value={filters.priority} onChange={(event) => changeFilter("priority", event.target.value)}>
              <option value="">全部</option>
              {PDA_WORK_REQUEST_PRIORITY_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            执行状态
            <select value={filters.executionStatus} onChange={(event) => changeFilter("executionStatus", event.target.value)}>
              <option value="">全部</option>
              {PDA_WORK_REQUEST_EXECUTION_STATUS_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            提交开始
            <input type="date" value={filters.submittedAtFrom} onChange={(event) => changeFilter("submittedAtFrom", event.target.value)} />
          </label>
          <label className="filter-field">
            提交结束
            <input type="date" value={filters.submittedAtTo} onChange={(event) => changeFilter("submittedAtTo", event.target.value)} />
          </label>
          <div className="filter-actions">
            <button className="primary-button" type="submit">查询</button>
            <button className="ghost-button" onClick={resetFilters} type="button">重置</button>
          </div>
        </div>
      </form>

      <section className="module-surface pda-work-request-list-section">
        <div className="subsection-header">
          <h3>PDA 作业申请列表</h3>
          <span className="record-count">共 {total} 条</span>
        </div>
        <div className="pda-work-request-card-list">
          {listLoading ? <div className="empty-panel">加载中...</div> : null}
          {!listLoading && items.length === 0 ? <div className="empty-panel">暂无 PDA 作业申请。</div> : null}
          {!listLoading && items.map((item) => (
            <WorkRequestListCard
              key={item.id}
              item={item}
              selected={detail?.id === item.id}
              onDetail={viewer.show}
              onAction={openActionModal}
            />
          ))}
        </div>
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => setPage((current) => current - 1)} type="button">上一页</button>
          <span>{page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} type="button">下一页</button>
        </div>
      </section>

      <FieldRecordDialog viewer={viewer} title="PDA 作业申请详情">
        <DetailPanel detail={detail} loading={detailLoading} onAction={openActionModal} />
      </FieldRecordDialog>

      {actionModal ? (
        <Modal
          title={getPdaWorkRequestActionModalTitle(actionModal.action)}
          onClose={closeActionModal}
          closeDisabled={actionModalPhase === ACTION_MODAL_PHASES.submitting}
        >
          <ActionModalBody
            actionModal={actionModal}
            actionForm={actionForm}
            formErrors={formErrors}
            phase={actionModalPhase}
            result={actionModalResult}
            onChange={updateActionForm}
            onClose={closeActionModal}
            onSubmit={submitAction}
            onViewDetail={viewActionDetail}
          />
        </Modal>
      ) : null}
    </section>
  );
}
