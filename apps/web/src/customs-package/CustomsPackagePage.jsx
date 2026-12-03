import { ShipmentSourceDialog } from "../export/ExportBatchManagementPage";
import { getShipmentCopy } from "../export/shipment-copy.mjs";
import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import { readRecordWorkspace, rememberRecordWorkspace } from "../navigation/record-workspace.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import { apiRequest } from "../api";
import { getActionButtonClassName } from "../actions/action-style-utils.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { navigateTo, routeWithManualScope } from "../navigation";
import {
  CUSTOMS_PACKAGE_BOUNDARY_NOTE,
  CUSTOMS_PACKAGE_EMPTY_TEXT,
  buildCustomsPackageSummaryCards,
  calculateCompleteness,
  formatPackageDate,
  getCustomsPackageLinkConfig,
  getCustomsPackageStatusClass,
  getCustomsPackageStatusLabel,
} from "./customs-package-utils.mjs";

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
    <option key={option.id} value={option.id}>
      {getLabel(option)}
    </option>
  ));
}

function SummaryCards({ summary }) {
  return (
    <section className="summary-grid" aria-label="海关资料包汇总">
      {buildCustomsPackageSummaryCards(summary).map((card) => (
        <article className={`summary-card ${card.tone ? `summary-card-${card.tone}` : ""}`} key={card.key}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
        </article>
      ))}
    </section>
  );
}

function ExportTicketLink({ id, shipmentKind, location = "record" }) {
  const { access, canViewPage } = usePermissions();
  const [open, setOpen] = useState(false);
  if (!id || !canViewPage("p1-export-batches")) return null;
  const focusKey = `${location}:${id}`;
  const href = `#/p1-export-batches?${new URLSearchParams({ exportBatchId: id })}`;
  function openHere(event) {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    setOpen(true);
  }
  return <>
    <a className="link-button" data-ticket-focus={focusKey} href={href} onClick={openHere}
      aria-haspopup="dialog" aria-expanded={open}>{getShipmentCopy(shipmentKind).link}</a>
    {open && <ShipmentSourceDialog id={id} shipmentKind={shipmentKind} href={href} onClose={() => setOpen(false)}
      onOpenLedger={() => rememberRecordWorkspace("customs-package", access.user?.id, { focusKey })} />}
  </>;
}

function MessageList({ emptyText, items, location = "section" }) {
  if (!items?.length) return <p className="muted-text">{emptyText}</p>;
  return (
    <ul className="compact-list">
      {items.map((item) => (
        <li key={item.id || item.message}>
          <span className={item.level === "高" ? "status-badge danger" : "status-badge warning"}>{item.level || "提示"}</span>
          <span>{item.message}</span>
          {item.exportBatchId && <ExportTicketLink id={item.exportBatchId} shipmentKind={item.shipmentKind} location={location + ":" + (item.id || item.message)} />}
        </li>
      ))}
    </ul>
  );
}

function AttachmentTable({ attachments }) {
  if (!attachments?.length) return <p className="muted-text">暂无关联资料台账。</p>;
  return (
    <ResponsiveRecordTable
      label="关联资料台账"
      columns={["资料名称", "分类", "版本", "正式版", "提交海关", "提交日期"]}
    >
      {attachments.map((attachment) => (
        <tr role="row" key={attachment.id}>
          <RecordCell label="资料名称">{attachment.fileName}</RecordCell>
          <RecordCell label="分类">{attachment.fileCategory}</RecordCell>
          <RecordCell label="版本">{display(attachment.fileVersion)}</RecordCell>
          <RecordCell label="正式版">{attachment.isOfficial ? "是" : "否"}</RecordCell>
          <RecordCell label="提交海关">{attachment.submittedToCustoms ? "是" : "否"}</RecordCell>
          <RecordCell label="提交日期">{formatPackageDate(attachment.submittedAt)}</RecordCell>
        </tr>
      ))}
    </ResponsiveRecordTable>
  );
}

function RecordList({ records, sectionKey }) {
  if (!records?.length) return <p className="muted-text">暂无来源业务记录。</p>;
  return (
    <div className="customs-package-records">
      {records.map((record) => (
        <article className="mini-card" key={record.id || record.title}>
          <div>
            <strong>{record.title}</strong>
            {sectionKey === "export" && <span className="status-badge">{getShipmentCopy(record.shipmentKind).label}</span>}
            <p>{record.description}</p>
          </div>
          <span className="status-badge">{record.status}</span>
          <small>{record.quantityInfo}</small>
          {sectionKey === "export" && <ExportTicketLink id={record.id} shipmentKind={record.shipmentKind} />}
          {typeof record.hasFormalEvidence === "boolean" && (
            <small>{record.evidenceExempt ? "本记录免核附件" : record.hasFormalEvidence ? "已关联正式版依据" : "待关联正式版依据"}</small>
          )}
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
        const config = getCustomsPackageLinkConfig(link.route);
        return (
          <button className="ghost-button compact" key={`${config.route}-${config.label}`} onClick={() => navigateTo(routeWithManualScope(config.route, manualId))} type="button">
            {link.label || config.label}
          </button>
        );
      })}
    </div>
  );
}

const evidenceUnits = { export: "个适用批次", consumption: "条适用单耗记录", production: "条适用生产记录" };

function PackageSection({ section, manualId }) {
  const completeness = calculateCompleteness([section]);
  const coverage = section.evidenceCoverage;
  return (
    <section className="module-surface customs-package-section">
      <div className="section-title-row">
        <div>
          <h3>{section.title}</h3>
          <p className="muted-text">{coverage
            ? `正式版依据已关联 ${coverage.covered} / ${coverage.applicable} ${evidenceUnits[section.key]}`
            : `分区完整度参考 ${completeness.percent}%`}</p>
        </div>
        <span className={getCustomsPackageStatusClass(section.status)}>{getCustomsPackageStatusLabel(section.status)}</span>
      </div>
      <RecordList records={section.records} sectionKey={section.key} />
      <div className="two-column-grid">
        <div>
          <h4>缺失提示</h4>
          <MessageList emptyText="暂无明显缺失提示。" items={section.missingItems} />
        </div>
        <div>
          <h4>风险提示</h4>
          <MessageList emptyText="暂无明显风险提示。" items={section.riskTips} />
        </div>
      </div>
      <h4>关联资料</h4>
      <AttachmentTable attachments={section.attachments} />
      <LinkButtons links={section.links} manualId={manualId} />
    </section>
  );
}

export default function CustomsPackagePage({ initialManualId = "" }) {
  const [manuals, setManuals] = useState([]);
  const [projects, setProjects] = useState([]);
  const { access } = usePermissions();
  const [saved] = useState(() => readRecordWorkspace("customs-package", access.user?.id));
  const returnFocus = useRef(saved.focusKey);
  const [filters, setFilters] = useState(saved.filters || {
    manualId: initialManualId,
    projectId: "",
    onlyOfficial: false,
    onlySubmittedToCustoms: false,
  });
  const [packageData, setPackageData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [resultView, setResultView] = useState("page");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const activeRequest = useRef(0);

  useEffect(() => {
    let cancelled = false;
    if (filters.manualId) void loadPackage();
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

  useEffect(() => {
    if (!packageData || !returnFocus.current) return;
    const link = Array.from(document.querySelectorAll("[data-ticket-focus]")).find(el => el.dataset.ticketFocus === returnFocus.current);
    returnFocus.current = "";
    link?.focus();
  }, [packageData]);

  const selectedManual = useMemo(
    () => manuals.find((manual) => manual.id === filters.manualId) || null,
    [filters.manualId, manuals],
  );

  async function loadPackage(nextFilters = filters) {
    const request = ++activeRequest.current;
    rememberRecordWorkspace("customs-package", access.user?.id, { filters: nextFilters });
    setPackageData(null);
    setError("");
    if (!nextFilters.manualId) {
      setLoading(false);
      setMessage(CUSTOMS_PACKAGE_EMPTY_TEXT);
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const query = buildQueryString({
        manualId: nextFilters.manualId,
        projectId: nextFilters.projectId,
        onlyOfficial: nextFilters.onlyOfficial ? "true" : "",
        onlySubmittedToCustoms: nextFilters.onlySubmittedToCustoms ? "true" : "",
      });
      const data = await apiRequest(`/p1/customs-package${query}`);
      if (request !== activeRequest.current) return;
      setPackageData(data);
      setMessage("海关资料包已刷新");
    } catch (loadError) {
      if (request === activeRequest.current) setError(loadError.message || "海关资料包加载失败");
    } finally {
      if (request === activeRequest.current) setLoading(false);
    }
  }

  function updateFilter(field, value) {
    activeRequest.current += 1;
    setPackageData(null);
    setError("");
    setMessage("");
    setLoading(false);
    const next = { ...filters, [field]: value };
    if (field === "manualId") {
      const manual = manuals.find((item) => item.id === value);
      next.projectId = manual?.projectId || "";
    }
    setFilters(next);
    rememberRecordWorkspace("customs-package", access.user?.id, { filters: next, focusKey: "" });
  }

  const pageCompleteness = packageData ? calculateCompleteness(packageData.sections || []) : null;

  const result = packageData && (
    <>
      <section className="module-surface">
        <div className="section-title-row">
          <div>
            <h3>{packageData.manual?.manualNo || selectedManual?.manualNo || "海关资料包"}</h3>
            <p className="muted-text">
              资料完整度：{packageData.summary?.completenessPercent ?? pageCompleteness?.percent ?? 0}%。
              {packageData.summary?.completenessNote || pageCompleteness?.note}
            </p>
          </div>
          <span className="status-badge warning">{packageData.summary?.manualExpiringStatus || "手册状态待核对"}</span>
        </div>
        <SummaryCards summary={packageData.summary} />
        <div className="two-column-grid">
          <div>
            <h4>资料缺失提示</h4>
            <MessageList emptyText="暂无资料缺失提示。" items={packageData.missingItems} location="summary" />
          </div>
          <div>
            <h4>风险提示</h4>
            <MessageList emptyText="暂无风险提示。" items={packageData.riskTips} location="summaryRisk" />
          </div>
        </div>
        <LinkButtons links={packageData.relatedLinks} manualId={filters.manualId} />
      </section>

      {(packageData.sections || []).map((section) => (
        <PackageSection key={section.key} section={section} manualId={filters.manualId} />
      ))}
    </>
  );

  return (
    <section className="page-section customs-dossier">
      <div className="page-heading">
        <p className="eyebrow">资料包汇总 / 海关视角资料索引</p>
        <h2>海关资料包</h2>
        <p>
          按手册汇总资料库、手册资料、单耗、外发、生产、出口、业务异常提醒、任务和风险，帮助内部核对资料是否齐全。
        </p>
      </div>

      <section className="module-surface">
        <div className="filters-grid">
          <label>
            选择手册
            <select value={filters.manualId} onChange={(event) => updateFilter("manualId", event.target.value)}>
              <option value="">请选择</option>
              <OptionList options={manuals} getLabel={(manual) => `${manual.manualNo}｜${manual.status || "-"}`} />
            </select>
          </label>
          <label>
            项目筛选
            <select value={filters.projectId} onChange={(event) => updateFilter("projectId", event.target.value)}>
              <option value="">全部项目</option>
              <OptionList options={projects} getLabel={(project) => `${project.projectCode || project.code || "-"}｜${project.projectName || project.name || "-"}`} />
            </select>
          </label>
          <label className="checkbox-field">
            <input
              checked={filters.onlyOfficial}
              onChange={(event) => updateFilter("onlyOfficial", event.target.checked)}
              type="checkbox"
            />
            仅看正式版资料
          </label>
          <label className="checkbox-field">
            <input
              checked={filters.onlySubmittedToCustoms}
              onChange={(event) => updateFilter("onlySubmittedToCustoms", event.target.checked)}
              type="checkbox"
            />
            仅看已提交海关资料
          </label>
        </div>
        <div className="dashboard-actions">
          <button className={`primary-button ${getActionButtonClassName("refresh")}`} disabled={loading || !filters.manualId} onClick={() => { setResultView("dialog"); loadPackage(); }} type="button">
            {loading ? "加载中" : "查看资料包"}
          </button>
          <button className={`ghost-button ${getActionButtonClassName("viewDetail")}`} onClick={() => navigateTo("attachments")} type="button">
            进入资料库 / 附件中心
          </button>
          <button className={`ghost-button ${getActionButtonClassName("viewDetail")}`} onClick={() => navigateTo("p1-alerts")} type="button">
            查看业务异常提醒
          </button>
        </div>
        <StatusText error={error} message={message} />
      </section>

      {!filters.manualId ? (
        <section className="empty-state">{CUSTOMS_PACKAGE_EMPTY_TEXT}</section>
      ) : null}

      {resultView === "page" && result}
      <RecordDialog open={resultView === "dialog"} title="海关资料包" onClose={() => setResultView("closed")}>
        {loading ? <div role="status" className="section-state">加载中</div> : null}
        <StatusText error={error} />
        {result}
      </RecordDialog>

      <section className="module-surface">
        <h3>边界说明</h3>
        <p>{packageData?.boundaryNote || CUSTOMS_PACKAGE_BOUNDARY_NOTE}</p>
      </section>
      <PageGuide {...pageGuideContent.customsPackage} />
    </section>
  );
}
