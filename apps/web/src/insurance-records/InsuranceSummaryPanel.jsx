import { useEffect, useRef, useState } from "react";
import { navigateTo } from "../navigation";
import { usePermissions } from "../permissions/PermissionContext";
import { getInsuranceRecordSummary, listInsuranceRecords } from "./insurance-record-api.mjs";
import {
  formatInsuranceDate,
  formatInsuranceMoney,
} from "./insurance-record-utils.mjs";
import {
  buildInsuranceLedgerRoute,
  dedupeInsuranceRecords,
  displayInsuranceSummaryValue,
  formatInsuranceCurrencyMap,
  loadAllInsuranceRecords,
  normalizeInsurancePanelSummary,
  selectPrimaryInsuranceRecord,
} from "./insurance-summary-utils.mjs";

const CONTEXT_CONFIG = {
  route: {
    emptyText: "当前出口路径暂无保险台账记录。",
    filterKey: "salesOrderExportRouteId",
    title: "保险摘要",
  },
  exportBatch: {
    emptyText: "当前出口批次暂无直接关联的保险台账记录。",
    filterKey: "exportBatchId",
    title: "保险摘要",
  },
  shippingNode: {
    emptyText: "当前节点暂无直接关联保险记录。",
    filterKey: "shippingNodeId",
    title: "保险摘要",
  },
};

function isForbidden(error) {
  return error?.status === 403 || error?.code === "FORBIDDEN";
}

async function loadScope(params) {
  const [summaryResult, recordsResult] = await Promise.allSettled([
    getInsuranceRecordSummary(params),
    loadAllInsuranceRecords(listInsuranceRecords, params),
  ]);
  if (summaryResult.status === "rejected" && recordsResult.status === "rejected") {
    throw summaryResult.reason || recordsResult.reason;
  }
  const recordsData = recordsResult.status === "fulfilled"
    ? recordsResult.value
    : { items: [], complete: false, error: recordsResult.reason };
  return {
    summary: summaryResult.status === "fulfilled" ? normalizeInsurancePanelSummary(summaryResult.value) : null,
    records: recordsData.items,
    recordsComplete: recordsData.complete,
    summaryError: summaryResult.status === "rejected" ? summaryResult.reason : null,
    recordsError: recordsData.error,
  };
}

function MetricGrid({ summary, contextType }) {
  const metrics = contextType === "route"
    ? [
        ["记录总数", summary.total],
        ["启用记录", summary.activeCount],
        ["待确认 / 待投保", summary.pendingInsuranceCount],
        ["已投保", summary.insuredCount],
        ["保单已出", summary.policyIssuedCount],
        ["已生效", summary.inForceCount],
        ["未来 7 天到期", summary.expiring7DaysCount],
        ["已到期", summary.expiredCount],
        ["高风险", summary.highRiskCount],
        ["索赔未关闭", summary.openClaimCount],
      ]
    : [
        ["关联记录", summary.total],
        ["待确认 / 待投保", summary.pendingInsuranceCount],
        ["已生效", summary.inForceCount],
        ["未来 7 天到期", summary.expiring7DaysCount],
        ["已到期", summary.expiredCount],
        ["高风险", summary.highRiskCount],
      ];
  return <div className="insurance-summary-metrics">{metrics.map(([label, value]) => (
    <div key={label}><span>{label}</span><strong>{displayInsuranceSummaryValue(value)}</strong></div>
  ))}</div>;
}

function CurrencySummary({ summary }) {
  const insured = formatInsuranceCurrencyMap(summary.insuredAmountByCurrency);
  const premium = formatInsuranceCurrencyMap(summary.premiumAmountByCurrency);
  if (!insured.length && !premium.length) return null;
  return (
    <div className="insurance-summary-currencies">
      <div><span>分币种保险金额</span><strong>{insured.join("；") || "—"}</strong></div>
      <div><span>分币种参考保费</span><strong>{premium.join("；") || "—"}</strong></div>
      <p>金额按币种分别展示，不进行汇率换算；参考保费不代表财务应付。</p>
    </div>
  );
}

function PrimaryRecord({ scope }) {
  const primary = selectPrimaryInsuranceRecord(scope.records, { complete: scope.recordsComplete });
  const record = primary.record;
  if (!record) return null;
  const riskMessages = [record.coveragePeriodRisk, record.tradeTermInsuranceHint, record.missingDocumentFlags, record.riskFlags]
    .flatMap((value) => Array.isArray(value) ? value : [value])
    .filter(Boolean);
  return (
    <div className="insurance-primary-record">
      <div className="section-heading-row"><h4>{primary.label}</h4><span>{record.insuranceRecordNo || "—"}</span></div>
      <div className="insurance-summary-record-grid">
        <div><span>内部台账状态</span><strong>{record.insuranceStatus || "—"}</strong></div>
        <div><span>保单号</span><strong>{record.policyNo || "—"}</strong></div>
        <div><span>保险公司</span><strong>{record.insurerName || "—"}</strong></div>
        <div><span>投保人 / 被保险人</span><strong>{[record.applicantParty, record.insuredParty].filter(Boolean).join(" / ") || "—"}</strong></div>
        <div><span>保险金额</span><strong>{formatInsuranceMoney(record.insuredAmount, record.insuredCurrency)}</strong></div>
        <div><span>承保比例</span><strong>{record.coverageRate === null || record.coverageRate === undefined ? "—" : `${record.coverageRate}%`}</strong></div>
        <div><span>保险期间</span><strong>{formatInsuranceDate(record.coverageStartAt)} 至 {formatInsuranceDate(record.coverageEndAt)}</strong></div>
        <div><span>资料 / 索赔 / 风险</span><strong>{[record.documentStatus, record.claimStatus, record.riskLevel].filter(Boolean).join(" / ") || "—"}</strong></div>
      </div>
      {record.isExpired ? <div className="inline-warning">该内部保险记录已到期，请复核。</div> : null}
      {record.isExpiringSoon ? <div className="inline-warning">该内部保险记录将在 7 天内到期，请复核。</div> : null}
      {record.claimStatus !== "无索赔" || record.claimNote ? <div className="inline-warning"><strong>索赔摘要</strong><p>{record.claimStatus || "—"}；{formatInsuranceMoney(record.claimAmount, record.claimCurrency)}</p><p>{record.claimNote || "暂无索赔说明"}</p></div> : null}
      {riskMessages.length ? <div className="insurance-summary-risk-list"><strong>内部复核提示</strong><ul>{Array.from(new Set(riskMessages)).map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
      {!record.exportBatchId && !record.shippingNodeId ? <div className="inline-warning">已存在路径级保险准备记录，尚未关联具体出口批次或船务节点。系统不会自动创建批次或船务节点。</div> : null}
    </div>
  );
}

function CompactRecordList({ records }) {
  const visible = dedupeInsuranceRecords(records).slice(0, 5);
  if (!visible.length) return null;
  return (
    <div className="insurance-summary-record-list">
      <strong>关联保险记录</strong>
      {visible.map((record) => <div key={record.id || record.insuranceRecordNo}>
        <span>{record.insuranceRecordNo || "—"}</span>
        <span>{record.insuranceStatus || "—"}</span>
        <span>{record.policyNo || "—"}</span>
        <span>{formatInsuranceDate(record.coverageEndAt)}</span>
      </div>)}
    </div>
  );
}

function ScopeContent({ contextType, label, scope }) {
  if (scope.error) return <div className="section-error" role="alert">{label}：{isForbidden(scope.error) ? "当前角色无查看权限。" : "保险数据加载失败，请重新加载。"}</div>;
  const confirmedEmpty = scope.summary?.total === 0 && scope.recordsComplete && scope.records.length === 0;
  return (
    <div className="insurance-summary-scope">
      {label ? <h4>{label}</h4> : null}
      {confirmedEmpty ? <div className="section-empty">{contextType === "shippingGroup" ? "当前船务归组暂无保险台账记录。" : CONTEXT_CONFIG[contextType]?.emptyText} 系统不会自动创建保险记录。</div> : null}
      {scope.summary && !confirmedEmpty ? <>
        <MetricGrid summary={scope.summary} contextType={contextType} />
        <CurrencySummary summary={scope.summary} />
      </> : null}
      <PrimaryRecord scope={scope} />
      {scope.summaryError && <div role="alert" className="inline-warning">保险统计加载失败，请重新加载。</div>}
      {scope.recordsError && <div role="alert" className="inline-warning">保险记录列表未完整加载，请重新加载。</div>}
    </div>
  );
}

export default function InsuranceSummaryPanel({ contextType, contextId, shipmentRefNo = "" }) {
  const { canViewPage } = usePermissions();
  const canViewInsurance = canViewPage("insurance-records");
  const config = CONTEXT_CONFIG[contextType] || CONTEXT_CONFIG.route;
  const requestSequence = useRef(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ loading: false, error: null, forbidden: false, direct: null, group: null });

  useEffect(() => {
    const sequence = ++requestSequence.current;
    let active = true;
    if (!canViewInsurance) {
      setState({ loading: false, error: null, forbidden: true, direct: null, group: null });
      return () => { active = false; };
    }
    if (!contextId) {
      setState({ loading: false, error: null, forbidden: false, direct: null, group: null });
      return () => { active = false; };
    }

    setState({ loading: true, error: null, forbidden: false, direct: null, group: null });
    const directParams = { [config.filterKey]: contextId };
    const requests = [loadScope(directParams)];
    if (contextType === "shippingNode" && shipmentRefNo) requests.push(loadScope({ shipmentRefNo }));

    Promise.allSettled(requests).then((results) => {
      if (!active || sequence !== requestSequence.current) return;
      if (results.every((result) => result.status === "rejected")) {
        const error = results[0].reason;
        setState({ loading: false, error, forbidden: isForbidden(error), direct: null, group: null });
        return;
      }
      const [direct, group = null] = results.map((result) =>
        result.status === "fulfilled" ? result.value : { error: result.reason, records: [] }
      );
      setState({ loading: false, error: null, forbidden: false, direct, group });
    });
    return () => { active = false; };
  }, [canViewInsurance, config.filterKey, contextId, contextType, shipmentRefNo, reloadKey]);

  const directRoute = buildInsuranceLedgerRoute({ [config.filterKey]: contextId });
  const groupRoute = shipmentRefNo ? buildInsuranceLedgerRoute({ shipmentRefNo }) : "";
  const combinedRecords = dedupeInsuranceRecords([...(state.direct?.records || []), ...(state.group?.records || [])]);

  return (
    <section className="insurance-summary-panel">
      <div className="section-heading-row">
        <div><h3>{config.title}</h3><span>只读内部台账摘要</span></div>
        {canViewInsurance && contextId ? <div className="button-row">
          <button className="ghost-button compact" type="button" onClick={() => setReloadKey((value) => value + 1)}>重新加载</button>
          <button className="ghost-button compact" type="button" onClick={() => navigateTo(directRoute)}>查看保险台账</button>
          {contextType === "shippingNode" && shipmentRefNo ? <button className="ghost-button compact" type="button" onClick={() => navigateTo(groupRoute)}>查看同归组保险</button> : null}
        </div> : null}
      </div>
      {!canViewInsurance || state.forbidden ? <div className="section-empty">当前角色无保险台账查看权限。</div> : null}
      {state.loading ? <div className="section-state">正在加载保险摘要</div> : null}
      {state.error && !state.forbidden ? <div className="section-error" role="alert">保险摘要暂时无法加载，不影响当前详情的其他内容。</div> : null}
      {!state.loading && !state.error && state.direct ? <>
        <ScopeContent contextType={contextType} label={contextType === "shippingNode" ? "当前节点直接关联保险记录" : ""} scope={state.direct} />
        {contextType === "shippingNode" && state.group ? <ScopeContent contextType="shippingGroup" label="同一船务归组保险记录" scope={state.group} /> : null}
        <CompactRecordList records={combinedRecords} />
      </> : null}
      <div className="action-boundary-note">本摘要仅汇总内部保险台账，不代表保险公司正式承保，不自动生成正式保单，也不会改变出口路径、出口批次、船务节点、库存流水或手册余额状态。</div>
    </section>
  );
}
