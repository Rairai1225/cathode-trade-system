import RecordDialog from "../components/RecordDialog.jsx";
import "../components/trade-field-disclosure.css";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import "../components/operational-ledger-tables.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import InsuranceSummaryPanel from "../insurance-records/InsuranceSummaryPanel";
import ReferenceOptionsNotice from "../options/ReferenceOptionsNotice";
import { useLazyReferenceOptions } from "../options/useLazyReferenceOptions";
import { usePermissions } from "../permissions/PermissionContext";
import {
  createShippingNode,
  disableShippingNode,
  getShippingNode,
  getShippingNodeSummary,
  listShippingNodes,
  updateShippingNode,
} from "./shipping-node-api.mjs";
import {
  LEG_TYPE_LABELS,
  NODE_STATUS_OPTIONS,
  NODE_TYPE_LABELS,
  RECORD_STATUS_OPTIONS,
  RISK_LEVEL_OPTIONS,
  SHIPPING_NODE_DISABLE_CONFIRM_TEXT,
  batchOptionLabel,
  carrierOptionLabel,
  createShippingNodeForm,
  createShippingNodeFormFromItem,
  displayShippingValue,
  formatShippingDate,
  getLegTypeLabel,
  getNodeTypeLabel,
  getShippingNodeActionPermission,
  getShippingNodeSaveWarnings,
  mapShippingNodeFormToPayload,
  normalizeShippingSummary,
  routeOptionLabel,
  validateShippingNodeForm,
} from "./shipping-node-utils.mjs";

const PAGE_SIZE = 12;

function Modal({ children, onClose, title }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="icon-button" onClick={onClose} type="button" aria-label="关闭">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

function TextField({ checked, disabled = false, label, onChange, readOnly = false, type = "text", value = "" }) {
  if (type === "checkbox") {
    return (
      <label className="checkbox-field">
        <input type="checkbox" checked={Boolean(checked)} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
        <span>{label}</span>
      </label>
    );
  }
  return (
    <label>
      {label}
      <input type={type} value={value ?? ""} disabled={disabled} readOnly={readOnly} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function SelectField({ children, disabled = false, label, onChange, value = "" }) {
  return (
    <label>
      {label}
      <select value={value ?? ""} disabled={disabled} onChange={(event) => onChange(event.target.value)}>{children}</select>
    </label>
  );
}

function DetailSection({ rows, title }) {
  return (
    <div className="info-block">
      <strong>{title}</strong>
      <div className="status-grid">
        {rows.map(([label, value, stored]) => (
          <div key={label}><span>{label}</span><strong translate={stored ? "no" : undefined}>{displayShippingValue(value)}</strong></div>
        ))}
      </div>
    </div>
  );
}

function ShippingSummary({ summary }) {
  const safe = normalizeShippingSummary(summary);
  const next = safe.nextCriticalNodes[0];
  const cards = [
    ["节点总数", safe.total],
    ["已完成", safe.completedCount],
    ["逾期", safe.overdueCount],
    ["未来 3 天", safe.upcoming3DaysCount],
    ["已延期", safe.delayedCount],
    ["高风险", safe.highRiskCount],
    ["未明确责任人", safe.withoutResponsibleUserCount],
    ["下一关键节点", next ? `${next.nodeName} / ${formatShippingDate(next.plannedAt)}` : "—"],
  ];
  return (
    <section className="module-surface">
      <div className="section-heading-row"><h3>船务节点摘要</h3><span>只读规则型统计</span></div>
      <div className="summary-grid">
        {cards.map(([label, value], index) => (
          <div className={`summary-card ${index === 2 || index === 5 ? "warning" : "normal"}`} key={label}>
            <span>{label}</span><strong>{value}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function Timeline({ items = [] }) {
  return (
    <div className="info-block">
      <strong>同票节点时间线</strong>
      {!items.length ? <p>暂无同票节点。</p> : (
        <ResponsiveRecordTable label="同票节点时间线" columns={["顺序", "节点", "计划时间", "实际时间", "状态", "责任人/主体", "风险"]}>
          {items.map((item) => (
            <tr role="row" key={item.id}>
              <RecordCell label="顺序">{item.sequence}</RecordCell><RecordCell label="节点">{item.nodeName}</RecordCell><RecordCell label="计划时间">{formatShippingDate(item.plannedAt)}</RecordCell>
              <RecordCell label="实际时间">{formatShippingDate(item.actualAt)}</RecordCell><RecordCell label="状态">{item.nodeStatus}</RecordCell>
              <RecordCell label="责任人/主体">{item.responsibleUser?.name || item.responsibleParty || "—"}</RecordCell><RecordCell label="风险">{item.riskLevel || "—"}</RecordCell>
            </tr>
          ))}
        </ResponsiveRecordTable>
      )}
    </div>
  );
}

function ShippingNodeForm({ batches, carriers, editing, form, onChange, onClose, onSubmit, routes, users, warnings, errors }) {
  return (
    <form className="modal-form" onSubmit={onSubmit}>
      <div className="form-grid">
        <TextField label="节点编号 *" value={form.nodeNo} readOnly={Boolean(editing)} onChange={(value) => onChange("nodeNo", value)} />
        <TextField label="船务归组编号 *" value={form.shipmentRefNo} onChange={(value) => onChange("shipmentRefNo", value)} />
        <SelectField label="销售订单出口路径 *" value={form.salesOrderExportRouteId} onChange={(value) => onChange("salesOrderExportRouteId", value)}>
          <option value="">请选择路径</option>
          {routes.map((item) => <option key={item.id} value={item.id}>{routeOptionLabel(item)}</option>)}
        </SelectField>
        <SelectField label="出口批次" value={form.exportBatchId} onChange={(value) => onChange("exportBatchId", value)}>
          <option value="">仅做路径级计划</option>
          {batches.map((item) => <option key={item.id} value={item.id}>{batchOptionLabel(item)}</option>)}
        </SelectField>
        <SelectField label="节点类型 *" value={form.nodeType} onChange={(value) => onChange("nodeType", value)}>
          {Object.entries(NODE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <TextField label="节点名称 *" value={form.nodeName} onChange={(value) => onChange("nodeName", value)} />
        <SelectField label="运输段 *" value={form.legType} onChange={(value) => onChange("legType", value)}>
          {Object.entries(LEG_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <TextField label="顺序 *" type="number" value={form.sequence} onChange={(value) => onChange("sequence", value)} />
        <SelectField label="节点状态 *" value={form.nodeStatus} onChange={(value) => onChange("nodeStatus", value)}>
          {NODE_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}
        </SelectField>
        <TextField label="计划时间 *" type="datetime-local" value={form.plannedAt} onChange={(value) => onChange("plannedAt", value)} />
        <TextField label="实际时间" type="datetime-local" value={form.actualAt} onChange={(value) => onChange("actualAt", value)} />
        <TextField label="时区" value={form.timeZone} onChange={(value) => onChange("timeZone", value)} />
        <TextField label="责任部门 *" value={form.responsibleDepartment} onChange={(value) => onChange("responsibleDepartment", value)} />
        <SelectField label="责任人" value={form.responsibleUserId} onChange={(value) => onChange("responsibleUserId", value)}>
          <option value="">不选择系统用户</option>
          {users.map((item) => <option key={item.id} value={item.id}>{item.name} / {item.department || item.email}</option>)}
        </SelectField>
        <TextField label="责任主体" value={form.responsibleParty} onChange={(value) => onChange("responsibleParty", value)} />
        <SelectField label="承运商" value={form.carrierId} onChange={(value) => onChange("carrierId", value)}>
          <option value="">未选择承运商</option>
          {carriers.map((item) => <option key={item.id} value={item.id}>{carrierOptionLabel(item)}</option>)}
        </SelectField>
        <TextField label="运输方式" value={form.transportMode} onChange={(value) => onChange("transportMode", value)} />
        <TextField label="起运港/出发地" value={form.originPort} onChange={(value) => onChange("originPort", value)} />
        <TextField label="目的港" value={form.destinationPort} onChange={(value) => onChange("destinationPort", value)} />
        <TextField label="节点地点" value={form.location} onChange={(value) => onChange("location", value)} />
        <TextField label="延期原因" value={form.delayReason} onChange={(value) => onChange("delayReason", value)} />
        <SelectField label="风险等级" value={form.riskLevel} onChange={(value) => onChange("riskLevel", value)}>
          {RISK_LEVEL_OPTIONS.map((item) => <option key={item}>{item}</option>)}
        </SelectField>
        <TextField type="checkbox" label="关键节点" checked={form.isCritical} onChange={(value) => onChange("isCritical", value)} />
      </div>
      <details className="form-details trade-field-disclosure">
        <summary>高级船务、单证与风险字段</summary>
        <div className="form-grid">
          <TextField label="中转港" value={form.transitPort} onChange={(value) => onChange("transitPort", value)} />
          <TextField label="订舱号" value={form.bookingNo} onChange={(value) => onChange("bookingNo", value)} />
          <TextField label="船名" value={form.vesselName} onChange={(value) => onChange("vesselName", value)} />
          <TextField label="航次" value={form.voyageNo} onChange={(value) => onChange("voyageNo", value)} />
          <TextField label="提单号" value={form.billOfLadingNo} onChange={(value) => onChange("billOfLadingNo", value)} />
          <TextField label="集装箱号" value={form.containerNo} onChange={(value) => onChange("containerNo", value)} />
          <TextField label="封条号" value={form.sealNo} onChange={(value) => onChange("sealNo", value)} />
          <TextField label="物流号" value={form.logisticsNo} onChange={(value) => onChange("logisticsNo", value)} />
          <TextField label="单证状态" value={form.documentStatus} onChange={(value) => onChange("documentStatus", value)} />
          <TextField label="单证要求" value={form.documentRequirement} onChange={(value) => onChange("documentRequirement", value)} />
          <TextField label="风险说明" value={form.riskNote} onChange={(value) => onChange("riskNote", value)} />
          <TextField label="异常说明" value={form.exceptionNote} onChange={(value) => onChange("exceptionNote", value)} />
          <TextField label="备注" value={form.remark} onChange={(value) => onChange("remark", value)} />
        </div>
      </details>
      {errors.length ? <div className="section-error"><strong>请修正：</strong><ul>{errors.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
      {warnings.length ? <div className="inline-warning"><strong>保存前内部复核提示：</strong><ul>{warnings.map((item) => <li key={item}>{item}</li>)}</ul><p>提示不代表船公司、港口、海关或客户正式确认，也不自动阻断出口业务动作。</p></div> : null}
      <div className="modal-actions"><button className="ghost-button" type="button" onClick={onClose}>取消</button><button className="primary-button" type="submit">保存节点</button></div>
    </form>
  );
}

export default function ShippingNodeManagementPage({ initialRouteId = "", initialBatchId = "" }) {
  const { canDo } = usePermissions();
  const canCreate = canDo(getShippingNodeActionPermission("create"));
  const canEdit = canDo(getShippingNodeActionPermission("edit"));
  const canDisable = canDo(getShippingNodeActionPermission("disable"));
  const canLoadUsers = canDo("system.users.manage");
  const carrierOptions = useLazyReferenceOptions({
    readPermission: "page.carriers",
    requestPath: "/carriers?pageSize=200",
    resourceKey: "承运商",
  });
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(normalizeShippingSummary());
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [detailError, setDetailError] = useState("");
  const [filters, setFilters] = useState({ keyword: "", shipmentRefNo: "", salesOrderExportRouteId: initialRouteId, exportBatchId: initialBatchId, nodeType: "", nodeStatus: "", plannedAtFrom: "", plannedAtTo: "", overdue: "", legType: "", responsibleDepartment: "", responsibleUserId: "", carrierId: "", riskLevel: "", isCritical: "", status: "" });
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(createShippingNodeForm());
  const [formErrors, setFormErrors] = useState([]);
  const [options, setOptions] = useState({ routes: [], batches: [], users: [] });
  const [usersLoaded, setUsersLoaded] = useState(false);
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  const selectedRoute = options.routes.find((item) => item.id === form.salesOrderExportRouteId) || null;
  const allowedBatches = useMemo(
    () => options.batches.filter((item) => item.salesOrderExportRouteId === form.salesOrderExportRouteId),
    [options.batches, form.salesOrderExportRouteId],
  );
  const formWarnings = useMemo(() => getShippingNodeSaveWarnings(form, selectedRoute), [form, selectedRoute]);

  async function loadOptions() {
    const [routes, batches] = await Promise.all([
      apiRequest("/sales-order-export-routes?pageSize=200&status=启用").catch(() => ({ items: [] })),
      apiRequest("/p1/export-batches?pageSize=200").catch(() => ({ items: [] })),
    ]);
    const routeRows = routes.items || [];
    const batchRows = batches.items || [];
    const [linkedRoute, linkedBatch] = await Promise.all([
      initialRouteId && !routeRows.some((item) => item.id === initialRouteId)
        ? apiRequest(`/sales-order-export-routes/${encodeURIComponent(initialRouteId)}`).catch(() => null) : null,
      initialBatchId && !batchRows.some((item) => item.id === initialBatchId)
        ? apiRequest(`/p1/export-batches/${encodeURIComponent(initialBatchId)}`).catch(() => null) : null,
    ]);
    setOptions((current) => ({
      routes: linkedRoute ? [linkedRoute, ...routeRows] : routeRows,
      batches: linkedBatch ? [linkedBatch, ...batchRows] : batchRows,
      users: current.users,
    }));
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
      const users = await apiRequest("/users?pageSize=200");
      setOptions((current) => ({ ...current, users: users.items || users || [] }));
    } finally {
      setUsersLoaded(true);
    }
  }

  async function loadList(nextPage = page) {
    setLoading(true); setError("");
    try {
      const [listData, summaryData] = await Promise.all([
        listShippingNodes({ ...filters, page: nextPage, pageSize: PAGE_SIZE }),
        getShippingNodeSummary({ salesOrderExportRouteId: filters.salesOrderExportRouteId, exportBatchId: filters.exportBatchId, shipmentRefNo: filters.shipmentRefNo }),
      ]);
      carrierOptions.mergeContextOptions((listData.items || []).map((item) => item.carrier));
      setItems(listData.items || []); setTotal(listData.total || 0); setPage(nextPage); setSummary(normalizeShippingSummary(summaryData));
    } catch (loadError) { setError(loadError.message || "加载船务节点失败"); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadOptions().catch((loadError) => setError(loadError.message || "加载选项失败")); }, []);
  useEffect(() => { loadList(1); }, Object.values(filters));

  function updateFilter(field, value) { setFilters((current) => ({ ...current, [field]: value })); }
  function updateForm(field, value) {
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === "salesOrderExportRouteId" && value !== current.salesOrderExportRouteId) next.exportBatchId = "";
      if (field === "exportBatchId" && value) {
        const batch = options.batches.find((item) => item.id === value);
        if (batch) {
          if (!next.transportMode) next.transportMode = batch.transportMode || "";
          if (!next.destinationPort) next.destinationPort = batch.destinationCountryOrRegion || "";
        }
      }
      if (field === "carrierId" && value) {
        const carrier = carrierOptions.options.find((item) => item.id === value);
        if (carrier && !next.transportMode) next.transportMode = carrier.transportMode || "";
      }
      return next;
    });
  }

  function openCreate() {
    setEditing(null); setForm(createShippingNodeForm()); setFormErrors([]); setModalOpen(true);
    void carrierOptions.ensureOptions({ allowed: canCreate });
    void ensureUserOptions();
  }
  function openEdit(item) {
    setEditing(item); setForm(createShippingNodeFormFromItem(item)); setFormErrors([]); setModalOpen(true);
    void carrierOptions.ensureOptions({ allowed: canEdit, preservedOptions: [item.carrier] });
    void ensureUserOptions(item.responsibleUser);
  }

  async function selectItem(item) {
    const request = ++detailRequest.current;
    setDetailOpen(true);
    setSelected(null);
    setDetailError("");
    try {
      const detail = await getShippingNode(item.id);
      if (request !== detailRequest.current) return;
      carrierOptions.mergeContextOptions(detail.carrier);
      setSelected(detail);
    } catch (loadError) {
      if (request === detailRequest.current) setDetailError(loadError.message || "加载船务节点详情失败");
    }
  }

  async function submit(event) {
    event.preventDefault();
    const errors = validateShippingNodeForm(form);
    setFormErrors(errors);
    if (errors.length) return;
    try {
      const payload = mapShippingNodeFormToPayload(form, { editing: Boolean(editing) });
      const saved = editing ? await updateShippingNode(editing.id, payload) : await createShippingNode(payload);
      setModalOpen(false); setMessage(editing ? "船务节点已更新" : "船务节点已创建");
      await loadList(page); setSelected(await getShippingNode(saved.id));
    } catch (saveError) { setFormErrors([saveError.message || "保存船务节点失败"]); }
  }

  async function disable(item) {
    if (!window.confirm(SHIPPING_NODE_DISABLE_CONFIRM_TEXT)) return;
    try { await disableShippingNode(item.id); setMessage("船务节点已停用"); await loadList(1); }
    catch (disableError) { setError(disableError.message || "停用船务节点失败"); }
  }

  return (
    <section className="page-stack shipping-node-page">
      <div className="page-heading"><p className="eyebrow">业务主线 / 船务节点</p><h2>船务节点台账</h2><p>从订舱到交付，核对计划时间与实际进度。报关、出库和出口完成仍需到出口批次中确认。</p></div>
      <PageGuide {...pageGuideContent.shippingNodes} title="船务节点与出口批次的关系" />
      {error ? <div className="section-error">{error}</div> : null}
      {message ? <div className="section-success">{message}</div> : null}
      <ShippingSummary summary={summary} />

      <section className="module-surface">
        <div className="section-heading-row"><h3>筛选</h3><div className="button-row">
          <button className="ghost-button compact" type="button" aria-haspopup="dialog" onClick={() => setAdvancedOpen(true)}>展开高级筛选</button>
          <button className="ghost-button compact" type="button" onClick={() => loadList(page)}>刷新</button>
          {canCreate ? <button className="primary-button" type="button" onClick={openCreate}>新增船务节点</button> : null}
        </div></div>
        <div className="filters-grid">
          <TextField label="关键词" value={filters.keyword} onChange={(value) => updateFilter("keyword", value)} />
          <TextField label="船务归组编号" value={filters.shipmentRefNo} onChange={(value) => updateFilter("shipmentRefNo", value)} />
          <SelectField label="出口路径" value={filters.salesOrderExportRouteId} onChange={(value) => updateFilter("salesOrderExportRouteId", value)}><option value="">全部路径</option>{filters.salesOrderExportRouteId && !options.routes.some((item) => item.id === filters.salesOrderExportRouteId) && <option value={filters.salesOrderExportRouteId}>当前关联路径</option>}{options.routes.map((item) => <option key={item.id} value={item.id}>{routeOptionLabel(item)}</option>)}</SelectField>
          <SelectField label="出口批次" value={filters.exportBatchId} onChange={(value) => updateFilter("exportBatchId", value)}><option value="">全部批次</option>{filters.exportBatchId && !options.batches.some((item) => item.id === filters.exportBatchId) && <option value={filters.exportBatchId}>当前关联出口批次</option>}{options.batches.map((item) => <option key={item.id} value={item.id}>{batchOptionLabel(item)}</option>)}</SelectField>
          <SelectField label="节点类型" value={filters.nodeType} onChange={(value) => updateFilter("nodeType", value)}><option value="">全部类型</option>{Object.entries(NODE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
          <SelectField label="节点状态" value={filters.nodeStatus} onChange={(value) => updateFilter("nodeStatus", value)}><option value="">全部状态</option>{NODE_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <TextField label="计划时间起" type="datetime-local" value={filters.plannedAtFrom} onChange={(value) => updateFilter("plannedAtFrom", value)} />
          <TextField label="计划时间止" type="datetime-local" value={filters.plannedAtTo} onChange={(value) => updateFilter("plannedAtTo", value)} />
          <SelectField label="是否逾期" value={filters.overdue} onChange={(value) => updateFilter("overdue", value)}><option value="">全部</option><option value="true">已逾期</option><option value="false">未逾期</option></SelectField>
        </div>
        <RecordDialog open={advancedOpen} title="高级筛选" onClose={() => setAdvancedOpen(false)}>
          <div className="filters-grid">
          <SelectField label="运输段" value={filters.legType} onChange={(value) => updateFilter("legType", value)}><option value="">全部运输段</option>{Object.entries(LEG_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
          <TextField label="责任部门" value={filters.responsibleDepartment} onChange={(value) => updateFilter("responsibleDepartment", value)} />
          <SelectField label="责任人" value={filters.responsibleUserId} onChange={(value) => updateFilter("responsibleUserId", value)}><option value="">全部责任人</option>{options.users.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField>
          <SelectField label="承运商" value={filters.carrierId} onChange={(value) => updateFilter("carrierId", value)}><option value="">全部承运商</option>{carrierOptions.options.map((item) => <option key={item.id} value={item.id}>{carrierOptionLabel(item)}</option>)}</SelectField>
          <SelectField label="风险等级" value={filters.riskLevel} onChange={(value) => updateFilter("riskLevel", value)}><option value="">全部风险</option>{RISK_LEVEL_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
          <SelectField label="关键节点" value={filters.isCritical} onChange={(value) => updateFilter("isCritical", value)}><option value="">全部</option><option value="true">是</option><option value="false">否</option></SelectField>
          <SelectField label="启停状态" value={filters.status} onChange={(value) => updateFilter("status", value)}><option value="">默认仅启用</option>{RECORD_STATUS_OPTIONS.map((item) => <option key={item}>{item}</option>)}</SelectField>
        </div>
        </RecordDialog>
      </section>

      <div className="record-list-only">
        <section className="module-surface">
          <div className="section-heading-row"><h3>船务节点列表</h3><span>{total} 条</span></div>
          {loading ? <div className="section-state">正在加载船务节点</div> : null}
          {!loading && !items.length ? <div className="section-empty">暂无船务节点，或没有符合筛选条件的记录。</div> : null}
          {!loading && items.length ? <ResponsiveRecordTable label="船务节点列表" columns={["节点", "船务归组", "计划时间", "状态 / 风险", "责任人", "操作"]}>
            {items.map((item) => (
              <tr role="row" key={item.id} className={selected?.id === item.id ? "selected-row" : ""}>
                <RecordCell label="节点"><b>{item.nodeName}</b><small className="ledger-secondary">{item.nodeNo}</small></RecordCell>
                <RecordCell label="船务归组">{item.shipmentRefNo}</RecordCell>
                <RecordCell label="计划时间">{formatShippingDate(item.plannedAt)}</RecordCell>
                <RecordCell label="状态 / 风险">{item.nodeStatus}<small className="ledger-secondary">{item.isOverdue ? "已逾期 · " : ""}风险：{item.riskLevel || "—"}</small></RecordCell>
                <RecordCell label="责任人">{item.responsibleUser?.name || item.responsibleParty || "—"}</RecordCell>
                <RecordCell actions>
                  <div className="table-actions">
                    <button className="table-action-button" type="button" onClick={() => selectItem(item)}>查看</button>
                    {canEdit ? <button className="table-action-button" type="button" onClick={() => openEdit(item)}>编辑</button> : null}{canDisable && item.status !== "停用" ? <button className="table-action-button danger" type="button" onClick={() => disable(item)}>停用</button> : null}
                  </div>
                </RecordCell>
              </tr>
            ))}
          </ResponsiveRecordTable> : null}
          <div className="pagination-row"><button className="ghost-button compact" disabled={page <= 1} onClick={() => loadList(page - 1)} type="button">上一页</button><span>第 {page} / {totalPages} 页</span><button className="ghost-button compact" disabled={page >= totalPages} onClick={() => loadList(page + 1)} type="button">下一页</button></div>
        </section>

        <RecordDialog open={detailOpen} title="节点详情" onClose={() => setDetailOpen(false)}>
          <section className="module-surface">
            <div className="section-heading-row"><h3>节点详情</h3>{selected && canEdit ? <button className="ghost-button compact" type="button" onClick={() => openEdit(selected)}>编辑</button> : null}</div>
            {!selected ? detailError ? <p className="section-error" role="alert">{detailError}</p> : <p role="status">读取中…</p> : <>
              <DetailSection title="基础信息" rows={[["节点编号", selected.nodeNo, true], ["船务归组编号", selected.shipmentRefNo, true], ["节点类型", getNodeTypeLabel(selected.nodeType)], ["节点名称", selected.nodeName, true], ["运输段", getLegTypeLabel(selected.legType)], ["顺序", selected.sequence], ["节点状态", selected.nodeStatus], ["启停状态", selected.status], ["关键节点", selected.isCritical ? "是" : "否"]]} />
              <DetailSection title="关联信息" rows={[["销售订单出口路径", selected.salesOrderExportRoute ? routeOptionLabel(selected.salesOrderExportRoute) : null], ["出口批次", selected.exportBatch?.exportBatchNo, true], ["路径编号快照", selected.salesOrderExportRouteNoSnapshot, true], ["批次编号快照", selected.exportBatchNoSnapshot, true]]} />
              <DetailSection title="时间与责任" rows={[["计划时间", formatShippingDate(selected.plannedAt)], ["实际时间", formatShippingDate(selected.actualAt)], ["时区", selected.timeZone, true], ["是否逾期", selected.isOverdue ? "是" : "否"], ["延期/提前天数", selected.delayDaysCalculated], ["延期原因", selected.delayReason, true], ["责任部门", selected.responsibleDepartment, true], ["责任人", selected.responsibleUser?.name, true], ["责任主体", selected.responsibleParty, true], ["承运商", selected.carrier?.name || selected.carrierNameSnapshot]]} />
              <DetailSection title="船务信息" rows={[["运输方式", selected.transportMode, true], ["起运港", selected.originPort, true], ["目的港", selected.destinationPort, true], ["中转港", selected.transitPort, true], ["节点地点", selected.location, true], ["订舱号", selected.bookingNo, true], ["船名", selected.vesselName, true], ["航次", selected.voyageNo, true], ["提单号", selected.billOfLadingNo, true], ["集装箱号", selected.containerNo, true], ["封条号", selected.sealNo, true], ["物流号", selected.logisticsNo, true]]} />
              <InsuranceSummaryPanel contextId={selected.id} contextType="shippingNode" shipmentRefNo={selected.shipmentRefNo} />
              <DetailSection title="单证与风险" rows={[["单证状态", selected.documentStatus], ["单证要求", selected.documentRequirement, true], ["风险等级", selected.riskLevel], ["风险说明", selected.riskNote, true], ["异常说明", selected.exceptionNote, true], ["备注", selected.remark, true]]} />
              {selected.riskFlags?.length ? <div className="inline-warning"><strong>内部复核提示</strong><ul>{selected.riskFlags.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
              <Timeline items={selected.timeline || []} />
              <div className="action-boundary-note">船务节点只是内部计划和执行节点台账。节点完成不等于出口批次已出库、已报关或已出口；实际出口出库、报关、出口完成和单证状态仍在出口批次页面按原规则执行。</div>
            </>}
          </section>
        </RecordDialog>
      </div>

      {modalOpen ? <Modal title={editing ? "编辑船务节点" : "新增船务节点"} onClose={() => setModalOpen(false)}>
        <ReferenceOptionsNotice
          canLoadDirectory={carrierOptions.canLoadDirectory}
          error={carrierOptions.error}
          label="承运商"
          loading={carrierOptions.loading}
          onRetry={() => carrierOptions.ensureOptions({ allowed: editing ? canEdit : canCreate, preservedOptions: [editing?.carrier] })}
        />
        <ShippingNodeForm batches={allowedBatches} carriers={carrierOptions.options} editing={editing} form={form} onChange={updateForm} onClose={() => setModalOpen(false)} onSubmit={submit} routes={options.routes} users={options.users} warnings={formWarnings} errors={formErrors} />
      </Modal> : null}
    </section>
  );
}
