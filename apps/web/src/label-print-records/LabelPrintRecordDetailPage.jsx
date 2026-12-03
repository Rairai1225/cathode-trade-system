import "../components/field-review-dialog.css";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import { navigateTo } from "../navigation";
import { usePermissions } from "../permissions/PermissionContext";
import {
  LABEL_PRINT_RECORD_DETAIL_BOUNDARY_NOTICE,
  LABEL_PRINT_RECORD_DETAIL_ERROR_TEXT,
  LABEL_PRINT_RECORD_DETAIL_LOADING_TEXT,
  LABEL_PRINT_RECORD_DETAIL_NOT_FOUND_TEXT,
  LABEL_PRINT_RECORD_AUDIT_BOUNDARY_NOTICE,
  LABEL_PRINT_RECORD_AUDIT_EMPTY_TEXT,
  LABEL_PRINT_REPRINT_BOUNDARY_TEXT,
  LABEL_PRINT_REPRINT_FAILURE_TEXT,
  LABEL_PRINT_REPRINT_PERMISSION,
  LABEL_PRINT_REPRINT_REASON_OPTIONS,
  LABEL_PRINT_REPRINT_SUCCESS_TEXT,
  LABEL_PRINT_VOID_BOUNDARY_TEXT,
  LABEL_PRINT_VOID_FAILURE_TEXT,
  LABEL_PRINT_VOID_PERMISSION,
  LABEL_PRINT_VOID_REASON_OPTIONS,
  LABEL_PRINT_VOID_SITE_CONFIRM_TEXT,
  LABEL_PRINT_VOID_SUCCESS_TEXT,
  buildLabelPrintRecordEffectiveNotice,
  buildLabelPrintAuditQuery,
  createEmptyLabelPrintReprintForm,
  createEmptyLabelPrintVoidForm,
  getLabelPrintReprintAvailability,
  getLabelPrintVoidAvailability,
  mapLabelPrintAuditRows,
  mapLabelPrintReprintFormToPayload,
  mapLabelPrintVoidFormToPayload,
  mapLabelPrintRecordDetail,
  normalizeLabelPrintAuditError,
  validateLabelPrintReprintForm,
  validateLabelPrintVoidForm,
} from "./label-print-record-utils.mjs";

function normalizeDetailError(error) {
  if (error?.status === 404) return LABEL_PRINT_RECORD_DETAIL_NOT_FOUND_TEXT;
  return LABEL_PRINT_RECORD_DETAIL_ERROR_TEXT;
}

function DetailItem({ label, value, badgeClassName }) {
  return (
    <div>
      <span>{label}</span>
      {badgeClassName ? <strong className={badgeClassName}>{value}</strong> : <strong>{value}</strong>}
    </div>
  );
}

function DetailSection({ title, children }) {
  return (
    <section className="subsection-card">
      <div className="subsection-header">
        <h3>{title}</h3>
      </div>
      <div className="detail-grid">{children}</div>
    </section>
  );
}

function Modal({ children, onClose, title }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal field-review-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="icon-button" onClick={onClose} type="button" aria-label="关闭">
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function EffectiveNotice({ notice, loading }) {
  if (loading) {
    return (
      <section className="module-surface">
        <div className="section-state">正在判断当前有效标签...</div>
      </section>
    );
  }
  if (!notice) return null;
  const className = notice.tone === "success" ? "section-success" : "section-error";
  return (
    <section className={className}>
      <div className="subsection-header">
        <h3>当前有效标签状态</h3>
        <span className="record-count">{notice.statusLabel}</span>
      </div>
      <strong>{notice.title}</strong>
      <p>{notice.text}</p>
      <div className="detail-grid">
        <DetailItem label="当前二维码" value={notice.qrCodeLabel} />
        <DetailItem label="当前有效打印记录" value={notice.currentEffectiveRecordLabel} />
        <DetailItem label="有效记录数量" value={notice.effectiveCountLabel} />
        <DetailItem label="当前记录是否有效" value={notice.isCurrentEffectiveRecord ? "是" : "否"} />
      </div>
      <p>{notice.boundaryText}</p>
    </section>
  );
}

function AuditSection({ error, loading, rows }) {
  return (
    <section className="subsection-card">
      <div className="subsection-header">
        <h3>打印审计</h3>
        <span className="record-count">只读追溯</span>
      </div>
      <p>{LABEL_PRINT_RECORD_AUDIT_BOUNDARY_NOTICE}</p>
      {loading ? <div className="section-state">正在加载打印审计...</div> : null}
      {error ? <div className="section-error">{error}</div> : null}
      {!loading && !error && !rows.length ? <div className="section-state">{LABEL_PRINT_RECORD_AUDIT_EMPTY_TEXT}</div> : null}
      {rows.length ? (
        <BusinessRecordList label="打印审计记录">
          <table className="data-table">
            <thead>
              <tr>
                <th>事件类型</th>
                <th>结果</th>
                <th>操作人</th>
                <th>操作时间</th>
                <th>失败原因</th>
                <th>关联对象</th>
                <th>备注</th>
                <th>原始事件编码</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.actionLabel}</td>
                  <td>{row.resultLabel}</td>
                  <td>{row.operatorLabel}</td>
                  <td>{row.createdAtLabel}</td>
                  <td>{row.failureReasonLabel}</td>
                  <td>{row.targetLabel}</td>
                  <td>{row.remarkLabel}</td>
                  <td>{row.rawActionCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </BusinessRecordList>
      ) : null}
      <p>若最近 100 条业务日志未覆盖本记录，请到业务日志页面按打印记录编号或二维码复核。</p>
    </section>
  );
}

function ActionButton({ availability, children, className = "ghost-button", onClick }) {
  return (
    <button
      className={className}
      disabled={!availability.enabled}
      onClick={onClick}
      title={availability.enabled ? "" : availability.reason}
      type="button"
    >
      {children}
    </button>
  );
}

function ActionSummary({ detail, labels }) {
  return (
    <section className="subsection-card muted-card">
      <div className="subsection-header">
        <h3>{labels.title}</h3>
      </div>
      <div className="detail-grid">
        <DetailItem label={labels.recordLabel} value={detail.recordNo} />
        <DetailItem label="内部二维码" value={detail.qrCode} />
        <DetailItem label="对象类型" value={detail.objectLabel} />
        <DetailItem label="名称" value={detail.itemName} />
        <DetailItem label="批次" value={detail.batchNo} />
        {labels.showPrintState ? (
          <>
            <DetailItem label="当前打印结果" value={detail.printResultLabel} />
            <DetailItem label="当前作废状态" value={detail.voidSummary} />
          </>
        ) : (
          <>
            <DetailItem label="净重" value={detail.netWeightLabel} />
            <DetailItem label="手册" value={detail.manualNo} />
            <DetailItem label="库位" value={detail.location} />
          </>
        )}
      </div>
    </section>
  );
}

function ReasonOptions({ options }) {
  return (
    <>
      <option value="">请选择原因</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </>
  );
}

function ErrorList({ errors }) {
  if (!errors?.length) return null;
  return (
    <div className="form-error wide-field">
      {errors.map((error) => (
        <div key={error}>{error}</div>
      ))}
    </div>
  );
}

function FieldErrors({ errors }) {
  if (!errors?.length) return null;
  return (
    <div className="form-error">
      {errors.map((error) => (
        <div key={error}>{error}</div>
      ))}
    </div>
  );
}

const REPRINT_MODAL_FIELD_ERRORS = {
  reasonCode: ["请选择补打原因"],
  reasonText: ["请填写补打原因说明"],
  confirmed: ["请确认补打边界"],
};

const VOID_MODAL_FIELD_ERRORS = {
  reasonCode: ["请选择作废原因"],
  reasonText: ["请填写作废原因说明"],
  onsiteConfirmed: ["请确认现场纸面标签已处理"],
  boundaryConfirmed: ["请确认作废不会删除二维码台账或冲正库存"],
};

function pickFieldErrors(errors, fieldMessages) {
  const messageSet = new Set(fieldMessages);
  return (errors || []).filter((error) => messageSet.has(error));
}

function getRemainingErrors(errors, fieldErrorGroups) {
  const fieldMessages = new Set(Object.values(fieldErrorGroups).flat());
  return (errors || []).filter((error) => !fieldMessages.has(error));
}

function ReprintModal({ detail, errors, form, onChange, onClose, onSubmit, submitting }) {
  const remainingErrors = getRemainingErrors(errors, REPRINT_MODAL_FIELD_ERRORS);
  return (
    <Modal onClose={onClose} title="创建补打记录">
      <form className="modal-body modal-form" onSubmit={onSubmit}>
        <ActionSummary
          detail={detail}
          labels={{
            title: "原打印记录",
            recordLabel: "原打印记录编号",
          }}
        />
        <section className="subsection-card">
          <div className="subsection-header">
            <h3>操作原因</h3>
          </div>
          <div className="form-grid">
            <label className="wide-field">
              补打原因（必填）
              <select value={form.reasonCode} onChange={(event) => onChange("reasonCode", event.target.value)}>
                <ReasonOptions options={LABEL_PRINT_REPRINT_REASON_OPTIONS} />
              </select>
              <FieldErrors errors={pickFieldErrors(errors, REPRINT_MODAL_FIELD_ERRORS.reasonCode)} />
            </label>
            <label className="wide-field">
              补打说明（按原因必填）
              <textarea
                value={form.reasonText}
                onChange={(event) => onChange("reasonText", event.target.value)}
                placeholder="贴错、重组、监管要求或其他原因必须填写说明"
                rows={3}
              />
              <FieldErrors errors={pickFieldErrors(errors, REPRINT_MODAL_FIELD_ERRORS.reasonText)} />
            </label>
            <label className="wide-field">
              备注（可选）
              <textarea
                value={form.remark}
                onChange={(event) => onChange("remark", event.target.value)}
                placeholder="可选，记录 Web 发起补打的补充说明"
                rows={2}
              />
            </label>
          </div>
        </section>
        <section className="subsection-card">
          <div className="subsection-header">
            <h3>确认边界</h3>
          </div>
          <div className="form-grid">
            <div className="wide-field">
              <label className="checkbox-field">
                <input
                  checked={form.confirmed}
                  onChange={(event) => onChange("confirmed", event.target.checked)}
                  type="checkbox"
                />
                {LABEL_PRINT_REPRINT_BOUNDARY_TEXT}
              </label>
              <FieldErrors errors={pickFieldErrors(errors, REPRINT_MODAL_FIELD_ERRORS.confirmed)} />
            </div>
          </div>
        </section>
        <ErrorList errors={remainingErrors} />
        <p className="section-state">补打不直接出纸，不新增库存，不重新生成二维码，不修改二维码状态。</p>
        <div className="modal-actions">
          <button className="secondary-button" disabled={submitting} onClick={onClose} type="button">
            取消
          </button>
          <button className="primary-button" disabled={submitting} type="submit">
            {submitting ? "提交中" : "创建补打记录"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function VoidModal({ detail, errors, form, onChange, onClose, onSubmit, submitting }) {
  const remainingErrors = getRemainingErrors(errors, VOID_MODAL_FIELD_ERRORS);
  return (
    <Modal onClose={onClose} title="作废打印记录">
      <form className="modal-body modal-form" onSubmit={onSubmit}>
        <ActionSummary
          detail={detail}
          labels={{
            title: "作废对象",
            recordLabel: "打印记录编号",
            showPrintState: true,
          }}
        />
        <section className="subsection-card">
          <div className="subsection-header">
            <h3>操作原因</h3>
          </div>
          <div className="form-grid">
            <label className="wide-field">
              作废原因（必填）
              <select value={form.reasonCode} onChange={(event) => onChange("reasonCode", event.target.value)}>
                <ReasonOptions options={LABEL_PRINT_VOID_REASON_OPTIONS} />
              </select>
              <FieldErrors errors={pickFieldErrors(errors, VOID_MODAL_FIELD_ERRORS.reasonCode)} />
            </label>
            <label className="wide-field">
              作废说明（按原因必填）
              <textarea
                value={form.reasonText}
                onChange={(event) => onChange("reasonText", event.target.value)}
                placeholder="对象错误、内容错误、贴错、拆分、合并、转化、换标或其他原因必须填写说明"
                rows={3}
              />
              <FieldErrors errors={pickFieldErrors(errors, VOID_MODAL_FIELD_ERRORS.reasonText)} />
            </label>
            <label className="wide-field">
              备注（可选）
              <textarea
                value={form.remark}
                onChange={(event) => onChange("remark", event.target.value)}
                placeholder="可选，记录作废现场处理补充说明"
                rows={2}
              />
            </label>
          </div>
        </section>
        <section className="subsection-card">
          <div className="subsection-header">
            <h3>确认边界</h3>
          </div>
          <div className="form-grid">
            <div className="wide-field">
              <label className="checkbox-field">
                <input
                  checked={form.onsiteConfirmed}
                  onChange={(event) => onChange("onsiteConfirmed", event.target.checked)}
                  type="checkbox"
                />
                {LABEL_PRINT_VOID_SITE_CONFIRM_TEXT}
              </label>
              <FieldErrors errors={pickFieldErrors(errors, VOID_MODAL_FIELD_ERRORS.onsiteConfirmed)} />
            </div>
            <div className="wide-field">
              <label className="checkbox-field">
                <input
                  checked={form.boundaryConfirmed}
                  onChange={(event) => onChange("boundaryConfirmed", event.target.checked)}
                  type="checkbox"
                />
                {LABEL_PRINT_VOID_BOUNDARY_TEXT}
              </label>
              <FieldErrors errors={pickFieldErrors(errors, VOID_MODAL_FIELD_ERRORS.boundaryConfirmed)} />
            </div>
          </div>
        </section>
        <ErrorList errors={remainingErrors} />
        <p className="section-state">作废不会删除二维码台账，不会冲正库存，不会修改手册余额。</p>
        <div className="modal-actions">
          <button className="secondary-button" disabled={submitting} onClick={onClose} type="button">
            取消
          </button>
          <button className="danger-button" disabled={submitting} type="submit">
            {submitting ? "提交中" : "确认作废"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function LabelPrintRecordDetailPage({ recordId, embedded = false }) {
  const { canDo } = usePermissions();
  const [record, setRecord] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [effectivePayload, setEffectivePayload] = useState(null);
  const [effectiveLoading, setEffectiveLoading] = useState(false);
  const [effectiveError, setEffectiveError] = useState(false);
  const [auditRows, setAuditRows] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionModal, setActionModal] = useState(null);
  const [actionErrors, setActionErrors] = useState([]);
  const [actionSubmitting, setActionSubmitting] = useState(false);

  async function loadEffective(record) {
    if (!record?.qrCode) {
      setEffectivePayload(null);
      setEffectiveError(false);
      return;
    }
    setEffectiveLoading(true);
    setEffectiveError(false);
    try {
      const data = await apiRequest(`/label-print-records/effective/${encodeURIComponent(record.qrCode)}`);
      setEffectivePayload(data);
    } catch {
      setEffectivePayload(null);
      setEffectiveError(true);
    } finally {
      setEffectiveLoading(false);
    }
  }

  async function loadAuditRecords(record) {
    if (!record?.id && !record?.recordNo && !record?.qrCode) {
      setAuditRows([]);
      setAuditError("");
      return;
    }
    setAuditLoading(true);
    setAuditError("");
    try {
      const data = await apiRequest(buildLabelPrintAuditQuery(record));
      setAuditRows(mapLabelPrintAuditRows(data?.items, record));
    } catch (error) {
      setAuditRows([]);
      setAuditError(normalizeLabelPrintAuditError(error));
    } finally {
      setAuditLoading(false);
    }
  }

  async function loadDetail() {
    setDetailLoading(true);
    setDetailError("");
    setRecord(null);
    setEffectivePayload(null);
    setEffectiveError(false);
    setAuditRows([]);
    setAuditError("");
    try {
      const data = await apiRequest(`/label-print-records/${encodeURIComponent(recordId)}`);
      setRecord(data);
      await Promise.all([loadEffective(data), loadAuditRecords(data)]);
    } catch (error) {
      setDetailError(normalizeDetailError(error));
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [recordId]);

  const detail = record ? mapLabelPrintRecordDetail(record) : null;
  const effectiveNotice = record ? buildLabelPrintRecordEffectiveNotice(record, effectivePayload, effectiveError) : null;
  const canReprint = canDo(LABEL_PRINT_REPRINT_PERMISSION);
  const canVoid = canDo(LABEL_PRINT_VOID_PERMISSION);
  const reprintAvailability = getLabelPrintReprintAvailability(record, canReprint, actionSubmitting);
  const voidAvailability = getLabelPrintVoidAvailability(record, canVoid, actionSubmitting);

  function openReprintModal() {
    setActionMessage("");
    setActionErrors([]);
    setActionModal({ type: "reprint", form: createEmptyLabelPrintReprintForm() });
  }

  function openVoidModal() {
    setActionMessage("");
    setActionErrors([]);
    setActionModal({ type: "void", form: createEmptyLabelPrintVoidForm() });
  }

  function closeActionModal() {
    if (actionSubmitting) return;
    setActionModal(null);
    setActionErrors([]);
  }

  function updateActionForm(field, value) {
    setActionModal((current) => {
      if (!current) return current;
      return { ...current, form: { ...current.form, [field]: value } };
    });
  }

  async function submitReprint(event) {
    event.preventDefault();
    if (!actionModal || actionModal.type !== "reprint") return;
    const errors = validateLabelPrintReprintForm(actionModal.form);
    setActionErrors(errors);
    if (errors.length) return;
    const confirmed = window.confirm(
      "确认创建补打记录？\n\n本次只会创建补打记录，不会直接调用打印机，不会新增库存，不会修改二维码状态。后续仍需按受控打印流程完成纸面打印。",
    );
    if (!confirmed) return;

    setActionSubmitting(true);
    try {
      await apiRequest(`/label-print-records/${encodeURIComponent(recordId)}/reprint`, {
        method: "POST",
        body: mapLabelPrintReprintFormToPayload(actionModal.form),
      });
      setActionModal(null);
      setActionErrors([]);
      setActionMessage(LABEL_PRINT_REPRINT_SUCCESS_TEXT);
      await loadDetail();
    } catch (error) {
      setActionErrors([error?.message || LABEL_PRINT_REPRINT_FAILURE_TEXT]);
    } finally {
      setActionSubmitting(false);
    }
  }

  async function submitVoid(event) {
    event.preventDefault();
    if (!actionModal || actionModal.type !== "void") return;
    const errors = validateLabelPrintVoidForm(actionModal.form);
    setActionErrors(errors);
    if (errors.length) return;
    const confirmed = window.confirm(
      "确认作废打印记录？\n\n作废后，该纸面标签不应继续使用。作废不会删除二维码台账，不会冲正库存，不会修改手册余额。请确认现场纸面标签已处理。",
    );
    if (!confirmed) return;

    setActionSubmitting(true);
    try {
      await apiRequest(`/label-print-records/${encodeURIComponent(recordId)}/void`, {
        method: "POST",
        body: mapLabelPrintVoidFormToPayload(actionModal.form),
      });
      setActionModal(null);
      setActionErrors([]);
      setActionMessage(LABEL_PRINT_VOID_SUCCESS_TEXT);
      await loadDetail();
    } catch (error) {
      setActionErrors([error?.message || LABEL_PRINT_VOID_FAILURE_TEXT]);
    } finally {
      setActionSubmitting(false);
    }
  }

  return (
    <section className="page-stack">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">正式标签打印</p>
          {embedded ? null : <h2>标签打印记录详情</h2>}
          <p>{LABEL_PRINT_RECORD_DETAIL_BOUNDARY_NOTICE}</p>
        </div>
        <div className="page-heading-actions">
          {embedded ? null : (
            <button className="ghost-button" onClick={() => navigateTo("p1-label-print-records")} type="button">返回列表</button>
          )}
          <button className="ghost-button" disabled={detailLoading} onClick={loadDetail} type="button">
            {detailLoading ? "刷新中" : "刷新"}
          </button>
        </div>
      </div>

      <section className="filter-panel">
        <div className="subsection-header">
          <h3>操作边界</h3>
          <span className="record-count">打印事实追溯，不执行库存动作</span>
        </div>
        <p>补打只创建补打记录，不直接出纸；作废只作废打印记录，不删除二维码台账，不冲正库存，不修改手册余额。</p>
      </section>

      {detailLoading ? <div className="section-state">{LABEL_PRINT_RECORD_DETAIL_LOADING_TEXT}</div> : null}
      {detailError ? <div className="section-error">{detailError}</div> : null}
      {actionMessage ? <div className="section-success">{actionMessage}</div> : null}

      {detail ? (
        <>
          <section className="filter-panel">
            <div className="subsection-header">
              <h3>操作入口</h3>
              <span className="record-count">仅限详情页操作，不在列表页批量处理</span>
            </div>
            <p>补打不会直接调用打印机；作废不会删除二维码台账。所有提交仍由后端权限和状态规则最终拦截。</p>
            <div className="filter-actions">
              <ActionButton availability={reprintAvailability} className="primary-button" onClick={openReprintModal}>
                创建补打记录
              </ActionButton>
              <ActionButton availability={voidAvailability} className="danger-button" onClick={openVoidModal}>
                作废打印记录
              </ActionButton>
            </div>
            <div className="detail-grid">
              <DetailItem label="补打入口状态" value={reprintAvailability.enabled ? "可创建补打记录" : reprintAvailability.reason} />
              <DetailItem label="作废入口状态" value={voidAvailability.enabled ? "可作废打印记录" : voidAvailability.reason} />
            </div>
          </section>

          <DetailSection title="基础信息">
            <DetailItem label="打印记录编号" value={detail.recordNo} />
            <DetailItem label="内部二维码" value={detail.qrCode} />
            <DetailItem label="二维码台账 ID" value={detail.internalQrCodeId} />
            <DetailItem label="对象类型" value={detail.objectLabel} />
            <DetailItem label="对象编码" value={detail.objectCode} />
            <DetailItem label="名称" value={detail.itemName} />
            <DetailItem label="批次" value={detail.batchNo} />
            <DetailItem label="净重" value={detail.netWeightLabel} />
            <DetailItem label="单位" value={detail.unit} />
            <DetailItem label="手册" value={detail.manualNo} />
            <DetailItem label="库位" value={detail.location} />
          </DetailSection>

          <DetailSection title="打印信息">
            <DetailItem label="打印结果" value={detail.printResultLabel} badgeClassName={detail.printResultClassName} />
            <DetailItem label="失败原因" value={detail.failureReason} />
            <DetailItem label="打印入口" value={detail.printMode} />
            <DetailItem label="打印人" value={detail.printedById} />
            <DetailItem label="打印完成时间" value={detail.printedAtLabel} />
            <DetailItem label="创建时间" value={detail.createdAtLabel} />
            <DetailItem label="打印份次" value={detail.printCopyNo} />
            <DetailItem label="请求编号" value={detail.clientRequestId} />
            <DetailItem label="设备会话编号" value={detail.deviceSessionId} />
          </DetailSection>

          <DetailSection title="模板与设备信息">
            <DetailItem label="打印机类型" value={detail.printerType} />
            <DetailItem label="打印机名称" value={detail.printerDeviceName} />
            <DetailItem label="打印机蓝牙地址" value={detail.printerMacAddress} />
            <DetailItem label="模板编码" value={detail.templateCode} />
            <DetailItem label="模板版本" value={detail.templateVersion} />
          </DetailSection>

          <DetailSection title="补打信息">
            <DetailItem label="是否补打" value={detail.isReprintLabel} />
            <DetailItem label="补打状态" value={detail.reprintSummary} />
            <DetailItem label="原打印记录" value={detail.reprintOfRecordId} />
            <DetailItem label="补打原因" value={detail.reprintReasonCode} />
            <DetailItem label="补打说明" value={detail.reprintReasonText} />
            <DetailItem label="补打批准人" value={detail.reprintApprovedById} />
            <DetailItem label="补打批准时间" value={detail.reprintApprovedAtLabel} />
          </DetailSection>

          <DetailSection title="作废信息">
            <DetailItem label="作废状态" value={detail.voidSummary} badgeClassName={detail.voidStatusClassName} />
            <DetailItem label="作废原因" value={detail.voidReasonCode} />
            <DetailItem label="作废说明" value={detail.voidReasonText} />
            <DetailItem label="作废人" value={detail.voidedById} />
            <DetailItem label="作废时间" value={detail.voidedAtLabel} />
            <DetailItem label="作废批准人" value={detail.voidApprovedById} />
            <DetailItem label="作废批准时间" value={detail.voidApprovedAtLabel} />
          </DetailSection>

          <EffectiveNotice loading={effectiveLoading} notice={effectiveNotice} />

          <AuditSection error={auditError} loading={auditLoading} rows={auditRows} />

          <DetailSection title="其他信息">
            <DetailItem label="审计追踪编号" value={detail.auditTraceId} />
            <DetailItem label="备注" value={detail.remark} />
          </DetailSection>
        </>
      ) : null}

      {actionModal?.type === "reprint" && detail ? (
        <ReprintModal
          detail={detail}
          errors={actionErrors}
          form={actionModal.form}
          onChange={updateActionForm}
          onClose={closeActionModal}
          onSubmit={submitReprint}
          submitting={actionSubmitting}
        />
      ) : null}
      {actionModal?.type === "void" && detail ? (
        <VoidModal
          detail={detail}
          errors={actionErrors}
          form={actionModal.form}
          onChange={updateActionForm}
          onClose={closeActionModal}
          onSubmit={submitVoid}
          submitting={actionSubmitting}
        />
      ) : null}
    </section>
  );
}
