import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useMemo, useState } from "react";
import { translateUI } from "../i18n/locale.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import "./workshop.css";
import { apiRequest } from "../api";
import { getActionButtonClassName } from "../actions/action-style-utils.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  WORKSHOP_BOUNDARY_NOTE,
  WORKSHOP_SEARCH_PLACEHOLDER,
  buildWorkshopActionCards,
  getWorkshopActionConfig,
  getWorkshopEmptyText,
  workshopQuantityText,
  getWorkshopTarget,
} from "./workshop-utils.mjs";

const pageSize = 20;

function ActionCards({ activeType, cards, onSelect, hasResults }) {
  return (
    <section className="summary-grid workshop-action-grid" aria-label="车间快捷操作">
      {cards.map((card) => (
        <button
          className={`summary-card workshop-action-card ${activeType === card.type ? "active" : ""}`}
          key={card.type}
          aria-haspopup="dialog" aria-expanded={activeType === card.type}
          onClick={() => onSelect(card.type)}
          type="button"
        >
          <span>{card.cardTitle}</span>
          <strong>{card.type === "exceptionFeedback" ? "人工登记" : hasResults ? card.count : "—"}</strong>
          <p>{card.description}</p>
        </button>
      ))}
    </section>
  );
}

function DestinationLinks({ item }) {
  const config = getWorkshopActionConfig(item.type);
  const { canViewPage } = usePermissions();
  const baseRoute = item.fullPageRoute || config.fullPageRoute;
  const riskOrTask = item.type === "exceptionFeedback" && canViewPage("tasks");
  const canOpen = canViewPage(baseRoute);
  const route = getWorkshopTarget(baseRoute, item.sourceId);
  return (
    <div className="workshop-links">
      {canOpen && <a className="ghost-button compact" href={`#/${route}`}>{config.primaryActionLabel}</a>}
      {riskOrTask && <a className="ghost-button compact" href="#/tasks">跳转任务管理</a>}
      {!canOpen && !riskOrTask && <span className="muted-text">当前角色仅可查看现场提示。</span>}
    </div>
  );
}

function PendingRecord({ item, open, onToggle }) {
  const config = getWorkshopActionConfig(item.type);
  const title = item.type === "exceptionFeedback" ? translateUI(item.sourceNo) : item.sourceNo;
  const lines = item.detail?.quantityLines || [];
  return (
    <li className="workshop-record">
      <div className="workshop-record-head">
        <div><span className="workshop-caption">{config.label}</span><strong>{item.type === "exceptionFeedback" ? translateUI(item.sourceNo) : item.sourceNo}</strong></div>
        <div><span className="workshop-caption">物料 / 产品</span><span>{item.type === "exceptionFeedback" ? translateUI(item.itemName) : item.itemName || "待核"}</span></div>
        <div><span className="workshop-caption">{item.detail?.quantityBasis || "数量"}</span><strong>{workshopQuantityText(item)}</strong></div>
        <div><span className="workshop-caption">状态</span><span>{item.status || "待核"}</span></div>
        <button type="button" className="ghost-button compact" aria-expanded={open}
          aria-haspopup="dialog" aria-label={`查看 ${item.sourceNo} 核对信息`}
          onClick={onToggle}>查看</button>
      </div>
      <RecordDialog open={open} title={title} onClose={onToggle}>
        <div className="workshop-page"><div className="workshop-record-body">
          <dl className="workshop-facts">
            <div><dt>所属手册</dt><dd>{item.manualNo || "待核"}</dd></div>
            <div><dt>库存地点</dt><dd>{item.stockLocation || "待核"}</dd></div>
          </dl>
          {lines.length > 1 && <section className="workshop-source-lines" aria-label={`${item.sourceNo} 数量与库位明细`}>
            <h4>数量与库位明细</h4>
            <ul>{lines.map((line, index) => (
              <li key={index}>
                <span>{line.itemName || "物料待核"}</span>
                <strong>{workshopQuantityText(line)}</strong>
                <span>库位 {line.stockLocation || "待核"}</span>
              </li>
            ))}</ul>
          </section>}
          <div className="workshop-record-note">
            <strong>现场提示</strong>
            <p>{config.boundaryNote}</p>
            {item.quantityReviewReason && <p>{item.quantityReviewReason}</p>}
            {item.inventoryImpact && <details><summary>库存影响</summary><p>{item.inventoryImpact}</p></details>}
          </div>
          <DestinationLinks item={item} />
        </div></div>
      </RecordDialog>
    </li>
  );
}

function FeedbackEntry({ item }) {
  return (
    <section className="workshop-feedback" aria-labelledby="workshop-feedback-heading">
      <div className="workshop-feedback-copy">
        <span className="workshop-caption">{item.status}</span>
        <h3 id="workshop-feedback-heading">{translateUI(item.sourceNo)}</h3>
        <p>{translateUI(item.itemName)}</p>
        <details>
          <summary>现场提示</summary>
          <p>{getWorkshopActionConfig(item.type).boundaryNote}</p>
        </details>
      </div>
      <DestinationLinks item={item} />
    </section>
  );
}

function WorkshopQueue({ filters, onLoaded, heading = true }) {
  const [pendingData, setPendingData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expandedId, setExpandedId] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const query = buildQueryString({ ...filters, page, pageSize });
    apiRequest(`/p1/workshop/pending-actions${query}`).then(data => {
      if (!active) return;
      setPendingData(data);
      onLoaded?.(data);
      setExpandedId(current => data.items?.some(item => item.id === current) ? current : "");
    }, err => {
      if (active) { setError(err.message || "车间待处理事项加载失败"); setPendingData(null); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, page, refreshKey, onLoaded]);
  const records = (pendingData?.items || []).filter(item => item.type !== "exceptionFeedback");
  const feedback = pendingData?.feedbackEntry || pendingData?.items?.find(item => item.type === "exceptionFeedback");
  const totalPending = pendingData?.totalPending ?? pendingData?.summary?.totalPendingCount ?? records.length;
  return <div className="workshop-queue" aria-label="现场待处理列表">
        <div className="section-title-row">
          <div className="workshop-queue-heading">
            {heading && <h2>现场待处理列表</h2>}
            {pendingData && !loading && <span className="record-count">{totalPending} 笔待处理</span>}
          </div>
          <button className="ghost-button compact" disabled={loading} onClick={() => setRefreshKey(key => key + 1)} type="button">
            刷新
          </button>
        </div>
        {error && <p role="alert" className="section-error">{error}</p>}
        {loading && <p className="muted-text" role="status">正在查询现场事项…</p>}
        {pendingData && !loading && <>
          {records.length > 0 ? <ul className="workshop-records">
            {records.map(item => <PendingRecord key={item.id} item={item} open={expandedId === item.id}
              onToggle={() => setExpandedId(expandedId === item.id ? "" : item.id)} />)}
          </ul> : filters.type !== "exceptionFeedback" || !feedback ? <p className="workshop-empty">
            {feedback ? "当前范围内没有待处理业务单据。" : getWorkshopEmptyText(filters.type)}
          </p> : null}
          {pendingData.totalPages > 1 && <nav className="pagination-row" aria-label="现场待处理分页">
            <button className="ghost-button compact" type="button" disabled={pendingData.page <= 1}
              onClick={() => setPage(pendingData.page - 1)}>上一页</button>
            <span aria-live="polite">第 {pendingData.page} / {pendingData.totalPages} 页</span>
            <button className="ghost-button compact" type="button" disabled={pendingData.page >= pendingData.totalPages}
              onClick={() => setPage(pendingData.page + 1)}>下一页</button>
          </nav>}
          {feedback && <FeedbackEntry item={feedback} />}
        </>}
  </div>;
}

export default function WorkshopSimplePage() {
  const [manuals, setManuals] = useState([]);
  const [filters, setFilters] = useState({ keyword: "", type: "", manualId: "" });
  const [pendingData, setPendingData] = useState(null);
  const [manualsError, setManualsError] = useState("");
  const [applied, setApplied] = useState(filters);
  const [activeType, setActiveType] = useState("");
  const [searchVersion, setSearchVersion] = useState(0);
  const actionCards = useMemo(() => buildWorkshopActionCards(pendingData?.summary || {}), [pendingData?.summary]);
  const cardFilters = useMemo(() => ({ ...filters, type: activeType }), [filters, activeType]);
  const activeCard = actionCards.find(card => card.type === activeType);

  useEffect(() => {
    let cancelled = false;
    async function loadOptions() {
      try {
        const result = await apiRequest("/manuals?page=1&pageSize=100");
        if (!cancelled) setManuals(result.items || []);
      } catch (loadError) {
        if (!cancelled) setManualsError(loadError.message || "手册选项加载失败");
      }
    }
    loadOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleFilterChange(nextFilters) {
    setFilters(nextFilters);
    setApplied(nextFilters);
    setPendingData(null);
    setSearchVersion(value => value + 1);
  }

  return (
    <div className="page-stack workshop-page">
      <PageGuide {...pageGuideContent.workshopSimple} limitationLabel="当前暂不支持" />

      <details className="workshop-boundary">
        <summary>现场操作边界</summary>
        <p>{pendingData?.boundaryNote || WORKSHOP_BOUNDARY_NOTE}</p>
      </details>
      {manualsError && <p className="section-error" role="alert">{manualsError}</p>}

      <section className="module-surface">
        <form
          className="filter-form"
          onSubmit={(event) => {
            event.preventDefault();
            handleFilterChange(filters);
          }}
        >
          <label>
            快速搜索
            <input
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
              placeholder={WORKSHOP_SEARCH_PLACEHOLDER}
              value={filters.keyword}
            />
          </label>
          <label>
            操作类型
            <select onChange={(event) => handleFilterChange({ ...filters, type: event.target.value })} value={filters.type}>
              <option value="">全部</option>
              {actionCards.map((card) => (
                <option key={card.type} value={card.type}>{card.label}</option>
              ))}
            </select>
          </label>
          <label>
            所属手册
            <select onChange={(event) => handleFilterChange({ ...filters, manualId: event.target.value })} value={filters.manualId}>
              <option value="">全部手册</option>
              {manuals.map((manual) => (
                <option key={manual.id} value={manual.id}>{manual.manualNo}</option>
              ))}
            </select>
          </label>
          <button className={`primary-button ${getActionButtonClassName("filter")}`} type="submit">
            搜索
          </button>
          <button className={`ghost-button ${getActionButtonClassName("resetFilters")}`} onClick={() => handleFilterChange({ keyword: "", type: "", manualId: "" })} type="button">
            重置
          </button>
        </form>
      </section>

      <ActionCards
        hasResults={Boolean(pendingData)}
        activeType={activeType}
        cards={actionCards}
        onSelect={setActiveType}
      />

      <section className="module-surface">
        <WorkshopQueue key={searchVersion} filters={applied} onLoaded={setPendingData} />
      </section>
      <RecordDialog open={Boolean(activeCard)} title={activeCard?.cardTitle} onClose={() => setActiveType("")}>
        {activeCard && <div className="workshop-page">
          <WorkshopQueue key={activeType} filters={cardFilters} heading={false} />
        </div>}
      </RecordDialog>
    </div>
  );
}
