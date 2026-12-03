import RecordDialog from "../components/RecordDialog.jsx";
import { getLocale, translateUI } from "../i18n/locale.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import { getActionButtonClassName } from "../actions/action-style-utils.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { readRecordWorkspace, rememberRecordWorkspace } from "../navigation/record-workspace.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import {
  BOTTLENECK_BOUNDARY_NOTE,
  BOTTLENECK_SOURCE_MODULE_LABELS,
  buildBottleneckSummaryCards,
  createDefaultBottleneckFilters,
  formatBottleneckDate,
  getBottleneckEmptyText,
  getBottleneckLevelClass,
  getBottleneckStatusLabel,
  getBottleneckSourceLink,
  getDepartmentLabel,
  getSourceModuleLabel,
} from "./bottleneck-utils.mjs";

const DEPARTMENTS = ["业务", "关务", "仓库", "生产/工艺", "管理人员", "责任不清"];
const STATUS_OPTIONS = [
  { label: "待处理", value: "open" },
  { label: "逾期", value: "overdue" },
  { label: "即将到期", value: "dueSoon" },
  { label: "高风险", value: "highRisk" },
  { label: "全部", value: "all" },
];

function display(value) {
  return value || "-";
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function OptionList({ options, getLabel }) {
  return options.map((option) => (
    <option key={option.id || option.value} value={option.id || option.value}>
      {getLabel(option)}
    </option>
  ));
}

function SummaryCards({ summary }) {
  return (
    <section className="summary-grid" aria-label="卡点摘要">
      {buildBottleneckSummaryCards(summary).map((card) => (
        <article className={`summary-card ${card.tone || ""}`.trim()} key={card.key}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
        </article>
      ))}
    </section>
  );
}

function StatGroup({ emptyText, labelKey, labelFormatter, title, values }) {
  if (!values?.length) return <div className="section-empty">{emptyText}</div>;
  return (
    <div className="alert-groups">
      <div className="alert-group">
        <div className="alert-group-title">
          <strong>{title}</strong>
          <span>{values.length} 类</span>
        </div>
        <div className="compact-list">
          {values.map((item) => (
            <div className="compact-item" key={item[labelKey]}>
              <strong>{labelFormatter(item[labelKey])}</strong>
              <span>{item.count} 项</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BottleneckFilters({ filters, manuals, onChange, onSubmit, projects }) {
  return (
    <form className="filter-form p1-filter-form" onSubmit={onSubmit}>
      <label>
        关键词
        <input
          placeholder="卡点标题、编号、责任人、原因"
          value={filters.keyword}
          onChange={(event) => onChange("keyword", event.target.value)}
        />
      </label>
      <label>
        所属手册
        <select value={filters.manualId} onChange={(event) => onChange("manualId", event.target.value)}>
          <option value="">全部手册</option>
          <OptionList options={manuals} getLabel={(manual) => `${manual.manualNo}｜${manual.status || "-"}`} />
        </select>
      </label>
      <label>
        所属项目
        <select value={filters.projectId} onChange={(event) => onChange("projectId", event.target.value)}>
          <option value="">全部项目</option>
          <OptionList options={projects} getLabel={(project) => `${project.code || project.projectCode || "-"}｜${project.name || project.projectName || "-"}`} />
        </select>
      </label>
      <label>
        责任部门
        <select value={filters.department} onChange={(event) => onChange("department", event.target.value)}>
          <option value="">全部部门</option>
          {DEPARTMENTS.map((department) => (
            <option key={department} value={department}>{department}</option>
          ))}
        </select>
      </label>
      <label>
        卡点状态
        <select value={filters.status} onChange={(event) => onChange("status", event.target.value)}>
          <OptionList options={STATUS_OPTIONS} getLabel={(option) => option.label} />
        </select>
      </label>
      <label>
        来源模块
        <select value={filters.sourceModule} onChange={(event) => onChange("sourceModule", event.target.value)}>
          <option value="">全部来源</option>
          {Object.keys(BOTTLENECK_SOURCE_MODULE_LABELS).map((key) => (
            <option key={key} value={key}>{getSourceModuleLabel(key)}</option>
          ))}
        </select>
      </label>
      <label>
        即将到期天数
        <input type="number" min="1" max="90" value={filters.days} onChange={(event) => onChange("days", event.target.value)} />
      </label>
      <div className="filter-actions">
        <button className={`primary-button ${getActionButtonClassName("filter")}`} type="submit">查询卡点</button>
      </div>
    </form>
  );
}

function formatReasons(reason) {
  if (!reason || getLocale() === "zh-CN") return reason;
  return reason.split("；").map(part => translateUI(part)).join(getLocale() === "ja" ? "／" : " · ");
}

function SourceLink({ item, onFollow }) {
  const { canViewPage } = usePermissions();
  const link = getBottleneckSourceLink(item);
  if (!link) return <span>来源待核</span>;
  if (!canViewPage(link.page)) return <span>无来源页查看权限</span>;
  return <a className={`link-button ${getActionButtonClassName("viewSource")}`} href={`#/${link.route}`}
    onClick={() => onFollow?.(item)}>{link.label}</a>;
}

function BottleneckTable({ items, loading, onSelect, onOpenDetail, selectedId }) {
  if (loading) return <div className="section-state">正在加载卡点列表</div>;
  if (!items.length) return <div className="section-empty">{getBottleneckEmptyText()}</div>;
  return (
    <BusinessRecordList label="业务卡点列表">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>卡点标题</th>
            <th>来源模块</th>
            <th>关联编号</th>
            <th>责任部门</th>
            <th>责任人</th>
            <th>截止日期</th>
            <th>状态</th>
            <th>等级</th>
            <th>卡点原因</th>
            <th>建议动作</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={selectedId === item.id ? "selected-row" : ""} key={item.id}>
              <td>{item.title}</td>
              <td>{getSourceModuleLabel(item.sourceModule)}</td>
              <td>{display(item.sourceCode)}</td>
              <td>{getDepartmentLabel(item.department)}</td>
              <td>{display(item.ownerName || item.ownerId)}</td>
              <td>{formatBottleneckDate(item.deadline)}</td>
              <td><span className={getBottleneckLevelClass(item.level)}>{getBottleneckStatusLabel(item.status)}</span></td>
              <td><span className={getBottleneckLevelClass(item.level)}>{item.level === "danger" ? "高" : item.level === "warning" ? "中" : "普通"}</span></td>
              <td>{formatReasons(item.reason)}</td>
              <td>{item.suggestedAction}</td>
              <td>
                <div className="action-row">
                  <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onOpenDetail(item)} type="button">详情</button>
                  <SourceLink item={item} onFollow={onSelect} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function BottleneckDetail({ item }) {
  if (!item) {
    return (
      <section className="sub-panel">
        <div className="section-empty">请选择一条卡点查看详情。</div>
      </section>
    );
  }
  return (
    <section className="sub-panel">
      <div className="section-title-row">
        <div>
          <h3>{item.title}</h3>
          <p>{BOTTLENECK_BOUNDARY_NOTE}</p>
        </div>
        <div className="action-row">
          <span className={getBottleneckLevelClass(item.level)}>{getBottleneckStatusLabel(item.status)}</span>
        </div>
      </div>
      <div className="detail-grid">
        <div><span>来源模块</span><strong>{getSourceModuleLabel(item.sourceModule)}</strong></div>
        <div><span>关联编号</span><strong>{display(item.sourceCode)}</strong></div>
        <div><span>责任部门</span><strong>{getDepartmentLabel(item.department)}</strong></div>
        <div><span>责任人</span><strong>{display(item.ownerName || item.ownerId)}</strong></div>
        <div><span>所属手册</span><strong>{display(item.manualNo)}</strong></div>
        <div><span>截止日期</span><strong>{formatBottleneckDate(item.deadline)}</strong></div>
      </div>
      <div className="info-surface compact-info">
        <p>{formatReasons(item.reason)}</p>
        <p>建议：{item.suggestedAction}</p>
      </div>
      <div className="dashboard-actions">
        <SourceLink item={item} />
      </div>
    </section>
  );
}

export default function BottleneckManagementPage({ initialManualId = "" }) {
  const { access } = usePermissions();
  const [detailOpen, setDetailOpen] = useState(false);
  const [saved] = useState(() => readRecordWorkspace("bottlenecks", access.user?.id));
  const [filters, setFilters] = useState(() => saved.filters || { ...createDefaultBottleneckFilters(), manualId: initialManualId });
  const [manuals, setManuals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [data, setData] = useState(null);
  const listRequest = useRef(0);
  const [selectedItem, setSelectedItem] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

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

  const query = useMemo(() => buildQueryString(filters), [filters]);

  function selectItem(item) {
    setSelectedItem(item);
    rememberRecordWorkspace("bottlenecks", access.user?.id, { filters, itemId: item?.id || "" });
  }

  async function loadBottlenecks(preferred = selectedItem?.id) {
    const request = ++listRequest.current;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await apiRequest(`/p1/bottlenecks${query}`);
      if (request !== listRequest.current) return;
      setData(result);
      const item = result.items?.find(row => row.id === preferred) || (preferred ? null : result.items?.[0]) || null;
      selectItem(item);
      setMessage("卡点列表已刷新");
    } catch (loadError) {
      if (request === listRequest.current) setError(loadError.message || "卡点列表加载失败");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }

  useEffect(() => {
    loadBottlenecks(saved.itemId);
    return () => { listRequest.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    loadBottlenecks("");
  }

  const items = data?.items || [];
  const summary = data?.summary || {};

  return (
    <section className="page-section">
      <PageGuide {...pageGuideContent.bottlenecks} />
      <div className="page-heading">
        <p className="eyebrow">卡点汇总 / 内部推进提醒</p>
        <h2>卡点管理</h2>
        <p>汇总责任人、截止时间、逾期、即将到期和高风险卡点，帮助跨部门确认当前卡在哪里、该由谁推进。</p>
      </div>
      <StatusText error={error} message={message} />
      <SummaryCards summary={summary} />
      <div className="two-column-grid">
        <StatGroup emptyText="暂无部门统计" labelFormatter={getDepartmentLabel} labelKey="department" title="按责任部门" values={summary.byDepartment || []} />
        <StatGroup emptyText="暂无来源统计" labelFormatter={getSourceModuleLabel} labelKey="sourceModule" title="按来源模块" values={summary.bySourceModule || []} />
      </div>
      <section className="module-surface">
        <BottleneckFilters filters={filters} manuals={manuals} onChange={updateFilter} onSubmit={handleSubmit} projects={projects} />
      </section>
      <section className="module-surface">
        <BottleneckTable items={items} loading={loading} onSelect={selectItem} onOpenDetail={item => { selectItem(item); setDetailOpen(true); }} selectedId={selectedItem?.id} />
      </section>
      <RecordDialog open={detailOpen} title="卡点详情" onClose={() => setDetailOpen(false)}>
        <BottleneckDetail item={selectedItem} />
      </RecordDialog>
    </section>
  );
}
