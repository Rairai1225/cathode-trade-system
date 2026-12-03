import FieldRecordDialog from "../scan-events/FieldRecordDialog.jsx";
import useFieldRecordDialog from "../scan-events/useFieldRecordDialog.mjs";
import { readFilteredCsvPages } from "../export/filtered-csv-pages.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  QR_STATUS_CHANGE_BOUNDARY_TIPS,
  QR_STATUS_CHANGE_BUSINESS_MODULE_OPTIONS,
  QR_STATUS_CHANGE_CONFIRM_BOUNDARY_TEXT,
  QR_STATUS_CHANGE_OBJECT_TYPE_OPTIONS,
  QR_STATUS_CHANGE_RESULT_OPTIONS,
  QR_STATUS_CHANGE_REVIEW_DEPARTMENTS,
  QR_STATUS_CHANGE_STATUS_OPTIONS,
  QR_STATUS_CHANGE_TYPE_OPTIONS,
  buildCreateQrStatusChangePayload,
  buildQrStatusChangeActionPayload,
  buildQrStatusChangeCsv,
  buildQrStatusChangeCsvFilename,
  buildQrStatusChangeFilterPayload,
  canRunQrStatusChangeAction,
  getBusinessModuleLabel,
  getQrStatusChangeResultLabel,
  getQrStatusChangeStatusBadgeClass,
  validateCreateQrStatusChangeForm,
  validateQrStatusChangeActionForm,
} from "./qr-status-change-utils.mjs";

const PAGE_SIZE = 10;
const EXPORT_PAGE_SIZE = 100;

const ACTION_LABELS = {
  confirm: "确认纠正",
  reject: "驳回",
  fail: "标记失败",
  cancel: "取消",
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

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function BoundaryCard() {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">二维码状态纠正边界</p>
        <h3>确认后才修改二维码状态，不处理库存事实</h3>
        <p>
          这里处理二维码状态需要纠正、冻结、解冻、异常标记等情况。已影响库存和手册余额的错误，应先走库存冲正。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {QR_STATUS_CHANGE_BOUNDARY_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </section>
  );
}

function triggerCsvDownload(csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildQrStatusChangeCsvFilename();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function Modal({ title, children, onClose }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="ghost-button compact" onClick={onClose} type="button">关闭</button>
        </div>
        {children}
      </section>
    </div>
  );
}

function DetailPanel({ detail, loading, onAction }) {
  if (loading) return <section className="detail-panel">加载详情中...</section>;
  if (!detail) return <section className="detail-panel empty-panel">选择一条二维码状态纠正记录查看详情。</section>;

  return (
    <section className="detail-panel">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">二维码状态纠正详情</p>
          <h3>{detail.changeCode}</h3>
        </div>
        <span className={getQrStatusChangeStatusBadgeClass(detail.status)}>{detail.status}</span>
      </div>

      <div className="detail-actions">
        {canRunQrStatusChangeAction(detail, "confirm") ? (
          <button className="danger-button compact" onClick={() => onAction("confirm", detail)} type="button">确认纠正</button>
        ) : null}
        {canRunQrStatusChangeAction(detail, "reject") ? (
          <button className="ghost-button compact" onClick={() => onAction("reject", detail)} type="button">驳回</button>
        ) : null}
        {canRunQrStatusChangeAction(detail, "fail") ? (
          <button className="danger-button compact" onClick={() => onAction("fail", detail)} type="button">标记失败</button>
        ) : null}
        {canRunQrStatusChangeAction(detail, "cancel") ? (
          <button className="ghost-button compact" onClick={() => onAction("cancel", detail)} type="button">取消</button>
        ) : null}
      </div>

      <div className="detail-grid">
        <div><span>二维码</span><strong>{display(detail.qrCode)}</strong></div>
        <div><span>对象类型</span><strong>{display(detail.objectTypeCode)}</strong></div>
        <div><span>前状态</span><strong>{display(detail.fromStatus)}</strong></div>
        <div><span>后状态</span><strong>{display(detail.toStatus)}</strong></div>
        <div><span>变更类型</span><strong>{display(detail.changeType)}</strong></div>
        <div><span>结果</span><strong>{getQrStatusChangeResultLabel(detail.result)}</strong></div>
      </div>

      <div className="sub-panel">
        <h4>二维码信息</h4>
        <div className="detail-grid">
          <div><span>二维码编号</span><strong>{display(detail.qrCodeLedger?.qrCode || detail.qrCode)}</strong></div>
          <div><span>当前台账状态</span><strong>{display(detail.qrCodeLedger?.status)}</strong></div>
          <div><span>对象名称</span><strong>{display(detail.qrCodeLedger?.objectTypeName)}</strong></div>
          <div><span>对象分类</span><strong>{display(detail.qrCodeLedger?.objectCategory)}</strong></div>
          <div><span>当前位置</span><strong>{display(detail.qrCodeLedger?.currentLocation)}</strong></div>
          <div><span>二维码 ID</span><strong>{display(detail.qrCodeId)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>关联库存 / 扫码信息</h4>
        <div className="detail-grid">
          <div><span>库存冲正</span><strong>{display(detail.relatedInventoryReversalRecord?.reversalCode || detail.relatedInventoryReversalRecordId)}</strong></div>
          <div><span>库存流水</span><strong>{display(detail.relatedInventoryMovement?.movementNo || detail.relatedInventoryMovementId)}</strong></div>
          <div><span>扫码流水</span><strong>{display(detail.scanEvent?.eventCode || detail.scanEventId)}</strong></div>
          <div><span>扫码确认</span><strong>{display(detail.scanEventConfirmation?.confirmationCode || detail.scanEventConfirmationId)}</strong></div>
          <div><span>业务模块</span><strong>{getBusinessModuleLabel(detail.businessModule)}</strong></div>
          <div><span>业务记录</span><strong>{display(detail.businessRecordNoSnapshot || detail.businessRecordId)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>操作和确认信息</h4>
        <div className="detail-grid">
          <div><span>复核部门</span><strong>{display(detail.reviewDepartment)}</strong></div>
          <div><span>操作人</span><strong>{display(detail.changedBy?.name || detail.changedByNameSnapshot)}</strong></div>
          <div><span>操作时间</span><strong>{formatDateTime(detail.changedAt)}</strong></div>
          <div><span>确认人</span><strong>{display(detail.confirmedBy?.name || detail.confirmedByNameSnapshot)}</strong></div>
          <div><span>确认时间</span><strong>{formatDateTime(detail.confirmedAt)}</strong></div>
          <div><span>创建时间</span><strong>{formatDateTime(detail.createdAt)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>原因和备注</h4>
        <div className="detail-grid">
          <div><span>变更原因</span><strong>{display(detail.changeReason)}</strong></div>
          <div><span>驳回原因</span><strong>{display(detail.rejectReason)}</strong></div>
          <div><span>失败原因</span><strong>{display(detail.failureReason)}</strong></div>
          <div><span>备注</span><strong>{display(detail.remark)}</strong></div>
        </div>
      </div>

      <div className="detail-note">
        <span>边界提示</span>
        <p>{QR_STATUS_CHANGE_CONFIRM_BOUNDARY_TEXT}</p>
        <p>如果错误已经影响库存和手册余额，应先走库存冲正，再判断二维码状态是否需要纠正。</p>
      </div>
    </section>
  );
}

export default function QrStatusChangeManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    qrCode: "",
    objectTypeCode: "",
    fromStatus: "",
    toStatus: "",
    changeType: "",
    status: "",
    result: "",
    reviewDepartment: "",
    createdAtFrom: "",
    createdAtTo: "",
  });
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const viewer = useFieldRecordDialog("/qr-status-change-records", "二维码状态纠正详情加载失败");
  const { detail, setDetail, loading: detailLoading } = viewer;
  const [listLoading, setListLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [actionModal, setActionModal] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [createForm, setCreateForm] = useState({
    qrCodeId: "",
    qrCode: "",
    fromStatus: "",
    toStatus: "",
    changeType: "状态纠正",
    changeReason: "",
    relatedInventoryReversalRecordId: "",
    relatedInventoryMovementId: "",
    scanEventId: "",
    scanEventConfirmationId: "",
    businessModule: "",
    businessRecordId: "",
    businessRecordNoSnapshot: "",
    reviewDepartment: "关务",
    remark: "",
  });
  const [actionForm, setActionForm] = useState({
    reviewDepartment: "关务",
    rejectReason: "",
    failureReason: "",
    cancelReason: "",
    remark: "",
  });
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadRecords(nextPage = page) {
    setListLoading(true);
    setError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...buildQrStatusChangeFilterPayload(filters) });
      const data = await apiRequest(`/qr-status-change-records${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (loadError) {
      setError(loadError?.message || "二维码状态纠正记录加载失败");
    } finally {
      setListLoading(false);
    }
  }


  useEffect(() => {
    loadRecords(page);
  }, [
    page,
    filters.objectTypeCode,
    filters.fromStatus,
    filters.toStatus,
    filters.changeType,
    filters.status,
    filters.result,
    filters.reviewDepartment,
    filters.createdAtFrom,
    filters.createdAtTo,
  ]);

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
    setFilters({
      keyword: "",
      qrCode: "",
      objectTypeCode: "",
      fromStatus: "",
      toStatus: "",
      changeType: "",
      status: "",
      result: "",
      reviewDepartment: "",
      createdAtFrom: "",
      createdAtTo: "",
    });
    setPage(1);
    setDetail(null);
  }

  function openCreateModal() {
    setFormErrors({});
    setCreateForm({
      qrCodeId: "",
      qrCode: "",
      fromStatus: "",
      toStatus: "",
      changeType: "状态纠正",
      changeReason: "",
      relatedInventoryReversalRecordId: "",
      relatedInventoryMovementId: "",
      scanEventId: "",
      scanEventConfirmationId: "",
      businessModule: "",
      businessRecordId: "",
      businessRecordNoSnapshot: "",
      reviewDepartment: "关务",
      remark: "",
    });
    setCreateModalOpen(true);
  }

  function openActionModal(action, item) {
    setFormErrors({});
    setActionForm({
      reviewDepartment: item.reviewDepartment || "关务",
      rejectReason: "",
      failureReason: "",
      cancelReason: "",
      remark: "",
    });
    setActionModal({ action, item });
  }

  async function submitCreate(event) {
    event.preventDefault();
    const errors = validateCreateQrStatusChangeForm(createForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest("/qr-status-change-records", {
        method: "POST",
        body: buildCreateQrStatusChangePayload(createForm),
      });
      setMessage("二维码状态纠正申请已创建，确认前不会修改二维码状态。");
      setCreateModalOpen(false);
      setDetail(data);
      await loadRecords(1);
      setPage(1);
    } catch (submitError) {
      setError(submitError?.message || "二维码状态纠正申请创建失败");
    }
  }

  async function submitAction(event) {
    event.preventDefault();
    if (!actionModal) return;
    const errors = validateQrStatusChangeActionForm(actionModal.action, actionForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/qr-status-change-records/${actionModal.item.id}/${actionModal.action}`, {
        method: "POST",
        body: buildQrStatusChangeActionPayload(actionModal.action, actionForm),
      });
      const nextDetail = data.change || data;
      setMessage(actionModal.action === "confirm" ? "二维码状态纠正确认完成：已更新二维码状态。" : `二维码状态纠正记录已${ACTION_LABELS[actionModal.action]}`);
      setActionModal(null);
      setDetail(nextDetail);
      await loadRecords(page);
    } catch (submitError) {
      setError(submitError?.message || "二维码状态纠正记录操作失败");
    }
  }

  async function exportCsv() {
    setExporting(true);
    setError("");
    try {
      const criteria = buildQrStatusChangeFilterPayload(filters);
      const items = await readFilteredCsvPages(page => {
        const query = buildQueryString({ ...criteria, page, pageSize: EXPORT_PAGE_SIZE });
        return apiRequest(`/qr-status-change-records${query}`);
      });
      triggerCsvDownload(buildQrStatusChangeCsv(items));
      setMessage("已导出当前筛选下的二维码状态纠正记录");
    } catch (exportError) {
      setError(exportError?.message || "导出失败");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="page-stack">
      <PageGuide {...pageGuideContent.qrStatusChanges} />
      <div className="page-heading">
        <div>
          <p className="eyebrow">二维码状态纠正</p>
          <h2>二维码状态纠正列表</h2>
          <p>
            这里处理二维码状态需要纠正、冻结、解冻、异常标记等情况。创建申请不会立即修改二维码；确认纠正后才会更新二维码状态。
          </p>
        </div>
        <div className="detail-actions">
          <button className="primary-button" onClick={openCreateModal} type="button">新增状态纠正申请</button>
          <button className="ghost-button" disabled={exporting} onClick={exportCsv} type="button">
            {exporting ? "导出中" : "导出 CSV"}
          </button>
        </div>
      </div>

      <BoundaryCard />
      <StatusText error={error} message={message} />

      <form className="filter-panel" onSubmit={applySearch}>
        <div className="filter-row">
          <label className="filter-field">
            关键词
            <input value={filters.keyword} onChange={(event) => changeFilter("keyword", event.target.value)} placeholder="编号 / 二维码 / 原因" />
          </label>
          <label className="filter-field">
            二维码
            <input value={filters.qrCode} onChange={(event) => changeFilter("qrCode", event.target.value)} placeholder="SIM-..." />
          </label>
          <label className="filter-field">
            对象类型
            <select value={filters.objectTypeCode} onChange={(event) => changeFilter("objectTypeCode", event.target.value)}>
              <option value="">全部</option>
              {QR_STATUS_CHANGE_OBJECT_TYPE_OPTIONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            前状态
            <input value={filters.fromStatus} onChange={(event) => changeFilter("fromStatus", event.target.value)} placeholder="纠正前状态" />
          </label>
          <label className="filter-field">
            后状态
            <input value={filters.toStatus} onChange={(event) => changeFilter("toStatus", event.target.value)} placeholder="纠正后状态" />
          </label>
          <label className="filter-field">
            变更类型
            <select value={filters.changeType} onChange={(event) => changeFilter("changeType", event.target.value)}>
              <option value="">全部</option>
              {QR_STATUS_CHANGE_TYPE_OPTIONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部</option>
              {QR_STATUS_CHANGE_STATUS_OPTIONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            结果
            <select value={filters.result} onChange={(event) => changeFilter("result", event.target.value)}>
              <option value="">全部</option>
              {QR_STATUS_CHANGE_RESULT_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            复核部门
            <select value={filters.reviewDepartment} onChange={(event) => changeFilter("reviewDepartment", event.target.value)}>
              <option value="">全部</option>
              {QR_STATUS_CHANGE_REVIEW_DEPARTMENTS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            开始时间
            <input type="date" value={filters.createdAtFrom} onChange={(event) => changeFilter("createdAtFrom", event.target.value)} />
          </label>
          <label className="filter-field">
            结束时间
            <input type="date" value={filters.createdAtTo} onChange={(event) => changeFilter("createdAtTo", event.target.value)} />
          </label>
          <div className="filter-actions">
            <button className="primary-button" type="submit">查询</button>
            <button className="ghost-button" onClick={resetFilters} type="button">重置</button>
          </div>
        </div>
      </form>

      <section className="module-surface">
        <div className="subsection-header">
          <h3>二维码状态纠正列表</h3>
          <span className="record-count">共 {total} 条</span>
        </div>
        <BusinessRecordList label="二维码状态纠正列表">
          <table className="data-table wide-table">
            <thead>
              <tr>
                <th>状态变更编号</th>
                <th>二维码</th>
                <th>对象类型</th>
                <th>前状态</th>
                <th>后状态</th>
                <th>变更类型</th>
                <th>状态</th>
                <th>结果</th>
                <th>复核部门</th>
                <th>操作/确认人</th>
                <th>创建/确认时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr><td colSpan={12}>加载中...</td></tr>
              ) : null}
              {!listLoading && items.length === 0 ? (
                <tr><td colSpan={12}>暂无二维码状态纠正记录。</td></tr>
              ) : null}
              {!listLoading && items.map((item) => (
                <tr key={item.id}>
                  <td>{item.changeCode}</td>
                  <td>{item.qrCode}</td>
                  <td>{item.objectTypeCode}</td>
                  <td>{item.fromStatus}</td>
                  <td>{item.toStatus}</td>
                  <td>{item.changeType}</td>
                  <td><span className={getQrStatusChangeStatusBadgeClass(item.status)}>{item.status}</span></td>
                  <td>{getQrStatusChangeResultLabel(item.result)}</td>
                  <td>{item.reviewDepartment}</td>
                  <td>{display(item.changedBy?.name || item.changedByNameSnapshot)} / {display(item.confirmedBy?.name || item.confirmedByNameSnapshot)}</td>
                  <td>{formatDateTime(item.createdAt)} / {formatDateTime(item.confirmedAt)}</td>
                  <td className="table-actions">
                    <button className="ghost-button compact" onClick={() => viewer.show(item)} type="button">详情</button>
                    {canRunQrStatusChangeAction(item, "confirm") ? (
                      <button className="danger-button compact" onClick={() => openActionModal("confirm", item)} type="button">确认纠正</button>
                    ) : null}
                    {canRunQrStatusChangeAction(item, "reject") ? (
                      <button className="ghost-button compact" onClick={() => openActionModal("reject", item)} type="button">驳回</button>
                    ) : null}
                    {canRunQrStatusChangeAction(item, "fail") ? (
                      <button className="danger-button compact" onClick={() => openActionModal("fail", item)} type="button">标记失败</button>
                    ) : null}
                    {canRunQrStatusChangeAction(item, "cancel") ? (
                      <button className="ghost-button compact" onClick={() => openActionModal("cancel", item)} type="button">取消</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </BusinessRecordList>
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => setPage((current) => current - 1)} type="button">上一页</button>
          <span>{page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} type="button">下一页</button>
        </div>
      </section>

      <FieldRecordDialog viewer={viewer} title="二维码状态纠正详情">
        <DetailPanel detail={detail} loading={detailLoading} onAction={openActionModal} />
      </FieldRecordDialog>

      {createModalOpen ? (
        <Modal title="新增二维码状态纠正申请" onClose={() => setCreateModalOpen(false)}>
          <form className="modal-form" onSubmit={submitCreate}>
            <div className="action-warning-box action-boundary-note">创建申请不会立即修改二维码状态。只有确认纠正后，系统才会更新二维码状态；操作人由当前登录用户记录。</div>
            <label>
              二维码 ID
              <input value={createForm.qrCodeId} onChange={(event) => setCreateForm((current) => ({ ...current, qrCodeId: event.target.value }))} placeholder="可选，填写真实二维码 ID" />
            </label>
            <label>
              二维码编号
              <input value={createForm.qrCode} onChange={(event) => setCreateForm((current) => ({ ...current, qrCode: event.target.value }))} placeholder="SIM-..." />
              {formErrors.qrCode ? <span className="field-error">{formErrors.qrCode}</span> : null}
            </label>
            <label>
              前状态
              <input value={createForm.fromStatus} onChange={(event) => setCreateForm((current) => ({ ...current, fromStatus: event.target.value }))} placeholder="必须等于二维码当前状态" />
              {formErrors.fromStatus ? <span className="field-error">{formErrors.fromStatus}</span> : null}
            </label>
            <label>
              后状态
              <input value={createForm.toStatus} onChange={(event) => setCreateForm((current) => ({ ...current, toStatus: event.target.value }))} placeholder="纠正后状态" />
              {formErrors.toStatus ? <span className="field-error">{formErrors.toStatus}</span> : null}
            </label>
            <label>
              变更类型
              <select value={createForm.changeType} onChange={(event) => setCreateForm((current) => ({ ...current, changeType: event.target.value }))}>
                {QR_STATUS_CHANGE_TYPE_OPTIONS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
              {formErrors.changeType ? <span className="field-error">{formErrors.changeType}</span> : null}
            </label>
            <label>
              复核部门
              <select value={createForm.reviewDepartment} onChange={(event) => setCreateForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {QR_STATUS_CHANGE_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              关联库存冲正记录 ID
              <input value={createForm.relatedInventoryReversalRecordId} onChange={(event) => setCreateForm((current) => ({ ...current, relatedInventoryReversalRecordId: event.target.value }))} />
            </label>
            <label>
              关联库存流水 ID
              <input value={createForm.relatedInventoryMovementId} onChange={(event) => setCreateForm((current) => ({ ...current, relatedInventoryMovementId: event.target.value }))} />
            </label>
            <label>
              关联扫码流水 ID
              <input value={createForm.scanEventId} onChange={(event) => setCreateForm((current) => ({ ...current, scanEventId: event.target.value }))} />
            </label>
            <label>
              关联扫码确认 ID
              <input value={createForm.scanEventConfirmationId} onChange={(event) => setCreateForm((current) => ({ ...current, scanEventConfirmationId: event.target.value }))} />
            </label>
            <label>
              业务模块
              <select value={createForm.businessModule} onChange={(event) => setCreateForm((current) => ({ ...current, businessModule: event.target.value }))}>
                <option value="">无</option>
                {QR_STATUS_CHANGE_BUSINESS_MODULE_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
            <label>
              业务记录 ID
              <input value={createForm.businessRecordId} onChange={(event) => setCreateForm((current) => ({ ...current, businessRecordId: event.target.value }))} />
            </label>
            <label>
              业务记录编号快照
              <input value={createForm.businessRecordNoSnapshot} onChange={(event) => setCreateForm((current) => ({ ...current, businessRecordNoSnapshot: event.target.value }))} />
            </label>
            <label className="wide-field">
              变更原因
              <textarea value={createForm.changeReason} onChange={(event) => setCreateForm((current) => ({ ...current, changeReason: event.target.value }))} rows={3} />
              {formErrors.changeReason ? <span className="field-error">{formErrors.changeReason}</span> : null}
            </label>
            <label className="wide-field">
              备注
              <textarea value={createForm.remark} onChange={(event) => setCreateForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
            </label>
            <div className="modal-actions">
              <button className="primary-button" type="submit">创建申请</button>
              <button className="ghost-button" onClick={() => setCreateModalOpen(false)} type="button">取消</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {actionModal ? (
        <Modal title={`${ACTION_LABELS[actionModal.action]}二维码状态纠正记录`} onClose={() => setActionModal(null)}>
          <form className="modal-form" onSubmit={submitAction}>
            <div className="action-warning-box action-boundary-note">
              {actionModal.action === "confirm"
                ? `确认后将把二维码状态从【${actionModal.item.fromStatus}】更新为【${actionModal.item.toStatus}】。${QR_STATUS_CHANGE_CONFIRM_BOUNDARY_TEXT}`
                : "本次操作只更新二维码状态纠正记录，不修改二维码状态，不生成库存流水，不自动创建风险事项。"}
            </div>
            <div className="detail-grid">
              <div><span>状态变更编号</span><strong>{display(actionModal.item.changeCode)}</strong></div>
              <div><span>二维码</span><strong>{display(actionModal.item.qrCode)}</strong></div>
              <div><span>前状态</span><strong>{display(actionModal.item.fromStatus)}</strong></div>
              <div><span>后状态</span><strong>{display(actionModal.item.toStatus)}</strong></div>
            </div>
            <label>
              复核部门
              <select value={actionForm.reviewDepartment} onChange={(event) => setActionForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {QR_STATUS_CHANGE_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            {actionModal.action === "reject" ? (
              <label>
                驳回原因
                <textarea value={actionForm.rejectReason} onChange={(event) => setActionForm((current) => ({ ...current, rejectReason: event.target.value }))} rows={3} />
                {formErrors.rejectReason ? <span className="field-error">{formErrors.rejectReason}</span> : null}
              </label>
            ) : null}
            {actionModal.action === "fail" ? (
              <label>
                失败原因
                <textarea value={actionForm.failureReason} onChange={(event) => setActionForm((current) => ({ ...current, failureReason: event.target.value }))} rows={3} />
                {formErrors.failureReason ? <span className="field-error">{formErrors.failureReason}</span> : null}
              </label>
            ) : null}
            {actionModal.action === "cancel" ? (
              <label>
                取消说明
                <textarea value={actionForm.cancelReason} onChange={(event) => setActionForm((current) => ({ ...current, cancelReason: event.target.value }))} rows={3} />
                {formErrors.cancelReason ? <span className="field-error">{formErrors.cancelReason}</span> : null}
              </label>
            ) : null}
            {actionModal.action !== "cancel" ? (
              <label>
                备注
                <textarea value={actionForm.remark} onChange={(event) => setActionForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
              </label>
            ) : null}
            <div className="field-help">操作人和确认人由当前登录用户记录，前端不提供手工伪造入口。</div>
            <div className="modal-actions">
              <button className={actionModal.action === "confirm" || actionModal.action === "fail" ? "danger-button" : "primary-button"} type="submit">
                {ACTION_LABELS[actionModal.action]}
              </button>
              <button className="ghost-button" onClick={() => setActionModal(null)} type="button">关闭</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
