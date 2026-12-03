import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useRef, useState } from "react";
import { readRecordWorkspace, rememberRecordWorkspace } from "../navigation/record-workspace.mjs";
import { apiRequest } from "../api";
import { usePermissions } from "../permissions/PermissionContext";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ChevronRight, Factory, Layers3, PackageCheck, Warehouse } from "lucide-react";
import OperationalGuide from "../components/OperationalGuide";
import "./workbench.css";
import "./dashboard-studio.css";
import "./executive-review.css";
import WeeklyPendingQueue, { weeklyPath } from "./WeeklyPendingQueue";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import {
  P1_DASHBOARD_BOUNDARY_TEXT,
  SYSTEM_OPERATION_PATH_BOUNDARY_TEXT,
  buildWeeklySummaryMetricCards,
  buildP1SummaryCards,
  buildManualExpiryGroups,
  buildSummaryCards,
  formatExecutiveMetricValue,
  formatMilestoneDate,
  formatDate,
  formatDaysUntilExpiry,
  formatMetricValue,
  formatP1Quantity,
  formatWeeklySummaryPeriod,
  getDepartmentLabel,
  getDisplayName,
  getExecutiveBoundaryNote,
  getExecutiveEmptyText,
  getExecutiveStatusClassName,
  getExecutiveStatusLabel,
  getManualLabel,
  getP1ImportAlertGroups,
  getP1ItemName,
  getP1NavigationLinks,
  getPersonName,
  getRoleViewLabel,
  getSystemOperationPathSteps,
  getWeeklySummaryBoundaryNote,
  getWeeklySummaryEmptyText,
  groupExecutiveProgressCards,
  mapExecutiveRiskLevel,
  mapWeeklySummaryItemLevel,
} from "./dashboard-utils.mjs";

const LIMIT = 8;

function useDashboardResource(path) {
  const [state, setState] = useState({ data: null, error: "", loading: true });

  useEffect(() => {
    let cancelled = false;
    setState({ data: null, error: "", loading: true });

    apiRequest(path)
      .then((data) => {
        if (!cancelled) setState({ data, error: "", loading: false });
      })
      .catch((error) => {
        if (!cancelled) {
          setState({
            data: null,
            error: error.message || "数据加载失败，请稍后重试",
            loading: false,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [path]);

  return state;
}

function StatusBadge({ children, tone = "neutral" }) {
  return <span className={`status-badge ${tone}`}>{children}</span>;
}

function buildExecutiveOverviewPath({ scope, view }) {
  const params = new URLSearchParams();
  if (scope) params.set("scope", scope);
  if (view) params.set("view", view);
  const query = params.toString();
  return `/dashboard/executive-overview${query ? `?${query}` : ""}`;
}

function SummaryCards({ resource }) {
  if (resource.loading) {
    return (
      <section className="summary-grid" aria-label="首页统计加载中">
        {Array.from({ length: 10 }).map((_, index) => (
          <div className="summary-card loading-card" key={index}>
            正在加载
          </div>
        ))}
      </section>
    );
  }

  if (resource.error) {
    return <div className="summary-error">{resource.error}</div>;
  }

  return (
    <section className="summary-grid" aria-label="首页统计">
      {buildSummaryCards(resource.data).map((card) => (
        <div className="summary-card" key={card.label}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
        </div>
      ))}
    </section>
  );
}

function P1SummaryCards({ resource }) {
  if (resource.loading) {
    return (
      <section className="summary-grid" aria-label="正在读取保税收发和结余">
        {Array.from({ length: 8 }).map((_, index) => (
          <div className="summary-card loading-card" key={index}>
            正在加载
          </div>
        ))}
      </section>
    );
  }

  if (resource.error) return <div className="summary-error">{resource.error}</div>;

  return (
    <section className="summary-grid" aria-label="保税收发和结余">
      {buildP1SummaryCards(resource.data).map((card) => (
        <div className={`summary-card ${card.tone || ""}`.trim()} key={card.label}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
        </div>
      ))}
    </section>
  );
}

function QueueRecords({ queue, onFollow }) {
  const { canViewPage } = usePermissions();
  const [recordId, setRecordId] = useState("");
  const { resource, key, label, empty } = queue;
  const isRisk = key === "risks";
  if (resource.loading) return <p role="status">正在读取{label}…</p>;
  if (resource.error) return <p className="section-error" role="alert">{resource.error}</p>;
  const items = resource.data?.items || [];
  return <div className="work-queue-records">
    {items.length === 0 && <p>{empty}</p>}
    {items.map(item => <div key={item.id} className="work-queue-item">
      <div className="work-queue-record">
        <button type="button" className="queue-record-trigger" aria-haspopup="dialog"
          onClick={() => setRecordId(item.id)}><span className="work-record-title" translate="no">{item.title}</span>
          <StatusBadge tone={isRisk || key === "overdue" ? "danger" : "neutral"}>{isRisk ? item.riskLevel + "风险" : item.status}</StatusBadge>
          <span>{isRisk ? "解决期限" : "截止"} {formatDate(isRisk ? item.requiredResolutionDate : item.dueDate)}</span>
        </button>
        <RecordDialog open={recordId === item.id} title={isRisk ? "风险详情" : "任务详情"} onClose={() => setRecordId("")}>
          <h3 translate="no">{item.title}</h3>
          <dl className="detail-grid queue-record-facts">
            <div><dt>负责人</dt><dd translate="no">{getPersonName(isRisk ? item.owner : item.assignee)}</dd></div>
            <div><dt>{isRisk ? "风险类型" : "任务类型"}</dt><dd>{(isRisk ? item.riskType : item.taskType) || "未记录"}</dd></div>
            <div><dt>记录状态</dt><dd>{item.status || "未记录"}</dd></div>
            <div><dt>来源记录 ID</dt><dd translate="no">{item.id}</dd></div>
            {(isRisk ? item.description : item.remark) && <div className="work-record-description"><dt>说明</dt><dd translate="no">{isRisk ? item.description : item.remark}</dd></div>}
          </dl>
        </RecordDialog>
      </div>
      {!isRisk && item.id && canViewPage("tasks") && <a className="ds-link work-queue-open" data-task-id={item.id} aria-label={`打开任务：${item.title}`}
        href={`#/tasks?${new URLSearchParams({ taskId: item.id })}`} onClick={() => onFollow(item.id)}>打开任务</a>}
    </div>)}
    {canViewPage(isRisk ? "risks" : "tasks") && <a className="ds-link" href={isRisk ? "#/risks" : "#/tasks"}>
      {isRisk ? "进入风险事项台账" : "进入任务管理"}<ArrowUpRight aria-hidden="true" />
    </a>}
  </div>;
}

function WorkQueue({ myTasks, overdueTasks, highRisks }) {
  const { access } = usePermissions();
  const saved = readRecordWorkspace("dashboard", access.user?.id);
  const [openQueue, setOpenQueue] = useState(saved.queueDialog || "");
  const returnTask = useRef(saved.taskId);
  const queueRegion = useRef(null);
  const queues = [
    { key: "mine", label: "我的待办任务", resource: myTasks, empty: "暂无我的待办任务" },
    { key: "overdue", label: "逾期任务", resource: overdueTasks, empty: "暂无逾期任务" },
    { key: "risks", label: "高风险事项", resource: highRisks, empty: "暂无高风险事项" },
  ];
  const ready = queues.every(({resource}) => !resource.loading);
  const pageQueue = queues.find(q => q.key === saved.queue) || queues.find(q => q.resource.data?.items?.length) || queues[0];
  const activeQueue = queues.find(q => q.key === openQueue);
  useEffect(() => {
    if (!ready || !returnTask.current) return;
    const id = returnTask.current;
    returnTask.current = "";
    const links = queueRegion.current?.querySelectorAll("[data-task-id]") || [];
    Array.from(links).find(el => el.dataset.taskId === id)?.focus({preventScroll:true});
  }, [ready]);
  function rememberLink(id) {
    rememberRecordWorkspace("dashboard", access.user?.id, { queue: pageQueue.key, taskId: id, queueDialog: openQueue });
  }
  return <section ref={queueRegion} className="work-queue" aria-label="待办与异常">
    <div className="work-queue-heading"><h3>待办与异常</h3><span>每类最多显示 {LIMIT} 条</span></div>
    <div className="work-queue-choices" role="group" aria-label="选择待核对的记录">
      {queues.map(({key,label,resource}) => {
        const count = resource.loading || resource.error ? "—" : resource.data?.items?.length ?? 0;
        return <button type="button" key={key} aria-haspopup="dialog" aria-expanded={openQueue === key}
          data-attention={key !== "mine" && count > 0} onClick={() => setOpenQueue(key)}>
          <span>{label}</span><strong>{count}</strong>
        </button>;
      })}
    </div>
    <QueueRecords key={pageQueue.key} queue={pageQueue} onFollow={rememberLink} />
    <RecordDialog open={Boolean(activeQueue)} title={activeQueue?.label} onClose={() => {
      setOpenQueue(""); rememberRecordWorkspace("dashboard",access.user?.id,{queueDialog:"",taskId:""});
    }}>
      {activeQueue && <QueueRecords key={activeQueue.key} queue={activeQueue} onFollow={rememberLink} />}
    </RecordDialog>
  </section>;
}

function ManualExpiryGroups({ data }) {
  return (
    <div className="alert-groups three-columns">
      {buildManualExpiryGroups(data).map((group) => (
        <div className="alert-group" key={group.key}>
          <div className="alert-group-title">
            <strong>{group.label}</strong>
            <span>{group.items.length} 本</span>
          </div>
          {group.items.length ? (
            <div className="compact-list">
              {group.items.map((manual) => (
                <div className="compact-item" key={manual.id}>
                  <strong>{getManualLabel(manual)}</strong>
                  <span>
                    {manual.status} · {formatDate(manual.validTo)} ·{" "}
                    {formatDaysUntilExpiry(manual.daysUntilExpiry)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mini-empty">暂无</div>
          )}
        </div>
      ))}
    </div>
  );
}

function DocumentAlerts({ data }) {
  const groups = [
    { key: "notStarted", label: "未开始", items: data.notStarted || [] },
    { key: "inProgress", label: "准备中", items: data.inProgress || [] },
    { key: "needsCorrection", label: "需补正", items: data.needsCorrection || [] },
    { key: "overdue", label: "逾期未完成", items: data.overdue || [] },
  ];

  return (
    <div className="alert-groups">
      {groups.map((group) => (
        <div className="alert-group" key={group.key}>
          <div className="alert-group-title">
            <strong>{group.label}</strong>
            <span>{group.items.length} 项</span>
          </div>
          {group.items.length ? (
            <div className="compact-list">
              {group.items.map((document) => (
                <div className="compact-item" key={document.id}>
                  <strong>{document.documentName}</strong>
                  <span>
                    {document.documentCategory} · {document.responsibleDepartment} · 截止{" "}
                    {formatDate(document.deadline)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mini-empty">暂无</div>
          )}
        </div>
      ))}
    </div>
  );
}

function ConsumptionAlerts({ data }) {
  const groups = [
    { key: "pendingProcessConfirm", label: "待工艺确认", items: data.pendingProcessConfirm || [] },
    { key: "pendingCustomsConfirm", label: "待关务确认", items: data.pendingCustomsConfirm || [] },
    { key: "pendingDeclaration", label: "待申报", items: data.pendingDeclaration || [] },
    { key: "confirmedNotDeclared", label: "已确认未申报", items: data.confirmedNotDeclared || [] },
  ];

  return (
    <div className="alert-groups">
      {groups.map((group) => (
        <div className="alert-group" key={group.key}>
          <div className="alert-group-title">
            <strong>{group.label}</strong>
            <span>{group.items.length} 条</span>
          </div>
          {group.items.length ? (
            <div className="compact-list">
              {group.items.map((consumption) => (
                <div className="compact-item" key={consumption.id}>
                  <strong>
                    {getDisplayName(consumption.productItem)} / {getDisplayName(consumption.material)}
                  </strong>
                  <span>
                    版本 {consumption.declarationVersion} · 工艺{" "}
                    {consumption.processConfirmationStatus} · 关务{" "}
                    {consumption.customsConfirmationStatus}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mini-empty">暂无</div>
          )}
        </div>
      ))}
    </div>
  );
}

function P1NavigationLinks() {
  const { canViewPage } = usePermissions();
  const visibleOnPage = new Set([...processingStages.map((step) => step.route), "p1-inventory-movements"]);
  const links = getP1NavigationLinks().filter(({ hash }) => {
    const route = hash.slice(2);
    return !visibleOnPage.has(route) && canViewPage(route);
  });
  if (!links.length) return null;
  return <nav className="ds-ledger-links" aria-label="保税台账入口">
    {links.map((link) => <a key={link.hash} href={link.hash}>{link.label}<ArrowUpRight aria-hidden="true" /></a>)}
  </nav>;
}

function WeeklySummaryMetricCards({ summary, onOpenPending }) {
  const { canViewPage } = usePermissions();
  return (
    <section className="summary-grid weekly-summary-metrics" aria-label="本周总结指标">
      {buildWeeklySummaryMetricCards(summary.metrics).map(card => {
        const pending = summary.pendingItems?.find(item => item.key === card.key);
        const content = <><span>{card.label}</span><strong>{card.value == null ? "—" : formatMetricValue(card.value)}</strong></>;
        const style = `summary-card ${card.tone || ""}`.trim();
        return card.value != null && pending && canViewPage(pending.detailPage)
          ? <button className={style} key={card.key} type="button" onClick={() => onOpenPending(card.key)} aria-label={`查看${card.label} ${card.value} 项`}>{content}</button>
          : <div className={style} key={card.key}>{content}</div>;
      })}
    </section>
  );
}

function WeeklySummarySection({ emptyKey, items, title }) {
  if (!items?.length) return <div className="section-empty">{getWeeklySummaryEmptyText(emptyKey)}</div>;

  return (
    <div className="dashboard-list weekly-summary-list">
      {items.map((item) => (
        <article className="dashboard-row" key={item.key || item.title}>
          <div>
            <h4>{item.title}</h4>
            <p>{item.description}</p>
          </div>
          <div className="row-meta">
            <StatusBadge tone={mapWeeklySummaryItemLevel(item)}>{item.level || "提示"}</StatusBadge>
            {Object.prototype.hasOwnProperty.call(item, "value") ? <span>{title}：{formatMetricValue(item.value)}</span> : null}
          </div>
        </article>
      ))}
    </div>
  );
}

function WeeklySummaryPanel({ open, onClose, standalone = false }) {
  const { access } = usePermissions();
  const userId = access.user?.id;
  const [entry, setEntry] = useState(() => {
    const saved = window.history.state?.weeklyReport;
    return saved?.userId === userId ? saved : { scope: "all", roleView: "", startDate: "", endDate: "", selected: "", page: 1 };
  });
  const { scope, roleView, startDate, endDate, selected, page } = entry;
  const path = weeklyPath({ scope, roleView, startDate, endDate });
  function updateEntry(changes) {
    const next = { ...entry, ...changes, userId };
    setEntry(next);
    window.history.replaceState({ ...window.history.state, weeklyReport: next }, "");
  }
  const [refreshKey, setRefreshKey] = useState(0);
  const [resource, setResource] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    apiRequest(path).then(
      data => { if (active) setResource({ path, refreshKey, data }); },
      error => { if (active) setResource({ path, refreshKey, error: error.message || "本周总结加载失败" }); },
    );
    return () => { active = false; };
  }, [open, path, refreshKey]);
  if (!open) return null;

  const current = resource?.path === path && resource.refreshKey === refreshKey ? resource : null;
  const summary = current?.data;

  return (
    <section className="dashboard-section weekly-summary-panel" aria-label="本周总结">
      <div className="dashboard-section-header">
        <div>
          <h3>本周总结</h3>
          <p>{getWeeklySummaryBoundaryNote()}</p>
        </div>
        <div className="dashboard-actions">
          <button className="ghost-button compact" onClick={() => setRefreshKey((value) => value + 1)} type="button">
            刷新
          </button>
          {!standalone ? (
            <button className="ghost-button compact" onClick={onClose} type="button">
              收起
            </button>
          ) : null}
        </div>
      </div>

      <div className="weekly-summary-toolbar">
        <label>
          查看范围
          <select aria-label="查看范围" value={scope} onChange={(event) => updateEntry({ scope: event.target.value, page: 1 })}>
            <option value="all">全局视角</option>
            <option value="mine">我的相关</option>
          </select>
        </label>
        <label>
          角色视角
          <select aria-label="角色视角" value={roleView} onChange={(event) => updateEntry({ roleView: event.target.value, page: 1 })}>
            <option value="">按登录角色</option>
            <option value="management">管理视角</option>
            <option value="business">业务视角</option>
            <option value="customs">关务视角</option>
            <option value="warehouse">仓库视角</option>
            <option value="production">生产/工艺视角</option>
            <option value="default">综合视角</option>
          </select>
        </label>
        <label>周报起日
          <input type="date" value={startDate || summary?.period.startDate || ""} max={endDate || summary?.period.endDate}
            onChange={event => updateEntry({ startDate: event.target.value, endDate: endDate || summary?.period.endDate || "", page: 1 })} />
        </label>
        <label>周报止日
          <input type="date" value={endDate || summary?.period.endDate || ""} min={startDate || summary?.period.startDate}
            onChange={event => updateEntry({ endDate: event.target.value, startDate: startDate || summary?.period.startDate || "", page: 1 })} />
        </label>
      </div>

      {!current ? <div className="section-state">正在生成本周总结</div> : null}
      {current?.error ? <div className="section-error" role="alert">{current.error}</div> : null}

      {summary ? (
        <>
          <div className="weekly-summary-headline">
            <div>
              <span className="field-label">总结周期</span>
              <strong>{formatWeeklySummaryPeriod(summary.period)}</strong>
            </div>
            <StatusBadge tone="warning">{getRoleViewLabel(summary.roleView)}</StatusBadge>
            <p>{summary.headline}</p>
            {scope === "mine" && <p>业务异常提醒涵盖所有人。个人待办只列出分给你的事项。</p>}
          </div>

          <WeeklySummaryMetricCards summary={summary} onOpenPending={key => {
            updateEntry({ selected: key, page: 1 });
          }} />
          <WeeklyPendingQueue summary={summary} selected={selected} page={page || 1}
            onSelect={key => updateEntry({ selected: key, page: 1 })}
            onPage={number => updateEntry({ page: number })} onRefresh={() => setRefreshKey(value => value + 1)} />

          <div className="weekly-summary-grid">
            <div className="weekly-summary-card">
              <h4>本周进展</h4>
              <WeeklySummarySection emptyKey="progressSummary" items={summary.progressSummary || []} title="数量" />
            </div>
            <div className="weekly-summary-card">
              <h4>关键动作</h4>
              <WeeklySummarySection emptyKey="keyActions" items={summary.keyActions || []} title="次数" />
            </div>
            <div className="weekly-summary-card">
              <h4>风险摘要</h4>
              {scope === "mine" && <p className="weekly-pending-note">系统提醒统计所有业务，人工登记的风险和受阻事项只统计你负责的部分。</p>}
              <WeeklySummarySection emptyKey="riskSummary" items={summary.riskSummary || []} title="数量" />
            </div>
            <div className="weekly-summary-card wide-weekly-summary-card">
              <h4>下一步建议</h4>
              <WeeklySummarySection emptyKey="nextActions" items={summary.nextActions || []} title="建议" />
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function getExecutiveTone(status) {
  const className = getExecutiveStatusClassName(status);
  if (className === "normal") return "success";
  return className === "neutral" ? "neutral" : className;
}

function ExecutiveMetricCards({ items }) {
  if (!items?.length) return <div className="section-empty">暂无关键指标</div>;

  return (
    <section className="summary-grid executive-metric-grid" aria-label="领导驾驶舱关键指标">
      {items.map((card) => (
        <div className={`summary-card ${card.level || ""}`.trim()} key={card.key || card.label}>
          <span>{card.label}</span>
          <strong>{formatExecutiveMetricValue(card.value, card.unit || "")}</strong>
          {card.description ? <small>{card.description}</small> : null}
        </div>
      ))}
    </section>
  );
}

function ExecutiveProgressCards({ progress }) {
  return (
    <div className="executive-progress-grid">
      {groupExecutiveProgressCards(progress).map((card) => (
        <article className="executive-progress-card" key={card.key}>
          <h4>{card.label}</h4>
          <div className="executive-progress-metrics">
            {card.metrics.length ? (
              card.metrics.map((metric) => (
                <div className="executive-progress-metric" key={metric.key || metric.label}>
                  <span>{metric.label}</span>
                  <strong>{formatExecutiveMetricValue(metric.value, metric.unit || "")}</strong>
                </div>
              ))
            ) : (
              <div className="section-empty">暂无阶段数据</div>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

function ExecutiveIssueDescription({ description, source }) {
  if (source !== "卡点管理") return <p>{description}</p>;
  const parts = /^(.*?) 截止：(.*?)，责任人：(.*?)。$/u.exec(description);
  if (!parts) return <p>{description}</p>;
  const [, reasons, deadline, owner] = parts;
  return <p>
    {reasons.split("；").map((reason, index) => <span key={index}>{index > 0 && " · "}<span>{reason}</span></span>)}
    {" "}<span>截止日期</span>{" "}<span>{deadline}</span>{" · "}<span>责任人</span>{" "}
    {owner === "责任不清" ? <span>{owner}</span> : <span translate="no">{owner}</span>}
  </p>;
}

function ExecutiveIssues({ title, emptyKey, items = [] }) {
  return (
    <section className="executive-review-section" aria-label={title}>
      <header className="executive-review-heading">
        <h4>{title}</h4><span>显示 {items.length} 项</span>
      </header>
      {items.length ? (
        <ul className="executive-issues" data-group={emptyKey}>
          {items.map((item, index) => (
            <li key={item.key || `${item.title}-${index}`} data-tone={mapExecutiveRiskLevel(item)}>
              <div className="executive-issue-heading">
                <h5>{item.title}</h5>
                {(item.level || item.riskLevel) && <StatusBadge tone={mapExecutiveRiskLevel(item)}>{item.level || item.riskLevel}</StatusBadge>}
              </div>
              {item.description && <ExecutiveIssueDescription description={item.description} source={item.source} />}
              {item.suggestion && <p><strong>建议</strong> {item.suggestion}</p>}
              {(item.department || item.source) && <footer>{item.department && <span>{item.department}</span>}{item.department && item.source && " · "}{item.source && <span>{item.source}</span>}</footer>}
            </li>
          ))}
        </ul>
      ) : <p className="executive-review-empty">{getExecutiveEmptyText(emptyKey)}</p>}
    </section>
  );
}

function ExecutiveDepartmentTodos({ items }) {
  if (!items?.length) return <div className="section-empty">{getExecutiveEmptyText("departmentTodos")}</div>;

  return (
    <div className="executive-department-grid">
      {items.map((item) => (
        <article className="executive-department-card" key={item.key || item.department}>
          <div className="executive-department-title">
            <h4>{item.department || getDepartmentLabel(item.key)}</h4>
            <StatusBadge tone={item.highPriorityCount > 0 ? "danger" : item.todoCount > 0 ? "warning" : "neutral"}>
              {item.todoCount || 0} 项
            </StatusBadge>
          </div>
          <p>
            高优先级 {formatExecutiveMetricValue(item.highPriorityCount)} · 逾期{" "}
            {formatExecutiveMetricValue(item.overdueCount)}
          </p>
          <div className="compact-list">
            {(item.examples || []).slice(0, 3).map((example) => (
              <div className="compact-item" key={example}>
                <span>{example}</span>
              </div>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

function ExecutiveMilestones({ items }) {
  if (!items?.length) return <div className="section-empty">{getExecutiveEmptyText("recentMilestones")}</div>;

  return (
    <div className="dashboard-list executive-list">
      {items.map((item, index) => (
        <article className="dashboard-row" key={`${item.type}-${item.sourceNo || index}`}>
          <div>
            <h4>{item.title}</h4>
            <p>
              {item.sourceModule || "-"} · {item.sourceNo || "-"}
            </p>
          </div>
          <div className="row-meta">
            <StatusBadge>{item.type}</StatusBadge>
            {item.quantityInfo ? <span>{item.quantityInfo}</span> : null}
            <span>{formatMilestoneDate(item.occurredAt)}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

function ExecutiveDashboardPanel({ open, onClose, standalone = false }) {
  const [scope, setScope] = useState("all");
  const [view, setView] = useState("management");
  const [refreshKey, setRefreshKey] = useState(0);
  const [resource, setResource] = useState({ data: null, error: "", loading: false });

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setResource((current) => ({ ...current, error: "", loading: true }));

    apiRequest(buildExecutiveOverviewPath({ scope, view }))
      .then((data) => {
        if (!cancelled) setResource({ data, error: "", loading: false });
      })
      .catch((error) => {
        if (!cancelled) setResource({ data: null, error: error.message || "领导驾驶舱加载失败", loading: false });
      });

    return () => {
      cancelled = true;
    };
  }, [open, scope, view, refreshKey]);

  if (!open) return null;

  const overview = resource.data;

  return (
    <section className="dashboard-section executive-dashboard-panel" aria-label="领导驾驶舱">
      <div className="dashboard-section-header">
        <div>
          <h3>领导驾驶舱</h3>
          <p>{getExecutiveBoundaryNote()}</p>
        </div>
        <div className="dashboard-actions">
          <button className="ghost-button compact" onClick={() => setRefreshKey((value) => value + 1)} type="button">
            刷新
          </button>
          {!standalone ? (
            <button className="ghost-button compact" onClick={onClose} type="button">
              收起
            </button>
          ) : null}
        </div>
      </div>

      <div className="weekly-summary-toolbar">
        <label>
          查看范围
          <select value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="all">全局视角</option>
            <option value="mine">我的相关</option>
          </select>
        </label>
        <label>
          管理视角
          <select value={view} onChange={(event) => setView(event.target.value)}>
            <option value="management">管理视角</option>
            <option value="customs">关务视角</option>
            <option value="business">业务视角</option>
            <option value="default">综合视角</option>
          </select>
        </label>
      </div>

      {resource.loading ? <div className="section-state">正在生成领导驾驶舱</div> : null}
      {resource.error ? <div className="section-error">{resource.error}</div> : null}

      {overview ? (
        <>
          <div className="executive-headline-card">
            <div>
              <span className="field-label">一句话管理结论</span>
              <p>{overview.headline}</p>
            </div>
            <div className="executive-status-summary">
              <StatusBadge tone={getExecutiveTone(overview.overallStatus)}>
                {getExecutiveStatusLabel(overview.overallStatus)}
              </StatusBadge>
              <span>{(overview.overallStatus?.reason || "-").split("，").map((reason, index) => <span key={index}>{index > 0 && " · "}<span>{reason}</span></span>)}</span>
            </div>
          </div>

          <ExecutiveMetricCards items={overview.keyMetrics || []} />

          <div className="executive-section">
            <h4>各环节进度</h4>
            <ExecutiveProgressCards progress={overview.progress || {}} />
          </div>

          <div className="executive-review">
            <ExecutiveIssues title="风险重点" emptyKey="riskHighlights" items={overview.riskHighlights} />
            <ExecutiveIssues title="当前卡点" emptyKey="bottlenecks" items={overview.bottlenecks} />
            <section className="executive-review-section">
              <h4>下一步重点</h4>
              {overview.nextFocus?.length ? <ul className="executive-next-focus">{overview.nextFocus.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="executive-review-empty">{getExecutiveEmptyText("nextFocus")}</p>}
            </section>
            <section className="executive-review-section">
              <h4>最近里程碑</h4>
              <ExecutiveMilestones items={overview.recentMilestones || []} />
            </section>
            <section className="executive-review-section">
              <h4>部门待办</h4>
              <ExecutiveDepartmentTodos items={overview.departmentTodos || []} />
            </section>
          </div>

          <div className="section-note">分别检查有没有手册、进口入库、外发、生产、成品出库、任务或风险记录，以及能否查询提醒。</div>
        </>
      ) : null}
    </section>
  );
}

function SystemOperationPath() {
  return (
    <section className="dashboard-section operation-path-section">
      <div className="dashboard-section-header">
        <div>
          <h3>系统推荐操作路径</h3>
          <p>按业务主线使用系统，先建档和备案，再处理进口入库与数量结果。</p>
        </div>
      </div>
      <div className="operation-path-grid">
        {getSystemOperationPathSteps().map((step, index) => (
          <article className="operation-path-step" key={step.title}>
            <span>{index + 1}</span>
            <div>
              <h4>{step.title}</h4>
              <p>{step.description}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="section-note">{SYSTEM_OPERATION_PATH_BOUNDARY_TEXT}</div>
    </section>
  );
}

function P1ImportAlerts({ data }) {
  return (
    <div className="alert-groups">
      {getP1ImportAlertGroups(data).map((group) => (
        <div className="alert-group" key={group.key}>
          <div className="alert-group-title">
            <strong>{group.label}</strong>
            <span>{group.items.length} 批</span>
          </div>
          {group.items.length ? (
            <div className="compact-list">
              {group.items.map((batch) => (
                <div className="compact-item" key={batch.id}>
                  <strong>{batch.importBatchNo}</strong>
                  <span>
                    {getManualLabel(batch.manual)} · {getP1ItemName(batch)} · {batch.supplierName || "-"} ·{" "}
                    {batch.inboundStatus}
                  </span>
                  <span>
                    入库 {formatP1Quantity(batch.inboundQuantity, batch.unit)} / 报关{" "}
                    {formatP1Quantity(batch.declaredQuantity, batch.unit)} · 预计到货{" "}
                    {formatDate(batch.expectedArrivalAt)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mini-empty">暂无数据</div>
          )}
        </div>
      ))}
    </div>
  );
}

function P1BalanceAlerts({ items }) {
  if (!items?.length) return <div className="section-empty">暂无数据</div>;

  return (
    <div className="dashboard-list">
      {items.map((item) => (
        <article className="dashboard-row" key={item.id}>
          <div>
            <h4>{getP1ItemName(item)}</h4>
            <p>
              {getManualLabel(item.manual)} · {item.balanceDirection === "import_material" ? "进口料件余额" : "出口成品余额"}
            </p>
          </div>
          <div className="row-meta">
            <StatusBadge tone={item.balanceStatus === "超量" ? "danger" : "warning"}>{item.balanceStatus}</StatusBadge>
            {!item.registeredUnit && <small>单位待核</small>}
            <span>当前库存 {formatP1Quantity(item.currentStockQuantity, item.registeredUnit)}</span>
            <span>剩余 {formatP1Quantity(item.remainingQuantity, item.registeredUnit)}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

const processingStages = [
  { label: "硫酸镍", step: "原料进口", route: "p1-import-batches", action: "查看进口批次", Icon: Warehouse },
  { label: "前驱体", step: "委外加工", route: "p1-outsourcing-orders", action: "查看外发加工", Icon: Factory },
  { label: "三元正极", step: "本厂生产", route: "p1-production-records", action: "查看生产投入产出", Icon: Layers3 },
];

function MaterialRoute() {
  const { canViewPage } = usePermissions();
  return <section className="ds-route" aria-label="材料加工路径">
    <h3>材料加工路径</h3>
    <ol>{processingStages.map(({ label, step, route, action, Icon }) => {
      const content = <><Icon aria-hidden="true" /><strong>{label}</strong><small>{step}</small></>;
      return <li key={route}>{canViewPage(route)
        ? <a href={`#/${route}`} aria-label={action} title={action}>{content}</a> : <div>{content}</div>}</li>;
    })}</ol>
  </section>;
}

function LedgerSnapshot({ resource }) {
  const fields = [
    { label: "待入库批次", key: "importPendingInboundCount", unit: "批" },
    { label: "余额异常", key: "manualBalanceAbnormalCount", unit: "项" },
    { label: "近 7 天库存流水", key: "recentInventoryMovementCount", unit: "条" },
  ];
  const generatedAt = formatDate(resource.data?.generatedAt);
  return <section className="ds-book" aria-label="保税账面">
    <div className="ds-book-heading"><h3>保税账面</h3>{generatedAt !== "-" && <time className="ds-freshness" dateTime={generatedAt}>{generatedAt}</time>}</div>
    {resource.loading ? <p className="ds-empty" role="status">正在读取台账…</p> : resource.error ? <p className="ds-error">{resource.error}</p> :
      <dl>{fields.map(({label, key, unit}) => {
        const value = resource.data?.[key];
        return <div key={key}><dt>{label}</dt><dd>{Number.isFinite(value) ? formatMetricValue(value) : "—"}<small>{unit}</small></dd></div>;
      })}</dl>}
    <P1NavigationLinks />
  </section>;
}

function MovementRows({ rows }) {
  return <ul className="ds-feed-list">{rows.map((row) => {
    const outgoing = row.direction === "减少";
    const Icon = outgoing ? ArrowUpRight : row.direction === "增加" ? ArrowDownLeft : PackageCheck;
    return <li key={row.id} data-out={outgoing}>
      <Icon aria-hidden="true" />
      <div><strong>{getP1ItemName(row)} · {row.movementType || "类型待核"}</strong>
        <small>{row.movementNo} · {row.sourceNo ? `来源 ${row.sourceNo}` : getManualLabel(row.manual)}</small></div>
      <div><strong className="ds-flow-unit">{row.direction || "方向待核"} {formatP1Quantity(row.quantity, row.unit)}</strong>
        <small>{row.status || "状态待核"} · {formatDate(row.movementAt)}</small></div>
    </li>;
  })}</ul>;
}

function MovementFeed({ resource }) {
  const { canViewPage } = usePermissions();
  const rows = resource.data?.items || [];
  return <section className="ds-feed" aria-label="最近库存流水">
    <header className="ds-section-heading"><h3>最近库存流水</h3>
      {canViewPage("p1-inventory-movements") && <a className="ds-link" href="#/p1-inventory-movements">查看库存流水<ArrowUpRight aria-hidden="true" /></a>}
    </header>
    {resource.loading ? <p className="ds-empty" role="status">正在读取流水…</p> : resource.error ? <p className="ds-error">{resource.error}</p> :
      !rows.length ? <p className="ds-empty">暂无有效库存流水。</p> : <><MovementRows rows={rows.slice(0,3)} />
        {rows.length > 3 && <details className="ds-rest"><summary>其余 {rows.length - 3} 条流水</summary><MovementRows rows={rows.slice(3)} /></details>}</>}
  </section>;
}

function MonitorRow({ title, resource, empty, children }) {
  const data = resource.data;
  const groups = Object.values(data || {}).filter(Array.isArray);
  const count = Number.isFinite(data?.total) ? data.total : new Set(groups.flatMap((rows) => rows.map((item) => item?.id).filter(Boolean))).size;
  return <details className="ds-monitor-row">
    <summary>{title}<span>{resource.loading ? "读取中" : resource.error ? "读取失败" : `${count} 项`}<ChevronRight aria-hidden="true" /></span></summary>
    {resource.loading ? <p className="ds-empty">正在读取…</p> : resource.error ? <p className="ds-error">{resource.error}</p> :
      count ? children : <p className="ds-empty">{empty}</p>}
  </details>;
}

function DashboardHome() {
  const { canViewPage } = usePermissions();
  const [weeklySummaryOpen, setWeeklySummaryOpen] = useState(false);
  const [executiveOpen, setExecutiveOpen] = useState(false);
  const summary = useDashboardResource("/dashboard/summary");
  const p1Summary = useDashboardResource("/dashboard/p1-summary");
  const p1ImportAlerts = useDashboardResource(`/dashboard/p1-import-alerts?limit=${LIMIT}`);
  const p1BalanceAlerts = useDashboardResource(`/dashboard/p1-balance-alerts?limit=${LIMIT}`);
  const p1RecentInventoryMovements = useDashboardResource("/dashboard/p1-recent-inventory-movements?limit=10");
  const myTasks = useDashboardResource(`/dashboard/my-tasks?limit=${LIMIT}`);
  const overdueTasks = useDashboardResource(`/dashboard/overdue-tasks?limit=${LIMIT}`);
  const highRisks = useDashboardResource(`/dashboard/high-risks?limit=${LIMIT}`);
  const manualExpiryAlerts = useDashboardResource("/dashboard/manual-expiry-alerts");
  const documentAlerts = useDashboardResource(`/dashboard/document-alerts?limit=${LIMIT}`);
  const consumptionAlerts = useDashboardResource(`/dashboard/consumption-alerts?limit=${LIMIT}`);

  function openReport(kind) {
    if (kind === "weekly") setWeeklySummaryOpen(true);
    else setExecutiveOpen(true);
  }
  return (
    <div className="dashboard-page operations-home studio-home">
      <header className="ds-hero">
        <div className="ds-masthead">
          <span className="ds-context">三元正极材料 · 加工贸易</span>
          <h2>首页工作台</h2>
          <div className="ds-reports">
            {canViewPage("consumptions") && <a href="#/consumptions">查看单耗台账<ArrowUpRight aria-hidden="true" /></a>}
            {canViewPage("weekly-summary") && <button type="button" id="ds-weekly-trigger" aria-haspopup="dialog" aria-expanded={weeklySummaryOpen} onClick={() => openReport("weekly")}>查看本周总结<ArrowRight aria-hidden="true" /></button>}
            {canViewPage("executive-dashboard") && <button type="button" id="ds-executive-trigger" aria-haspopup="dialog" aria-expanded={executiveOpen} onClick={() => openReport("executive")}>查看领导驾驶舱<ArrowRight aria-hidden="true" /></button>}
          </div>
        </div>
        <MaterialRoute />
      </header>

      <RecordDialog open={weeklySummaryOpen} title="本周总结" onClose={() => setWeeklySummaryOpen(false)}>
        <WeeklySummaryPanel open standalone />
      </RecordDialog>
      <RecordDialog open={executiveOpen} title="领导驾驶舱" onClose={() => setExecutiveOpen(false)}>
        <ExecutiveDashboardPanel open standalone />
      </RecordDialog>

      <div className="ds-main">
        <WorkQueue myTasks={myTasks} overdueTasks={overdueTasks} highRisks={highRisks} />
        <LedgerSnapshot resource={p1Summary} />
      </div>
      <div className="ds-secondary">
        <MovementFeed resource={p1RecentInventoryMovements} />
        <section className="ds-monitor" aria-label="业务提醒">
          <header><h3>业务提醒</h3></header>
          <MonitorRow title="进口入库提醒" resource={p1ImportAlerts} empty="暂无待入库、部分入库或到货逾期的批次。">
            <P1ImportAlerts data={p1ImportAlerts.data || {}} />
          </MonitorRow>
          <MonitorRow title="手册余额异常提醒" resource={p1BalanceAlerts} empty="暂无接近用完、超量或待核对的余额项。">
            <P1BalanceAlerts items={p1BalanceAlerts.data?.items || []} />
          </MonitorRow>
          <MonitorRow title="手册到期提醒" resource={manualExpiryAlerts} empty="未来 90 天内暂无手册到期。">
            <ManualExpiryGroups data={manualExpiryAlerts.data || {}} />
          </MonitorRow>
          <MonitorRow title="资料提醒" resource={documentAlerts} empty="暂无待准备、补正或逾期资料。">
            <DocumentAlerts data={documentAlerts.data || {}} />
          </MonitorRow>
          <MonitorRow title="单耗提醒" resource={consumptionAlerts} empty="暂无待确认或待申报的单耗。">
            <ConsumptionAlerts data={consumptionAlerts.data || {}} />
          </MonitorRow>
        </section>
      </div>

      <div className="ds-foot">
        <details className="operational-guide operations-overview">
          <summary>业务概况</summary>
          <SummaryCards resource={summary} />
          <h3>保税原料收发和结余提醒</h3><P1SummaryCards resource={p1Summary} />
          <p>{P1_DASHBOARD_BOUNDARY_TEXT}</p>
        </details>
        <details className="operational-guide"><summary>业务操作路径</summary><SystemOperationPath /></details>
        <OperationalGuide content={pageGuideContent.dashboard} title="工作台数据说明" />
      </div>
    </div>
  );
}

function DashboardStandaloneView({ view }) {
  const weekly = view === "weekly";
  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <p className="eyebrow">{weekly ? "周管理" : "管理驾驶舱"}</p>
        <h2>{weekly ? "本周总结" : "领导驾驶舱"}</h2>
      </div>
      {weekly ? (
        <WeeklySummaryPanel open standalone />
      ) : (
        <ExecutiveDashboardPanel open standalone />
      )}
    </div>
  );
}

export default function DashboardPage({ view = "home" }) {
  if (view === "weekly" || view === "executive") {
    return <DashboardStandaloneView view={view} />;
  }
  return <DashboardHome />;
}
