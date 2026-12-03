import RecordDialog from "../components/RecordDialog.jsx";
import { readFilteredCsvPages } from "../export/filtered-csv-pages.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import WriteActionButton from "../permissions/WriteActionButton";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  INVENTORY_REVERSAL_BOUNDARY_TIPS,
  INVENTORY_REVERSAL_BUSINESS_MODULE_OPTIONS,
  INVENTORY_REVERSAL_CONFIRM_BOUNDARY_TEXT,
  INVENTORY_REVERSAL_RESULT_OPTIONS,
  INVENTORY_REVERSAL_REVIEW_DEPARTMENTS,
  INVENTORY_REVERSAL_STATUS_OPTIONS,
  INVENTORY_REVERSAL_TYPE_OPTIONS,
  buildCreateReversalPayload,
  buildInventoryReversalCsv,
  buildInventoryReversalCsvFilename,
  buildInventoryReversalFilterPayload,
  buildReversalActionPayload,
  canRunReversalAction,
  getBusinessModuleLabel,
  getReversalResultLabel,
  getReversalStatusBadgeClass,
  validateCreateReversalForm,
  validateReversalActionForm,
} from "./inventory-reversal-utils.mjs";

const PAGE_SIZE = 10;
const EXPORT_PAGE_SIZE = 100;

const ACTION_LABELS = {
  confirm: "确认冲正",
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

function formatQuantity(value, unit = "") {
  if (value === undefined || value === null || value === "") return "-";
  return `${Number(value).toLocaleString("zh-CN", { maximumFractionDigits: 6 })}${unit ? ` ${unit}` : ""}`;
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
        <p className="eyebrow">库存冲正边界</p>
        <h3>用反向流水纠正库存影响，不删除原记录</h3>
        <p>
          这里处理已经影响库存流水和手册余额的错误。冲正不会删除原库存流水，而是生成一条方向相反的库存流水，并重新计算手册余额。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {INVENTORY_REVERSAL_BOUNDARY_TIPS.map((tip) => (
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
  link.download = buildInventoryReversalCsvFilename();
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

function movementOptionLabel(item) {
  const itemName = item.material?.name || item.productItem?.name || "";
  return [item.movementNo, item.movementType, item.direction, formatQuantity(item.quantity, item.unit), itemName]
    .filter(Boolean)
    .join(" / ");
}

function DetailPanel({ detail, loading, onAction }) {
  if (loading) return <section className="detail-panel">加载详情中...</section>;
  if (!detail) return <section className="detail-panel empty-panel">选择一条库存冲正记录查看详情。</section>;

  return (
    <section className="detail-panel">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">库存冲正详情</p>
          <h3>{detail.reversalCode}</h3>
        </div>
        <span className={getReversalStatusBadgeClass(detail.status)}>{detail.status}</span>
      </div>

      <div className="detail-actions">
        {canRunReversalAction(detail, "confirm") ? (
          <WriteActionButton className="danger-button compact" onClick={() => onAction("confirm", detail)} type="button">确认冲正</WriteActionButton>
        ) : null}
        {canRunReversalAction(detail, "reject") ? (
          <WriteActionButton className="ghost-button compact" onClick={() => onAction("reject", detail)} type="button">驳回</WriteActionButton>
        ) : null}
        {canRunReversalAction(detail, "fail") ? (
          <WriteActionButton className="danger-button compact" onClick={() => onAction("fail", detail)} type="button">标记失败</WriteActionButton>
        ) : null}
        {canRunReversalAction(detail, "cancel") ? (
          <WriteActionButton className="ghost-button compact" onClick={() => onAction("cancel", detail)} type="button">取消</WriteActionButton>
        ) : null}
      </div>

      <div className="detail-grid">
        <div><span>原库存流水</span><strong>{display(detail.originalInventoryMovementNo)}</strong></div>
        <div><span>反向库存流水</span><strong>{display(detail.reversalInventoryMovementNo)}</strong></div>
        <div><span>冲正类型</span><strong>{display(detail.reversalType)}</strong></div>
        <div><span>冲正数量</span><strong>{formatQuantity(detail.reversalQuantity, detail.quantityUnit)}</strong></div>
        <div><span>状态</span><strong>{display(detail.status)}</strong></div>
        <div><span>结果</span><strong>{getReversalResultLabel(detail.result)}</strong></div>
      </div>

      <div className="sub-panel">
        <h4>原库存流水信息</h4>
        <div className="detail-grid">
          <div><span>流水号</span><strong>{display(detail.originalInventoryMovement?.movementNo || detail.originalInventoryMovementNo)}</strong></div>
          <div><span>库存动作</span><strong>{display(detail.originalInventoryMovement?.movementType)}</strong></div>
          <div><span>库存方向</span><strong>{display(detail.originalInventoryMovement?.direction)}</strong></div>
          <div><span>数量</span><strong>{formatQuantity(detail.originalInventoryMovement?.quantity, detail.originalInventoryMovement?.unit)}</strong></div>
          <div><span>库存地点</span><strong>{display(detail.originalInventoryMovement?.stockLocation)}</strong></div>
          <div><span>来源单据</span><strong>{display(detail.originalInventoryMovement?.sourceNo)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>反向库存流水信息</h4>
        <div className="detail-grid">
          <div><span>流水号</span><strong>{display(detail.reversalInventoryMovement?.movementNo || detail.reversalInventoryMovementNo)}</strong></div>
          <div><span>库存动作</span><strong>{display(detail.reversalInventoryMovement?.movementType)}</strong></div>
          <div><span>库存方向</span><strong>{display(detail.reversalInventoryMovement?.direction)}</strong></div>
          <div><span>数量</span><strong>{formatQuantity(detail.reversalInventoryMovement?.quantity, detail.reversalInventoryMovement?.unit)}</strong></div>
          <div><span>库存地点</span><strong>{display(detail.reversalInventoryMovement?.stockLocation)}</strong></div>
          <div><span>确认时间</span><strong>{formatDateTime(detail.reversalInventoryMovement?.confirmedAt)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>关联扫码 / 业务信息</h4>
        <div className="detail-grid">
          <div><span>扫码流水</span><strong>{display(detail.scanEvent?.eventCode || detail.scanEventId)}</strong></div>
          <div><span>扫码确认</span><strong>{display(detail.scanEventConfirmation?.confirmationCode || detail.scanEventConfirmationId)}</strong></div>
          <div><span>二维码</span><strong>{display(detail.qrCodeLedger?.qrCode || detail.qrCode)}</strong></div>
          <div><span>业务模块</span><strong>{getBusinessModuleLabel(detail.businessModule)}</strong></div>
          <div><span>业务记录</span><strong>{display(detail.businessRecordNoSnapshot || detail.businessRecordId)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>申请和复核信息</h4>
        <div className="detail-grid">
          <div><span>复核部门</span><strong>{display(detail.reviewDepartment)}</strong></div>
          <div><span>申请人</span><strong>{display(detail.requestedBy?.name || detail.requestedByNameSnapshot)}</strong></div>
          <div><span>申请时间</span><strong>{formatDateTime(detail.requestedAt)}</strong></div>
          <div><span>确认人</span><strong>{display(detail.confirmedBy?.name || detail.confirmedByNameSnapshot)}</strong></div>
          <div><span>确认时间</span><strong>{formatDateTime(detail.confirmedAt)}</strong></div>
          <div><span>创建时间</span><strong>{formatDateTime(detail.createdAt)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>原因和备注</h4>
        <div className="detail-grid">
          <div><span>冲正原因</span><strong>{display(detail.reversalReason)}</strong></div>
          <div><span>驳回原因</span><strong>{display(detail.rejectReason)}</strong></div>
          <div><span>失败原因</span><strong>{display(detail.failureReason)}</strong></div>
          <div><span>备注</span><strong>{display(detail.remark)}</strong></div>
        </div>
      </div>

      <div className="detail-note">
        <span>边界提示</span>
        <p>{INVENTORY_REVERSAL_CONFIRM_BOUNDARY_TEXT}</p>
        <p>如涉及二维码状态错误或重大异常，应另行走二维码状态纠正、异常复核或风险事项人工登记。</p>
      </div>
    </section>
  );
}

export default function InventoryReversalManagementPage({ originalMovementId = "" }) {
  const [sourceMovement, setSourceMovement] = useState(null);
  const [sourceError, setSourceError] = useState("");
  const [sourceAttempt, setSourceAttempt] = useState(0);
  useEffect(() => {
    if (!originalMovementId) return;
    let active = true;
    setSourceError("");
    apiRequest(`/p1/inventory-movements/${encodeURIComponent(originalMovementId)}`)
      .then((movement) => { if (active) setSourceMovement(movement); })
      .catch((failure) => { if (active) setSourceError(failure.message || "原流水读取失败"); });
    return () => { active = false; };
  }, [originalMovementId, sourceAttempt]);

  const [filters, setFilters] = useState({
    keyword: "",
    originalInventoryMovementId: originalMovementId,
    reversalInventoryMovementId: "",
    qrCode: "",
    businessModule: "",
    status: "",
    result: "",
    reviewDepartment: "",
    createdAtFrom: "",
    createdAtTo: "",
  });
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [movementSearch, setMovementSearch] = useState("");
  const [movementOptions, setMovementOptions] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [movementLoading, setMovementLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [actionModal, setActionModal] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [createForm, setCreateForm] = useState({
    originalInventoryMovementId: "",
    reversalReason: "",
    reversalType: "全额冲正",
    reversalQuantity: "",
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
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...buildInventoryReversalFilterPayload(filters) });
      const data = await apiRequest(`/inventory-reversal-records${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (loadError) {
      setError(loadError?.message || "库存冲正记录加载失败");
    } finally {
      setListLoading(false);
    }
  }

  async function loadDetail(item) {
    if (!item) return;
    const request = ++detailRequest.current;
    setDetailLoading(true);
    setError("");
    try {
      setDetail(null);
      const record = await apiRequest(`/inventory-reversal-records/${item.id}`);
      if (request === detailRequest.current) setDetail(record);
    } catch (loadError) {
      if (request === detailRequest.current) setError(loadError?.message || "库存冲正详情加载失败");
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadRecords(page);
  }, [
    page,
    filters.status,
    filters.result,
    filters.businessModule,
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
      originalInventoryMovementId: originalMovementId,
      reversalInventoryMovementId: "",
      qrCode: "",
      businessModule: "",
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
    setMovementSearch("");
    setMovementOptions([]);
    setCreateForm({
      originalInventoryMovementId: originalMovementId,
      reversalReason: "",
      reversalType: "全额冲正",
      reversalQuantity: "",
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

  async function searchInventoryMovements() {
    setMovementLoading(true);
    setError("");
    try {
      const query = buildQueryString({
        page: 1,
        pageSize: 20,
        keyword: movementSearch,
        status: "已确认",
      });
      const data = await apiRequest(`/p1/inventory-movements${query}`);
      setMovementOptions(data.items || []);
    } catch (loadError) {
      setError(loadError?.message || "原库存流水搜索失败");
    } finally {
      setMovementLoading(false);
    }
  }

  async function submitCreate(event) {
    event.preventDefault();
    const errors = validateCreateReversalForm(createForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest("/inventory-reversal-records", {
        method: "POST",
        body: buildCreateReversalPayload(createForm),
      });
      setMessage("库存冲正申请已创建");
      setCreateModalOpen(false);
      setDetail(data);
      await loadRecords(1);
      setPage(1);
    } catch (submitError) {
      setError(submitError?.message || "库存冲正申请创建失败");
    }
  }

  async function submitAction(event) {
    event.preventDefault();
    if (!actionModal) return;
    const errors = validateReversalActionForm(actionModal.action, actionForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/inventory-reversal-records/${actionModal.item.id}/${actionModal.action}`, {
        method: "POST",
        body: buildReversalActionPayload(actionModal.action, actionForm),
      });
      const nextDetail = data.reversal || data;
      setMessage(actionModal.action === "confirm" ? "库存冲正确认完成：已生成反向库存流水并重算手册余额。" : `库存冲正记录已${ACTION_LABELS[actionModal.action]}`);
      setActionModal(null);
      setDetail(nextDetail);
      await loadRecords(page);
    } catch (submitError) {
      setError(submitError?.message || "库存冲正记录操作失败");
    }
  }

  async function exportCsv() {
    setExporting(true);
    setError("");
    try {
      const criteria = buildInventoryReversalFilterPayload(filters);
      const items = await readFilteredCsvPages(page => {
        const query = buildQueryString({ ...criteria, page, pageSize: EXPORT_PAGE_SIZE });
        return apiRequest(`/inventory-reversal-records${query}`);
      });
      triggerCsvDownload(buildInventoryReversalCsv(items));
      setMessage("已导出当前筛选下的库存冲正记录");
    } catch (exportError) {
      setError(exportError?.message || "导出失败");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="page-stack">
      <PageGuide {...pageGuideContent.inventoryReversals} />
      <div className="page-heading">
        <div>
          <p className="eyebrow">库存冲正</p>
          <h2>库存冲正列表</h2>
          <p>
            这里处理已经影响库存流水和手册余额的错误。确认冲正会生成方向相反的库存流水并重算手册余额；不会删除原库存流水，不会自动修改二维码状态。
          </p>
        </div>
        <div className="detail-actions">
          <WriteActionButton className="primary-button" disabled={Boolean(originalMovementId && (!sourceMovement || !sourceMovement.affectsManualBalance || sourceMovement.status !== "已确认"))} onClick={openCreateModal} type="button">新增冲正申请</WriteActionButton>
          <button className="ghost-button" disabled={exporting} onClick={exportCsv} type="button">
            {exporting ? "导出中" : "导出 CSV"}
          </button>
        </div>
      </div>

      {originalMovementId && (
        <section className="module-surface" aria-label="原库存流水">
          <div className="section-heading-row">
            <div><h3>原库存流水</h3><p aria-live="polite">{sourceMovement ? movementOptionLabel(sourceMovement) : sourceError || "正在读取原流水…"}</p></div>
            <div className="detail-actions">
              {sourceError && <button className="ghost-button compact" type="button" onClick={() => setSourceAttempt(value => value + 1)}>重新读取</button>}
              <a className="ghost-button compact" href="#/p1-inventory-reversals">查看全部冲正记录</a>
            </div>
          </div>
        </section>
      )}
      <BoundaryCard />
      <StatusText error={error} message={message} />

      <form className="filter-panel" onSubmit={applySearch}>
        <div className="filter-row">
          <label className="filter-field">
            关键词
            <input value={filters.keyword} onChange={(event) => changeFilter("keyword", event.target.value)} placeholder="冲正编号 / 流水 / 原因" />
          </label>
          <label className="filter-field">
            原库存流水 ID
            <input readOnly={Boolean(originalMovementId)} value={filters.originalInventoryMovementId} onChange={(event) => changeFilter("originalInventoryMovementId", event.target.value)} placeholder="原流水 ID" />
          </label>
          <label className="filter-field">
            反向库存流水 ID
            <input value={filters.reversalInventoryMovementId} onChange={(event) => changeFilter("reversalInventoryMovementId", event.target.value)} placeholder="反向流水 ID" />
          </label>
          <label className="filter-field">
            二维码
            <input value={filters.qrCode} onChange={(event) => changeFilter("qrCode", event.target.value)} placeholder="SIM-..." />
          </label>
          <label className="filter-field">
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部</option>
              {INVENTORY_REVERSAL_STATUS_OPTIONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            结果
            <select value={filters.result} onChange={(event) => changeFilter("result", event.target.value)}>
              <option value="">全部</option>
              {INVENTORY_REVERSAL_RESULT_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            业务模块
            <select value={filters.businessModule} onChange={(event) => changeFilter("businessModule", event.target.value)}>
              <option value="">全部</option>
              {INVENTORY_REVERSAL_BUSINESS_MODULE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            复核部门
            <select value={filters.reviewDepartment} onChange={(event) => changeFilter("reviewDepartment", event.target.value)}>
              <option value="">全部</option>
              {INVENTORY_REVERSAL_REVIEW_DEPARTMENTS.map((item) => (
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
          <h3>库存冲正列表</h3>
          <span className="record-count">共 {total} 条</span>
        </div>
        <BusinessRecordList label="库存冲正列表" className="table-scroll">
          <table className="data-table wide-table">
            <thead>
              <tr>
                <th>冲正编号</th>
                <th>原库存流水</th>
                <th>反向库存流水</th>
                <th>冲正类型</th>
                <th>冲正数量</th>
                <th>状态</th>
                <th>结果</th>
                <th>业务模块</th>
                <th>复核部门</th>
                <th>申请/确认人</th>
                <th>创建/确认时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr><td colSpan={12}>加载中...</td></tr>
              ) : null}
              {!listLoading && items.length === 0 ? (
                <tr><td colSpan={12}>暂无库存冲正记录。</td></tr>
              ) : null}
              {!listLoading && items.map((item) => (
                <tr key={item.id}>
                  <td>{item.reversalCode}</td>
                  <td>{item.originalInventoryMovementNo}</td>
                  <td>{display(item.reversalInventoryMovementNo)}</td>
                  <td>{item.reversalType}</td>
                  <td>{formatQuantity(item.reversalQuantity, item.quantityUnit)}</td>
                  <td><span className={getReversalStatusBadgeClass(item.status)}>{item.status}</span></td>
                  <td>{getReversalResultLabel(item.result)}</td>
                  <td>{getBusinessModuleLabel(item.businessModule)}</td>
                  <td>{item.reviewDepartment}</td>
                  <td>{display(item.requestedBy?.name || item.requestedByNameSnapshot)} / {display(item.confirmedBy?.name || item.confirmedByNameSnapshot)}</td>
                  <td>{formatDateTime(item.createdAt)} / {formatDateTime(item.confirmedAt)}</td>
                  <td className="table-actions">
                    <button className="ghost-button compact" onClick={() => { setDetailOpen(true); void loadDetail(item); }} type="button">详情</button>
                    {canRunReversalAction(item, "confirm") ? (
                      <WriteActionButton className="danger-button compact" onClick={() => openActionModal("confirm", item)} type="button">确认冲正</WriteActionButton>
                    ) : null}
                    {canRunReversalAction(item, "reject") ? (
                      <WriteActionButton className="ghost-button compact" onClick={() => openActionModal("reject", item)} type="button">驳回</WriteActionButton>
                    ) : null}
                    {canRunReversalAction(item, "fail") ? (
                      <WriteActionButton className="danger-button compact" onClick={() => openActionModal("fail", item)} type="button">标记失败</WriteActionButton>
                    ) : null}
                    {canRunReversalAction(item, "cancel") ? (
                      <WriteActionButton className="ghost-button compact" onClick={() => openActionModal("cancel", item)} type="button">取消</WriteActionButton>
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

      <RecordDialog open={detailOpen} title="库存冲正详情" onClose={() => setDetailOpen(false)}>
        <DetailPanel detail={detail} loading={detailLoading} onAction={openActionModal} />
      </RecordDialog>

      {createModalOpen ? (
        <Modal title="新增库存冲正申请" onClose={() => setCreateModalOpen(false)}>
          <form className="modal-form" onSubmit={submitCreate}>
            <div className="action-warning-box action-boundary-note">本操作只创建冲正申请，不生成反向库存流水。申请人由当前登录用户记录。</div>
            {originalMovementId ? (
              <div className="detail-note"><span>原库存流水</span><strong>{movementOptionLabel(sourceMovement)}</strong></div>
            ) : <>
            <label>
              搜索原库存流水
              <input value={movementSearch} onChange={(event) => setMovementSearch(event.target.value)} placeholder="输入库存流水号、动作类型或来源单据" />
            </label>
            <div className="modal-actions">
              <button className="ghost-button" disabled={movementLoading} onClick={searchInventoryMovements} type="button">
                {movementLoading ? "搜索中" : "搜索已确认流水"}
              </button>
            </div>
            <label>
              选择原库存流水
              <select value={createForm.originalInventoryMovementId} onChange={(event) => setCreateForm((current) => ({ ...current, originalInventoryMovementId: event.target.value }))}>
                <option value="">请选择，或在下方手动填写真实 ID</option>
                {movementOptions.map((item) => (
                  <option key={item.id} value={item.id}>{movementOptionLabel(item)}</option>
                ))}
              </select>
            </label>
            <label>
              原库存流水 ID
              <input value={createForm.originalInventoryMovementId} onChange={(event) => setCreateForm((current) => ({ ...current, originalInventoryMovementId: event.target.value }))} placeholder="原库存流水真实 ID" />
              {formErrors.originalInventoryMovementId ? <span className="field-error">{formErrors.originalInventoryMovementId}</span> : null}
            </label>
            </>}
            <label>
              冲正类型
              <select value={createForm.reversalType} onChange={(event) => setCreateForm((current) => ({ ...current, reversalType: event.target.value, reversalQuantity: event.target.value === "全额冲正" ? "" : current.reversalQuantity }))}>
                {INVENTORY_REVERSAL_TYPE_OPTIONS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            {createForm.reversalType === "部分冲正" ? (
              <label>
                冲正数量
                <input min="0" type="number" value={createForm.reversalQuantity} onChange={(event) => setCreateForm((current) => ({ ...current, reversalQuantity: event.target.value }))} />
                {formErrors.reversalQuantity ? <span className="field-error">{formErrors.reversalQuantity}</span> : null}
              </label>
            ) : null}
            <label>
              复核部门
              <select value={createForm.reviewDepartment} onChange={(event) => setCreateForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {INVENTORY_REVERSAL_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="wide-field">
              冲正原因
              <textarea value={createForm.reversalReason} onChange={(event) => setCreateForm((current) => ({ ...current, reversalReason: event.target.value }))} rows={3} />
              {formErrors.reversalReason ? <span className="field-error">{formErrors.reversalReason}</span> : null}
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
        <Modal title={`${ACTION_LABELS[actionModal.action]}库存冲正记录`} onClose={() => setActionModal(null)}>
          <form className="modal-form" onSubmit={submitAction}>
            <div className="action-warning-box action-boundary-note">
              {actionModal.action === "confirm" ? INVENTORY_REVERSAL_CONFIRM_BOUNDARY_TEXT : "本次操作只更新库存冲正记录，不删除原库存流水，不修改二维码状态，不自动创建风险事项。"}
            </div>
            <div className="detail-grid">
              <div><span>冲正编号</span><strong>{display(actionModal.item.reversalCode)}</strong></div>
              <div><span>原库存流水</span><strong>{display(actionModal.item.originalInventoryMovementNo)}</strong></div>
              <div><span>冲正类型</span><strong>{display(actionModal.item.reversalType)}</strong></div>
              <div><span>冲正数量</span><strong>{formatQuantity(actionModal.item.reversalQuantity, actionModal.item.quantityUnit)}</strong></div>
            </div>
            <label>
              复核部门
              <select value={actionForm.reviewDepartment} onChange={(event) => setActionForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {INVENTORY_REVERSAL_REVIEW_DEPARTMENTS.map((item) => (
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
            <div className="field-help">申请人和确认人由当前登录用户记录，前端不提供手工伪造入口。</div>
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
