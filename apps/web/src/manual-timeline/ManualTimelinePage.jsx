import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import { getActionButtonClassName } from "../actions/action-style-utils.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { navigateTo, routeWithManualScope } from "../navigation";
import {
  MANUAL_TIMELINE_BOUNDARY_NOTE,
  MANUAL_TIMELINE_EMPTY_TEXT,
  applyTimelineQuickFilter,
  buildTimelineSummaryCards,
  formatTimelineDate,
  getTimelineEventTypeLabel,
  getTimelineLevelClassName,
  getTimelineLevelLabel,
  getTimelineQuickFilters,
  getTimelineSourceModuleLabel,
  getTimelineTargetRoute,
} from "./manual-timeline-utils.mjs";

const SOURCE_OPTIONS = [
  ["", "全部来源"],
  ["manual", "手册"],
  ["document", "手册资料"],
  ["attachment", "资料库 / 附件"],
  ["consumption", "单耗"],
  ["import", "进口"],
  ["inventory", "库存流水"],
  ["outsourcing", "外发"],
  ["production", "生产"],
  ["export", "出口"],
  ["alert", "倒挂预警"],
  ["bottleneck", "卡点"],
  ["task", "任务"],
  ["risk", "风险"],
];

const EVENT_TYPE_OPTIONS = [
  ["", "全部事件类型"],
  ["created", "创建"],
  ["deadline", "截止日期"],
  ["confirmed", "确认"],
  ["declared", "报关 / 申报"],
  ["inbound", "入库"],
  ["outbound", "出库"],
  ["returned", "返还"],
  ["produced", "产出"],
  ["exported", "出口完成"],
  ["document-submitted", "资料提交"],
  ["warning", "预警"],
  ["high-risk", "高风险"],
  ["abnormal-closed", "异常关闭"],
  ["completed", "完成"],
  ["closed", "关闭"],
];

const LEVEL_OPTIONS = [
  ["", "全部等级"],
  ["normal", "正常"],
  ["info", "信息"],
  ["warning", "需关注"],
  ["danger", "高风险"],
];

function display(value) {
  return value === undefined || value === null || value === "" ? "-" : value;
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function SummaryCards({ summary }) {
  return (
    <section className="summary-grid" aria-label="手册时间线摘要">
      {buildTimelineSummaryCards(summary).map((card) => (
        <article className={`summary-card ${card.tone ? `summary-card-${card.tone}` : ""}`} key={card.key}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
        </article>
      ))}
    </section>
  );
}

function EventCard({ event, manualId }) {
  const route = getTimelineTargetRoute(event.sourceModule);
  return (
    <article className="module-surface timeline-event-card">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">{formatTimelineDate(event.eventTime)} · {getTimelineSourceModuleLabel(event.sourceModule)}</p>
          <h3>{event.title}</h3>
          <p className="muted-text">{event.description}</p>
        </div>
        <span className={getTimelineLevelClassName(event.level)}>{getTimelineLevelLabel(event.level)}</span>
      </div>
      <div className="detail-grid">
        <div><span>事件类型</span><strong>{event.eventTypeLabel || getTimelineEventTypeLabel(event.eventType)}</strong></div>
        <div><span>关联编号</span><strong>{display(event.sourceCode)}</strong></div>
        <div><span>责任部门</span><strong>{display(event.department)}</strong></div>
        <div><span>责任人</span><strong>{display(event.ownerName)}</strong></div>
        <div><span>数量</span><strong>{event.quantity === null || event.quantity === undefined ? "-" : `${event.quantity} ${event.unit || ""}`}</strong></div>
        <div><span>库存地点</span><strong>{display(event.stockLocation)}</strong></div>
      </div>
      {event.tags?.length ? (
        <div className="status-row">
          {event.tags.map((tag) => (
            <span className="status-badge" key={tag}>{tag}</span>
          ))}
        </div>
      ) : null}
      <div className="dashboard-actions">
        <button className={`ghost-button compact ${getActionButtonClassName("viewSource")}`} onClick={() => navigateTo(routeWithManualScope(route, manualId))} type="button">
          查看来源
        </button>
      </div>
    </article>
  );
}

export default function ManualTimelinePage({ initialManualId = "" }) {
  const [manuals, setManuals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [filters, setFilters] = useState({
    manualId: initialManualId,
    projectId: "",
    dateFrom: "",
    dateTo: "",
    sourceModule: "",
    eventType: "",
    level: "",
    sort: "desc",
  });
  const [quickFilter, setQuickFilter] = useState("all");
  const [timeline, setTimeline] = useState(null);
  const [loading, setLoading] = useState(false);
  const [resultView, setResultView] = useState("page");
  const [error, setError] = useState("");
  const [message, setMessage] = useState(MANUAL_TIMELINE_EMPTY_TEXT);

  const activeRequest = useRef(0);

  useEffect(() => {
    let cancelled = false;
    if (initialManualId) void loadTimeline();
    async function loadOptions() {
      try {
        const [manualResult, projectResult] = await Promise.all([
          apiRequest("/manuals?page=1&pageSize=100"),
          apiRequest("/projects?page=1&pageSize=100"),
        ]);
        if (cancelled) return;
        setManuals(manualResult.items || []);
        setProjects(projectResult.items || []);
      } catch (loadError) {
        if (!cancelled) setError(loadError.message || "基础选项加载失败");
      }
    }
    loadOptions();
    return () => {
      cancelled = true;
      activeRequest.current += 1;
    };
  }, []);

  const selectedManual = useMemo(
    () => manuals.find((manual) => manual.id === filters.manualId) || null,
    [filters.manualId, manuals],
  );

  const visibleEvents = useMemo(
    () => applyTimelineQuickFilter(timeline?.events || [], quickFilter),
    [quickFilter, timeline],
  );

  async function loadTimeline(nextFilters = filters) {
    const request = ++activeRequest.current;
    setTimeline(null);
    setError("");
    if (!nextFilters.manualId) {
      setLoading(false);
      setMessage(MANUAL_TIMELINE_EMPTY_TEXT);
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const query = buildQueryString({
        manualId: nextFilters.manualId,
        projectId: nextFilters.projectId,
        dateFrom: nextFilters.dateFrom,
        dateTo: nextFilters.dateTo,
        sourceModule: nextFilters.sourceModule,
        eventType: nextFilters.eventType,
        level: nextFilters.level,
        sort: nextFilters.sort,
      });
      const data = await apiRequest(`/p1/manual-timeline${query}`);
      if (request !== activeRequest.current) return;
      setTimeline(data);
      setQuickFilter("all");
      setMessage("手册全链路时间线已刷新");
    } catch (loadError) {
      if (request === activeRequest.current) setError(loadError.message || "手册全链路时间线加载失败");
    } finally {
      if (request === activeRequest.current) setLoading(false);
    }
  }

  function updateFilter(name, value) {
    const nextFilters = { ...filters, [name]: value };
    setFilters(nextFilters);
    void loadTimeline(nextFilters);
  }

  const result = timeline && (
    <>
      <SummaryCards summary={timeline.summary} />

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h3>快捷筛选</h3>
            <p className="muted-text">快捷筛选仅在当前已加载事件中切换视图。</p>
          </div>
          <span className="status-badge">{visibleEvents.length} 条事件</span>
        </div>
        <div className="quick-filter-row">
          {getTimelineQuickFilters().map((item) => (
            <button
              className={`${quickFilter === item.key ? "primary-button compact" : "ghost-button compact"} ${getActionButtonClassName("filter")}`}
              key={item.key}
              onClick={() => setQuickFilter(item.key)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <section className="timeline-list" aria-label="手册全链路事件">
        {visibleEvents.length ? visibleEvents.map((event) => <EventCard event={event} key={event.id} manualId={filters.manualId} />) : (
          <div className="module-surface empty-state">
            <strong>暂无匹配事件</strong>
            <p>请调整来源、事件类型、等级、日期范围或快捷筛选。</p>
          </div>
        )}
      </section>

      <section className="module-surface">
        <h3>边界说明</h3>
        <p className="muted-text">{timeline.boundaryNote || MANUAL_TIMELINE_BOUNDARY_NOTE}</p>
      </section>
    </>
  );

  return (
    <section>
      <div className="page-heading">
        <p className="eyebrow">手册全链路时间线</p>
        <h2>手册全链路时间线</h2>
        <p>按单本手册串联备案、资料、单耗、进口、库存、外发、生产、出口、预警、卡点、任务和风险事件。</p>
      </div>

      <PageGuide {...pageGuideContent.manualTimeline} />

      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h3>选择手册与筛选条件</h3>
            <p className="muted-text">筛选只影响时间线展示，不会修改任何业务数据。</p>
          </div>
          <div className="dashboard-actions">
            <button className={`ghost-button compact ${getActionButtonClassName("viewManualOverview")}`} onClick={() => navigateTo(routeWithManualScope("manual-overview", filters.manualId))} type="button">
              手册监管视图
            </button>
            <button className={`ghost-button compact ${getActionButtonClassName("viewBottlenecks")}`} onClick={() => navigateTo("bottlenecks")} type="button">
              卡点管理
            </button>
          </div>
        </div>

        <div className="filter-grid">
          <label>
            手册
            <select value={filters.manualId} onChange={(event) => updateFilter("manualId", event.target.value)}>
              <option value="">请选择手册</option>
              {manuals.map((manual) => (
                <option key={manual.id} value={manual.id}>
                  {manual.manualNo} · {manual.status}
                </option>
              ))}
            </select>
          </label>
          <label>
            项目
            <select value={filters.projectId} onChange={(event) => updateFilter("projectId", event.target.value)}>
              <option value="">全部项目</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.code || project.projectCode} · {project.name || project.projectName}
                </option>
              ))}
            </select>
          </label>
          <label>
            日期起
            <input type="date" value={filters.dateFrom} onChange={(event) => updateFilter("dateFrom", event.target.value)} />
          </label>
          <label>
            日期止
            <input type="date" value={filters.dateTo} onChange={(event) => updateFilter("dateTo", event.target.value)} />
          </label>
          <label>
            来源模块
            <select value={filters.sourceModule} onChange={(event) => updateFilter("sourceModule", event.target.value)}>
              {SOURCE_OPTIONS.map(([value, label]) => <option key={value || "all-source"} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            事件类型
            <select value={filters.eventType} onChange={(event) => updateFilter("eventType", event.target.value)}>
              {EVENT_TYPE_OPTIONS.map(([value, label]) => <option key={value || "all-type"} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            等级
            <select value={filters.level} onChange={(event) => updateFilter("level", event.target.value)}>
              {LEVEL_OPTIONS.map(([value, label]) => <option key={value || "all-level"} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            排序
            <select value={filters.sort} onChange={(event) => updateFilter("sort", event.target.value)}>
              <option value="desc">倒序：最新在前</option>
              <option value="asc">正序：最早在前</option>
            </select>
          </label>
        </div>

        <div className="dashboard-actions">
          <button className={`primary-button ${getActionButtonClassName("refresh")}`} disabled={loading || !filters.manualId} onClick={() => { setResultView("dialog"); loadTimeline(); }} type="button">
            {loading ? "加载中" : "刷新时间线"}
          </button>
          {selectedManual ? <span className="muted-text">当前手册：{selectedManual.manualNo}</span> : null}
        </div>
        <StatusText error={error} message={message} />
      </section>

      {resultView === "page" && result}
      <RecordDialog open={resultView === "dialog"} title="手册全链路时间线" onClose={() => setResultView("closed")}>
        {loading ? <div role="status" className="section-state">加载中</div> : null}
        <StatusText error={error} />
        {result}
      </RecordDialog>
      {!timeline && resultView === "page" && (
        <section className="module-surface empty-state">
          <strong>{MANUAL_TIMELINE_EMPTY_TEXT}</strong>
          <p>选择手册后可查看从备案到当前的关键业务、资料、库存、预警和协同事件。</p>
        </section>
      )}
    </section>
  );
}
