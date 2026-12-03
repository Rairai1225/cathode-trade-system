import RecordDialog from "../components/RecordDialog.jsx";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  ALERT_BOUNDARY_NOTICE,
  ALERT_EMPTY_TEXT,
  ALERT_LEVEL_ORDER,
  ALERT_SOURCE_MODULE_LABELS,
  ALERT_TYPE_LABELS,
  buildAlertSummaryCards,
  createDefaultAlertFilters,
  formatAlertDateTime,
  formatQuantityInfo,
  getAlertDetailRows,
  getAlertLevelClass,
  getAlertLevelLabel,
  getAlertTypeLabel,
  getSourceModuleLabel,
} from "./alerts-utils.mjs";

const PAGE_SIZE = 10;

function getManualLabel(manual) {
  if (!manual) return "-";
  return [manual.manualNo, manual.unifiedNo].filter(Boolean).join(" / ") || manual.id || "-";
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function SummaryCards({ loading, summary }) {
  if (loading) {
    return (
      <section className="summary-grid" aria-label="正在读取业务异常提醒">
        {Array.from({ length: 8 }).map((_, index) => (
          <div className="summary-card loading-card" key={index}>正在加载</div>
        ))}
      </section>
    );
  }

  return (
    <section className="summary-grid" aria-label="业务异常提醒汇总">
      {buildAlertSummaryCards(summary).map((card) => (
        <div className={`summary-card ${card.tone || ""}`.trim()} key={card.key}>
          <span>{card.label}</span>
          <strong>{card.value ?? "—"}</strong>
        </div>
      ))}
    </section>
  );
}

function AlertFilters({ filters, manuals, onChange, onSubmit }) {
  return (
    <form className="filter-form p1-filter-form" onSubmit={onSubmit}>
      <label>
        关键词
        <input
          placeholder="预警标题、对象、建议"
          value={filters.keyword}
          onChange={(event) => onChange("keyword", event.target.value)}
        />
      </label>
      <label>
        所属手册
        <select value={filters.manualId} onChange={(event) => onChange("manualId", event.target.value)}>
          <option value="">全部手册</option>
          {manuals.map((manual) => (
            <option key={manual.id} value={manual.id}>{getManualLabel(manual)}</option>
          ))}
        </select>
      </label>
      <label>
        预警类型
        <select value={filters.alertType} onChange={(event) => onChange("alertType", event.target.value)}>
          <option value="">全部类型</option>
          {Object.keys(ALERT_TYPE_LABELS).map((type) => (
            <option key={type} value={type}>{getAlertTypeLabel(type)}</option>
          ))}
        </select>
      </label>
      <label>
        预警等级
        <select value={filters.alertLevel} onChange={(event) => onChange("alertLevel", event.target.value)}>
          <option value="">全部等级</option>
          {Object.keys(ALERT_LEVEL_ORDER).map((level) => (
            <option key={level} value={level}>{getAlertLevelLabel(level)}</option>
          ))}
        </select>
      </label>
      <label>
        来源模块
        <select value={filters.sourceModule} onChange={(event) => onChange("sourceModule", event.target.value)}>
          <option value="">全部来源</option>
          {Object.keys(ALERT_SOURCE_MODULE_LABELS).map((sourceModule) => (
            <option key={sourceModule} value={sourceModule}>{getSourceModuleLabel(sourceModule)}</option>
          ))}
        </select>
      </label>
      <label>
        物料/对象类型
        <select value={filters.relatedItemKind} onChange={(event) => onChange("relatedItemKind", event.target.value)}>
          <option value="">全部对象</option>
          <option value="material">料件</option>
          <option value="product_item">成品/中间品</option>
          <option value="manual">手册</option>
          <option value="outsourcing_order">外发单</option>
          <option value="production_record">生产记录</option>
          <option value="export_batch">出口批次</option>
          <option value="manual_document">资料项</option>
          <option value="attachment">附件</option>
        </select>
      </label>
      <label>
        发现日期起
        <input type="date" value={filters.dateFrom} onChange={(event) => onChange("dateFrom", event.target.value)} />
      </label>
      <label>
        发现日期止
        <input type="date" value={filters.dateTo} onChange={(event) => onChange("dateTo", event.target.value)} />
      </label>
      <div className="filter-actions">
        <button className="primary-button" type="submit">查询</button>
      </div>
    </form>
  );
}

function AlertsTable({ alerts, loading, onSelect, selectedId }) {
  if (loading) return <div className="section-empty">正在读取业务异常提醒</div>;
  if (!alerts.length) return <div className="section-empty">{ALERT_EMPTY_TEXT}</div>;

  return (
    <BusinessRecordList label="业务异常提醒列表" className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>等级</th>
            <th>预警类型</th>
            <th>预警标题</th>
            <th>所属手册</th>
            <th>关联对象</th>
            <th>来源模块</th>
            <th>数量信息</th>
            <th>发现时间</th>
            <th>建议操作</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {alerts.map((alert) => (
            <tr className={selectedId === alert.id ? "selected-row" : ""} key={alert.id}>
              <td><span className={getAlertLevelClass(alert.alertLevel)}>{getAlertLevelLabel(alert.alertLevel)}</span></td>
              <td>{getAlertTypeLabel(alert.alertType)}</td>
              <td>{alert.title}</td>
              <td>{alert.manualNo || "-"}</td>
              <td>{alert.relatedItemName || "-"}</td>
              <td>{getSourceModuleLabel(alert.sourceModule)}</td>
              <td>{formatQuantityInfo(alert.quantityInfo)}</td>
              <td>{formatAlertDateTime(alert.detectedAt)}</td>
              <td>{alert.suggestion}</td>
              <td>
                <div className="table-actions">
                  <button className="link-button" onClick={() => onSelect(alert, "detail")} type="button">查看详情</button>
                  <button className="link-button" onClick={() => onSelect(alert, "source")} type="button">查看来源摘要</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function AlertDetail({ alert, sourceOnly }) {
  if (!alert) {
    return (
      <section className="sub-panel">
        <div className="section-empty">请选择一条预警查看详情。</div>
      </section>
    );
  }

  return (
    <section className="sub-panel">
      {!sourceOnly && <>
      <div className="section-title-row">
        <div>
          <p>{ALERT_BOUNDARY_NOTICE}</p>
        </div>
        <div className="action-row">
          <span className={getAlertLevelClass(alert.alertLevel)}>{getAlertLevelLabel(alert.alertLevel)}</span>
        </div>
      </div>
      <div className="detail-grid">
        {getAlertDetailRows(alert).filter(row => !["来源模块", "来源编号"].includes(row.label)).map((row) => (
          <div key={row.label}>
            <span>{row.label}</span>
            <strong>{row.value}</strong>
          </div>
        ))}
      </div>
      </>}
      <div className="info-surface compact-info">
        {!sourceOnly && <h4>来源摘要</h4>}
        <p>{getSourceModuleLabel(alert.sourceModule)} · {alert.sourceNo || "来源编号待核"}</p>
        <strong>{alert.title}</strong>
        <p>{alert.description}</p>
        <p>建议：{alert.suggestion}</p>
      </div>
    </section>
  );
}

export default function AlertsDashboardPage() {
  const [detailView, setDetailView] = useState(null);
  const [summary, setSummary] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [manuals, setManuals] = useState([]);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [filters, setFilters] = useState(createDefaultAlertFilters());
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [listError, setListError] = useState("");
  const [query, setQuery] = useState(() => ({ filters, page: 1 }));

  const pageGuide = pageGuideContent.alertsDashboard;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  useEffect(() => {
    let active = true;
    apiRequest("/manuals?page=1&pageSize=100").then(
      data => { if (active) setManuals(data.items || []); },
      error => { if (active) setOptionsError(error.message || "加载手册选项失败"); },
    );
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setSummaryLoading(true);
    setSummaryError("");
    apiRequest("/p1/alerts/summary").then(
      data => { if (active) setSummary(data); },
      error => {
        if (!active) return;
        setSummary(null);
        setSummaryError(error.message || "暂时无法读取提醒汇总");
      },
    ).finally(() => { if (active) setSummaryLoading(false); });
    return () => { active = false; };
  }, [query.filters]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setListError("");
    setTotal(null);
    apiRequest(`/p1/alerts${buildQueryString({ ...query.filters, page: query.page, pageSize: PAGE_SIZE })}`).then(
      data => {
        if (!active) return;
        const items = data.items || [];
        setAlerts(items);
        setTotal(data.total);
        setPage(data.page || query.page);
        setSelectedAlert(current => items.find(item => item.id === current?.id) || null);
      },
      error => {
        if (!active) return;
        setAlerts([]);
        setSelectedAlert(null);
        setListError(error.message || "暂时无法读取提醒列表");
      },
    ).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query]);

  function handleSearch(event) {
    event.preventDefault();
    setQuery({ filters: { ...filters }, page: 1 });
  }

  function clearFilters() {
    const cleared = createDefaultAlertFilters();
    setFilters(cleared);
    setQuery({ filters: cleared, page: 1 });
  }

  return (
    <div className="page-stack">
      <PageGuide {...pageGuide} />
      <div className="info-surface module-surface">
        <strong>收到提醒后怎么做</strong>
        <p>{ALERT_BOUNDARY_NOTICE}</p>
      </div>

      <StatusText error={optionsError} />
      <StatusText error={summaryError} />

      <SummaryCards loading={summaryLoading} summary={summary} />

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h2>预警筛选</h2>
            <p>上方是全部业务的提醒数量。下方可按手册、类型或风险等级查找具体记录。</p>
          </div>
          <button
            className="ghost-button"
            onClick={clearFilters}
            type="button"
          >
            清空筛选
          </button>
        </div>
        <AlertFilters filters={filters} manuals={manuals} onChange={updateFilter} onSubmit={handleSearch} />
      </section>

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h2>预警列表</h2>
            {total != null && <p>共 {total} 条。预警只提示，不自动修改任何数据。</p>}
          </div>
          {total != null && <div className="pagination-controls">
            <button className="ghost-button" disabled={page <= 1} onClick={() => setQuery({ ...query, page: page - 1 })} type="button">上一页</button>
            <span>{page} / {totalPages}</span>
            <button className="ghost-button" disabled={page >= totalPages} onClick={() => setQuery({ ...query, page: page + 1 })} type="button">下一页</button>
          </div>}
        </div>
        {listError ? <StatusText error={listError} /> : <AlertsTable alerts={alerts} loading={loading} onSelect={(alert, view) => { setSelectedAlert(alert); setDetailView(view); }} selectedId={selectedAlert?.id} />}
      </section>

      <RecordDialog open={Boolean(detailView)} title={detailView === "source" ? "来源摘要" : "预警详情"} onClose={() => setDetailView(null)}>
        <AlertDetail alert={selectedAlert} sourceOnly={detailView === "source"} />
      </RecordDialog>
    </div>
  );
}
