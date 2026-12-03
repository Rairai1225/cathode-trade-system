import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import "./manual-overview.css";
import { getActionButtonClassName } from "../actions/action-style-utils.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { getRouteFromHash, getRouteSearchParams, navigateTo, routeWithManualScope } from "../navigation";
import {
  MANUAL_OVERVIEW_BOUNDARY_NOTE,
  MANUAL_OVERVIEW_EMPTY_TEXT,
  buildManualOverviewSummaryCards,
  formatOverviewDate,
  getManualOverviewLinkConfig,
  getOverviewSectionStatusClass,
  getOverviewSectionStatusLabel,
} from "./manual-overview-utils.mjs";

function display(value) {
  return value === undefined || value === null || value === "" ? "-" : value;
}

function StatusText({ error, message }) {
  if (error) return <div role="alert" className="section-error">{error}</div>;
  if (message) return <div role="status" className="section-success">{message}</div>;
  return null;
}

function OptionList({ options, getLabel }) {
  return options.map((option) => (
    <option key={option.id} value={option.id}>
      {getLabel(option)}
    </option>
  ));
}

function SummaryCards({ summary }) {
  const cards = buildManualOverviewSummaryCards(summary);
  const countStart = cards.findIndex((card) => card.key === "negativeBalanceCount");
  const groups = [cards.slice(0, countStart), cards.slice(countStart)];
  return (
    <section className="supervision-summary" aria-label="手册监管总览">
      <h3>监管摘要</h3>
      {groups.map((group) => (
        <dl className="supervision-stats" key={group[0].key}>
          {group.map((card) => (
            <div data-tone={card.tone || undefined} data-missing={card.value === "待补" || undefined} key={card.key}>
              <dt>{card.label}</dt>
              <dd>{card.value}</dd>
            </div>
          ))}
        </dl>
      ))}
    </section>
  );
}

function MetricGrid({ metrics }) {
  if (!metrics?.length) return <p className="muted-text">暂无摘要指标。</p>;
  return (
    <div className="detail-grid">
      {metrics.map((item) => (
        <div key={`${item.label}-${item.value}`}>
          <span>{item.label}</span>
          <strong>{display(item.value)}</strong>
        </div>
      ))}
    </div>
  );
}

function TipList({ tips }) {
  if (!tips?.length) return <p className="muted-text">暂无明显风险提示。</p>;
  return (
    <ul className="compact-list">
      {tips.map((item) => (
        <li key={item.message}>
          <span className={item.level === "高" ? "status-badge danger" : item.level === "中" ? "status-badge warning" : "status-badge"}>
            {item.level || "提示"}
          </span>
          <span>{item.message}</span>
        </li>
      ))}
    </ul>
  );
}

function RecordList({ records }) {
  if (!records?.length) return <p className="muted-text">暂无最近来源记录。</p>;
  return (
    <div className="customs-package-records">
      {records.map((item, index) => (
        <article className="mini-card" key={`${item.route}:${item.sourceId ?? index}`}>
          <div>
            <strong>{item.title}</strong>
            <p>{item.description}</p>
          </div>
          <span className="status-badge">{display(item.status)}</span>
          <small>{display(item.quantityInfo)}</small>
        </article>
      ))}
    </div>
  );
}

function LinkButtons({ links, manualId }) {
  if (!links?.length) return null;
  return (
    <div className="dashboard-actions">
      {links.map((link) => {
        const config = getManualOverviewLinkConfig(link.route);
        return (
          <button className={`ghost-button compact ${getActionButtonClassName("viewSource")}`} key={`${config.route}-${link.label || config.label}`} onClick={() => navigateTo(routeWithManualScope(config.route, manualId))} type="button">
            {link.label || config.label}
          </button>
        );
      })}
    </div>
  );
}

function ManualOverviewSection({ section, manualId }) {
  return (
    <section className="module-surface customs-package-section">
      <div className="section-title-row">
        <div>
          <h3>{section.title}</h3>
        </div>
        <span className={getOverviewSectionStatusClass(section.status)}>{getOverviewSectionStatusLabel(section.status)}</span>
      </div>
      <MetricGrid metrics={section.metrics} />
      <div className="two-column-grid">
        <div>
          <h4>关键提示</h4>
          <TipList tips={section.tips} />
        </div>
        <div>
          <h4>最近来源记录</h4>
          <RecordList records={section.records} />
        </div>
      </div>
      <LinkButtons links={section.links} manualId={manualId} />
    </section>
  );
}

function ManualSnapshot({ manual, project }) {
  if (!manual) return null;
  return (
    <section className="module-surface supervision-snapshot">
      <div className="section-title-row">
        <div>
          <h3 translate="no">{manual.manualNo}</h3>
          <p className="muted-text">统一编号：{display(manual.unifiedNo)}；项目：{display(project?.projectName || project?.projectCode)}</p>
        </div>
        <span className="status-badge">{display(manual.status)}</span>
      </div>
      <div className="detail-grid">
        <div><span>主管海关</span><strong translate="no">{display(manual.supervisingCustoms)}</strong></div>
        <div><span>经营企业</span><strong translate="no">{display(manual.operatingEnterprise)}</strong></div>
        <div><span>加工企业</span><strong translate="no">{display(manual.processingEnterprise)}</strong></div>
        <div><span>有效期</span><strong>{formatOverviewDate(manual.validFrom)} 至 {formatOverviewDate(manual.validTo)}</strong></div>
        <div><span>核销截止</span><strong>{formatOverviewDate(manual.verificationDeadline)}</strong></div>
        <div><span>资料状态</span><strong>{display(manual.dataStatus)}</strong></div>
        <div><span>外发备案</span><strong>{display(manual.outsourcedFilingStatus)}</strong></div>
        <div><span>单耗申报</span><strong>{display(manual.consumptionDeclarationStatus)}</strong></div>
      </div>
    </section>
  );
}

export default function ManualOverviewPage() {
  const [manuals, setManuals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [filters, setFilters] = useState({ manualId: "", projectId: "" });
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [resultView, setResultView] = useState("page");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const currentRequest = useRef(0);

  useEffect(() => {
    function selectLinkedManual() {
      const route = getRouteFromHash();
      if (route.split("?")[0] !== "manual-overview") return;
      const next = { manualId: getRouteSearchParams(route).get("manualId") || "", projectId: "" };
      setFilters(next);
      loadOverview(next);
    }
    selectLinkedManual();
    window.addEventListener("hashchange", selectLinkedManual);
    return () => {
      currentRequest.current += 1;
      window.removeEventListener("hashchange", selectLinkedManual);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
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
    };
  }, []);

  const selectedManual = useMemo(
    () => manuals.find((manual) => manual.id === filters.manualId) || null,
    [filters.manualId, manuals],
  );

  async function loadOverview(nextFilters = filters) {
    const request = ++currentRequest.current;
    setOverview(null);
    setError("");
    if (!nextFilters.manualId) {
      setLoading(false);
      setMessage("");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const query = buildQueryString({
        manualId: nextFilters.manualId,
        projectId: nextFilters.projectId,
      });
      const data = await apiRequest(`/p1/manual-overview${query}`);
      if (request !== currentRequest.current) return;
      setOverview(data);
      setMessage("手册监管视图已刷新");
    } catch (loadError) {
      if (request === currentRequest.current) setError(loadError.message || "手册监管视图加载失败");
    } finally {
      if (request === currentRequest.current) setLoading(false);
    }
  }

  function updateFilter(key, value) {
    currentRequest.current += 1;
    setLoading(false);
    setOverview(null);
    setError("");
    setMessage("");
    setFilters((current) => {
      const next = { ...current, [key]: value };
      if (key === "manualId") {
        const manual = manuals.find((item) => item.id === value);
        next.projectId = manual?.projectId || "";
      }
      return next;
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (loading || !filters.manualId) return;
    setResultView("dialog");
    loadOverview(filters);
  }

  const result = overview && (
    <>
      <ManualSnapshot manual={overview.manual} project={overview.project} />
      <SummaryCards summary={overview.summary} />
      {(overview.sections || []).map((section) => (
        <ManualOverviewSection key={section.key} section={section} manualId={overview.manual?.id || filters.manualId} />
      ))}
      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h3>来源页面</h3>
            <p className="muted-text">以下入口只做跳转，不会执行确认、重算、冲正、生成风险或提交海关。</p>
          </div>
        </div>
        <LinkButtons links={overview.relatedLinks} manualId={overview.manual?.id || filters.manualId} />
        <p className="boundary-note">{overview.boundaryNote || MANUAL_OVERVIEW_BOUNDARY_NOTE}</p>
      </section>
    </>
  );

  return (
    <div className="page-stack supervision-page">
      <section className="module-surface supervision-controls">
        <div className="section-title-row">
          <div>
            <h2>手册监管视图</h2>
            <p className="muted-text">按手册核对有效期、单耗、余额与待办，展开业务记录可查看来源。</p>
          </div>
          <div className="dashboard-actions">
            <button className={`ghost-button compact ${getActionButtonClassName("viewSource")}`} onClick={() => navigateTo("manuals")} type="button">进料加工手册</button>
            <button className={`ghost-button compact ${getActionButtonClassName("viewCustomsPackage")}`} onClick={() => navigateTo(routeWithManualScope("customs-package", filters.manualId))} type="button">海关资料包</button>
            <button className={`ghost-button compact ${getActionButtonClassName("viewBottlenecks")}`} onClick={() => navigateTo("bottlenecks")} type="button">卡点管理</button>
            <button className={`ghost-button compact ${getActionButtonClassName("viewSource")}`} onClick={() => navigateTo("p1-alerts")} type="button">业务异常提醒</button>
          </div>
        </div>

        <form className="filter-form p1-filter-form" onSubmit={handleSubmit}>
          <label>
            选择手册
            <select value={filters.manualId} onChange={(event) => updateFilter("manualId", event.target.value)}>
              <option value="">请选择一本进料加工手册</option>
              <OptionList options={manuals} getLabel={(manual) => `${manual.manualNo}｜${manual.status || "-"}`} />
            </select>
          </label>
          <label>
            所属项目
            <select value={filters.projectId} onChange={(event) => updateFilter("projectId", event.target.value)}>
              <option value="">不按项目筛选</option>
              <OptionList options={projects} getLabel={(project) => `${project.code || project.projectCode || "-"}｜${project.name || project.projectName || "-"}`} />
            </select>
          </label>
          <div className="filter-actions">
            <button className={`primary-button ${getActionButtonClassName("refresh")}`} disabled={!filters.manualId} aria-disabled={!filters.manualId || loading} aria-haspopup="dialog" aria-label="刷新监管视图" type="submit">
              {loading ? "刷新中..." : "刷新监管视图"}
            </button>
          </div>
        </form>
        <StatusText error={error} message={message} />
        {selectedManual && !overview && !loading && !error ? (
          <p className="muted-text">当前选择：{selectedManual.manualNo}。点击“刷新监管视图”后查看汇总。</p>
        ) : null}
      </section>

      {!overview && !loading && !error && !selectedManual ? (
        <section className="module-surface">
          <div className="section-empty">{MANUAL_OVERVIEW_EMPTY_TEXT}</div>
        </section>
      ) : null}
      {resultView === "page" && result}
      <RecordDialog open={resultView === "dialog"} title="手册监管视图" onClose={() => setResultView("closed")}>
        {loading ? <div role="status" className="section-state">加载中</div> : null}
        <StatusText error={error} />
        {result}
      </RecordDialog>
      <PageGuide {...pageGuideContent.manualOverview} title="监管视图使用说明" />
    </div>
  );
}
