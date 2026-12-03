import FieldRecordDialog from "../scan-events/FieldRecordDialog.jsx";
import useFieldRecordDialog from "../scan-events/useFieldRecordDialog.mjs";
import { readFilteredCsvPages } from "../export/filtered-csv-pages.mjs";
import "../components/field-review-dialog.css";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  SCAN_CONFIRMATION_ACTION_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_ACTION_OPTIONS,
  SCAN_CONFIRMATION_BOUNDARY_TIPS,
  SCAN_CONFIRMATION_BUSINESS_MODULE_OPTIONS,
  SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT,
  SCAN_CONFIRMATION_RESULT_OPTIONS,
  SCAN_CONFIRMATION_REVIEW_DEPARTMENTS,
  SCAN_CONFIRMATION_STATUS_OPTIONS,
  buildActionPayload,
  buildCreateConfirmationPayload,
  buildExportOutboundLinkPayload,
  buildInboundLinkPayload,
  buildOutsourceIssueLinkPayload,
  buildOutsourceReturnLinkPayload,
  buildProductionInputLinkPayload,
  buildProductionOutputLinkPayload,
  buildScanConfirmationCsv,
  buildScanConfirmationCsvFilename,
  buildScanConfirmationFilterPayload,
  canRunConfirmationAction,
  canRunExportOutboundLink,
  canRunInboundLink,
  canRunOutsourceIssueLink,
  canRunOutsourceReturnLink,
  canRunProductionInputLink,
  canRunProductionOutputLink,
  getBusinessModuleLabel,
  getConfirmationActionLabel,
  getConfirmationResultLabel,
  getConfirmationStatusBadgeClass,
  getExportOutboundLinkBlockReason,
  getInboundLinkBlockReason,
  getOutsourceIssueLinkBlockReason,
  getOutsourceReturnLinkBlockReason,
  getProductionInputLinkBlockReason,
  getProductionOutputLinkBlockReason,
  validateActionForm,
  validateCreateConfirmationForm,
  validateExportOutboundLinkForm,
  validateInboundLinkForm,
  validateOutsourceIssueLinkForm,
  validateOutsourceReturnLinkForm,
  validateProductionInputLinkForm,
  validateProductionOutputLinkForm,
} from "./scan-confirmation-utils.mjs";

const PAGE_SIZE = 10;
const EXPORT_PAGE_SIZE = 100;

const ACTION_LABELS = {
  confirm: "确认",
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
        <p className="eyebrow">扫码确认边界</p>
        <h3>人工复核后，开放 YL 入库、YL 外发、QQT 返还、生产领用、CP 生产产出与 CP 出口出库联动</h3>
        <p>
          确认通过只表示这条扫码确认记录已复核；只有已确认的 YL 原料 inbound / outsource_issue、QQT 前驱体/中间品 outsource_return、YL 已入库或 QQT 已返还的 production_issue、CP 已生成的 production_output，以及 CP 已成品入库的 export_outbound 记录可以手动发起对应库存联动。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {SCAN_CONFIRMATION_BOUNDARY_TIPS.map((tip) => (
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
  link.download = buildScanConfirmationCsvFilename();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function Modal({ title, children, onClose }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal field-review-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="ghost-button compact" onClick={onClose} type="button">关闭</button>
        </div>
        {children}
      </section>
    </div>
  );
}

function InventoryReviewNote({ effect, children }) {
  return (
    <section className="field-inventory-note">
      <p>{effect}</p>
      <details>
        <summary>查看适用条件与库存影响</summary>
        <p>{children}</p>
      </details>
    </section>
  );
}

function DetailPanel({
  detail,
  loading,
  onAction,
  onInboundLink,
  onOutsourceIssueLink,
  onOutsourceReturnLink,
  onProductionInputLink,
  onProductionOutputLink,
  onExportOutboundLink,
}) {
  if (loading) return <section className="detail-panel">加载详情中...</section>;
  if (!detail) return <section className="detail-panel empty-panel">选择一条扫码确认记录查看详情。</section>;
  const inboundLinkBlockReason = getInboundLinkBlockReason(detail);
  const outsourceIssueLinkBlockReason = getOutsourceIssueLinkBlockReason(detail);
  const outsourceReturnLinkBlockReason = getOutsourceReturnLinkBlockReason(detail);
  const productionInputLinkBlockReason = getProductionInputLinkBlockReason(detail);
  const productionOutputLinkBlockReason = getProductionOutputLinkBlockReason(detail);
  const exportOutboundLinkBlockReason = getExportOutboundLinkBlockReason(detail);

  return (
    <section className="detail-panel">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">扫码确认详情</p>
          <h3>{detail.confirmationCode}</h3>
        </div>
        <span className={getConfirmationStatusBadgeClass(detail.confirmationStatus)}>{detail.confirmationStatus}</span>
      </div>

      <div className="detail-actions">
        {canRunConfirmationAction(detail, "confirm") ? (
          <button className="primary-button compact" onClick={() => onAction("confirm", detail)} type="button">确认</button>
        ) : null}
        {canRunConfirmationAction(detail, "reject") ? (
          <button className="ghost-button compact" onClick={() => onAction("reject", detail)} type="button">驳回</button>
        ) : null}
        {canRunConfirmationAction(detail, "fail") ? (
          <button className="danger-button compact" onClick={() => onAction("fail", detail)} type="button">标记失败</button>
        ) : null}
        {canRunConfirmationAction(detail, "cancel") ? (
          <button className="ghost-button compact" onClick={() => onAction("cancel", detail)} type="button">取消</button>
        ) : null}
        {canRunInboundLink(detail) ? (
          <button className="danger-button compact" onClick={() => onInboundLink(detail)} type="button">原料入库联动</button>
        ) : null}
        {canRunOutsourceIssueLink(detail) ? (
          <button className="danger-button compact" onClick={() => onOutsourceIssueLink(detail)} type="button">外发出库联动</button>
        ) : null}
        {canRunOutsourceReturnLink(detail) ? (
          <button className="danger-button compact" onClick={() => onOutsourceReturnLink(detail)} type="button">返还入库联动</button>
        ) : null}
        {canRunProductionInputLink(detail) ? (
          <button className="danger-button compact" onClick={() => onProductionInputLink(detail)} type="button">生产领用联动</button>
        ) : null}
        {canRunProductionOutputLink(detail) ? (
          <button className="danger-button compact" onClick={() => onProductionOutputLink(detail)} type="button">生产产出联动</button>
        ) : null}
        {canRunExportOutboundLink(detail) ? (
          <button className="danger-button compact" onClick={() => onExportOutboundLink(detail)} type="button">出口出库联动</button>
        ) : null}
      </div>

      <div className="detail-grid">
        <div><span>二维码编号</span><strong>{display(detail.qrCode)}</strong></div>
        <div><span>动作</span><strong>{getConfirmationActionLabel(detail.actionCode, detail.actionName)}</strong></div>
        <div><span>确认结果</span><strong>{getConfirmationResultLabel(detail.confirmationResult)}</strong></div>
        <div><span>复核部门</span><strong>{display(detail.reviewDepartment)}</strong></div>
        <div><span>确认人</span><strong>{display(detail.confirmedBy?.name || detail.confirmedByNameSnapshot)}</strong></div>
        <div><span>确认时间</span><strong>{formatDateTime(detail.confirmedAt)}</strong></div>
      </div>

      <div className="sub-panel">
        <h4>扫码事件信息</h4>
        <div className="detail-grid">
          <div><span>扫码事件</span><strong>{display(detail.scanEvent?.eventCode || detail.scanEventId)}</strong></div>
          <div><span>扫码结果</span><strong>{display(detail.scanEvent?.resultStatus)}</strong></div>
          <div><span>扫码确认汇总</span><strong>{display(detail.scanEvent?.confirmationStatus)}</strong></div>
          <div><span>业务模块</span><strong>{getBusinessModuleLabel(detail.businessModule)}</strong></div>
          <div><span>业务记录</span><strong>{display(detail.businessRecordNoSnapshot || detail.businessRecordId)}</strong></div>
          <div><span>库存流水</span><strong>{display(detail.inventoryMovementNo)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>动作和状态快照</h4>
        <div className="detail-grid">
          <div><span>二维码前状态</span><strong>{display(detail.beforeQrStatus)}</strong></div>
          <div><span>二维码后状态</span><strong>{display(detail.afterQrStatus)}</strong></div>
          <div><span>二维码台账</span><strong>{display(detail.qrCodeLedger?.qrCode || detail.qrCode)}</strong></div>
          <div><span>创建时间</span><strong>{formatDateTime(detail.createdAt)}</strong></div>
        </div>
      </div>

      <div className="sub-panel">
        <h4>复核说明</h4>
        <div className="detail-grid">
          <div><span>驳回原因</span><strong>{display(detail.rejectReason)}</strong></div>
          <div><span>失败原因</span><strong>{display(detail.failureReason)}</strong></div>
          <div><span>冲正说明</span><strong>{display(detail.rollbackNote)}</strong></div>
          <div><span>备注</span><strong>{display(detail.remark)}</strong></div>
        </div>
      </div>

      <div className="detail-note">
        <span>库存联动边界说明</span>
        <p>{SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT}</p>
        {detail.actionCode === "inbound" && inboundLinkBlockReason ? <p>{inboundLinkBlockReason}</p> : null}
        <p>{SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT}</p>
        {detail.actionCode === "outsource_issue" && outsourceIssueLinkBlockReason ? <p>{outsourceIssueLinkBlockReason}</p> : null}
        <p>外发出库是库存减少动作。如已生成库存流水，错误处理不能删除扫码确认记录，应走库存冲正或异常处理。</p>
        <p>{SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT}</p>
        {detail.actionCode === "outsource_return" && outsourceReturnLinkBlockReason ? <p>{outsourceReturnLinkBlockReason}</p> : null}
        <p>返还入库会影响库存流水和手册余额。如已生成库存流水，错误处理不能删除扫码确认记录，应走库存冲正和二维码状态纠正。</p>
        <p>{SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT}</p>
        {detail.actionCode === "production_issue" && productionInputLinkBlockReason ? <p>{productionInputLinkBlockReason}</p> : null}
        <p>生产领用会减少库存并影响手册余额。本操作不会自动生成生产产出或出口记录。如已生成库存流水后发现错误，应走库存冲正和二维码状态纠正。</p>
        <p>{SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT}</p>
        {detail.actionCode === "production_output" && productionOutputLinkBlockReason ? <p>{productionOutputLinkBlockReason}</p> : null}
        <p>生产产出会增加库存并影响手册余额。本操作不会自动生成生产领用或出口记录。如已生成库存流水后发现错误，应走库存冲正和二维码状态纠正。</p>
        <p>{SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT}</p>
        {detail.actionCode === "export_outbound" && exportOutboundLinkBlockReason ? <p>{exportOutboundLinkBlockReason}</p> : null}
        <p>出口出库会减少库存并影响手册余额。本操作不会自动确认报关、出口完成或单证状态。如已生成库存流水后发现错误，应走库存冲正和二维码状态纠正。</p>
      </div>
    </section>
  );
}

export default function ScanConfirmationManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    qrCode: "",
    actionCode: "",
    confirmationStatus: "",
    confirmationResult: "",
    reviewDepartment: "",
    businessModule: "",
    createdAtFrom: "",
    createdAtTo: "",
  });
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const viewer = useFieldRecordDialog("/scan-event-confirmations", "扫码确认详情加载失败");
  const { detail, setDetail, loading: detailLoading } = viewer;
  const [scanEventOptions, setScanEventOptions] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [actionModal, setActionModal] = useState(null);
  const [inboundLinkModal, setInboundLinkModal] = useState(null);
  const [outsourceIssueLinkModal, setOutsourceIssueLinkModal] = useState(null);
  const [outsourceReturnLinkModal, setOutsourceReturnLinkModal] = useState(null);
  const [productionInputLinkModal, setProductionInputLinkModal] = useState(null);
  const [productionOutputLinkModal, setProductionOutputLinkModal] = useState(null);
  const [exportOutboundLinkModal, setExportOutboundLinkModal] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [createForm, setCreateForm] = useState({
    scanEventId: "",
    reviewDepartment: "仓库",
    businessModule: "",
    businessRecordId: "",
    businessRecordNoSnapshot: "",
    afterQrStatus: "",
    remark: "",
  });
  const [actionForm, setActionForm] = useState({
    reviewDepartment: "仓库",
    rejectReason: "",
    failureReason: "",
    cancelReason: "",
    remark: "",
  });
  const [inboundLinkForm, setInboundLinkForm] = useState({
    reviewDepartment: "仓库",
    stockLocation: "",
    remark: "",
    confirmedInboundLink: false,
  });
  const [outsourceIssueLinkForm, setOutsourceIssueLinkForm] = useState({
    outsourcingOrderId: "",
    issueItemId: "",
    reviewDepartment: "仓库",
    stockLocation: "",
    remark: "",
    confirmedOutsourceIssueLink: false,
  });
  const [outsourceReturnLinkForm, setOutsourceReturnLinkForm] = useState({
    outsourcingOrderId: "",
    returnItemId: "",
    reviewDepartment: "仓库",
    inboundLocation: "",
    remark: "",
    confirmedOutsourceReturnLink: false,
  });
  const [productionInputLinkForm, setProductionInputLinkForm] = useState({
    productionRecordId: "",
    inputItemId: "",
    reviewDepartment: "生产",
    sourceStockLocation: "",
    remark: "",
    confirmedProductionInputLink: false,
  });
  const [productionOutputLinkForm, setProductionOutputLinkForm] = useState({
    productionRecordId: "",
    outputItemId: "",
    reviewDepartment: "仓库",
    inboundLocation: "",
    remark: "",
    confirmedProductionOutputLink: false,
  });
  const [exportOutboundLinkForm, setExportOutboundLinkForm] = useState({
    exportBatchId: "",
    exportBatchItemId: "",
    reviewDepartment: "关务",
    remark: "",
    confirmedExportOutboundLink: false,
  });
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadScanEventOptions() {
    try {
      const data = await apiRequest("/scan-events/options");
      setScanEventOptions(data.items || []);
    } catch (loadError) {
      setError(loadError?.message || "扫码事件选项加载失败");
    }
  }

  async function loadRecords(nextPage = page) {
    setListLoading(true);
    setError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...buildScanConfirmationFilterPayload(filters) });
      const data = await apiRequest(`/scan-event-confirmations${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (loadError) {
      setError(loadError?.message || "扫码确认记录加载失败");
    } finally {
      setListLoading(false);
    }
  }


  useEffect(() => {
    loadScanEventOptions();
  }, []);

  useEffect(() => {
    loadRecords(page);
  }, [
    page,
    filters.actionCode,
    filters.confirmationStatus,
    filters.confirmationResult,
    filters.reviewDepartment,
    filters.businessModule,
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
      actionCode: "",
      confirmationStatus: "",
      confirmationResult: "",
      reviewDepartment: "",
      businessModule: "",
      createdAtFrom: "",
      createdAtTo: "",
    });
    setPage(1);
    setDetail(null);
  }

  function openCreateModal() {
    setFormErrors({});
    setCreateForm({
      scanEventId: "",
      reviewDepartment: "仓库",
      businessModule: "",
      businessRecordId: "",
      businessRecordNoSnapshot: "",
      afterQrStatus: "",
      remark: "",
    });
    setCreateModalOpen(true);
  }

  function openActionModal(action, item) {
    setFormErrors({});
    setActionForm({
      reviewDepartment: item.reviewDepartment || "仓库",
      rejectReason: "",
      failureReason: "",
      cancelReason: "",
      remark: "",
    });
    setActionModal({ action, item });
  }

  function openInboundLinkModal(item) {
    setFormErrors({});
    setInboundLinkForm({
      reviewDepartment: item.reviewDepartment || "仓库",
      stockLocation: "",
      remark: "扫码确认后联动进口入库",
      confirmedInboundLink: false,
    });
    setInboundLinkModal({ item });
  }

  function openOutsourceIssueLinkModal(item) {
    setFormErrors({});
    setOutsourceIssueLinkForm({
      outsourcingOrderId: item.businessModule === "outsourcing" ? item.businessRecordId || "" : "",
      issueItemId: "",
      reviewDepartment: item.reviewDepartment || "仓库",
      stockLocation: "",
      remark: "扫码确认后联动外发出库",
      confirmedOutsourceIssueLink: false,
    });
    setOutsourceIssueLinkModal({ item });
  }

  function openOutsourceReturnLinkModal(item) {
    setFormErrors({});
    setOutsourceReturnLinkForm({
      outsourcingOrderId: item.businessModule === "outsourcing" ? item.businessRecordId || "" : "",
      returnItemId: "",
      reviewDepartment: item.reviewDepartment || "仓库",
      inboundLocation: "",
      remark: "扫码确认后联动返还入库",
      confirmedOutsourceReturnLink: false,
    });
    setOutsourceReturnLinkModal({ item });
  }

  function openProductionInputLinkModal(item) {
    setFormErrors({});
    setProductionInputLinkForm({
      productionRecordId: item.businessModule === "production" ? item.businessRecordId || "" : "",
      inputItemId: "",
      reviewDepartment: item.reviewDepartment || "生产",
      sourceStockLocation: "",
      remark: "扫码确认后联动生产领用",
      confirmedProductionInputLink: false,
    });
    setProductionInputLinkModal({ item });
  }

  function openProductionOutputLinkModal(item) {
    setFormErrors({});
    setProductionOutputLinkForm({
      productionRecordId: item.businessModule === "production" ? item.businessRecordId || "" : "",
      outputItemId: "",
      reviewDepartment: item.reviewDepartment || "仓库",
      inboundLocation: "",
      remark: "扫码确认后联动生产产出入库",
      confirmedProductionOutputLink: false,
    });
    setProductionOutputLinkModal({ item });
  }

  function openExportOutboundLinkModal(item) {
    setFormErrors({});
    setExportOutboundLinkForm({
      exportBatchId: item.businessModule === "export" ? item.businessRecordId || "" : "",
      exportBatchItemId: "",
      reviewDepartment: item.reviewDepartment || "关务",
      remark: "扫码确认后联动出口出库",
      confirmedExportOutboundLink: false,
    });
    setExportOutboundLinkModal({ item });
  }

  async function submitCreate(event) {
    event.preventDefault();
    const errors = validateCreateConfirmationForm(createForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest("/scan-event-confirmations", {
        method: "POST",
        body: buildCreateConfirmationPayload(createForm),
      });
      setMessage("扫码确认记录已创建");
      setCreateModalOpen(false);
      setDetail(data);
      await loadRecords(1);
      setPage(1);
    } catch (submitError) {
      setError(submitError?.message || "扫码确认记录创建失败");
    }
  }

  async function submitAction(event) {
    event.preventDefault();
    if (!actionModal) return;
    const errors = validateActionForm(actionModal.action, actionForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/scan-event-confirmations/${actionModal.item.id}/${actionModal.action}`, {
        method: "POST",
        body: buildActionPayload(actionModal.action, actionForm),
      });
      setMessage(`扫码确认记录已${ACTION_LABELS[actionModal.action]}`);
      setActionModal(null);
      setDetail(data);
      await loadRecords(page);
    } catch (submitError) {
      setError(submitError?.message || "扫码确认记录操作失败");
    }
  }

  async function submitInboundLink(event) {
    event.preventDefault();
    if (!inboundLinkModal) return;
    const errors = validateInboundLinkForm(inboundLinkForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/scan-event-confirmations/${inboundLinkModal.item.id}/link-inbound`, {
        method: "POST",
        body: buildInboundLinkPayload(inboundLinkForm),
      });
      setMessage("原料入库联动完成：已生成库存流水、重算手册余额，并更新二维码状态。");
      setInboundLinkModal(null);
      await loadRecords(page);
      await viewer.load(data.confirmation || inboundLinkModal.item);
    } catch (submitError) {
      setError(submitError?.message || "原料入库联动失败");
    }
  }

  async function submitOutsourceIssueLink(event) {
    event.preventDefault();
    if (!outsourceIssueLinkModal) return;
    const errors = validateOutsourceIssueLinkForm(outsourceIssueLinkForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/scan-event-confirmations/${outsourceIssueLinkModal.item.id}/link-outsource-issue`, {
        method: "POST",
        body: buildOutsourceIssueLinkPayload(outsourceIssueLinkForm),
      });
      setMessage("外发出库联动完成：已生成外发出库库存流水（库存减少）、重算手册余额，并更新二维码状态。");
      setOutsourceIssueLinkModal(null);
      await loadRecords(page);
      await viewer.load(data.confirmation || outsourceIssueLinkModal.item);
    } catch (submitError) {
      setError(submitError?.message || "外发出库联动失败");
    }
  }

  async function submitOutsourceReturnLink(event) {
    event.preventDefault();
    if (!outsourceReturnLinkModal) return;
    const errors = validateOutsourceReturnLinkForm(outsourceReturnLinkForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/scan-event-confirmations/${outsourceReturnLinkModal.item.id}/link-outsource-return`, {
        method: "POST",
        body: buildOutsourceReturnLinkPayload(outsourceReturnLinkForm),
      });
      setMessage("返还入库联动完成：已生成库存流水、重算手册余额，并更新 QQT 二维码状态为已返还。");
      setOutsourceReturnLinkModal(null);
      await loadRecords(page);
      await viewer.load(data.confirmation || outsourceReturnLinkModal.item);
    } catch (submitError) {
      setError(submitError?.message || "返还入库联动失败");
    }
  }

  async function submitProductionInputLink(event) {
    event.preventDefault();
    if (!productionInputLinkModal) return;
    const errors = validateProductionInputLinkForm(productionInputLinkForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/scan-event-confirmations/${productionInputLinkModal.item.id}/link-production-input`, {
        method: "POST",
        body: buildProductionInputLinkPayload(productionInputLinkForm),
      });
      setMessage("生产领用联动完成：已生成生产领用出库库存流水、重算手册余额，并更新二维码状态为已投料。");
      setProductionInputLinkModal(null);
      await loadRecords(page);
      await viewer.load(data.confirmation || productionInputLinkModal.item);
    } catch (submitError) {
      setError(submitError?.message || "生产领用联动失败");
    }
  }

  async function submitProductionOutputLink(event) {
    event.preventDefault();
    if (!productionOutputLinkModal) return;
    const errors = validateProductionOutputLinkForm(productionOutputLinkForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/scan-event-confirmations/${productionOutputLinkModal.item.id}/link-production-output`, {
        method: "POST",
        body: buildProductionOutputLinkPayload(productionOutputLinkForm),
      });
      setMessage("生产产出联动完成：已生成生产产出入库库存流水、重算手册余额，并更新 CP 二维码状态为已成品入库。");
      setProductionOutputLinkModal(null);
      await loadRecords(page);
      await viewer.load(data.confirmation || productionOutputLinkModal.item);
    } catch (submitError) {
      setError(submitError?.message || "生产产出联动失败");
    }
  }

  async function submitExportOutboundLink(event) {
    event.preventDefault();
    if (!exportOutboundLinkModal) return;
    const errors = validateExportOutboundLinkForm(exportOutboundLinkForm);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;
    setError("");
    try {
      const data = await apiRequest(`/scan-event-confirmations/${exportOutboundLinkModal.item.id}/link-export-outbound`, {
        method: "POST",
        body: buildExportOutboundLinkPayload(exportOutboundLinkForm),
      });
      setMessage("出口出库联动完成：已生成出口出库库存流水（库存减少）、重算手册余额，并更新 CP 二维码状态为已出口。");
      setExportOutboundLinkModal(null);
      await loadRecords(page);
      await viewer.load(data.confirmation || exportOutboundLinkModal.item);
    } catch (submitError) {
      setError(submitError?.message || "出口出库联动失败");
    }
  }

  async function exportCsv() {
    setExporting(true);
    setError("");
    try {
      const criteria = buildScanConfirmationFilterPayload(filters);
      const items = await readFilteredCsvPages(page => {
        const query = buildQueryString({ ...criteria, page, pageSize: EXPORT_PAGE_SIZE });
        return apiRequest(`/scan-event-confirmations${query}`);
      });
      triggerCsvDownload(buildScanConfirmationCsv(items));
      setMessage("已导出当前筛选下的扫码确认记录");
    } catch (exportError) {
      setError(exportError?.message || "导出失败");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="page-stack">
      <PageGuide {...pageGuideContent.scanConfirmations} />
      <div className="page-heading">
        <div>
          <p className="eyebrow">扫码确认</p>
          <h2>扫码确认列表</h2>
          <p>
            这里处理扫码后的人工确认。确认通过只表示扫码确认记录已被人工复核；已确认的 YL 原料入库、YL 外发出库、QQT 返还入库、YL/QQT 生产领用、CP 生产产出和 CP 出口出库扫码可以手动发起对应联动。出口出库只做库存减少，不自动确认报关、出口完成或单证状态。
          </p>
        </div>
        <div className="detail-actions">
          <button className="primary-button" onClick={openCreateModal} type="button">新增确认记录</button>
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
            <input value={filters.keyword} onChange={(event) => changeFilter("keyword", event.target.value)} placeholder="确认编号 / 二维码 / 原因" />
          </label>
          <label className="filter-field">
            二维码编号
            <input value={filters.qrCode} onChange={(event) => changeFilter("qrCode", event.target.value)} placeholder="SIM-..." />
          </label>
          <label className="filter-field">
            动作
            <select value={filters.actionCode} onChange={(event) => changeFilter("actionCode", event.target.value)}>
              <option value="">全部</option>
              {SCAN_CONFIRMATION_ACTION_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            确认状态
            <select value={filters.confirmationStatus} onChange={(event) => changeFilter("confirmationStatus", event.target.value)}>
              <option value="">全部</option>
              {SCAN_CONFIRMATION_STATUS_OPTIONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            确认结果
            <select value={filters.confirmationResult} onChange={(event) => changeFilter("confirmationResult", event.target.value)}>
              <option value="">全部</option>
              {SCAN_CONFIRMATION_RESULT_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            复核部门
            <select value={filters.reviewDepartment} onChange={(event) => changeFilter("reviewDepartment", event.target.value)}>
              <option value="">全部</option>
              {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            业务模块
            <select value={filters.businessModule} onChange={(event) => changeFilter("businessModule", event.target.value)}>
              <option value="">全部</option>
              {SCAN_CONFIRMATION_BUSINESS_MODULE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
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
          <h3>扫码确认列表</h3>
          <span className="record-count">共 {total} 条</span>
        </div>
        <BusinessRecordList label="扫码确认列表">
          <table className="data-table wide-table">
            <thead>
              <tr>
                <th>确认编号</th>
                <th>二维码编号</th>
                <th>动作</th>
                <th>确认状态</th>
                <th>确认结果</th>
                <th>复核部门</th>
                <th>确认人</th>
                <th>业务模块</th>
                <th>业务记录</th>
                <th>库存流水</th>
                <th>创建/确认时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr><td colSpan={12}>加载中...</td></tr>
              ) : null}
              {!listLoading && items.length === 0 ? (
                <tr><td colSpan={12}>暂无扫码确认记录。</td></tr>
              ) : null}
              {!listLoading && items.map((item) => (
                <tr key={item.id}>
                  <td>{item.confirmationCode}</td>
                  <td>{item.qrCode}</td>
                  <td>{getConfirmationActionLabel(item.actionCode, item.actionName)}</td>
                  <td><span className={getConfirmationStatusBadgeClass(item.confirmationStatus)}>{item.confirmationStatus}</span></td>
                  <td>{getConfirmationResultLabel(item.confirmationResult)}</td>
                  <td>{item.reviewDepartment}</td>
                  <td>{display(item.confirmedBy?.name || item.confirmedByNameSnapshot)}</td>
                  <td>{getBusinessModuleLabel(item.businessModule)}</td>
                  <td>{display(item.businessRecordNoSnapshot || item.businessRecordId)}</td>
                  <td>{display(item.inventoryMovementNo)}</td>
                  <td>{formatDateTime(item.createdAt)} / {formatDateTime(item.confirmedAt)}</td>
                  <td className="table-actions">
                    <button className="ghost-button compact" onClick={() => viewer.show(item)} type="button">详情</button>
                    {canRunConfirmationAction(item, "confirm") ? (
                      <button className="primary-button compact" onClick={() => openActionModal("confirm", item)} type="button">确认</button>
                    ) : null}
                    {canRunConfirmationAction(item, "reject") ? (
                      <button className="ghost-button compact" onClick={() => openActionModal("reject", item)} type="button">驳回</button>
                    ) : null}
                    {canRunConfirmationAction(item, "fail") ? (
                      <button className="danger-button compact" onClick={() => openActionModal("fail", item)} type="button">标记失败</button>
                    ) : null}
                    {canRunConfirmationAction(item, "cancel") ? (
                      <button className="ghost-button compact" onClick={() => openActionModal("cancel", item)} type="button">取消</button>
                    ) : null}
                    {canRunInboundLink(item) ? (
                      <button className="danger-button compact" onClick={() => openInboundLinkModal(item)} type="button">原料入库联动</button>
                    ) : null}
                    {canRunOutsourceIssueLink(item) ? (
                      <button className="danger-button compact" onClick={() => openOutsourceIssueLinkModal(item)} type="button">外发出库联动</button>
                    ) : null}
                    {canRunOutsourceReturnLink(item) ? (
                      <button className="danger-button compact" onClick={() => openOutsourceReturnLinkModal(item)} type="button">返还入库联动</button>
                    ) : null}
                    {canRunProductionInputLink(item) ? (
                      <button className="danger-button compact" onClick={() => openProductionInputLinkModal(item)} type="button">生产领用联动</button>
                    ) : null}
                    {canRunProductionOutputLink(item) ? (
                      <button className="danger-button compact" onClick={() => openProductionOutputLinkModal(item)} type="button">生产产出联动</button>
                    ) : null}
                    {canRunExportOutboundLink(item) ? (
                      <button className="danger-button compact" onClick={() => openExportOutboundLinkModal(item)} type="button">出口出库联动</button>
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

      <FieldRecordDialog viewer={viewer} title="扫码确认详情">
        <DetailPanel
          detail={detail}
          loading={detailLoading}
          onAction={openActionModal}
          onInboundLink={openInboundLinkModal}
          onOutsourceIssueLink={openOutsourceIssueLinkModal}
          onOutsourceReturnLink={openOutsourceReturnLinkModal}
          onProductionInputLink={openProductionInputLinkModal}
          onProductionOutputLink={openProductionOutputLinkModal}
          onExportOutboundLink={openExportOutboundLinkModal}
        />
      </FieldRecordDialog>

      {createModalOpen ? (
        <Modal title="新增扫码确认记录" onClose={() => setCreateModalOpen(false)}>
          <form className="modal-form" onSubmit={submitCreate}>
            <div className="action-warning-box action-boundary-note">{SCAN_CONFIRMATION_ACTION_BOUNDARY_TEXT}</div>
            <label>
              选择扫码事件
              <select value={createForm.scanEventId} onChange={(event) => setCreateForm((current) => ({ ...current, scanEventId: event.target.value }))}>
                <option value="">请选择，或在下方手动输入扫码事件 ID</option>
                {scanEventOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.eventCode} / {item.qrCode} / {item.actionName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              扫码事件 ID
              <input value={createForm.scanEventId} onChange={(event) => setCreateForm((current) => ({ ...current, scanEventId: event.target.value }))} placeholder="scan event id" />
              {formErrors.scanEventId ? <span className="field-error">{formErrors.scanEventId}</span> : null}
            </label>
            <label>
              复核部门
              <select value={createForm.reviewDepartment} onChange={(event) => setCreateForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              业务模块
              <select value={createForm.businessModule} onChange={(event) => setCreateForm((current) => ({ ...current, businessModule: event.target.value }))}>
                <option value="">由扫码事件带出</option>
                {SCAN_CONFIRMATION_BUSINESS_MODULE_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
            <label>
              业务记录 ID
              <input value={createForm.businessRecordId} onChange={(event) => setCreateForm((current) => ({ ...current, businessRecordId: event.target.value }))} placeholder="可留空，由扫码事件带出" />
            </label>
            <label>
              业务记录编号快照
              <input value={createForm.businessRecordNoSnapshot} onChange={(event) => setCreateForm((current) => ({ ...current, businessRecordNoSnapshot: event.target.value }))} placeholder="例如 IMP-202606-001" />
            </label>
            <label>
              预期二维码后状态
              <input value={createForm.afterQrStatus} onChange={(event) => setCreateForm((current) => ({ ...current, afterQrStatus: event.target.value }))} placeholder="可留空，由扫码事件带出" />
            </label>
            <label>
              备注
              <textarea value={createForm.remark} onChange={(event) => setCreateForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
            </label>
            <div className="modal-actions">
              <button className="primary-button" type="submit">创建</button>
              <button className="ghost-button" onClick={() => setCreateModalOpen(false)} type="button">取消</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {actionModal ? (
        <Modal title={`${ACTION_LABELS[actionModal.action]}扫码确认记录`} onClose={() => setActionModal(null)}>
          <form className="modal-form" onSubmit={submitAction}>
            <div className="action-warning-box action-boundary-note">{SCAN_CONFIRMATION_ACTION_BOUNDARY_TEXT}</div>
            <label>
              复核部门
              <select value={actionForm.reviewDepartment} onChange={(event) => setActionForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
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
            <div className="modal-actions">
              <button className={actionModal.action === "fail" ? "danger-button" : "primary-button"} type="submit">
                {ACTION_LABELS[actionModal.action]}
              </button>
              <button className="ghost-button" onClick={() => setActionModal(null)} type="button">关闭</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {inboundLinkModal ? (
        <Modal title="原料入库联动" onClose={() => setInboundLinkModal(null)}>
          <form className="modal-form" onSubmit={submitInboundLink}>
            <InventoryReviewNote effect="确认后生成原料入库流水，增加库存并重算手册余额。">{SCAN_CONFIRMATION_INBOUND_LINK_BOUNDARY_TEXT}</InventoryReviewNote>
            <div className="detail-grid">
              <div><span>确认编号</span><strong>{display(inboundLinkModal.item.confirmationCode)}</strong></div>
              <div><span>二维码编号</span><strong>{display(inboundLinkModal.item.qrCode)}</strong></div>
              <div><span>动作</span><strong>{getConfirmationActionLabel(inboundLinkModal.item.actionCode, inboundLinkModal.item.actionName)}</strong></div>
              <div><span>业务记录</span><strong>{display(inboundLinkModal.item.businessRecordNoSnapshot || inboundLinkModal.item.businessRecordId)}</strong></div>
            </div>
            <label>
              复核部门
              <select value={inboundLinkForm.reviewDepartment} onChange={(event) => setInboundLinkForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              库存地点
              <input value={inboundLinkForm.stockLocation} onChange={(event) => setInboundLinkForm((current) => ({ ...current, stockLocation: event.target.value }))} placeholder="可留空，后端将优先使用二维码当前库位" />
            </label>
            <label>
              备注
              <textarea value={inboundLinkForm.remark} onChange={(event) => setInboundLinkForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
            </label>
            <label className="checkbox-line">
              <input
                checked={inboundLinkForm.confirmedInboundLink}
                onChange={(event) => setInboundLinkForm((current) => ({ ...current, confirmedInboundLink: event.target.checked }))}
                type="checkbox"
              />
              我确认本次为原料入库联动，不是外发、生产或出口动作。
            </label>
            {formErrors.confirmedInboundLink ? <span className="field-error">{formErrors.confirmedInboundLink}</span> : null}
            <div className="modal-actions">
              <button className="danger-button" type="submit">确认联动入库</button>
              <button className="ghost-button" onClick={() => setInboundLinkModal(null)} type="button">关闭</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {outsourceIssueLinkModal ? (
        <Modal title="外发出库联动" onClose={() => setOutsourceIssueLinkModal(null)}>
          <form className="modal-form" onSubmit={submitOutsourceIssueLink}>
            <InventoryReviewNote effect="确认后生成委外发料流水，扣减外发料件库存并重算手册余额。">{SCAN_CONFIRMATION_OUTSOURCE_ISSUE_LINK_BOUNDARY_TEXT}</InventoryReviewNote>
            <div className="detail-grid">
              <div><span>确认编号</span><strong>{display(outsourceIssueLinkModal.item.confirmationCode)}</strong></div>
              <div><span>二维码编号</span><strong>{display(outsourceIssueLinkModal.item.qrCode)}</strong></div>
              <div><span>动作</span><strong>{getConfirmationActionLabel(outsourceIssueLinkModal.item.actionCode, outsourceIssueLinkModal.item.actionName)}</strong></div>
              <div><span>业务记录</span><strong>{display(outsourceIssueLinkModal.item.businessRecordNoSnapshot || outsourceIssueLinkModal.item.businessRecordId)}</strong></div>
            </div>
            <label>
              外发单 ID
              <input
                value={outsourceIssueLinkForm.outsourcingOrderId}
                onChange={(event) => setOutsourceIssueLinkForm((current) => ({ ...current, outsourcingOrderId: event.target.value }))}
                placeholder="可留空，由扫码事件或确认记录带出"
              />
            </label>
            <label>
              外发明细 ID
              <input
                value={outsourceIssueLinkForm.issueItemId}
                onChange={(event) => setOutsourceIssueLinkForm((current) => ({ ...current, issueItemId: event.target.value }))}
                placeholder="同一物料多条明细时填写 issueItemId"
              />
            </label>
            <label>
              复核部门
              <select value={outsourceIssueLinkForm.reviewDepartment} onChange={(event) => setOutsourceIssueLinkForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              库存地点
              <input
                value={outsourceIssueLinkForm.stockLocation}
                onChange={(event) => setOutsourceIssueLinkForm((current) => ({ ...current, stockLocation: event.target.value }))}
                placeholder="可留空，后端将优先使用二维码当前库位或外发明细库位"
              />
            </label>
            <label>
              备注
              <textarea value={outsourceIssueLinkForm.remark} onChange={(event) => setOutsourceIssueLinkForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
            </label>
            <label className="checkbox-line">
              <input
                checked={outsourceIssueLinkForm.confirmedOutsourceIssueLink}
                onChange={(event) => setOutsourceIssueLinkForm((current) => ({ ...current, confirmedOutsourceIssueLink: event.target.checked }))}
                type="checkbox"
              />
              我确认本次为外发出库联动，不是返还、生产或出口动作。
            </label>
            {formErrors.confirmedOutsourceIssueLink ? <span className="field-error">{formErrors.confirmedOutsourceIssueLink}</span> : null}
            <div className="modal-actions">
              <button className="danger-button" type="submit">确认联动外发</button>
              <button className="ghost-button" onClick={() => setOutsourceIssueLinkModal(null)} type="button">关闭</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {outsourceReturnLinkModal ? (
        <Modal title="返还入库联动" onClose={() => setOutsourceReturnLinkModal(null)}>
          <form className="modal-form" onSubmit={submitOutsourceReturnLink}>
            <InventoryReviewNote effect="确认后生成委外返还入库流水，增加返还库存并重算手册余额。">{SCAN_CONFIRMATION_OUTSOURCE_RETURN_LINK_BOUNDARY_TEXT}</InventoryReviewNote>
            <div className="detail-grid">
              <div><span>确认编号</span><strong>{display(outsourceReturnLinkModal.item.confirmationCode)}</strong></div>
              <div><span>二维码编号</span><strong>{display(outsourceReturnLinkModal.item.qrCode)}</strong></div>
              <div><span>动作</span><strong>{getConfirmationActionLabel(outsourceReturnLinkModal.item.actionCode, outsourceReturnLinkModal.item.actionName)}</strong></div>
              <div><span>业务记录</span><strong>{display(outsourceReturnLinkModal.item.businessRecordNoSnapshot || outsourceReturnLinkModal.item.businessRecordId)}</strong></div>
            </div>
            <label>
              外发单 ID
              <input
                value={outsourceReturnLinkForm.outsourcingOrderId}
                onChange={(event) => setOutsourceReturnLinkForm((current) => ({ ...current, outsourcingOrderId: event.target.value }))}
                placeholder="可留空，由扫码事件或确认记录带出"
              />
            </label>
            <label>
              返还明细 ID
              <input
                value={outsourceReturnLinkForm.returnItemId}
                onChange={(event) => setOutsourceReturnLinkForm((current) => ({ ...current, returnItemId: event.target.value }))}
                placeholder="同一返还物料多条明细时填写 returnItemId"
              />
            </label>
            <label>
              复核部门
              <select value={outsourceReturnLinkForm.reviewDepartment} onChange={(event) => setOutsourceReturnLinkForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              入库地点
              <input
                value={outsourceReturnLinkForm.inboundLocation}
                onChange={(event) => setOutsourceReturnLinkForm((current) => ({ ...current, inboundLocation: event.target.value }))}
                placeholder="可留空，后端将优先使用二维码当前库位或返还明细入库地点"
              />
            </label>
            <label>
              备注
              <textarea value={outsourceReturnLinkForm.remark} onChange={(event) => setOutsourceReturnLinkForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
            </label>
            <label className="checkbox-line">
              <input
                checked={outsourceReturnLinkForm.confirmedOutsourceReturnLink}
                onChange={(event) => setOutsourceReturnLinkForm((current) => ({ ...current, confirmedOutsourceReturnLink: event.target.checked }))}
                type="checkbox"
              />
              我确认本次为返还入库联动，不是生产或出口动作。
            </label>
            {formErrors.confirmedOutsourceReturnLink ? <span className="field-error">{formErrors.confirmedOutsourceReturnLink}</span> : null}
            <div className="modal-actions">
              <button className="danger-button" type="submit">确认联动返还入库</button>
              <button className="ghost-button" onClick={() => setOutsourceReturnLinkModal(null)} type="button">关闭</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {productionInputLinkModal ? (
        <Modal title="生产领用联动" onClose={() => setProductionInputLinkModal(null)}>
          <form className="modal-form" onSubmit={submitProductionInputLink}>
            <InventoryReviewNote effect="确认后生成生产领用出库流水，减少投入库存并重算手册余额。">{SCAN_CONFIRMATION_PRODUCTION_INPUT_LINK_BOUNDARY_TEXT}</InventoryReviewNote>
            <div className="detail-grid">
              <div><span>确认编号</span><strong>{display(productionInputLinkModal.item.confirmationCode)}</strong></div>
              <div><span>二维码编号</span><strong>{display(productionInputLinkModal.item.qrCode)}</strong></div>
              <div><span>动作</span><strong>{getConfirmationActionLabel(productionInputLinkModal.item.actionCode, productionInputLinkModal.item.actionName)}</strong></div>
              <div><span>业务记录</span><strong>{display(productionInputLinkModal.item.businessRecordNoSnapshot || productionInputLinkModal.item.businessRecordId)}</strong></div>
            </div>
            <label>
              生产记录 ID
              <input
                value={productionInputLinkForm.productionRecordId}
                onChange={(event) => setProductionInputLinkForm((current) => ({ ...current, productionRecordId: event.target.value }))}
                placeholder="可留空，由扫码事件或确认记录带出"
              />
            </label>
            <label>
              投入明细 ID
              <input
                value={productionInputLinkForm.inputItemId}
                onChange={(event) => setProductionInputLinkForm((current) => ({ ...current, inputItemId: event.target.value }))}
                placeholder="同一物料/产品多条投入明细时填写 inputItemId"
              />
            </label>
            <label>
              复核部门
              <select value={productionInputLinkForm.reviewDepartment} onChange={(event) => setProductionInputLinkForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              来源库存地点
              <input
                value={productionInputLinkForm.sourceStockLocation}
                onChange={(event) => setProductionInputLinkForm((current) => ({ ...current, sourceStockLocation: event.target.value }))}
                placeholder="可留空，后端将优先使用二维码当前库位或投入明细来源库存地点"
              />
            </label>
            <label>
              备注
              <textarea value={productionInputLinkForm.remark} onChange={(event) => setProductionInputLinkForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
            </label>
            <label className="checkbox-line">
              <input
                checked={productionInputLinkForm.confirmedProductionInputLink}
                onChange={(event) => setProductionInputLinkForm((current) => ({ ...current, confirmedProductionInputLink: event.target.checked }))}
                type="checkbox"
              />
              我确认本次为生产领用联动，不是生产产出、成品入库或出口动作。
            </label>
            {formErrors.confirmedProductionInputLink ? <span className="field-error">{formErrors.confirmedProductionInputLink}</span> : null}
            <div className="modal-actions">
              <button className="danger-button" type="submit">确认联动生产领用</button>
              <button className="ghost-button" onClick={() => setProductionInputLinkModal(null)} type="button">关闭</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {productionOutputLinkModal ? (
        <Modal title="生产产出联动" onClose={() => setProductionOutputLinkModal(null)}>
          <form className="modal-form" onSubmit={submitProductionOutputLink}>
            <InventoryReviewNote effect="确认后生成生产产出入库流水，增加产出库存并重算手册余额。">{SCAN_CONFIRMATION_PRODUCTION_OUTPUT_LINK_BOUNDARY_TEXT}</InventoryReviewNote>
            <div className="detail-grid">
              <div><span>确认编号</span><strong>{display(productionOutputLinkModal.item.confirmationCode)}</strong></div>
              <div><span>二维码编号</span><strong>{display(productionOutputLinkModal.item.qrCode)}</strong></div>
              <div><span>动作</span><strong>{getConfirmationActionLabel(productionOutputLinkModal.item.actionCode, productionOutputLinkModal.item.actionName)}</strong></div>
              <div><span>业务记录</span><strong>{display(productionOutputLinkModal.item.businessRecordNoSnapshot || productionOutputLinkModal.item.businessRecordId)}</strong></div>
            </div>
            <label>
              生产记录 ID
              <input
                value={productionOutputLinkForm.productionRecordId}
                onChange={(event) => setProductionOutputLinkForm((current) => ({ ...current, productionRecordId: event.target.value }))}
                placeholder="可留空，由扫码事件或确认记录带出"
              />
            </label>
            <label>
              产出明细 ID
              <input
                value={productionOutputLinkForm.outputItemId}
                onChange={(event) => setProductionOutputLinkForm((current) => ({ ...current, outputItemId: event.target.value }))}
                placeholder="同一产品多条产出明细时填写 outputItemId"
              />
            </label>
            <label>
              复核部门
              <select value={productionOutputLinkForm.reviewDepartment} onChange={(event) => setProductionOutputLinkForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              入库地点
              <input
                value={productionOutputLinkForm.inboundLocation}
                onChange={(event) => setProductionOutputLinkForm((current) => ({ ...current, inboundLocation: event.target.value }))}
                placeholder="可留空，后端将优先使用二维码当前库位或产出明细入库地点"
              />
            </label>
            <label>
              备注
              <textarea value={productionOutputLinkForm.remark} onChange={(event) => setProductionOutputLinkForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
            </label>
            <label className="checkbox-line">
              <input
                checked={productionOutputLinkForm.confirmedProductionOutputLink}
                onChange={(event) => setProductionOutputLinkForm((current) => ({ ...current, confirmedProductionOutputLink: event.target.checked }))}
                type="checkbox"
              />
              我确认本次为生产产出联动，不是生产领用、出口出库或报关动作。
            </label>
            {formErrors.confirmedProductionOutputLink ? <span className="field-error">{formErrors.confirmedProductionOutputLink}</span> : null}
            <div className="modal-actions">
              <button className="danger-button" type="submit">确认联动生产产出</button>
              <button className="ghost-button" onClick={() => setProductionOutputLinkModal(null)} type="button">关闭</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {exportOutboundLinkModal ? (
        <Modal title="出口出库联动" onClose={() => setExportOutboundLinkModal(null)}>
          <form className="modal-form" onSubmit={submitExportOutboundLink}>
            <InventoryReviewNote effect="确认后生成出口出库流水，减少成品库存并重算手册余额。">{SCAN_CONFIRMATION_EXPORT_OUTBOUND_LINK_BOUNDARY_TEXT}</InventoryReviewNote>
            <div className="detail-grid">
              <div><span>确认编号</span><strong>{display(exportOutboundLinkModal.item.confirmationCode)}</strong></div>
              <div><span>二维码编号</span><strong>{display(exportOutboundLinkModal.item.qrCode)}</strong></div>
              <div><span>动作</span><strong>{getConfirmationActionLabel(exportOutboundLinkModal.item.actionCode, exportOutboundLinkModal.item.actionName)}</strong></div>
              <div><span>业务记录</span><strong>{display(exportOutboundLinkModal.item.businessRecordNoSnapshot || exportOutboundLinkModal.item.businessRecordId)}</strong></div>
            </div>
            <label>
              出口批次 ID
              <input
                value={exportOutboundLinkForm.exportBatchId}
                onChange={(event) => setExportOutboundLinkForm((current) => ({ ...current, exportBatchId: event.target.value }))}
                placeholder="可留空，由扫码事件或确认记录带出"
              />
            </label>
            <label>
              出口明细 ID
              <input
                value={exportOutboundLinkForm.exportBatchItemId}
                onChange={(event) => setExportOutboundLinkForm((current) => ({ ...current, exportBatchItemId: event.target.value }))}
                placeholder="同一产品多条出口明细时填写 exportBatchItemId"
              />
            </label>
            <label>
              复核部门
              <select value={exportOutboundLinkForm.reviewDepartment} onChange={(event) => setExportOutboundLinkForm((current) => ({ ...current, reviewDepartment: event.target.value }))}>
                {SCAN_CONFIRMATION_REVIEW_DEPARTMENTS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              备注
              <textarea value={exportOutboundLinkForm.remark} onChange={(event) => setExportOutboundLinkForm((current) => ({ ...current, remark: event.target.value }))} rows={3} />
            </label>
            <label className="checkbox-line">
              <input
                checked={exportOutboundLinkForm.confirmedExportOutboundLink}
                onChange={(event) => setExportOutboundLinkForm((current) => ({ ...current, confirmedExportOutboundLink: event.target.checked }))}
                type="checkbox"
              />
              我确认本次为出口出库联动，不是报关确认、出口完成或单证状态维护。
            </label>
            {formErrors.confirmedExportOutboundLink ? <span className="field-error">{formErrors.confirmedExportOutboundLink}</span> : null}
            <div className="modal-actions">
              <button className="danger-button" type="submit">确认联动出口出库</button>
              <button className="ghost-button" onClick={() => setExportOutboundLinkModal(null)} type="button">关闭</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
