import RecordDialog from "../components/RecordDialog.jsx";
import "../components/trade-field-disclosure.css";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import "../components/operational-ledger-tables.css";
import "./insurance-summary-layout.css";
import { useEffect, useMemo, useRef, useState } from "react";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { getRouteFromHash, navigateTo } from "../navigation";
import { usePermissions } from "../permissions/PermissionContext";
import {
  createInsuranceRecord,
  disableInsuranceRecord,
  getInsuranceRecord,
  getInsuranceRecordSummary,
  listExportBatches,
  listInsuranceRecords,
  listSalesOrderExportRoutes,
  listShippingNodes,
  listUsers,
  updateInsuranceRecord,
} from "./insurance-record-api.mjs";
import {
  CLAIM_STATUS_OPTIONS,
  DOCUMENT_STATUS_OPTIONS,
  INSURANCE_CLAIM_BOUNDARY_TEXT,
  INSURANCE_DOCUMENT_BOUNDARY_TEXT,
  INSURANCE_FINANCE_BOUNDARY_TEXT,
  INSURANCE_RECORD_BOUNDARY_TEXT,
  INSURANCE_RECORD_DISABLE_CONFIRM_TEXT,
  INSURANCE_SAVE_REVIEW_TEXT,
  INSURANCE_STATUS_OPTIONS,
  INSURANCE_TYPE_LABELS,
  RECORD_STATUS_OPTIONS,
  RISK_LEVEL_OPTIONS,
  applyBatchSuggestion,
  applyRouteSuggestion,
  applyShippingNodeSuggestion,
  batchOptionLabel,
  createInsuranceRecordForm,
  createInsuranceRecordFormFromItem,
  displayInsuranceValue,
  filterInsuranceBatches,
  filterInsuranceShippingNodes,
  formatCoverageRate,
  formatInsuranceDate,
  formatInsuranceMoney,
  getExpiryDisplay,
  getFriendlyInsuranceError,
  getInsuranceRecordActionPermission,
  getInsuranceRecordSaveWarnings,
  getInsuranceTypeLabel,
  mapInsuranceFiltersToParams,
  mapInsuranceRecordFormToPayload,
  normalizeInsuranceSummary,
  routeOptionLabel,
  shippingNodeOptionLabel,
  validateInsuranceRecordForm,
} from "./insurance-record-utils.mjs";
import {
  clearInsuranceSourceFilters,
  describeInsuranceSourceFilters,
  parseInsuranceSourceFilters,
} from "./insurance-summary-utils.mjs";

const PAGE_SIZE = 12;

function createDefaultInsuranceFilters() {
  return { keyword: "", insuranceRecordNo: "", policyNo: "", salesOrderExportRouteId: "", exportBatchId: "", insuranceType: "", insuranceStatus: "", documentStatus: "", coverageEndAtFrom: "", coverageEndAtTo: "", expired: "", shippingNodeId: "", shipmentRefNo: "", insurerName: "", applicantParty: "", insuredParty: "", beneficiaryParty: "", responsibleDepartment: "", responsibleUserId: "", riskLevel: "", claimStatus: "", isCritical: "", status: "", expiringDays: "" };
}

function Modal({ children, onClose, title }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal insurance-record-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="icon-button" onClick={onClose} type="button" aria-label="关闭">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

function TextField({ checked, disabled = false, label, multiline = false, onChange, readOnly = false, type = "text", value = "" }) {
  if (type === "checkbox") {
    return <label className="checkbox-field"><input type="checkbox" checked={Boolean(checked)} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /><span>{label}</span></label>;
  }
  return (
    <label>
      {label}
      {multiline
        ? <textarea value={value ?? ""} disabled={disabled} readOnly={readOnly} onChange={(event) => onChange(event.target.value)} rows="3" />
        : <input type={type} value={value ?? ""} disabled={disabled} readOnly={readOnly} onChange={(event) => onChange(event.target.value)} />}
    </label>
  );
}

function SelectField({ children, disabled = false, label, onChange, value = "" }) {
  return <label>{label}<select value={value ?? ""} disabled={disabled} onChange={(event) => onChange(event.target.value)}>{children}</select></label>;
}

function DetailSection({ boundary, rows, title }) {
  return (
    <section className="insurance-detail-section">
      <div className="section-heading-row"><h4>{title}</h4></div>
      <div className="insurance-detail-grid">
        {rows.map(([label, value, stored]) => <div key={label}><span>{label}</span><strong translate={stored ? "no" : undefined}>{displayInsuranceValue(value)}</strong></div>)}
      </div>
      {boundary ? <p className="detail-boundary-text">{boundary}</p> : null}
    </section>
  );
}

function CurrencySummary({ amounts, title }) {
  const entries = Object.entries(amounts || {});
  return (
    <div className="insurance-currency-summary">
      <strong>{title}</strong>
      {!entries.length ? <span>—</span> : entries.map(([currency, amount]) => <span key={currency}>{formatInsuranceMoney(amount, currency)}</span>)}
    </div>
  );
}

function InsuranceSummary({ summary }) {
  const safe = normalizeInsuranceSummary(summary);
  const cards = [
    ["记录总数", safe.total, "normal"],
    ["待确认 / 待投保", safe.pendingInsuranceCount, "warning"],
    ["已投保", safe.insuredCount, "normal"],
    ["保单已出", safe.policyIssuedCount, "normal"],
    ["已生效", safe.inForceCount, "normal"],
    ["未来 7 天到期", safe.expiring7DaysCount, safe.expiring7DaysCount ? "warning" : "normal"],
  ];
  const more = [
    ["已到期", safe.expiredCount],
    ["高风险", safe.highRiskCount],
    ["缺少保单号", safe.missingPolicyNoCount],
    ["资料缺失", safe.missingDocumentCount],
    ["索赔未关闭", safe.openClaimCount],
    ["启用记录", safe.activeCount],
  ];
  return (
    <section className="module-surface insurance-summary-section">
      <div className="section-heading-row"><h3>保险台账摘要</h3><span>只读统计，不做汇率换算</span></div>
      <div className="summary-grid insurance-primary-summary">
        {cards.map(([label, value, tone]) => <div className={`summary-card ${tone}`} key={label}><span>{label}</span><strong>{value}</strong></div>)}
      </div>
      <div className="insurance-secondary-summary">
        <div className="insurance-compact-metrics">{more.map(([label, value]) => <span key={label}><small>{label}</small><strong>{value}</strong></span>)}</div>
        <div className="insurance-currency-grid">
          <CurrencySummary title="按币种保险金额" amounts={safe.insuredAmountByCurrency} />
          <CurrencySummary title="按币种参考保费" amounts={safe.premiumAmountByCurrency} />
        </div>
      </div>
    </section>
  );
}

function RelatedRecords({ items = [], title }) {
  return (
    <section className="insurance-detail-section">
      <div className="section-heading-row"><h4>{title}</h4><span>{items.length} 条</span></div>
      {!items.length ? <div className="section-empty compact-empty">暂无关联保险记录。</div> : (
        <ResponsiveRecordTable label={title} columns={["台账编号", "状态", "保单号", "保险金额", "保险终止时间", "风险"]}>
          {items.map((item) => <tr role="row" key={item.id}><RecordCell label="台账编号">{item.insuranceRecordNo}</RecordCell><RecordCell label="状态">{item.insuranceStatus}</RecordCell><RecordCell label="保单号">{item.policyNo || "—"}</RecordCell><RecordCell label="保险金额">{formatInsuranceMoney(item.insuredAmount, item.insuredCurrency)}</RecordCell><RecordCell label="保险终止时间">{formatInsuranceDate(item.coverageEndAt)}</RecordCell><RecordCell label="风险">{item.riskLevel || "—"}</RecordCell></tr>)}
        </ResponsiveRecordTable>
      )}
    </section>
  );
}

function InsuranceRecordForm({ batches, editing, errors, form, nodes, onChange, onClose, onSubmit, routes, saving, users, warnings }) {
  return (
    <form onSubmit={onSubmit}>
      <div className="insurance-form-section">
        <h4>基础与关联</h4>
        <div className="form-grid">
          <TextField label="保险台账编号 *" value={form.insuranceRecordNo} readOnly={Boolean(editing)} onChange={(value) => onChange("insuranceRecordNo", value)} />
          <SelectField label="销售订单出口路径 *" value={form.salesOrderExportRouteId} onChange={(value) => onChange("salesOrderExportRouteId", value)}><option value="">请选择路径</option>{routes.map((item) => <option key={item.id} value={item.id}>{routeOptionLabel(item)}</option>)}</SelectField>
          <SelectField label="出口批次" value={form.exportBatchId} onChange={(value) => onChange("exportBatchId", value)}><option value="">路径级保险准备</option>{batches.map((item) => <option key={item.id} value={item.id}>{batchOptionLabel(item)}</option>)}</SelectField>
          <SelectField label="船务节点" value={form.shippingNodeId} onChange={(value) => onChange("shippingNodeId", value)}><option value="">不关联具体节点</option>{nodes.map((item) => <option key={item.id} value={item.id}>{shippingNodeOptionLabel(item)}</option>)}</SelectField>
          <TextField label="船务归组编号" value={form.shipmentRefNoSnapshot} onChange={(value) => onChange("shipmentRefNoSnapshot", value)} />
          <SelectField label="保险类型 *" value={form.insuranceType} onChange={(value) => onChange("insuranceType", value)}>{Object.entries(INSURANCE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
          <SelectField label="保险状态 *" value={form.insuranceStatus} onChange={(value) => onChange("insuranceStatus", value)}>{INSURANCE_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <SelectField label="资料状态 *" value={form.documentStatus} onChange={(value) => onChange("documentStatus", value)}>{DOCUMENT_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <SelectField label="索赔状态 *" value={form.claimStatus} onChange={(value) => onChange("claimStatus", value)}>{CLAIM_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <SelectField label="风险等级" value={form.riskLevel} onChange={(value) => onChange("riskLevel", value)}>{RISK_LEVEL_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <TextField type="checkbox" label="关键保险记录" checked={form.isCritical} onChange={(value) => onChange("isCritical", value)} />
        </div>
        {!form.exportBatchId || !form.shippingNodeId ? <div className="inline-warning compact-warning">当前为路径级保险准备记录或尚未绑定完整执行对象。系统不会自动创建出口批次或船务节点。</div> : null}
      </div>

      <div className="insurance-form-section">
        <h4>责任和保险主体</h4>
        <div className="form-grid">
          <TextField label="责任部门 *" value={form.responsibleDepartment} onChange={(value) => onChange("responsibleDepartment", value)} />
          <SelectField label="内部责任人" value={form.responsibleUserId} onChange={(value) => onChange("responsibleUserId", value)}><option value="">不选择系统用户</option>{users.map((item) => <option key={item.id} value={item.id}>{item.name} / {item.department || item.email}</option>)}</SelectField>
          <TextField label="保险责任主体" value={form.insuranceResponsibleParty} onChange={(value) => onChange("insuranceResponsibleParty", value)} />
          <TextField label="保险公司" value={form.insurerName} onChange={(value) => onChange("insurerName", value)} />
          <TextField label="保险经纪 / 代理" value={form.brokerName} onChange={(value) => onChange("brokerName", value)} />
          <TextField label="投保人" value={form.applicantParty} onChange={(value) => onChange("applicantParty", value)} />
          <TextField label="被保险人" value={form.insuredParty} onChange={(value) => onChange("insuredParty", value)} />
          <TextField label="受益人" value={form.beneficiaryParty} onChange={(value) => onChange("beneficiaryParty", value)} />
        </div>
      </div>

      <div className="insurance-form-section">
        <h4>保单和保险期间</h4>
        <div className="form-grid">
          <TextField label="保单号" value={form.policyNo} onChange={(value) => onChange("policyNo", value)} />
          <TextField label="保险凭证号" value={form.certificateNo} onChange={(value) => onChange("certificateNo", value)} />
          <TextField label="保单签发时间" type="datetime-local" value={form.policyIssuedAt} onChange={(value) => onChange("policyIssuedAt", value)} />
          <TextField label="保单生效时间" type="datetime-local" value={form.policyEffectiveAt} onChange={(value) => onChange("policyEffectiveAt", value)} />
          <TextField label="保险起始时间" type="datetime-local" value={form.coverageStartAt} onChange={(value) => onChange("coverageStartAt", value)} />
          <TextField label="保险终止时间" type="datetime-local" value={form.coverageEndAt} onChange={(value) => onChange("coverageEndAt", value)} />
        </div>
      </div>

      <div className="insurance-form-section">
        <h4>金额和承保范围</h4>
        <div className="form-grid">
          <TextField label="保险金额" type="number" value={form.insuredAmount} onChange={(value) => onChange("insuredAmount", value)} />
          <TextField label="保险金额币种" value={form.insuredCurrency} onChange={(value) => onChange("insuredCurrency", value)} />
          <TextField label="承保比例 (%)" type="number" value={form.coverageRate} onChange={(value) => onChange("coverageRate", value)} />
          <TextField label="参考保费" type="number" value={form.premiumAmount} onChange={(value) => onChange("premiumAmount", value)} />
          <TextField label="参考保费币种" value={form.premiumCurrency} onChange={(value) => onChange("premiumCurrency", value)} />
          <TextField label="免赔说明" value={form.deductibleNote} onChange={(value) => onChange("deductibleNote", value)} />
          <TextField label="保险条款" value={form.coverageClause} onChange={(value) => onChange("coverageClause", value)} />
          <TextField label="承保范围" value={form.coverageScope} onChange={(value) => onChange("coverageScope", value)} />
          <TextField label="附加险" value={form.additionalCoverage} onChange={(value) => onChange("additionalCoverage", value)} />
        </div>
        <p className="detail-boundary-text">{INSURANCE_FINANCE_BOUNDARY_TEXT}</p>
      </div>

      <details className="form-details trade-field-disclosure"><summary>运输快照字段</summary><div className="form-grid">
        <TextField label="起运地点" value={form.originPlace} onChange={(value) => onChange("originPlace", value)} />
        <TextField label="目的地点" value={form.destinationPlace} onChange={(value) => onChange("destinationPlace", value)} />
        <TextField label="运输方式" value={form.transportMode} onChange={(value) => onChange("transportMode", value)} />
        <TextField label="船名" value={form.vesselName} onChange={(value) => onChange("vesselName", value)} />
        <TextField label="航次" value={form.voyageNo} onChange={(value) => onChange("voyageNo", value)} />
        <TextField label="提单号" value={form.billOfLadingNo} onChange={(value) => onChange("billOfLadingNo", value)} />
        <TextField label="集装箱号" value={form.containerNo} onChange={(value) => onChange("containerNo", value)} />
      </div></details>

      <details className="form-details trade-field-disclosure"><summary>资料引用字段</summary><div className="form-grid">
        <TextField label="保单资料引用" multiline value={form.policyDocumentRef} onChange={(value) => onChange("policyDocumentRef", value)} />
        <TextField label="保险凭证引用" multiline value={form.certificateDocumentRef} onChange={(value) => onChange("certificateDocumentRef", value)} />
        <TextField label="发票资料引用" multiline value={form.invoiceDocumentRef} onChange={(value) => onChange("invoiceDocumentRef", value)} />
        <TextField label="索赔资料引用" multiline value={form.claimDocumentRef} onChange={(value) => onChange("claimDocumentRef", value)} />
        <TextField label="资料要求" multiline value={form.documentRequirement} onChange={(value) => onChange("documentRequirement", value)} />
      </div><p className="detail-boundary-text">{INSURANCE_DOCUMENT_BOUNDARY_TEXT}</p></details>

      <details className="form-details trade-field-disclosure"><summary>索赔摘要字段</summary><div className="form-grid">
        <TextField label="索赔金额" type="number" value={form.claimAmount} onChange={(value) => onChange("claimAmount", value)} />
        <TextField label="索赔金额币种" value={form.claimCurrency} onChange={(value) => onChange("claimCurrency", value)} />
        <TextField label="索赔说明" multiline value={form.claimNote} onChange={(value) => onChange("claimNote", value)} />
      </div><p className="detail-boundary-text">{INSURANCE_CLAIM_BOUNDARY_TEXT}</p></details>

      <div className="insurance-form-section"><h4>风险与备注</h4><div className="form-grid">
        <TextField label="风险说明" multiline value={form.riskNote} onChange={(value) => onChange("riskNote", value)} />
        <TextField label="异常说明" multiline value={form.exceptionNote} onChange={(value) => onChange("exceptionNote", value)} />
        <TextField label="备注" multiline value={form.remark} onChange={(value) => onChange("remark", value)} />
      </div></div>

      {errors.length ? <div className="section-error"><strong>请修正：</strong><ul>{errors.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
      {warnings.length ? <div className="inline-warning"><strong>保存前内部复核提示：</strong><ul>{warnings.map((item) => <li key={item}>{item}</li>)}</ul><p>{INSURANCE_SAVE_REVIEW_TEXT}</p></div> : null}
      <div className="modal-actions"><button className="ghost-button" disabled={saving} type="button" onClick={onClose}>取消</button><button className="primary-button" disabled={saving} type="submit">{saving ? "保存中" : "保存保险记录"}</button></div>
    </form>
  );
}

export default function InsuranceRecordManagementPage() {
  const { canDo } = usePermissions();
  const canCreate = canDo(getInsuranceRecordActionPermission("create"));
  const canEdit = canDo(getInsuranceRecordActionPermission("edit"));
  const canDisable = canDo(getInsuranceRecordActionPermission("disable"));
  const canLoadUsers = canDo("system.users.manage");
  const initialSourceFilters = parseInsuranceSourceFilters(getRouteFromHash());
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(normalizeInsuranceSummary());
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [detailError, setDetailError] = useState("");
  const [filters, setFilters] = useState(() => ({ ...createDefaultInsuranceFilters(), ...initialSourceFilters }));
  const [sourceFilters, setSourceFilters] = useState(initialSourceFilters);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [error, setError] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [optionWarning, setOptionWarning] = useState("");
  const [message, setMessage] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(createInsuranceRecordForm());
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [disablingId, setDisablingId] = useState("");
  const [options, setOptions] = useState({ routes: [], batches: [], nodes: [], users: [] });
  const [usersLoaded, setUsersLoaded] = useState(false);
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  const selectedRoute = options.routes.find((item) => item.id === form.salesOrderExportRouteId) || null;
  const allowedBatches = useMemo(() => filterInsuranceBatches(options.batches, form.salesOrderExportRouteId), [options.batches, form.salesOrderExportRouteId]);
  const allowedNodes = useMemo(() => filterInsuranceShippingNodes(options.nodes, form.salesOrderExportRouteId, form.exportBatchId), [options.nodes, form.salesOrderExportRouteId, form.exportBatchId]);
  const formWarnings = useMemo(() => getInsuranceRecordSaveWarnings(form, { route: selectedRoute, shippingNodes: options.nodes }), [form, selectedRoute, options.nodes]);
  const sourceFilterTags = useMemo(() => describeInsuranceSourceFilters(sourceFilters), [sourceFilters]);

  async function loadOptions() {
    const results = await Promise.allSettled([
      listSalesOrderExportRoutes({ pageSize: 200, status: "启用" }),
      listExportBatches({ pageSize: 200 }),
      listShippingNodes({ pageSize: 200, status: "启用" }),
    ]);
    const value = (index) => results[index].status === "fulfilled" ? results[index].value : { items: [] };
    const failed = results.filter((item) => item.status === "rejected");
    setOptions((current) => ({
      routes: value(0).items || [],
      batches: value(1).items || [],
      nodes: value(2).items || [],
      users: current.users,
    }));
    setOptionWarning(failed.length ? "部分关联选项加载失败，保险列表仍可使用；请刷新后再维护关联字段。" : "");
  }

  function preserveResponsibleUser(user) {
    if (!user?.id) return;
    setOptions((current) => current.users.some((item) => item.id === user.id)
      ? current
      : { ...current, users: [...current.users, user] });
  }

  async function ensureUserOptions(user) {
    preserveResponsibleUser(user);
    if (!canLoadUsers || usersLoaded) return;
    try {
      const data = await listUsers({ pageSize: 200 });
      setOptions((current) => ({ ...current, users: data.items || data || [] }));
    } catch (loadError) {
      setOptionWarning(getFriendlyInsuranceError(loadError, "用户选项暂时无法加载，可继续使用保险责任主体文本。"));
    } finally {
      setUsersLoaded(true);
    }
  }

  async function loadList(nextPage = page) {
    setLoading(true); setError("");
    try {
      const data = await listInsuranceRecords({ ...mapInsuranceFiltersToParams(filters), page: nextPage, pageSize: PAGE_SIZE });
      const nextItems = data.items || [];
      setItems(nextItems); setTotal(data.total || 0); setPage(nextPage);
    } catch (loadError) { setError(getFriendlyInsuranceError(loadError, "加载保险台账失败")); }
    finally { setLoading(false); }
  }

  async function loadSummary() {
    setSummaryLoading(true); setSummaryError("");
    try {
      const data = await getInsuranceRecordSummary({ salesOrderExportRouteId: filters.salesOrderExportRouteId, exportBatchId: filters.exportBatchId, shippingNodeId: filters.shippingNodeId, shipmentRefNo: filters.shipmentRefNo });
      setSummary(normalizeInsuranceSummary(data));
    } catch (loadError) { setSummaryError(getFriendlyInsuranceError(loadError, "保险摘要暂时无法加载")); setSummary(normalizeInsuranceSummary()); }
    finally { setSummaryLoading(false); }
  }

  useEffect(() => { loadOptions().catch((loadError) => setOptionWarning(getFriendlyInsuranceError(loadError, "加载关联选项失败"))); }, []);
  useEffect(() => { loadList(1); loadSummary(); }, [filters]);
  useEffect(() => {
    function syncSourceFilters() {
      const nextSourceFilters = parseInsuranceSourceFilters(getRouteFromHash());
      setSourceFilters(nextSourceFilters);
      setFilters((current) => ({ ...clearInsuranceSourceFilters(current), ...nextSourceFilters }));
    }
    window.addEventListener("hashchange", syncSourceFilters);
    return () => window.removeEventListener("hashchange", syncSourceFilters);
  }, []);

  function updateFilter(field, value) { setFilters((current) => ({ ...current, [field]: value })); }
  function resetFilters() { setFilters(createDefaultInsuranceFilters()); setSourceFilters({}); navigateTo("insurance-records"); }
  function clearSourceOnly() {
    setFilters((current) => clearInsuranceSourceFilters(current));
    setSourceFilters({});
    navigateTo("insurance-records");
  }

  function updateForm(field, value) {
    setForm((current) => {
      if (field === "salesOrderExportRouteId") return applyRouteSuggestion(current, options.routes.find((item) => item.id === value) || { id: value });
      if (field === "exportBatchId") return applyBatchSuggestion(current, options.batches.find((item) => item.id === value) || { id: value });
      if (field === "shippingNodeId") return applyShippingNodeSuggestion(current, options.nodes.find((item) => item.id === value) || { id: value });
      return { ...current, [field]: value };
    });
  }

  function openCreate() { setEditing(null); setForm(createInsuranceRecordForm()); setFormErrors([]); setModalOpen(true); void ensureUserOptions(); }
  function openEdit(item) { setEditing(item); setForm(createInsuranceRecordFormFromItem(item)); setFormErrors([]); setModalOpen(true); void ensureUserOptions(item.responsibleUser); }

  async function selectItem(item) {
    const request = ++detailRequest.current;
    setDetailOpen(true);
    setSelected(null);
    setDetailError("");
    try {
      const detail = await getInsuranceRecord(item.id);
      if (request !== detailRequest.current) return;
      setSelected(detail);
    } catch (loadError) {
      if (request === detailRequest.current) setDetailError(getFriendlyInsuranceError(loadError, "加载保险记录详情失败"));
    }
  }

  async function submit(event) {
    event.preventDefault();
    const errors = validateInsuranceRecordForm(form);
    setFormErrors(errors);
    if (errors.length) return;
    setSaving(true);
    try {
      const payload = mapInsuranceRecordFormToPayload(form, { editing: Boolean(editing) });
      const saved = editing ? await updateInsuranceRecord(editing.id, payload) : await createInsuranceRecord(payload);
      setModalOpen(false); setMessage(editing ? "保险记录已更新" : "保险记录已创建");
      await Promise.all([loadList(page), loadSummary()]);
      setSelected(await getInsuranceRecord(saved.id));
    } catch (saveError) { setFormErrors([getFriendlyInsuranceError(saveError, "保存保险记录失败")]); }
    finally { setSaving(false); }
  }

  async function disable(item) {
    if (!window.confirm(INSURANCE_RECORD_DISABLE_CONFIRM_TEXT)) return;
    setDisablingId(item.id);
    try { await disableInsuranceRecord(item.id); setMessage("保险记录已停用"); await Promise.all([loadList(1), loadSummary()]); }
    catch (disableError) { setError(getFriendlyInsuranceError(disableError, "停用保险记录失败")); }
    finally { setDisablingId(""); }
  }

  return (
    <section className="page-stack insurance-record-page">
      <div className="page-heading"><p className="eyebrow">业务主线 / 保险台账</p><h2>保险台账</h2><p>按出口路径或批次核对投保安排和保单资料。承保与索赔以正式凭证及保险公司确认为准。</p></div>
      <PageGuide {...pageGuideContent.insuranceRecords} title="投保记录与正式凭证" />
      {error ? <div className="section-error">{error}</div> : null}
      {message ? <div className="section-success">{message}</div> : null}
      {optionWarning ? <div className="inline-warning">{optionWarning}</div> : null}
      {summaryError ? <div className="inline-warning">{summaryError}，列表仍可继续使用。</div> : null}
      {summaryLoading ? <div className="section-state">正在加载保险摘要</div> : <InsuranceSummary summary={summary} />}
      {sourceFilterTags.length ? <div className="insurance-source-filter-bar">
        <div><strong>当前来源筛选</strong>{sourceFilterTags.map((item) => <span key={item.key}>{item.label}：{item.value}</span>)}</div>
        <button className="ghost-button compact" type="button" onClick={clearSourceOnly}>清除来源筛选</button>
      </div> : null}

      <section className="module-surface">
        <div className="section-heading-row"><h3>筛选</h3><div className="button-row"><button className="ghost-button compact" type="button" aria-haspopup="dialog" onClick={() => setAdvancedOpen(true)}>展开高级筛选</button><button className="ghost-button compact" type="button" onClick={resetFilters}>重置</button><button className="ghost-button compact" type="button" onClick={() => { loadList(page); loadSummary(); }}>刷新</button>{canCreate ? <button className="primary-button" type="button" onClick={openCreate}>新增保险记录</button> : null}</div></div>
        <div className="filters-grid insurance-filter-grid">
          <TextField label="关键词" value={filters.keyword} onChange={(value) => updateFilter("keyword", value)} />
          <TextField label="保险台账编号" value={filters.insuranceRecordNo} onChange={(value) => updateFilter("insuranceRecordNo", value)} />
          <TextField label="保单号" value={filters.policyNo} onChange={(value) => updateFilter("policyNo", value)} />
          <SelectField label="出口路径" value={filters.salesOrderExportRouteId} onChange={(value) => updateFilter("salesOrderExportRouteId", value)}><option value="">全部路径</option>{options.routes.map((item) => <option key={item.id} value={item.id}>{routeOptionLabel(item)}</option>)}</SelectField>
          <SelectField label="出口批次" value={filters.exportBatchId} onChange={(value) => updateFilter("exportBatchId", value)}><option value="">全部批次</option>{options.batches.map((item) => <option key={item.id} value={item.id}>{batchOptionLabel(item)}</option>)}</SelectField>
          <SelectField label="保险类型" value={filters.insuranceType} onChange={(value) => updateFilter("insuranceType", value)}><option value="">全部类型</option>{Object.entries(INSURANCE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
          <SelectField label="保险状态" value={filters.insuranceStatus} onChange={(value) => updateFilter("insuranceStatus", value)}><option value="">全部状态</option>{INSURANCE_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <SelectField label="资料状态" value={filters.documentStatus} onChange={(value) => updateFilter("documentStatus", value)}><option value="">全部状态</option>{DOCUMENT_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <TextField label="保险终止日期起" type="date" value={filters.coverageEndAtFrom} onChange={(value) => updateFilter("coverageEndAtFrom", value)} />
          <TextField label="保险终止日期止" type="date" value={filters.coverageEndAtTo} onChange={(value) => updateFilter("coverageEndAtTo", value)} />
          <SelectField label="是否已过期" value={filters.expired} onChange={(value) => updateFilter("expired", value)}><option value="">全部</option><option value="true">已过期</option><option value="false">未过期</option></SelectField>
        </div>
        <RecordDialog open={advancedOpen} title="高级筛选" onClose={() => setAdvancedOpen(false)}>
          <div className="filters-grid insurance-filter-grid advanced">
          <SelectField label="船务节点" value={filters.shippingNodeId} onChange={(value) => updateFilter("shippingNodeId", value)}><option value="">全部节点</option>{options.nodes.map((item) => <option key={item.id} value={item.id}>{shippingNodeOptionLabel(item)}</option>)}</SelectField>
          <TextField label="船务归组编号" value={filters.shipmentRefNo} onChange={(value) => updateFilter("shipmentRefNo", value)} />
          <TextField label="保险公司" value={filters.insurerName} onChange={(value) => updateFilter("insurerName", value)} />
          <TextField label="投保人" value={filters.applicantParty} onChange={(value) => updateFilter("applicantParty", value)} />
          <TextField label="被保险人" value={filters.insuredParty} onChange={(value) => updateFilter("insuredParty", value)} />
          <TextField label="受益人" value={filters.beneficiaryParty} onChange={(value) => updateFilter("beneficiaryParty", value)} />
          <TextField label="责任部门" value={filters.responsibleDepartment} onChange={(value) => updateFilter("responsibleDepartment", value)} />
          <SelectField label="责任人" value={filters.responsibleUserId} onChange={(value) => updateFilter("responsibleUserId", value)}><option value="">全部责任人</option>{options.users.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField>
          <SelectField label="风险等级" value={filters.riskLevel} onChange={(value) => updateFilter("riskLevel", value)}><option value="">全部风险</option>{RISK_LEVEL_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <SelectField label="索赔状态" value={filters.claimStatus} onChange={(value) => updateFilter("claimStatus", value)}><option value="">全部索赔状态</option>{CLAIM_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <SelectField label="关键记录" value={filters.isCritical} onChange={(value) => updateFilter("isCritical", value)}><option value="">全部</option><option value="true">是</option><option value="false">否</option></SelectField>
          <SelectField label="启停状态" value={filters.status} onChange={(value) => updateFilter("status", value)}><option value="">默认仅启用</option>{RECORD_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <TextField label="即将到期天数" type="number" value={filters.expiringDays} onChange={(value) => updateFilter("expiringDays", value)} />
        </div>
        </RecordDialog>
      </section>

      <section className="module-surface insurance-list-section">
        <div className="section-heading-row"><h3>保险记录列表</h3><span>{total} 条</span></div>
        {loading ? <div className="section-state">正在加载保险台账</div> : null}
        {!loading && !items.length ? <div className="section-empty">暂无保险台账记录。可根据出口路径建立内部保险准备记录。</div> : null}
        {!loading && items.length ? <ResponsiveRecordTable label="保险记录列表" columns={["台账编号", "出口路径", "保险金额", "保险状态", "到期日", "操作"]}>
            {items.map((item) => (
              <tr role="row" key={item.id} className={selected?.id === item.id ? "selected-row" : ""}>
                <RecordCell label="台账编号"><b>{item.insuranceRecordNo}</b><small className="ledger-secondary">{getInsuranceTypeLabel(item.insuranceType)}</small></RecordCell>
                <RecordCell label="出口路径">{item.salesOrderExportRoute?.routeNo || item.salesOrderExportRouteNoSnapshot || "—"}</RecordCell>
                <RecordCell label="保险金额">{formatInsuranceMoney(item.insuredAmount, item.insuredCurrency)}<small className="ledger-secondary">承保比例：{formatCoverageRate(item.coverageRate)}</small></RecordCell>
                <RecordCell label="保险状态">{item.insuranceStatus}<small className="ledger-secondary">风险：{item.riskLevel || "—"}</small></RecordCell>
                <RecordCell label="到期日">{formatInsuranceDate(item.coverageEndAt)}<small className="ledger-secondary">{getExpiryDisplay(item)}</small></RecordCell>
                <RecordCell actions>
                  <div className="table-actions">
                    <button className="table-action-button" type="button" onClick={() => selectItem(item)}>查看详情</button>
                    {canEdit ? <button className="table-action-button" type="button" onClick={() => openEdit(item)}>编辑</button> : null}{canDisable && item.status !== "停用" ? <button className="table-action-button danger" disabled={disablingId === item.id} type="button" onClick={() => disable(item)}>{disablingId === item.id ? "停用中" : "停用"}</button> : null}
                  </div>
                </RecordCell>
              </tr>
            ))}
          </ResponsiveRecordTable> : null}
        <div className="pagination-row"><button className="ghost-button compact" disabled={page <= 1} onClick={() => loadList(page - 1)} type="button">上一页</button><span>第 {page} / {totalPages} 页</span><button className="ghost-button compact" disabled={page >= totalPages} onClick={() => loadList(page + 1)} type="button">下一页</button></div>
      </section>

      <RecordDialog open={detailOpen} title="保险记录详情" onClose={() => setDetailOpen(false)}>
        <section className="module-surface insurance-detail-surface">
          <div className="section-heading-row"><h3>保险记录详情</h3>{selected && canEdit ? <button className="ghost-button compact" type="button" onClick={() => openEdit(selected)}>编辑</button> : null}</div>
          {!selected ? detailError ? <p className="section-error" role="alert">{detailError}</p> : <p role="status">读取中…</p> : <>
            <div className="insurance-detail-columns">
              <DetailSection title="基础信息" rows={[["保险台账编号", selected.insuranceRecordNo, true], ["保险类型", getInsuranceTypeLabel(selected.insuranceType)], ["保险状态", selected.insuranceStatus], ["资料状态", selected.documentStatus], ["索赔状态", selected.claimStatus], ["关键记录", selected.isCritical ? "是" : "否"], ["风险等级", selected.riskLevel], ["启停状态", selected.status], ["创建时间", formatInsuranceDate(selected.createdAt)], ["更新时间", formatInsuranceDate(selected.updatedAt)]]} />
              <DetailSection title="关联信息" rows={[["出口路径", selected.salesOrderExportRoute ? routeOptionLabel(selected.salesOrderExportRoute) : null], ["路径类型", selected.salesOrderExportRoute?.routeType], ["路径状态", selected.salesOrderExportRoute?.routeStatus], ["目的国", selected.salesOrderExportRoute?.destinationCountry, true], ["贸易术语", selected.salesOrderExportRoute?.tradeTerm, true], ["出口批次", selected.exportBatch?.exportBatchNo, true], ["出口批次状态", selected.exportBatch?.exportStatus], ["船务节点", selected.shippingNode?.nodeName, true], ["船务节点状态", selected.shippingNode?.nodeStatus], ["船务归组编号", selected.shipmentRefNoSnapshot, true], ["路径编号快照", selected.salesOrderExportRouteNoSnapshot, true], ["批次编号快照", selected.exportBatchNoSnapshot, true], ["节点编号快照", selected.shippingNodeNoSnapshot, true]]} />
              <DetailSection title="保险主体" rows={[["保险公司", selected.insurerName, true], ["保险经纪 / 代理", selected.brokerName, true], ["投保人", selected.applicantParty, true], ["被保险人", selected.insuredParty, true], ["受益人", selected.beneficiaryParty, true], ["保险责任主体", selected.insuranceResponsibleParty, true], ["内部责任部门", selected.responsibleDepartment, true], ["内部责任人", selected.responsibleUser?.name, true]]} />
              <DetailSection title="保单和期间" rows={[["保单号", selected.policyNo, true], ["保险凭证号", selected.certificateNo, true], ["保单签发时间", formatInsuranceDate(selected.policyIssuedAt)], ["保单生效时间", formatInsuranceDate(selected.policyEffectiveAt)], ["保险起始时间", formatInsuranceDate(selected.coverageStartAt)], ["保险终止时间", formatInsuranceDate(selected.coverageEndAt)], ["是否已过期", selected.isExpired ? "是" : "否"], ["是否即将到期", selected.isExpiringSoon ? "是" : "否"], ["到期提示", getExpiryDisplay(selected)]]} />
              <DetailSection title="金额和承保范围" boundary={INSURANCE_FINANCE_BOUNDARY_TEXT} rows={[["保险金额", formatInsuranceMoney(selected.insuredAmount, selected.insuredCurrency)], ["承保比例", formatCoverageRate(selected.coverageRate)], ["参考保费", formatInsuranceMoney(selected.premiumAmount, selected.premiumCurrency)], ["免赔说明", selected.deductibleNote, true], ["保险条款", selected.coverageClause, true], ["承保范围", selected.coverageScope, true], ["附加险", selected.additionalCoverage, true]]} />
              <DetailSection title="运输快照" rows={[["起运地点", selected.originPlace, true], ["目的地点", selected.destinationPlace, true], ["运输方式", selected.transportMode, true], ["船名", selected.vesselName, true], ["航次", selected.voyageNo, true], ["提单号", selected.billOfLadingNo, true], ["集装箱号", selected.containerNo, true]]} />
              <DetailSection title="资料引用" boundary={INSURANCE_DOCUMENT_BOUNDARY_TEXT} rows={[["保单资料引用", selected.policyDocumentRef, true], ["保险凭证引用", selected.certificateDocumentRef, true], ["发票资料引用", selected.invoiceDocumentRef, true], ["索赔资料引用", selected.claimDocumentRef, true], ["资料要求", selected.documentRequirement, true]]} />
              <DetailSection title="索赔摘要" boundary={INSURANCE_CLAIM_BOUNDARY_TEXT} rows={[["索赔状态", selected.claimStatus], ["索赔金额", formatInsuranceMoney(selected.claimAmount, selected.claimCurrency)], ["索赔说明", selected.claimNote, true]]} />
            </div>
            <section className="insurance-detail-section"><div className="section-heading-row"><h4>风险提示</h4><span>只读，不写回数据</span></div><div className="insurance-risk-grid">
              <span>到期：{getExpiryDisplay(selected)}</span>
              {selected.tradeTermInsuranceHint ? <span>{selected.tradeTermInsuranceHint}</span> : null}
              {(selected.coveragePeriodRisk || []).map((item) => <span key={item}>{item}</span>)}
              {(selected.missingDocumentFlags || []).map((item) => <span key={item}>{item}</span>)}
              {(selected.riskFlags || []).map((item) => <span key={item}>{item}</span>)}
            </div><p className="detail-boundary-text">{selected.boundaryNote || INSURANCE_RECORD_BOUNDARY_TEXT}</p></section>
            <RelatedRecords title="同一路径最近保险记录" items={selected.recentRouteRecords || []} />
            <RelatedRecords title="同一船务归组保险记录" items={selected.shipmentInsuranceRecords || []} />
          </>}
        </section>
      </RecordDialog>

      {modalOpen ? <Modal title={editing ? "编辑保险记录" : "新增保险记录"} onClose={() => !saving && setModalOpen(false)}><InsuranceRecordForm batches={allowedBatches} editing={editing} errors={formErrors} form={form} nodes={allowedNodes} onChange={updateForm} onClose={() => setModalOpen(false)} onSubmit={submit} routes={options.routes} saving={saving} users={options.users} warnings={formWarnings} /></Modal> : null}
    </section>
  );
}
