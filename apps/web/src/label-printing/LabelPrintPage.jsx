import RecordDialog from "../components/RecordDialog.jsx";
import FieldRecordDialog from "../scan-events/FieldRecordDialog.jsx";
import useFieldRecordDialog from "../scan-events/useFieldRecordDialog.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import "../components/record-table-workspace.css";
import { translateUI } from "../i18n/locale.mjs";
import { LocaleContext } from "../i18n/language-menu.mjs";
import "./label-paper.css";
import { useContext, useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  LABEL_BOUNDARY_TIPS,
  LABEL_SIZE_MM,
  buildLabelModel,
  buildLabelPrintTitle,
  buildPrintableLabels,
  createQrSvgDataUrl,
} from "./label-print-utils.mjs";
import { INTERNAL_QR_PRINT_STATUS_OPTIONS, INTERNAL_QR_STATUS_OPTIONS } from "../internal-qr-codes/internal-qr-code-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value === undefined || value === null || value === "" ? "-" : value;
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function OptionList({ options }) {
  return options.map((option) => (
    <option key={option} value={option}>
      {option}
    </option>
  ));
}

function LabelBoundaryCard() {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">打印边界</p>
        <h3>标签打印不代表货物状态已经变化</h3>
        <p>
          这里根据二维码台账生成标签预览，方便打印后贴到托盘、吨袋、原料、前驱体、成品或业务单据上。当前只做网页预览和浏览器/PDF打印。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {LABEL_BOUNDARY_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </section>
  );
}

function LabelCard({ item, preparedQr }) {
  const [previewQr, setQrDataUrl] = useState("");
  const qrDataUrl = preparedQr || previewQr;
  const locale = useContext(LocaleContext);
  const model = buildLabelModel(item, locale);

  useEffect(() => {
    if (preparedQr) return;
    let cancelled = false;
    async function buildQr() {
      const nextQrDataUrl = await createQrSvgDataUrl(model.qrPayload);
      if (!cancelled) setQrDataUrl(nextQrDataUrl);
    }
    buildQr();
    return () => {
      cancelled = true;
    };
  }, [model.qrPayload, preparedQr]);

  return (
    <article
      className="label-preview-card"
      style={{ "--label-width": `${LABEL_SIZE_MM.width}mm`, "--label-height": `${LABEL_SIZE_MM.height}mm` }}
    >
      <div className="label-preview-header">
        <div>
          <strong translate="no">{model.brand}</strong>
          <span translate="no">{model.subtitle}</span>
        </div>
        <b translate="no">{model.typeLabel}</b>
      </div>
      <div className="label-preview-body">
        <div className="label-preview-main">
          <h3 translate="no">{model.primaryName}</h3>
          <p translate="no">{model.batchLine}</p>
          <p translate="no">{model.supplierLine}</p>
          <p translate="no">{model.weightLine}</p>
          <p translate="no">{model.packageLine}</p>
          <p translate="no">{model.sourceLine}</p>
          <p translate="no">{model.statusLine}</p>
        </div>
        <div className="label-preview-qr">
          {qrDataUrl ? <img alt={`二维码 ${model.qrCode}`} src={qrDataUrl} /> : <div className="qr-loading">生成中</div>}
        </div>
      </div>
      <div className="label-preview-footer">
        <span translate="no">{model.qrCode}</span>
        <span translate="no">{model.dateLine}</span>
      </div>
    </article>
  );
}

export default function LabelPrintPage() {
  const locale = useContext(LocaleContext);
  const [filters, setFilters] = useState({
    keyword: "",
    objectTypeCode: "",
    status: "",
    printStatus: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [objectTypeOptions, setObjectTypeOptions] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const viewer = useFieldRecordDialog("/internal-qr-codes", "二维码详情加载失败");
  const { detail, loading: detailLoading } = viewer;
  const [printItems, setPrintItems] = useState([]);
  const printSheet = useRef(null);
  const printPending = useRef(false);
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadObjectTypes() {
    try {
      const data = await apiRequest("/qr-object-codes/options");
      setObjectTypeOptions(data.items || []);
    } catch (loadError) {
      setError(loadError.message || "对象类型加载失败");
    }
  }

  async function loadRecords(nextPage = page) {
    setLoading(true);
    setError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...filters });
      const data = await apiRequest(`/internal-qr-codes${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
      setSelectedIds(new Set());
    } catch (loadError) {
      setError(loadError.message || "二维码台账加载失败");
    } finally {
      setLoading(false);
    }
  }


  useEffect(() => {
    loadObjectTypes();
  }, []);

  useEffect(() => {
    loadRecords(page);
  }, [page, filters.objectTypeCode, filters.status, filters.printStatus]);

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadRecords(1);
  }

  function toggleSelected(id, checked) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function queuePrint(nextItems) {
    if (printPending.current) return;
    if (!nextItems.length) {
      setMessage("请先选择或查看一条二维码台账");
      return;
    }
    printPending.current = true;
    setError("");
    try {
      const prepared = await Promise.all(nextItems.map(async (item) => {
        const qr = await createQrSvgDataUrl(buildLabelModel(item).qrPayload);
        if (!qr) throw new Error(`标签 ${item.qrCode} 缺少二维码内容`);
        return { item, qr };
      }));
      flushSync(() => setPrintItems(prepared));
      const sheet = printSheet.current;
      if (!sheet) return;
      await Promise.all([...sheet.querySelectorAll("img")].map((image) => image.decode()));
      if (!sheet.isConnected) return;
      const cards = [...sheet.querySelectorAll(".label-preview-card")];
      const oversized = cards.findIndex((card) => {
        const bounds = card.getBoundingClientRect();
        return bounds.height > bounds.width * LABEL_SIZE_MM.height / LABEL_SIZE_MM.width + 1 ||
          card.scrollWidth > card.clientWidth + 1;
      });
      if (oversized >= 0) throw new Error(`标签 ${prepared[oversized].item.qrCode} 的字段超出 80 × 50 mm 纸面，请核对内容后重试。`);
      setMessage(buildLabelPrintTitle(nextItems));
      window.print();
    } catch (failure) {
      setPrintItems([]);
      setError(failure.message || "标签准备失败，请重试");
    } finally {
      printPending.current = false;
    }
  }

  const [batchPreview, setBatchPreview] = useState(false);
  const selectedLabels = buildPrintableLabels(items, selectedIds, null);

  return (
    <div className="customer-page record-table-workspace label-print-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">保税闭环管理</p>
          <h2>标签预览与打印</h2>
          <p>
            这里根据二维码台账生成标签预览，当前只做网页预览和浏览器/PDF打印，不连接蓝牙打印机，不执行扫码，也不改变库存。
          </p>
        </div>
        <div className="detail-actions">
          <button className="ghost-button compact" disabled={!detail} onClick={() => queuePrint(detail ? [detail] : [])} type="button">
            打印当前标签
          </button>
          <button className="ghost-button compact" disabled={!selectedIds.size} onClick={() => setBatchPreview(true)} type="button">预览选中标签</button>
          <button className="primary-button compact" disabled={!selectedIds.size} onClick={() => queuePrint(selectedLabels)} type="button">
            打印选中标签
          </button>
        </div>
      </div>

      <PageGuide {...pageGuideContent.labelPrinting} />
      <LabelBoundaryCard />
      <StatusText error={error} message={message} />

      <section className="filter-panel">
        <form className="filter-grid" onSubmit={applySearch}>
          <label>
            关键词
            <input value={filters.keyword} onChange={(event) => changeFilter("keyword", event.target.value)} placeholder="二维码 / 批号 / 包装号" />
          </label>
          <label>
            对象类型
            <select value={filters.objectTypeCode} onChange={(event) => changeFilter("objectTypeCode", event.target.value)}>
              <option value="">全部</option>
              {objectTypeOptions.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} / {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={INTERNAL_QR_STATUS_OPTIONS} />
            </select>
          </label>
          <label>
            打印状态
            <select value={filters.printStatus} onChange={(event) => changeFilter("printStatus", event.target.value)}>
              <option value="">全部</option>
              <OptionList options={INTERNAL_QR_PRINT_STATUS_OPTIONS} />
            </select>
          </label>
          <div className="filter-actions">
            <button className="primary-button compact" type="submit">查询</button>
          </div>
        </form>
      </section>

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h3>二维码台账选择</h3>
            <span className="record-count">{translateUI(`共 ${total} 条；当前选中 ${selectedIds.size} 条`, locale)}</span>
          </div>
        </div>
        {loading ? (
          <div className="empty-panel">加载中...</div>
        ) : items.length ? (
          <BusinessRecordList label="二维码台账选择列表" role="region" aria-label="二维码台账选择列表" tabIndex={0}>
            <table className="data-table wide-table">
              <thead>
                <tr>
                  <th>选择</th>
                  <th>内部二维码编号</th>
                  <th>对象</th>
                  <th>状态</th>
                  <th>打印</th>
                  <th>包装</th>
                  <th>重量</th>
                  <th>对象名称</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <input
                        aria-label={`选择 ${item.qrCode}`}
                        checked={selectedIds.has(item.id)}
                        onChange={(event) => toggleSelected(item.id, event.target.checked)}
                        type="checkbox"
                      />
                    </td>
                    <td><strong>{item.qrCode}</strong></td>
                    <td>{item.objectTypeCode} / {item.objectTypeName}</td>
                    <td><span className="status-badge">{item.status}</span></td>
                    <td>{item.printStatus} / {item.printCount || 0}</td>
                    <td>{display(item.packageType)} / {display(item.packageUnit)}</td>
                    <td>{item.netWeightLabel || "待确认"}</td>
                    <td>{item.material?.name || item.productItem?.name || item.itemNameSnapshot || "-"}</td>
                    <td className="table-actions">
                      <button className="ghost-button compact" onClick={() => viewer.show(item)} type="button">
                        预览
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </BusinessRecordList>
        ) : (
          <div className="empty-panel">暂无可预览标签。请先在二维码台账生成内部二维码编号。</div>
        )}
        <div className="pagination-row">
          <button className="ghost-button compact" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} type="button">上一页</button>
          <span>第 {page} / {totalPages} 页</span>
          <button className="ghost-button compact" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} type="button">下一页</button>
        </div>
      </section>

      <FieldRecordDialog viewer={viewer} title="标签预览">
        <p className="record-count">80mm × 50mm；浏览器打印可另存为 PDF</p>
        {detailLoading ? <div className="empty-panel">加载预览中...</div> : null}
        {detail ? <div className="label-preview-grid"><LabelCard item={detail} /></div> : null}
        {error ? <div className="section-error" role="alert">{error}</div> : null}
        <button className="primary-button" disabled={!detail} onClick={() => queuePrint([detail])} type="button">打印当前标签</button>
      </FieldRecordDialog>
      <RecordDialog open={batchPreview} title="预览选中标签" onClose={() => setBatchPreview(false)}>
        <p className="record-count">80mm × 50mm；浏览器打印可另存为 PDF</p>
        <div className="label-preview-grid">
          {selectedLabels.map(item => <LabelCard key={item.id} item={item} />)}
        </div>
        {error ? <div className="section-error" role="alert">{error}</div> : null}
        <button className="primary-button" onClick={() => queuePrint(selectedLabels)} type="button">打印选中标签</button>
      </RecordDialog>

      {printItems.length > 0 && createPortal(
        <div className="label-print-sheet" aria-hidden="true" ref={printSheet}>
          {printItems.map(({ item, qr }) => <LabelCard item={item} preparedQr={qr} key={item.id} />)}
        </div>, document.body,
      )}
    </div>
  );
}
