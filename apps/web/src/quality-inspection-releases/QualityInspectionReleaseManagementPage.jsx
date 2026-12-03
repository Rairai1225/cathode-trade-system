import RecordDialog from "../components/RecordDialog.jsx";
import PageGuide from "../components/PageGuide";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import "../components/operational-ledger-tables.css";
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { getBaseRouteKey, getRouteFromHash, navigateTo } from "../navigation";
import { usePermissions } from "../permissions/PermissionContext";
import {
  createQualityInspectionRelease,
  decideQualityInspectionRelease,
  disableQualityInspectionRelease,
  getQualityInspectionRelease,
  getQualityInspectionReleaseSummary,
  listBatchCodes,
  listExportBatches,
  listImportBatches,
  listQualityInspectionReleases,
  listQualityInspectionReports,
  listSalesOrderExportRoutes,
  listUsers,
  revokeQualityInspectionRelease,
  submitQualityInspectionReleaseReview,
  updateQualityInspectionRelease,
} from "./quality-inspection-release-api.mjs";
import {
  QUALITY_INSPECTION_RELEASE_ACTIONS,
  QUALITY_INSPECTION_RELEASE_AUDIT_TEXT,
  QUALITY_INSPECTION_RELEASE_BOUNDARY_TEXT,
  QUALITY_INSPECTION_RELEASE_DISABLE_TEXT,
  QUALITY_INSPECTION_RELEASE_FACT_TEXT,
  RECORD_STATUS_OPTIONS,
  RELEASE_DECISION_OPTIONS,
  RELEASE_STATUS_OPTIONS,
  RELEASE_TYPE_OPTIONS,
  RISK_LEVEL_OPTIONS,
  displayReleaseValue,
  getReleaseBadgeClass,
  getReleaseTypeLabel,
} from "./quality-inspection-release-options.mjs";
import {
  applyReleaseReportContext,
  createAdvancedReleaseFilters,
  createDecisionForm,
  createQualityInspectionReleaseForm,
  createQualityInspectionReleaseFormFromItem,
  createReleaseFilters,
  filterReportsByReleaseType,
  formatReleaseDate,
  getReleaseActionVisibility,
  getReleaseRiskMessages,
  getValidityLabel,
  mapReleaseDecisionToPayload,
  mapReleaseDraftToPayload,
  mapReleaseListFilters,
  mapReleaseSummaryFilters,
  normalizeReleaseSummary,
  reportOptionLabel,
  resetReleaseTypeContext,
  validateReleaseDecision,
  validateReleaseDraft,
} from "./quality-inspection-release-form-utils.mjs";
import {
  clearQualityInspectionReleaseSourceFilters,
  describeQualityInspectionReleaseSourceFilters,
  parseQualityInspectionReleaseSourceFilters,
} from "./quality-inspection-release-summary-utils.mjs";

const PAGE_SIZE = 10;

function collectionOf(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  return [];
}

function uniqueById(items) {
  return Array.from(new Map(items.filter(Boolean).map((item) => [item.id, item])).values());
}

function Modal({ children, onClose, title, wide = false }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className={`modal-panel ${wide ? "wide-modal" : ""} quality-inspection-release-modal`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="icon-button" onClick={onClose} type="button" aria-label="关闭">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

function TextField({ label, value, onChange, readOnly = false, type = "text", placeholder = "" }) {
  return (
    <label>
      {label}
      <input type={type} value={value || ""} readOnly={readOnly} placeholder={placeholder} onChange={(event) => onChange?.(event.target.value)} />
    </label>
  );
}

function SelectField({ children, label, value, onChange, disabled = false }) {
  return (
    <label>
      {label}
      <select disabled={disabled} value={value || ""} onChange={(event) => onChange(event.target.value)}>{children}</select>
    </label>
  );
}

function DetailSection({ boundary, children, rows = [], title }) {
  return (
    <section className="quality-inspection-release-detail-section">
      <h4>{title}</h4>
      {boundary ? <p className="boundary-note">{boundary}</p> : null}
      {rows.length ? (
        <dl className="detail-grid">
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{displayReleaseValue(value)}</dd></div>
          ))}
        </dl>
      ) : null}
      {children}
    </section>
  );
}

function StatusBadge({ value }) {
  return <span className={getReleaseBadgeClass(value)}>{displayReleaseValue(value)}</span>;
}

function ReleaseHistory({ items, onOpen, title }) {
  if (!items?.length) return <p className="empty-hint">暂无{title}。</p>;
  return (
    <div className="compact-list">
      {items.map((item) => (
        <button className="compact-list-row quality-inspection-release-history-row" key={item.id} onClick={() => onOpen(item)} type="button">
          <strong>{item.releaseNo}</strong>
          <span>{item.releaseStatus} / {item.releaseDecision}</span>
          <span>{formatReleaseDate(item.decidedAt)}</span>
          <span>{item.riskLevel || "—"} / {item.status || "—"}</span>
        </button>
      ))}
    </div>
  );
}

function DraftForm({ errors, form, mode, onChange, onReportChange, onTypeChange, options }) {
  const reports = filterReportsByReleaseType(options.reports, form.releaseType);
  const selectedReport = reports.find((item) => item.id === form.qualityInspectionReportId) || options.reports.find((item) => item.id === form.qualityInspectionReportId);
  const targetLocked = Boolean(selectedReport?.importBatchId || selectedReport?.exportBatchId);
  const batchCodeLocked = Boolean(selectedReport?.batchCodeId);
  return (
    <div className="quality-inspection-release-form-stack">
      {errors.length ? <div className="form-error"><strong>请先处理：</strong><ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul></div> : null}
      <section>
        <h4>类型和报告</h4>
        <div className="form-grid">
          <TextField label="放行编号 *" value={form.releaseNo} readOnly={mode === "edit"} onChange={(value) => onChange("releaseNo", value)} />
          <SelectField label="放行类型 *" value={form.releaseType} onChange={onTypeChange}>
            {RELEASE_TYPE_OPTIONS.map((value) => <option key={value} value={value}>{getReleaseTypeLabel(value)}</option>)}
          </SelectField>
          <label className="wide-field">
            质检报告 *
            <select value={form.qualityInspectionReportId || ""} onChange={(event) => onReportChange(event.target.value)}>
              <option value="">请选择报告</option>
              {reports.map((report) => <option key={report.id} value={report.id}>{reportOptionLabel(report)}</option>)}
            </select>
          </label>
        </div>
        {selectedReport ? (
          <div className="inline-info quality-inspection-release-report-preview">
            <span>报告状态：{selectedReport.inspectionStatus || "—"}</span>
            <span>质量结论：{selectedReport.qualityConclusion || "—"}</span>
            <span>报告旧放行摘要：{selectedReport.releaseStatus || "—"}</span>
          </div>
        ) : null}
      </section>

      <section>
        <h4>{form.releaseType === "IQC" ? "IQC 目标" : "OQC 目标"}</h4>
        <div className="form-grid">
          {form.releaseType === "IQC" ? (
            <SelectField disabled={targetLocked} label="进口批次" value={form.importBatchId} onChange={(value) => onChange("importBatchId", value)}>
              <option value="">不关联进口批次</option>
              {options.importBatches.map((item) => <option key={item.id} value={item.id}>{item.importBatchNo || item.id}</option>)}
            </SelectField>
          ) : (
            <>
              <SelectField disabled={targetLocked} label="出口批次 *" value={form.exportBatchId} onChange={(value) => onChange("exportBatchId", value)}>
                <option value="">请选择出口批次</option>
                {options.exportBatches.map((item) => <option key={item.id} value={item.id}>{item.exportBatchNo || item.id}</option>)}
              </SelectField>
              <SelectField disabled label="出口路径（由批次带出）" value={form.salesOrderExportRouteId} onChange={() => {}}>
                <option value="">批次尚无出口路径</option>
                {options.routes.map((item) => <option key={item.id} value={item.id}>{item.routeNo || item.id} / {item.routeName || "—"}</option>)}
              </SelectField>
            </>
          )}
          <SelectField disabled={batchCodeLocked} label="批次号" value={form.batchCodeId} onChange={(value) => onChange("batchCodeId", value)}>
            <option value="">不关联批次号</option>
            {options.batchCodes.map((item) => <option key={item.id} value={item.id}>{item.batchCode || item.id} / {item.batchName || "—"}</option>)}
          </SelectField>
        </div>
        <p className="boundary-note">
          {form.releaseType === "IQC"
            ? "进口批次关联仅用于内部追溯，不会修改入库状态。"
            : "出口批次和路径关联仅用于内部追溯，不会修改出库、报关或出口状态。"}
        </p>
      </section>

      <section>
        <h4>责任信息</h4>
        <div className="form-grid">
          <TextField label="质量责任部门 *" value={form.qualityResponsibleDepartment} onChange={(value) => onChange("qualityResponsibleDepartment", value)} />
          <SelectField label="内部责任人" value={form.responsibleUserId} onChange={(value) => onChange("responsibleUserId", value)}>
            <option value="">不指定责任人</option>
            {options.users.map((item) => <option key={item.id} value={item.id}>{item.name || item.email || item.id}</option>)}
          </SelectField>
        </div>
      </section>

      <section>
        <h4>放行依据草案</h4>
        <div className="form-grid">
          <label className="wide-field">放行依据<textarea value={form.releaseBasis || ""} onChange={(event) => onChange("releaseBasis", event.target.value)} /></label>
          <TextField label="有效期开始" type="datetime-local" value={form.validFrom} onChange={(value) => onChange("validFrom", value)} />
          <TextField label="有效期结束" type="datetime-local" value={form.validUntil} onChange={(value) => onChange("validUntil", value)} />
        </div>
        <p className="boundary-note">草稿可暂不填写放行依据，但提交复核前必须补齐。</p>
      </section>

      <details>
        <summary>资料引用</summary>
        <div className="form-grid details-form-grid">
          <TextField label="放行资料引用" value={form.releaseDocumentRef} onChange={(value) => onChange("releaseDocumentRef", value)} />
          <TextField label="COA 资料引用" value={form.coaReference} onChange={(value) => onChange("coaReference", value)} />
          <TextField label="客户确认引用" value={form.customerApprovalReference} onChange={(value) => onChange("customerApprovalReference", value)} />
          <TextField label="异常处置引用" value={form.exceptionCaseReference} onChange={(value) => onChange("exceptionCaseReference", value)} />
        </div>
        <p className="boundary-note">这里只保存资料名称、路径、URL、编号或文字说明，不生成 COA，也不上传正式文件。</p>
      </details>

      <details>
        <summary>风险和备注</summary>
        <div className="form-grid details-form-grid">
          <SelectField label="风险等级" value={form.riskLevel} onChange={(value) => onChange("riskLevel", value)}>
            {RISK_LEVEL_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
          </SelectField>
          <label className="checkbox-field"><input checked={Boolean(form.isCritical)} type="checkbox" onChange={(event) => onChange("isCritical", event.target.checked)} />关键放行记录</label>
          <label className="wide-field">风险说明<textarea value={form.riskNote || ""} onChange={(event) => onChange("riskNote", event.target.value)} /></label>
          <label className="wide-field">备注<textarea value={form.remark || ""} onChange={(event) => onChange("remark", event.target.value)} /></label>
        </div>
      </details>
    </div>
  );
}

function DecisionForm({ errors, form, item, onChange }) {
  const dangerousReport = ["不合格", "冻结"].includes(item.qualityInspectionReport?.qualityConclusion || item.qualityConclusionSnapshot);
  return (
    <div className="quality-inspection-release-form-stack">
      {errors.length ? <div className="form-error"><ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul></div> : null}
      {dangerousReport ? <div className="risk-banner danger">当前报告结论需要高风险复核。若仍决定放行，必须填写偏差接受说明。</div> : null}
      <div className="form-grid">
        <SelectField label="决定结果 *" value={form.releaseDecision} onChange={(value) => onChange("releaseDecision", value)}>
          {["已放行", "有条件放行", "不放行"].map((value) => <option key={value} value={value}>{value}</option>)}
        </SelectField>
        <label className="wide-field">决定原因 *<textarea value={form.decisionReason} onChange={(event) => onChange("decisionReason", event.target.value)} /></label>
        <label className="wide-field">放行依据 *<textarea value={form.releaseBasis} onChange={(event) => onChange("releaseBasis", event.target.value)} /></label>
        {form.releaseDecision === "有条件放行" ? <label className="wide-field">条件放行要求 *<textarea value={form.conditionalRequirements} onChange={(event) => onChange("conditionalRequirements", event.target.value)} /></label> : null}
        {dangerousReport && ["已放行", "有条件放行"].includes(form.releaseDecision) ? <label className="wide-field">偏差接受说明 *<textarea value={form.deviationAcceptanceNote} onChange={(event) => onChange("deviationAcceptanceNote", event.target.value)} /></label> : null}
        <TextField label="有效期开始" type="datetime-local" value={form.validFrom} onChange={(value) => onChange("validFrom", value)} />
        <TextField label="有效期结束" type="datetime-local" value={form.validUntil} onChange={(value) => onChange("validUntil", value)} />
      </div>
      <p className="boundary-note">本操作将形成内部质量放行决定并记录决定人和时间。该决定不会自动冻结或解冻库存，不会自动执行入库、出库、报关或出口完成。</p>
    </div>
  );
}

function RelatedRelease({ id, onClose }) {
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    getQualityInspectionRelease(id).then(record => { if (active) setSelected(record); })
      .catch(failure => { if (active) setError(failure.message || "质量放行详情加载失败"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id,revision]);
  return <RecordDialog open title="质量放行详情" onClose={onClose}>
    <ReleaseDetailContent selected={selected} detailError={error} detailLoading={loading} onRefresh={() => refresh(n => n + 1)} />
  </RecordDialog>;
}

function ReleaseDetailContent({ selected, detailError, detailLoading, onRefresh }) {
  const [historyId, setHistoryId] = useState(null);
  return (
      <section className="module-surface quality-inspection-release-detail">
        {selected && <div className="section-heading-row"><h3>{selected.releaseNo}</h3><button className="ghost-button compact" type="button" onClick={onRefresh}>刷新详情</button></div>}
        {detailError ? <div className="inline-error">{detailError}</div> : null}
        {detailLoading ? <p className="loading-hint">详情加载中…</p> : null}
        {!selected && !detailLoading ? <p className="empty-hint">选择一条记录查看报告、目标、决定、历史和风险。</p> : null}
        {selected ? (
          <div className="quality-inspection-release-detail-stack">
            <DetailSection title="1. 基础信息" rows={[["放行编号", selected.releaseNo], ["类型", getReleaseTypeLabel(selected.releaseType)], ["流程状态", selected.releaseStatus], ["决定结果", selected.releaseDecision], ["启停状态", selected.status], ["风险等级", selected.riskLevel], ["关键记录", selected.isCritical ? "是" : "否"]]} />
            <DetailSection title="2. 质检报告摘要" boundary="报告旧放行摘要仅为任务 66 的历史字段，不等于本质量放行记录的正式决定。" rows={[["报告编号", selected.qualityInspectionReport?.reportNo || selected.qualityInspectionReportNoSnapshot], ["检验类型", selected.qualityInspectionReport?.inspectionType], ["检验状态", selected.qualityInspectionReport?.inspectionStatus || selected.inspectionStatusSnapshot], ["质量结论", selected.qualityInspectionReport?.qualityConclusion || selected.qualityConclusionSnapshot], ["检验日期", formatReleaseDate(selected.qualityInspectionReport?.inspectionDate)], ["报告旧放行摘要", selected.qualityInspectionReport?.releaseStatus || selected.reportReleaseStatusSnapshot]]} />
            <DetailSection title="3. IQC / OQC 目标对象" rows={[["进口批次", selected.importBatch?.importBatchNo || selected.importBatchNoSnapshot], ["出口批次", selected.exportBatch?.exportBatchNo || selected.exportBatchNoSnapshot], ["出口路径", selected.salesOrderExportRoute?.routeNo || selected.salesOrderExportRouteNoSnapshot], ["批次号", selected.batchCode?.batchCode || selected.batchCodeSnapshot], ["产品 / 料件", selected.productNameSnapshot]]} />
            <DetailSection title="4. 流程和决定" rows={[["流程状态", selected.releaseStatus], ["决定结果", selected.releaseDecision], ["有效期开始", formatReleaseDate(selected.validFrom)], ["有效期结束", formatReleaseDate(selected.validUntil)], ["有效期提示", getValidityLabel(selected)]]} />
            <DetailSection title="5. 提交复核信息" rows={[["提交人", selected.submittedBy?.name || selected.submittedByNameSnapshot], ["提交时间", formatReleaseDate(selected.submittedAt)]]} />
            <DetailSection title="6. 决定责任" rows={[["决定人", selected.decidedBy?.name || selected.decidedByNameSnapshot], ["决定时间", formatReleaseDate(selected.decidedAt)], ["质量责任部门", selected.qualityResponsibleDepartment], ["内部责任人", selected.responsibleUser?.name]]} />
            <DetailSection title="7. 撤销信息" rows={[["撤销人", selected.revokedBy?.name || selected.revokedByNameSnapshot], ["撤销时间", formatReleaseDate(selected.revokedAt)], ["撤销原因", selected.revocationReason]]}>{selected.releaseStatus === "已撤销" ? <p className="boundary-note">如需重新放行，请新建新的质量放行记录。</p> : null}</DetailSection>
            <DetailSection title="8. 放行依据和条件" rows={[["决定原因", selected.decisionReason], ["放行依据", selected.releaseBasis], ["条件放行要求", selected.conditionalRequirements], ["偏差接受说明", selected.deviationAcceptanceNote]]} />
            <DetailSection title="9. 资料引用" boundary="资料引用仅保存名称、路径、URL、编号或文字说明，不代表正式文件已上传或 COA 已生成。" rows={[["放行资料", selected.releaseDocumentRef], ["COA 引用", selected.coaReference], ["客户确认引用", selected.customerApprovalReference], ["异常处置引用", selected.exceptionCaseReference]]} />
            <DetailSection title="10. 风险提示"><div className="risk-list">{getReleaseRiskMessages(selected).length ? getReleaseRiskMessages(selected).map((message) => <div className="risk-banner" key={message}>{message}</div>) : <p className="empty-hint">暂无额外风险提示。</p>}</div><p className="boundary-note">{selected.boundaryNote || QUALITY_INSPECTION_RELEASE_BOUNDARY_TEXT}</p></DetailSection>
            <DetailSection title="11. 同报告放行历史"><ReleaseHistory items={selected.reportReleaseHistory} onOpen={item => setHistoryId(item.id)} title="同报告历史" /></DetailSection>
            <DetailSection title="12. 同目标最近记录"><ReleaseHistory items={selected.targetRecentReleases} onOpen={item => setHistoryId(item.id)} title="同目标记录" /></DetailSection>
            <DetailSection title="13. 审计和业务边界" boundary={QUALITY_INSPECTION_RELEASE_AUDIT_TEXT} rows={[["创建时间", formatReleaseDate(selected.createdAt)], ["更新时间", formatReleaseDate(selected.updatedAt)], ["创建人", selected.creator?.name], ["更新人", selected.updater?.name], ["备注", selected.remark]]} />
          </div>
        ) : null}
        {historyId && <RelatedRelease key={historyId} id={historyId} onClose={() => setHistoryId(null)} />}
      </section>
  );
}

export default function QualityInspectionReleaseManagementPage() {
  const { access, canDo } = usePermissions();
  const canCreate = canDo(QUALITY_INSPECTION_RELEASE_ACTIONS.create);
  const canLoadUsers = canDo("system.users.manage");
  const permissionMap = useMemo(() => Object.fromEntries(Object.values(QUALITY_INSPECTION_RELEASE_ACTIONS).map((code) => [code, canDo(code)])), [canDo]);
  const initialSourceFilters = parseQualityInspectionReleaseSourceFilters(getRouteFromHash());
  const [filters, setFilters] = useState(() => ({ ...createReleaseFilters(), ...initialSourceFilters }));
  const filtersRef = useRef(filters);
  const [sourceFilters, setSourceFilters] = useState(initialSourceFilters);
  const [advancedDraft, setAdvancedDraft] = useState(null);
  const [selectedFilterOptions, setSelectedFilterOptions] = useState({ batchCodes: [], users: [] });
  const listRequest = useRef(0);
  const summaryRequest = useRef(0);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [summary, setSummary] = useState(() => normalizeReleaseSummary());
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [formModal, setFormModal] = useState(null);
  const [decisionModal, setDecisionModal] = useState(null);
  const [revokeModal, setRevokeModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [actingId, setActingId] = useState("");
  const optionRequest = useRef(0);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState("");
  const [options, setOptions] = useState({ reports: [], importBatches: [], exportBatches: [], routes: [], batchCodes: [], users: [] });
  const sourceFilterTags = useMemo(() => describeQualityInspectionReleaseSourceFilters(sourceFilters), [sourceFilters]);

  async function loadList(targetPage = page, sourceFilters = filters) {
    const request = ++listRequest.current;
    setListLoading(true);
    setListError("");
    try {
      const data = await listQualityInspectionReleases({ ...mapReleaseListFilters(sourceFilters), page: targetPage, pageSize: PAGE_SIZE });
      if (request !== listRequest.current) return;
      setItems(collectionOf(data));
      setTotal(Number(data?.total || 0));
      setPage(Number(data?.page || targetPage));
    } catch (error) {
      if (request === listRequest.current) setListError(error.message || "质量放行列表加载失败");
    } finally {
      if (request === listRequest.current) setListLoading(false);
    }
  }

  async function loadSummary(sourceFilters = filters) {
    const request = ++summaryRequest.current;
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const result = await getQualityInspectionReleaseSummary(mapReleaseSummaryFilters(sourceFilters));
      if (request === summaryRequest.current) setSummary(normalizeReleaseSummary(result));
    } catch (error) {
      if (request === summaryRequest.current) setSummaryError(error.message || "质量放行摘要加载失败");
    } finally {
      if (request === summaryRequest.current) setSummaryLoading(false);
    }
  }

  async function openDetail(item, focus = false) {
    if (focus) { setSelected(null); setDetailOpen(true); }
    const request = ++detailRequest.current;
    setDetailLoading(true);
    setDetailError("");
    try {
      const record = await getQualityInspectionRelease(item.id);
      if (request === detailRequest.current) setSelected(record);
    } catch (error) {
      if (request === detailRequest.current) setDetailError(error.message || "质量放行详情加载失败");
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  async function refreshAll(itemId = selected?.id) {
    await Promise.all([loadList(page), loadSummary()]);
    if (itemId) await openDetail({ id: itemId });
  }

  useEffect(() => {
    void loadList(1);
    void loadSummary();
  }, []);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  useEffect(() => {
    function syncSourceFilters() {
      const route = getRouteFromHash();
      if (getBaseRouteKey(route) !== "quality-inspection-releases") return;
      const nextSourceFilters = parseQualityInspectionReleaseSourceFilters(route);
      const nextFilters = { ...clearQualityInspectionReleaseSourceFilters(filtersRef.current), ...nextSourceFilters };
      filtersRef.current = nextFilters;
      setAdvancedDraft(null);
      setSourceFilters(nextSourceFilters);
      setFilters(nextFilters);
      void loadList(1, nextFilters);
      void loadSummary(nextFilters);
    }
    window.addEventListener("hashchange", syncSourceFilters);
    return () => window.removeEventListener("hashchange", syncSourceFilters);
  }, []);

  const filterOptions = useMemo(() => ({
    reports: uniqueById(items.map((item) => item.qualityInspectionReport)),
    importBatches: uniqueById(items.map((item) => item.importBatch)),
    exportBatches: uniqueById(items.map((item) => item.exportBatch)),
    routes: uniqueById(items.map((item) => item.salesOrderExportRoute)),
    batchCodes: uniqueById([...selectedFilterOptions.batchCodes, ...items.map((item) => item.batchCode)]),
    users: uniqueById([...selectedFilterOptions.users, ...items.flatMap((item) => [item.decidedBy, item.responsibleUser])]),
  }), [items, selectedFilterOptions]);

  async function loadFormOptions(releaseType, preservedUser) {
    if (!canCreate && !permissionMap[QUALITY_INSPECTION_RELEASE_ACTIONS.edit]) return;
    setOptionsLoading(true);
    setOptionsError("");
    const request = ++optionRequest.current;
    const inspectionTypes = releaseType === "OQC" ? ["出口前检验", "成品检验"] : ["原料 IQC", "来料检验"];
    try {
      const [reportsResult, importResult, exportResult, routeResult, batchResult, userResult] = await Promise.all([
        Promise.all(inspectionTypes.map(inspectionType => listQualityInspectionReports({ page: 1, pageSize: 100, status: "启用", inspectionType }))),
        listImportBatches({ page: 1, pageSize: 100, status: "启用" }).catch(() => ({ items: [] })),
        listExportBatches({ page: 1, pageSize: 100, status: "启用" }).catch(() => ({ items: [] })),
        listSalesOrderExportRoutes({ page: 1, pageSize: 100, status: "启用" }).catch(() => ({ items: [] })),
        listBatchCodes({ page: 1, pageSize: 100, status: "启用" }).catch(() => ({ items: [] })),
        canLoadUsers ? listUsers({ page: 1, pageSize: 100 }).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
      ]);
      if (request !== optionRequest.current) return;
      const reports = filterReportsByReleaseType(reportsResult.flatMap(collectionOf), releaseType).map(({ items: ignoredItems, ...report }) => report);
      setOptions({
        reports,
        importBatches: uniqueById([...collectionOf(importResult), ...reports.map((report) => report.importBatch)]),
        exportBatches: uniqueById([...collectionOf(exportResult), ...reports.map((report) => report.exportBatch)]),
        routes: collectionOf(routeResult),
        batchCodes: uniqueById([...collectionOf(batchResult), ...reports.map((report) => report.batchCode)]),
        users: uniqueById([...collectionOf(userResult), preservedUser, access?.user]),
      });
    } catch (error) {
      if (request === optionRequest.current) setOptionsError(error.message || "表单选项加载失败");
    } finally {
      if (request === optionRequest.current) setOptionsLoading(false);
    }
  }

  function openCreate() {
    const form = createQualityInspectionReleaseForm();
    setFormErrors([]);
    setFormModal({ mode: "create", item: null, form });
    void loadFormOptions(form.releaseType);
  }

  function openEdit(item) {
    const form = createQualityInspectionReleaseFormFromItem(item);
    setFormErrors([]);
    setFormModal({ mode: "edit", item, form });
    void loadFormOptions(form.releaseType, item.responsibleUser);
  }

  function updateForm(field, value) {
    setFormModal((current) => ({ ...current, form: { ...current.form, [field]: value } }));
  }

  function changeReleaseType(releaseType) {
    setFormModal((current) => ({ ...current, form: resetReleaseTypeContext(current.form, releaseType) }));
    void loadFormOptions(releaseType, formModal?.item?.responsibleUser);
  }

  function changeReport(reportId) {
    const report = options.reports.find((item) => item.id === reportId);
    setFormModal((current) => {
      let form = applyReleaseReportContext(current.form, report);
      if (form.releaseType === "OQC" && form.exportBatchId) {
        const batch = options.exportBatches.find((item) => item.id === form.exportBatchId);
        form = { ...form, salesOrderExportRouteId: batch?.salesOrderExportRouteId || batch?.salesOrderExportRoute?.id || form.salesOrderExportRouteId };
      }
      return { ...current, form };
    });
  }

  async function saveDraft(event) {
    event.preventDefault();
    const errors = validateReleaseDraft(formModal.form);
    setFormErrors(errors);
    if (errors.length) return;
    setSaving(true);
    try {
      const item = formModal.mode === "edit"
        ? await updateQualityInspectionRelease(formModal.item.id, mapReleaseDraftToPayload(formModal.form, { editing: true }))
        : await createQualityInspectionRelease(mapReleaseDraftToPayload(formModal.form));
      toast.success(formModal.mode === "edit" ? "质量放行草稿已更新" : "质量放行草稿已创建");
      setFormModal(null);
      await refreshAll(item.id);
    } catch (error) {
      setFormErrors([error.message || "草稿保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function submitReview(item) {
    const draft = createQualityInspectionReleaseFormFromItem(item);
    const errors = validateReleaseDraft(draft, { forSubmit: true });
    if (errors.length) return toast.error(errors[0]);
    if (!window.confirm("提交复核后，报告、类型和目标对象不能再通过普通编辑修改。提交复核不会冻结库存，不会阻断入库或出口。")) return;
    setActingId(item.id);
    try {
      await submitQualityInspectionReleaseReview(item.id);
      toast.success("已提交复核");
      await refreshAll(item.id);
    } catch (error) {
      toast.error(error.message || "提交复核失败");
    } finally {
      setActingId("");
    }
  }

  async function saveDecision(event) {
    event.preventDefault();
    const errors = validateReleaseDecision(decisionModal.form, decisionModal.item.qualityInspectionReport || { qualityConclusion: decisionModal.item.qualityConclusionSnapshot });
    setFormErrors(errors);
    if (errors.length) return;
    setSaving(true);
    try {
      await decideQualityInspectionRelease(decisionModal.item.id, mapReleaseDecisionToPayload(decisionModal.form));
      toast.success(`质量放行决定已保存：${decisionModal.form.releaseDecision}`);
      const id = decisionModal.item.id;
      setDecisionModal(null);
      await refreshAll(id);
    } catch (error) {
      setFormErrors([error.message || "作出决定失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function saveRevoke(event) {
    event.preventDefault();
    const reason = revokeModal.reason.trim();
    if (!reason) return setFormErrors(["请填写撤销原因"]);
    setSaving(true);
    try {
      await revokeQualityInspectionRelease(revokeModal.item.id, reason);
      toast.success("质量放行决定已撤销，原决定仍保留");
      const id = revokeModal.item.id;
      setRevokeModal(null);
      await refreshAll(id);
    } catch (error) {
      setFormErrors([error.message || "撤销失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function disableItem(item) {
    if (!window.confirm(QUALITY_INSPECTION_RELEASE_DISABLE_TEXT)) return;
    setActingId(item.id);
    try {
      await disableQualityInspectionRelease(item.id);
      toast.success("质量放行记录已停用");
      if (selected?.id === item.id) setSelected(null);
      await Promise.all([loadList(page), loadSummary()]);
    } catch (error) {
      toast.error(error.message || "停用失败");
    } finally {
      setActingId("");
    }
  }

  function setQuickFilter(field, value) {
    const next = { ...filters, [field]: filters[field] === value ? "" : value };
    setFilters(next);
    void loadList(1, next);
    void loadSummary(next);
  }

  function updateAdvancedFilter(field, value) {
    setAdvancedDraft((current) => ({ ...current, [field]: value }));
  }

  function applyAdvancedFilters(event) {
    event.preventDefault();
    const next = { ...filters, ...advancedDraft };
    setSelectedFilterOptions({
      batchCodes: filterOptions.batchCodes.filter((item) => item.id === next.batchCodeId),
      users: filterOptions.users.filter((item) => item.id === next.decidedById || item.id === next.responsibleUserId),
    });
    filtersRef.current = next;
    setFilters(next);
    setAdvancedDraft(null);
    void loadList(1, next);
    void loadSummary(next);
  }

  function resetFilters() {
    const next = createReleaseFilters();
    setSelectedFilterOptions({ batchCodes: [], users: [] });
    filtersRef.current = next;
    setFilters(next);
    setSourceFilters({});
    navigateTo("quality-inspection-releases");
    void loadList(1, next);
    void loadSummary(next);
  }

  function clearSourceOnly() {
    const next = clearQualityInspectionReleaseSourceFilters(filtersRef.current);
    filtersRef.current = next;
    setFilters(next);
    setSourceFilters({});
    navigateTo("quality-inspection-releases");
    void loadList(1, next);
    void loadSummary(next);
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const summaryCards = [
    ["待复核", summary.pendingReviewCount], ["已放行", summary.releasedCount], ["有条件放行", summary.conditionalReleasedCount],
    ["不放行", summary.rejectedCount], ["已撤销", summary.revokedCount], ["已过期", summary.expiredCount],
    ["高风险", summary.highRiskCount], ["IQC / OQC", `${summary.iqcCount} / ${summary.oqcCount}`],
  ];

  return (
    <section className="page-stack quality-inspection-release-page">
      <div className="page-heading">
        <p className="eyebrow">质量管理</p>
        <h2>质量放行</h2>
        <p>根据质检报告记录内部放行决定。库存冻结、解冻和出口出库仍需另行处理。</p>
      </div>
      <PageGuide title="放行决定与库存处理" purpose={QUALITY_INSPECTION_RELEASE_BOUNDARY_TEXT} impact={QUALITY_INSPECTION_RELEASE_FACT_TEXT} />

      {sourceFilterTags.length ? <div className="quality-inspection-release-source-filter-bar">
        <div><strong>当前来源筛选</strong>{sourceFilterTags.map((item) => <span key={item.key}>{item.label}：{item.value}</span>)}</div>
        <button className="ghost-button compact" type="button" onClick={clearSourceOnly}>清除来源筛选</button>
      </div> : null}

      <section className="module-surface">
        <div className="section-heading-row"><h3>质量放行摘要</h3><button className="ghost-button compact" type="button" disabled={summaryLoading} onClick={() => loadSummary()}>{summaryLoading ? "加载中" : "重新加载"}</button></div>
        {summaryError ? <div className="inline-error">{summaryError}</div> : null}
        <div className="summary-grid quality-inspection-release-summary-grid">
          {summaryCards.map(([label, value]) => <article className="summary-card" key={label}><span>{label}</span><strong>{value}</strong></article>)}
        </div>
        <p className="compact-summary">总记录 {summary.total} · 启用 {summary.activeCount} · 草稿 {summary.draftCount} · 已决定 {summary.decidedCount}</p>
      </section>

      <section className="module-surface filter-panel">
        <div className="section-heading-row">
          <h3>筛选</h3>
          <div className="button-row">
            <button className="ghost-button compact" type="button" aria-haspopup="dialog" aria-expanded={Boolean(advancedDraft)} onClick={() => setAdvancedDraft(createAdvancedReleaseFilters(filters))}>展开高级筛选</button>
            <button className="ghost-button compact" type="button" onClick={resetFilters}>重置</button>
            <button className="ghost-button compact" type="button" onClick={() => { void loadList(1); void loadSummary(); }}>查询</button>
            {canCreate ? <button className="primary-button" type="button" onClick={openCreate}>新增质量放行</button> : null}
          </div>
        </div>
        <div className="quick-filter-row">
          {[["releaseStatus", "待复核"], ["releaseDecision", "已放行"], ["releaseDecision", "有条件放行"], ["releaseDecision", "不放行"], ["releaseStatus", "已撤销"], ["riskLevel", "高"], ["releaseType", "IQC"], ["releaseType", "OQC"]].map(([field, value]) => (
            <button className={filters[field] === value ? "chip-button active" : "chip-button"} key={`${field}-${value}`} type="button" onClick={() => setQuickFilter(field, value)}>{value}</button>
          ))}
        </div>
        <div className="filter-form quality-inspection-release-filter-form">
          <TextField label="关键词" value={filters.keyword} onChange={(value) => setFilters({ ...filters, keyword: value })} />
          <TextField label="放行编号" value={filters.releaseNo} onChange={(value) => setFilters({ ...filters, releaseNo: value })} />
          <SelectField label="放行类型" value={filters.releaseType} onChange={(value) => setFilters({ ...filters, releaseType: value })}><option value="">全部</option>{RELEASE_TYPE_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField>
          <SelectField label="流程状态" value={filters.releaseStatus} onChange={(value) => setFilters({ ...filters, releaseStatus: value })}><option value="">全部</option>{RELEASE_STATUS_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField>
          <SelectField label="决定结果" value={filters.releaseDecision} onChange={(value) => setFilters({ ...filters, releaseDecision: value })}><option value="">全部</option>{RELEASE_DECISION_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField>
          <SelectField label="质检报告" value={filters.qualityInspectionReportId} onChange={(value) => setFilters({ ...filters, qualityInspectionReportId: value })}><option value="">全部</option>{filterOptions.reports.map((item) => <option key={item.id} value={item.id}>{item.reportNo}</option>)}</SelectField>
          <SelectField label="进口批次" value={filters.importBatchId} onChange={(value) => setFilters({ ...filters, importBatchId: value })}><option value="">全部</option>{filterOptions.importBatches.map((item) => <option key={item.id} value={item.id}>{item.importBatchNo}</option>)}</SelectField>
          <SelectField label="出口批次" value={filters.exportBatchId} onChange={(value) => setFilters({ ...filters, exportBatchId: value })}><option value="">全部</option>{filterOptions.exportBatches.map((item) => <option key={item.id} value={item.id}>{item.exportBatchNo}</option>)}</SelectField>
          <SelectField label="出口路径" value={filters.salesOrderExportRouteId} onChange={(value) => setFilters({ ...filters, salesOrderExportRouteId: value })}><option value="">全部</option>{filterOptions.routes.map((item) => <option key={item.id} value={item.id}>{item.routeNo}</option>)}</SelectField>
          <SelectField label="风险等级" value={filters.riskLevel} onChange={(value) => setFilters({ ...filters, riskLevel: value })}><option value="">全部</option>{RISK_LEVEL_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField>
          <SelectField label="启停状态" value={filters.status} onChange={(value) => setFilters({ ...filters, status: value })}><option value="">默认启用</option>{RECORD_STATUS_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField>
        </div>
      </section>

      {advancedDraft && <RecordDialog open title="更多筛选" onClose={() => setAdvancedDraft(null)}>
        <form onSubmit={applyAdvancedFilters}>
          <div className="form-grid">
            <SelectField label="批次号" value={advancedDraft.batchCodeId} onChange={(value) => updateAdvancedFilter("batchCodeId", value)}><option value="">全部</option>{filterOptions.batchCodes.map((item) => <option key={item.id} value={item.id}>{item.batchCode}</option>)}</SelectField>
            <SelectField label="决定人" value={advancedDraft.decidedById} onChange={(value) => updateAdvancedFilter("decidedById", value)}><option value="">全部</option>{filterOptions.users.map((item) => <option key={item.id} value={item.id}>{item.name || item.email}</option>)}</SelectField>
            <SelectField label="责任人" value={advancedDraft.responsibleUserId} onChange={(value) => updateAdvancedFilter("responsibleUserId", value)}><option value="">全部</option>{filterOptions.users.map((item) => <option key={item.id} value={item.id}>{item.name || item.email}</option>)}</SelectField>
            <SelectField label="是否关键" value={advancedDraft.isCritical} onChange={(value) => updateAdvancedFilter("isCritical", value)}><option value="">全部</option><option value="true">是</option><option value="false">否</option></SelectField>
            <TextField label="决定时间开始" type="datetime-local" value={advancedDraft.decidedAtFrom} onChange={(value) => updateAdvancedFilter("decidedAtFrom", value)} />
            <TextField label="决定时间结束" type="datetime-local" value={advancedDraft.decidedAtTo} onChange={(value) => updateAdvancedFilter("decidedAtTo", value)} />
          </div>
          <div className="modal-actions">
            <button className="ghost-button" type="button" onClick={() => setAdvancedDraft(createAdvancedReleaseFilters())}>重置</button>
            <button className="ghost-button" type="button" onClick={() => setAdvancedDraft(null)}>取消</button>
            <button className="primary-button" type="submit">查询</button>
          </div>
        </form>
      </RecordDialog>}

      <section className="module-surface">
        <div className="section-heading-row"><h3>质量放行列表</h3><span className="muted-text">共 {total} 条</span></div>
        {listError ? <div className="inline-error">{listError}<button className="ghost-button compact" type="button" onClick={() => loadList(page)}>重新加载</button></div> : null}
        {listLoading ? <p className="loading-hint">列表加载中…</p> : null}
        {!listLoading && !listError && !items.length ? <div className="empty-state">{canCreate ? "当前暂无质量放行记录。质量放行记录需基于已有质检报告建立，系统不会自动生成。" : "当前暂无可查看的质量放行记录。"}</div> : null}
        {items.length ? (
          <ResponsiveRecordTable label="质量放行列表" columns={["放行记录", "质检报告", "流程 / 决定", "有效期 / 风险", "操作"]}>
            {items.map((item) => {
              const actions = getReleaseActionVisibility(item, permissionMap);
              return (
                <tr role="row" key={item.id} className={selected?.id === item.id ? "selected-row" : ""}>
                  <RecordCell label="放行记录">
                    <b>{item.releaseNo}</b>
                    <small className="ledger-secondary">{getReleaseTypeLabel(item.releaseType)}</small>
                  </RecordCell>
                  <RecordCell label="质检报告">
                    {item.qualityInspectionReport?.reportNo || item.qualityInspectionReportNoSnapshot || "—"}
                    {item.productNameSnapshot && <small className="ledger-secondary">{item.productNameSnapshot}</small>}
                  </RecordCell>
                  <RecordCell label="流程 / 决定">
                    <div className="ledger-badges"><StatusBadge value={item.releaseStatus} /><StatusBadge value={item.releaseDecision} /></div>
                  </RecordCell>
                  <RecordCell label="有效期 / 风险">
                    <span className={item.isExpired ? "text-danger" : ""}>{getValidityLabel(item)}</span>
                    <div className="ledger-badges"><StatusBadge value={item.riskLevel} />{item.isCritical && <span className="critical-mark">关键</span>}</div>
                  </RecordCell>
                  <RecordCell actions>
                    <div className="table-actions">
                      <button className="table-action-button" type="button" onClick={() => openDetail(item, true)}>查看</button>
                      {actions.edit ? <button className="table-action-button" type="button" onClick={() => openEdit(item)}>编辑</button> : null}
                      {actions.submitReview ? <button className="table-action-button" disabled={actingId === item.id} type="button" onClick={() => submitReview(item)}>提交复核</button> : null}
                      {actions.decide ? <button className="table-action-button" type="button" onClick={() => { setFormErrors([]); setDecisionModal({ item, form: createDecisionForm(item) }); }}>作出决定</button> : null}
                      {actions.revoke ? <button className="table-action-button danger" type="button" onClick={() => { setFormErrors([]); setRevokeModal({ item, reason: "" }); }}>撤销</button> : null}
                      {actions.disable ? <button className="table-action-button danger" disabled={actingId === item.id} type="button" onClick={() => disableItem(item)}>停用</button> : null}
                    </div>
                  </RecordCell>
                </tr>
              );
            })}
          </ResponsiveRecordTable>
        ) : null}
        <div className="pagination-row"><button className="ghost-button compact" disabled={page <= 1} type="button" onClick={() => loadList(page - 1)}>上一页</button><span>第 {page} / {totalPages} 页</span><button className="ghost-button compact" disabled={page >= totalPages} type="button" onClick={() => loadList(page + 1)}>下一页</button></div>
      </section>

      <RecordDialog open={detailOpen} title="质量放行详情" onClose={() => setDetailOpen(false)}>
        <ReleaseDetailContent selected={selected} detailError={detailError} detailLoading={detailLoading} onRefresh={() => openDetail(selected)} />
      </RecordDialog>

      {formModal ? (
        <Modal wide title={formModal.mode === "edit" ? "编辑质量放行草稿" : "新增质量放行草稿"} onClose={() => !saving && setFormModal(null)}>
          {optionsError ? <div className="inline-error">{optionsError}</div> : null}
          {optionsLoading ? <p className="loading-hint">表单选项加载中…</p> : null}
          <form onSubmit={saveDraft}>
            <DraftForm errors={formErrors} form={formModal.form} mode={formModal.mode} onChange={updateForm} onReportChange={changeReport} onTypeChange={changeReleaseType} options={options} />
            <div className="modal-actions"><button className="ghost-button" disabled={saving} type="button" onClick={() => setFormModal(null)}>取消</button><button className="primary-button" disabled={saving || optionsLoading} type="submit">{saving ? "保存中" : "保存草稿"}</button></div>
          </form>
        </Modal>
      ) : null}

      {decisionModal ? (
        <Modal wide title="作出质量放行决定" onClose={() => !saving && setDecisionModal(null)}>
          <form onSubmit={saveDecision}>
            <DecisionForm errors={formErrors} form={decisionModal.form} item={decisionModal.item} onChange={(field, value) => setDecisionModal((current) => ({ ...current, form: { ...current.form, [field]: value } }))} />
            <div className="modal-actions"><button className="ghost-button" disabled={saving} type="button" onClick={() => setDecisionModal(null)}>取消</button><button className="primary-button" disabled={saving} type="submit">{saving ? "提交中" : "确认决定"}</button></div>
          </form>
        </Modal>
      ) : null}

      {revokeModal ? (
        <Modal title="撤销质量放行决定" onClose={() => !saving && setRevokeModal(null)}>
          <form onSubmit={saveRevoke}>
            {formErrors.length ? <div className="form-error">{formErrors.join("；")}</div> : null}
            <label>撤销原因 *<textarea value={revokeModal.reason} onChange={(event) => setRevokeModal({ ...revokeModal, reason: event.target.value })} /></label>
            <p className="boundary-note">撤销后将保留原决定、决定人和决定时间，并记录撤销人、撤销时间和原因。系统不会自动恢复为草稿，也不会自动创建新的放行记录。</p>
            <div className="modal-actions"><button className="ghost-button" disabled={saving} type="button" onClick={() => setRevokeModal(null)}>取消</button><button className="danger-button" disabled={saving} type="submit">{saving ? "撤销中" : "确认撤销"}</button></div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
