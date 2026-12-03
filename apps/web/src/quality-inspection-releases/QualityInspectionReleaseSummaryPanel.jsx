import { useEffect, useRef, useState } from "react";
import { navigateTo } from "../navigation";
import { usePermissions } from "../permissions/PermissionContext";
import {
  getQualityInspectionReleaseSummary,
  listQualityInspectionReleases,
} from "./quality-inspection-release-api.mjs";
import {
  displayReleaseValue,
  getReleaseBadgeClass,
  getReleaseTypeLabel,
} from "./quality-inspection-release-options.mjs";
import { formatReleaseDate, getValidityLabel } from "./quality-inspection-release-form-utils.mjs";
import {
  buildQualityInspectionReleaseLedgerRoute,
  displayReleaseSummaryValue,
  loadAllQualityInspectionReleases,
  normalizeReleasePanelSummary,
  selectCurrentQualityInspectionRelease,
  sortQualityInspectionReleasesForDisplay,
} from "./quality-inspection-release-summary-utils.mjs";

const CONTEXT_CONFIG = {
  qualityInspectionReport: {
    emptyText: "当前质检报告暂无质量放行记录。",
    filterKey: "qualityInspectionReportId",
    historyTitle: "同报告放行历史",
    title: "质量放行摘要",
  },
  importBatch: {
    emptyText: "当前进口批次暂无 IQC 放行记录。",
    filterKey: "importBatchId",
    title: "IQC 放行摘要",
  },
  salesOrderExportRoute: {
    emptyText: "当前出口路径暂无 OQC 放行记录。",
    filterKey: "salesOrderExportRouteId",
    title: "OQC 放行摘要",
  },
  exportBatch: {
    emptyText: "当前出口批次暂无 OQC 放行记录。",
    filterKey: "exportBatchId",
    title: "OQC 放行摘要",
  },
};

function isForbidden(error) {
  return error?.status === 403 || error?.code === "FORBIDDEN";
}

async function loadScope(params) {
  const [summaryResult, recordsResult] = await Promise.allSettled([
    getQualityInspectionReleaseSummary(params),
    loadAllQualityInspectionReleases(listQualityInspectionReleases, params),
  ]);
  if (summaryResult.status === "rejected" && recordsResult.status === "rejected") {
    throw summaryResult.reason || recordsResult.reason;
  }
  const recordsData = recordsResult.status === "fulfilled"
    ? recordsResult.value
    : { items: [], complete: false, error: recordsResult.reason };
  return {
    summary: summaryResult.status === "fulfilled" ? normalizeReleasePanelSummary(summaryResult.value) : null,
    records: recordsData.items,
    recordsComplete: recordsData.complete,
    summaryError: summaryResult.status === "rejected" ? summaryResult.reason : null,
    recordsError: recordsData.error,
  };
}

function Metrics({ contextType, summary }) {
  const base = [
    ["关联记录", summary.total],
    ["待复核", summary.pendingReviewCount],
    ["已放行", summary.releasedCount],
    ["有条件放行", summary.conditionalReleasedCount],
    ["不放行", summary.rejectedCount],
    ["已撤销", summary.revokedCount],
  ];
  const metrics = contextType === "qualityInspectionReport"
    ? [...base, ["已过期", summary.expiredCount], ["高风险", summary.highRiskCount]]
    : base;
  return (
    <div className="quality-release-summary-metrics">
      {metrics.map(([label, value]) => <div key={label}><span>{label}</span><strong>{displayReleaseSummaryValue(value)}</strong></div>)}
    </div>
  );
}

function CurrentRecord({ complete, records }) {
  const current = selectCurrentQualityInspectionRelease(records, { complete });
  const record = current.record;
  if (!record) return null;
  const riskMessages = [record.riskFlags, record.missingBasisFlags, record.targetMismatchFlags]
    .flatMap((value) => Array.isArray(value) ? value : [value])
    .filter(Boolean);
  return (
    <div className="quality-release-current-record">
      <div className="section-heading-row"><h4>{current.label}</h4><span>{record.releaseNo || "—"}</span></div>
      <div className="quality-release-summary-record-grid">
        <div><span>类型</span><strong>{getReleaseTypeLabel(record.releaseType)}</strong></div>
        <div><span>流程状态</span><strong className={getReleaseBadgeClass(record.releaseStatus)}>{displayReleaseValue(record.releaseStatus)}</strong></div>
        <div><span>内部决定</span><strong className={getReleaseBadgeClass(record.releaseDecision)}>{displayReleaseValue(record.releaseDecision)}</strong></div>
        <div><span>决定人</span><strong>{record.decidedBy?.name || record.decidedByNameSnapshot || "—"}</strong></div>
        <div><span>决定时间</span><strong>{formatReleaseDate(record.decidedAt)}</strong></div>
        <div><span>有效期</span><strong className={record.isExpired ? "text-danger" : ""}>{getValidityLabel(record)}</strong></div>
        <div><span>条件放行要求</span><strong>{record.conditionalRequirements || "—"}</strong></div>
        <div><span>撤销状态</span><strong>{record.isRevoked || record.releaseStatus === "已撤销" ? `已撤销${record.revokedAt ? ` · ${formatReleaseDate(record.revokedAt)}` : ""}` : "未撤销"}</strong></div>
      </div>
      {record.releaseDecision === "有条件放行" ? <div className="inline-warning">当前为有条件放行，请人工核对条件是否已经落实。</div> : null}
      {record.releaseDecision === "不放行" ? <div className="inline-warning">当前内部决定为不放行，请按公司制度人工确认后续处置。</div> : null}
      {record.releaseStatus === "已撤销" ? <div className="inline-warning">当前决定已撤销，请勿将原决定视为现行放行依据。</div> : null}
      {riskMessages.length ? <div className="quality-release-summary-risk-list"><strong>人工复核提示</strong><ul>{Array.from(new Set(riskMessages)).map((message) => <li key={message}>{message}</li>)}</ul></div> : null}
    </div>
  );
}

function CompactHistory({ records, title = "关联质量放行记录" }) {
  const visible = sortQualityInspectionReleasesForDisplay(records).slice(0, 5);
  if (!visible.length) return null;
  return (
    <div className="quality-release-summary-history">
      <strong>{title}</strong>
      {visible.map((record) => <div key={record.id || record.releaseNo}>
        <span>{record.releaseNo || "—"}</span>
        <span>{record.releaseStatus || "—"}</span>
        <span>{record.releaseDecision || "—"}</span>
        <span>{formatReleaseDate(record.decidedAt)}</span>
      </div>)}
    </div>
  );
}

export default function QualityInspectionReleaseSummaryPanel({ contextId, contextType }) {
  const { canViewPage } = usePermissions();
  const canViewRelease = canViewPage("quality-inspection-releases");
  const config = CONTEXT_CONFIG[contextType] || CONTEXT_CONFIG.qualityInspectionReport;
  const requestSequence = useRef(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ loading: false, error: null, forbidden: false, scope: null });

  useEffect(() => {
    const sequence = ++requestSequence.current;
    let active = true;
    if (!canViewRelease) {
      setState({ loading: false, error: null, forbidden: true, scope: null });
      return () => { active = false; };
    }
    if (!contextId) {
      setState({ loading: false, error: null, forbidden: false, scope: null });
      return () => { active = false; };
    }
    setState({ loading: true, error: null, forbidden: false, scope: null });
    loadScope({ [config.filterKey]: contextId })
      .then((scope) => {
        if (!active || sequence !== requestSequence.current) return;
        setState({ loading: false, error: null, forbidden: false, scope });
      })
      .catch((error) => {
        if (!active || sequence !== requestSequence.current) return;
        setState({ loading: false, error, forbidden: isForbidden(error), scope: null });
      });
    return () => { active = false; };
  }, [canViewRelease, config.filterKey, contextId, reloadKey]);

  const route = buildQualityInspectionReleaseLedgerRoute({ [config.filterKey]: contextId });
  const confirmedEmpty = state.scope?.summary?.total === 0 && state.scope.recordsComplete && state.scope.records.length === 0;

  return (
    <section className="quality-release-summary-panel">
      <div className="section-heading-row">
        <div><h3>{config.title}</h3><span>内部质量决定只读摘要</span></div>
        {canViewRelease && contextId ? <div className="button-row">
          <button className="ghost-button compact" type="button" onClick={() => setReloadKey((value) => value + 1)}>重新加载</button>
          <button className="ghost-button compact" type="button" onClick={() => navigateTo(route)}>查看质量放行台账</button>
        </div> : null}
      </div>
      {!canViewRelease || state.forbidden ? <div className="section-empty">当前角色无质量放行台账查看权限。</div> : null}
      {state.loading ? <div className="section-state">正在加载质量放行摘要</div> : null}
      {state.error && !state.forbidden ? <div className="section-error" role="alert">质量放行摘要暂时无法加载，不影响当前详情的其他内容。</div> : null}
      {!state.loading && !state.error && state.scope ? <>
        {confirmedEmpty && <div className="section-empty">{config.emptyText} 系统不会自动创建质量放行记录。</div>}
        {state.scope.summary && !confirmedEmpty && <Metrics contextType={contextType} summary={state.scope.summary} />}
        <CurrentRecord complete={state.scope.recordsComplete} records={state.scope.records} />
        <CompactHistory records={state.scope.records} title={config.historyTitle} />
        {state.scope.summaryError && <div role="alert" className="inline-warning">质量放行统计加载失败，请重新加载。</div>}
        {state.scope.recordsError && <div role="alert" className="inline-warning">质量放行记录列表未完整加载，请重新加载。</div>}
      </> : null}
      <div className="action-boundary-note">本摘要仅汇总内部质量放行台账，不代表库存解冻、入库、出口、报关、海关放行或客户验收状态，也不会自动改变质检报告、批次或路径状态。</div>
    </section>
  );
}
