import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import "./sales-order-records.css";
import { apiRequest } from "../api";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import PageGuide from "../components/PageGuide";
import { buildQueryString } from "../customers/customer-utils.mjs";
import { getBaseRouteKey, getRouteFromHash, routeWithManualScope } from "../navigation";
import { usePermissions } from "../permissions/PermissionContext";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import UserOptionsNotice from "../users/UserOptionsNotice";
import {
  createSalesOrderForm,
  createSalesOrderItemForm,
  getOccupancyDisplayUnits,
  getOccupancyRiskClass,
  getOccupancyRiskLabel,
  getSalesOrderActionPermission,
  getSalesOrderEmptyText,
  mapSalesOrderFormToPayload,
  mapSalesOrderItemFormToPayload,
  SALES_ORDER_DOCUMENT_STATUS_OPTIONS,
  SALES_ORDER_ITEM_STATUS_OPTIONS,
  SALES_ORDER_PAGE_CONFIG,
  SALES_ORDER_PRIORITY_OPTIONS,
  SALES_ORDER_REVIEW_STATUS_OPTIONS,
  SALES_ORDER_STATUS_OPTIONS,
  validateSalesOrderForm,
  validateSalesOrderItemForm,
} from "./sales-order-utils.mjs";

const PAGE_SIZE = 10;
const EMPTY_FILTERS = { keyword: "", customerId: "", manualId: "", orderStatus: "", priority: "" };

function display(value) {
  return value || "-";
}

function formatDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}

function optionLabel(item, fields) {
  return fields.map((field) => item?.[field]).filter(Boolean).join(" / ") || item?.name || item?.id;
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function Modal({ children, onClose, title }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-panel wide-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="icon-button" onClick={onClose} type="button" aria-label="关闭">
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function SelectField({ disabled = false, label, onChange, options, renderLabel, placeholder = "请选择", value }) {
  return (
    <label>
      {label}
      <select disabled={disabled} value={value || ""} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((item) => (
          <option key={item.id || item} value={item.id || item}>
            {renderLabel ? renderLabel(item) : item}
          </option>
        ))}
      </select>
    </label>
  );
}

function OrderForm({ errors, form, options, setForm }) {
  function update(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        销售订单编号 <span className="required-mark">*</span>
        <input value={form.orderNo} onChange={(event) => update("orderNo", event.target.value)} placeholder="例如 SO-202607-001" />
      </label>
      <SelectField
        label="客户"
        options={options.customers}
        placeholder="请选择客户"
        renderLabel={(item) => optionLabel(item, ["code", "name"])}
        value={form.customerId}
        onChange={(value) => update("customerId", value)}
      />
      <SelectField
        label="项目"
        options={options.projects}
        placeholder="不关联项目"
        renderLabel={(item) => optionLabel(item, ["code", "name"])}
        value={form.projectId}
        onChange={(value) => update("projectId", value)}
      />
      <SelectField
        label="关联手册"
        options={options.manuals}
        placeholder="草稿阶段可不绑定手册"
        renderLabel={(item) => optionLabel(item, ["manualNo", "unifiedNo"])}
        value={form.manualId}
        onChange={(value) => update("manualId", value)}
      />
      <label>
        买方 / 结算主体
        <input value={form.buyerName} onChange={(event) => update("buyerName", event.target.value)} />
      </label>
      <label>
        最终客户 / 使用工厂
        <input value={form.finalCustomerName} onChange={(event) => update("finalCustomerName", event.target.value)} />
      </label>
      <label>
        目的国家 / 地区
        <input value={form.destinationCountryOrRegion} onChange={(event) => update("destinationCountryOrRegion", event.target.value)} />
      </label>
      <label>
        交付模式
        <input value={form.deliveryMode} onChange={(event) => update("deliveryMode", event.target.value)} />
      </label>
      <label>
        贸易术语
        <input value={form.tradeTerm} onChange={(event) => update("tradeTerm", event.target.value)} />
      </label>
      <label>
        计划交付日期
        <input type="date" value={form.plannedDeliveryDate} onChange={(event) => update("plannedDeliveryDate", event.target.value)} />
      </label>
      <SelectField label="订单状态" options={SALES_ORDER_STATUS_OPTIONS} value={form.orderStatus} onChange={(value) => update("orderStatus", value)} />
      <SelectField label="评审状态" options={SALES_ORDER_REVIEW_STATUS_OPTIONS} value={form.reviewStatus} onChange={(value) => update("reviewStatus", value)} />
      <SelectField label="资料状态" options={SALES_ORDER_DOCUMENT_STATUS_OPTIONS} value={form.documentStatus} onChange={(value) => update("documentStatus", value)} />
      <SelectField label="优先级" options={SALES_ORDER_PRIORITY_OPTIONS} value={form.priority} onChange={(value) => update("priority", value)} />
      <SelectField
        label="业务负责人"
        options={options.users}
        placeholder="不指定"
        renderLabel={(item) => optionLabel(item, ["name", "email"])}
        value={form.ownerId}
        onChange={(value) => update("ownerId", value)}
      />
      <SelectField
        label="关务负责人"
        options={options.users}
        placeholder="不指定"
        renderLabel={(item) => optionLabel(item, ["name", "email"])}
        value={form.customsOwnerId}
        onChange={(value) => update("customsOwnerId", value)}
      />
      <SelectField
        label="仓库负责人"
        options={options.users}
        placeholder="不指定"
        renderLabel={(item) => optionLabel(item, ["name", "email"])}
        value={form.warehouseOwnerId}
        onChange={(value) => update("warehouseOwnerId", value)}
      />
      <label>
        默认单位
        <input value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      {errors.length ? (
        <div className="form-error wide-field">
          {errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function OrderItemForm({ errors, form, manuals, productItems, setForm }) {
  function update(field, value) {
    const next = { ...form, [field]: value };
    if (field === "productItemId") {
      const product = productItems.find((item) => item.id === value);
      if (product?.unit) next.unit = product.unit;
    }
    setForm(next);
  }

  return (
    <div className="form-grid">
      <SelectField
        label="订单产品"
        options={productItems}
        placeholder="请选择成品 / 中间品"
        renderLabel={(item) => `${optionLabel(item, ["code", "name"])}${item.isExportFinishedProduct ? " / 出口成品" : ""}`}
        value={form.productItemId}
        onChange={(value) => update("productItemId", value)}
      />
      <SelectField
        label="明细手册"
        options={manuals}
        placeholder="默认使用订单主表手册"
        renderLabel={(item) => optionLabel(item, ["manualNo", "unifiedNo"])}
        value={form.manualId}
        onChange={(value) => update("manualId", value)}
      />
      <label>
        订单数量 <span className="required-mark">*</span>
        <input type="number" min="0" step="0.000001" value={form.orderQuantity} onChange={(event) => update("orderQuantity", event.target.value)} />
      </label>
      <label>
        预计占用数量
        <input type="number" min="0" step="0.000001" value={form.occupiedQuantity} onChange={(event) => update("occupiedQuantity", event.target.value)} placeholder="默认等于订单数量" />
      </label>
      <label>
        单位 <span className="required-mark">*</span>
        <input value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label>
        明细计划交期
        <input type="date" value={form.plannedDeliveryDate} onChange={(event) => update("plannedDeliveryDate", event.target.value)} />
      </label>
      <SelectField label="明细状态" options={SALES_ORDER_ITEM_STATUS_OPTIONS} value={form.itemStatus} onChange={(value) => update("itemStatus", value)} />
      <label className="wide-field">
        规格说明
        <textarea value={form.specificationNote} onChange={(event) => update("specificationNote", event.target.value)} />
      </label>
      <label className="wide-field">
        客户性能 / 包装 / 交付要求
        <textarea value={form.customerRequirementNote} onChange={(event) => update("customerRequirementNote", event.target.value)} />
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => update("remark", event.target.value)} />
      </label>
      {errors.length ? (
        <div className="form-error wide-field">
          {errors.map((error) => (
            <div key={error}>{error}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function OccupancyPanel({ order }) {
  const summary = order?.occupancySummary;
  if (!summary) return <p className="section-state">该订单尚未返回占用数据。</p>;
  const { orderUnit, balanceUnit } = getOccupancyDisplayUnits(order);
  const metrics = [
    ["订单数量", summary.totalOrderQuantity, orderUnit],
    ["预计占用", summary.totalOccupiedQuantity, orderUnit],
    ["已关联出货", summary.shippedQuantity, balanceUnit],
    ["未出货", summary.remainingUnshippedQuantity, balanceUnit],
  ];
  return (
    <section className="module-surface">
      <div className="section-heading-row">
        <div>
          <h3>手册成品占用提示</h3>
          <p>预计占用只用于提示，手册余额和库存保持原值。</p>
        </div>
        <span className={getOccupancyRiskClass(summary.riskLevel)}>风险：{getOccupancyRiskLabel(summary)}</span>
      </div>
      <div className="p1-summary-grid compact">
        {metrics.map(([label, value, unit]) => (
          <div className="p1-summary-card" key={label}>
            <span>{label}</span>
            <strong>{unit && value != null ? <>{value} <small>{unit}</small></> : "待核"}</strong>
          </div>
        ))}
      </div>
      {summary.occupancyByProduct?.map((row) => (
        <section className="order-occupancy-breakdown" key={`${row.manualId}-${row.productItemId}`}>
          <header><h4>{row.productName}</h4><span>同手册同品订单合计</span></header>
          {row.state === "已核" ? (
            <dl>
              {[["预计占用", row.gross], ["已计入手册申报", row.credited], ["待覆盖", row.outstanding], ["手册可用", row.available]].map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value} {row.unit}</dd></div>
              ))}
            </dl>
          ) : (
            <p><span className="status-badge">待核</span> {row.reason}</p>
          )}
        </section>
      ))}
      {(!orderUnit || metrics.some(([, value]) => value == null)) && <p>部分数量缺少单位或无法换算，请按订单明细与出口批次分项核对。</p>}
      {balanceUnit === "单位待核" ? <p>已关联出货和未出货显示系统记录值，出货单位请按出口批次核对。</p> : null}
      {summary.tips?.length ? (
        <div className="status-list">
          {summary.tips.map((tip) => (
            <div className="status-list-item" key={`${tip.level}-${tip.message}`}>
              <span className={getOccupancyRiskClass(tip.level)}>{tip.level}</span>
              <p>{tip.message}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="section-success">暂未发现手册占用风险。</div>
      )}
    </section>
  );
}

export default function SalesOrderManagementPage() {
  const { access, canDo, canViewPage } = usePermissions();
  const canCreate = canDo(getSalesOrderActionPermission("create"));
  const canEdit = canDo(getSalesOrderActionPermission("edit"));
  const canDisable = canDo(getSalesOrderActionPermission("disable"));
  const canItemCreate = canDo(getSalesOrderActionPermission("itemCreate"));
  const canItemEdit = canDo(getSalesOrderActionPermission("itemEdit"));
  const canItemDisable = canDo(getSalesOrderActionPermission("itemDisable"));

  const [initialWorkspace] = useState(() => {
    const saved = window.history.state?.salesOrders;
    if (saved && saved.userId === access.user?.id) return saved;
    return { filters: EMPTY_FILTERS, page: 1, orderId: "" };
  });
  const workspace = useRef(initialWorkspace);
  const [filters, setFilterValues] = useState(initialWorkspace.filters);
  const [page, setPage] = useState(initialWorkspace.page);

  function rememberWorkspace(nextFilters, nextPage, orderId, dialogOpen = workspace.current.dialogOpen) {
    if (getBaseRouteKey(getRouteFromHash()) !== "sales-orders") return;
    workspace.current = { userId: access.user?.id, filters: nextFilters, page: nextPage, orderId, dialogOpen: Boolean(dialogOpen && orderId) };
    window.history.replaceState({ ...window.history.state, salesOrders: workspace.current }, "");
  }

  function setFilters(nextFilters) {
    rememberWorkspace(nextFilters, 1, "");
    setFilterValues(nextFilters);
  }

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(Boolean(initialWorkspace.dialogOpen && initialWorkspace.orderId));

  function closeDetail() {
    setDetailOpen(false);
    rememberWorkspace(filters, workspace.current.page, workspace.current.orderId, false);
  }
  const [options, setOptions] = useState({ customers: [], projects: [], manuals: [], productItems: [], users: [] });
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [optionError, setOptionError] = useState("");
  const [detailState, setDetailState] = useState(null);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const optionRequest = useRef(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [modal, setModal] = useState(null);
  const { ensureUserOptions, error: userOptionsError, loading: userOptionsLoading, mergeContextUsers, users } = useLazyUserOptions();

  const hasFilters = useMemo(() => Object.values(filters).some(Boolean), [filters]);

  async function loadOptions() {
    const request = ++optionRequest.current;
    const sources = [["customers", "客户", 100], ["projects", "项目", 100], ["manuals", "手册", 100], ["product-items", "成品", 200]];
    const results = await Promise.allSettled(sources.map(([path, , size]) => apiRequest(`/${path}?page=1&pageSize=${size}`)));
    if (request !== optionRequest.current) return;
    const next = {};
    const missing = [];
    results.forEach((result, index) => {
      const [path, name] = sources[index];
      if (result.status === "fulfilled") next[path === "product-items" ? "productItems" : path] = result.value.items;
      else missing.push(name);
    });
    setOptions((current) => ({ ...current, ...next }));
    setOptionError(missing.length ? `${missing.join("、")}选项加载失败。` : "");
  }

  async function loadList(targetPage = page, preferredId = selected?.id) {
    const request = ++listRequest.current;
    ++detailRequest.current;
    setLoading(true);
    setTotal(null);
    setItems([]);
    setSelected(null);
    setDetailState(null);
    setListError("");
    try {
      const data = await apiRequest(`${SALES_ORDER_PAGE_CONFIG.endpoint}${buildQueryString({ ...filters, page: targetPage, pageSize: PAGE_SIZE })}`);
      if (request !== listRequest.current) return;
      if (!Array.isArray(data?.items) || !Number.isInteger(data.total)) throw new Error("销售订单列表数据不完整");
      const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
      if (targetPage > lastPage) return loadList(lastPage, preferredId);
      setItems(data.items);
      setTotal(data.total);
      setPage(data.page || targetPage);
      mergeContextUsers(data.items.flatMap((item) => [item.owner, item.customsOwner, item.warehouseOwner]));
      const previous = data.items.find((item) => item.id === preferredId);
      if (workspace.current.dialogOpen && !previous) {
        setDetailOpen(false);
        rememberWorkspace(filters, data.page || targetPage, "", false);
      }
      const first = previous || data.items[0];
      rememberWorkspace(filters, data.page || targetPage, first?.id || "");
      if (first) void loadDetail(first);
    } catch (loadError) {
      if (request === listRequest.current) setListError(loadError.message || "销售订单加载失败");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }

  async function loadDetail(order, open = false) {
    if (open) setDetailOpen(true);
    const request = ++detailRequest.current;
    setSelected(null);
    rememberWorkspace(filters, workspace.current.page, order.id, open || workspace.current.dialogOpen);
    setDetailState({ order });
    try {
      const detail = await apiRequest(`${SALES_ORDER_PAGE_CONFIG.endpoint}/${order.id}`);
      if (request !== detailRequest.current) return;
      setSelected(detail);
      setDetailState(null);
      mergeContextUsers(detail.owner, detail.customsOwner, detail.warehouseOwner);
    } catch (loadError) {
      if (request === detailRequest.current) setDetailState({ order, error: loadError.message || "销售订单详情加载失败" });
    }
  }

  useEffect(() => {
    void loadOptions();
    return () => { ++optionRequest.current; };
  }, []);

  useEffect(() => {
    void loadList(workspace.current.page, workspace.current.orderId);
    return () => { ++listRequest.current; ++detailRequest.current; };
  }, [filters]);

  function openCreateModal() {
    void ensureUserOptions({ allowed: canCreate });
    setModal({ type: "order", mode: "create", form: createSalesOrderForm(), errors: [] });
  }

  function openEditModal(order) {
    void ensureUserOptions({ allowed: canEdit, preservedUsers: [order.owner, order.customsOwner, order.warehouseOwner] });
    setModal({
      type: "order",
      mode: "edit",
      item: order,
      form: createSalesOrderForm({
        ...order,
        plannedDeliveryDate: formatDate(order.plannedDeliveryDate).replace("-", "-") === "-" ? "" : formatDate(order.plannedDeliveryDate),
      }),
      errors: [],
    });
  }

  function openItemModal(mode, item = null) {
    if (!selected) return;
    setModal({
      type: "item",
      mode,
      item,
      form: createSalesOrderItemForm({
        ...(item || {}),
        manualId: item?.manualId || selected.manualId || "",
        plannedDeliveryDate: item?.plannedDeliveryDate ? formatDate(item.plannedDeliveryDate) : "",
      }),
      errors: [],
    });
  }

  async function submitOrder(event) {
    event.preventDefault();
    const errors = validateSalesOrderForm(modal.form);
    if (errors.length) return setModal({ ...modal, errors });
    const payload = mapSalesOrderFormToPayload(modal.form);
    const path = modal.mode === "edit" ? `${SALES_ORDER_PAGE_CONFIG.endpoint}/${modal.item.id}` : SALES_ORDER_PAGE_CONFIG.endpoint;
    try {
      const data = await apiRequest(path, { method: modal.mode === "edit" ? "PATCH" : "POST", body: payload });
      setMessage(modal.mode === "edit" ? "销售订单已更新" : "销售订单已创建");
      setModal(null);
      await loadList(page, data.id);
    } catch (submitError) {
      setModal({ ...modal, errors: [submitError.message || "保存失败"] });
    }
  }

  async function submitItem(event) {
    event.preventDefault();
    const errors = validateSalesOrderItemForm(modal.form);
    if (errors.length) return setModal({ ...modal, errors });
    const payload = mapSalesOrderItemFormToPayload(modal.form);
    const path = modal.mode === "edit" ? `/sales-order-items/${modal.item.id}` : `${SALES_ORDER_PAGE_CONFIG.endpoint}/${selected.id}/items`;
    try {
      await apiRequest(path, { method: modal.mode === "edit" ? "PATCH" : "POST", body: payload });
      setMessage(modal.mode === "edit" ? "销售订单明细已更新" : "销售订单明细已创建");
      setModal(null);
      await loadList(page, selected.id);
    } catch (submitError) {
      setModal({ ...modal, errors: [submitError.message || "保存明细失败"] });
    }
  }

  async function disableOrder(order) {
    if (!window.confirm(`确认停用销售订单 ${order.orderNo}？不会删除已关联出口批次。`)) return;
    await apiRequest(`${SALES_ORDER_PAGE_CONFIG.endpoint}/${order.id}`, { method: "DELETE" });
    setMessage("销售订单已停用");
    setSelected(null);
    await loadList(page);
  }

  async function disableItem(item) {
    if (!window.confirm("确认停用该销售订单明细？")) return;
    await apiRequest(`/sales-order-items/${item.id}`, { method: "DELETE" });
    setMessage("销售订单明细已停用");
    await loadList(page, selected.id);
  }

  return (
    <section className="page-stack sales-order-page">
      <div className="page-heading">
        <p className="eyebrow">业务主线 / 销售订单</p>
        <h2>销售订单绑定手册成品和占用数量</h2>
        <p>用于提前把客户订单需求绑定到手册和出口成品，提示预计占用风险；不冻结库存，不改变出口确认逻辑。</p>
      </div>

      <PageGuide
        tag="销售订单基础台账 / 手册成品预计占用"
        purpose="记录客户订单需求，绑定项目、手册和出口成品，提前查看手册成品剩余数量是否足够。"
        owner="业务维护，关务、仓库、生产、管理层按权限查看。"
        impact="只做预计占用和出口来源引用，不生成库存流水，不重算手册余额，不自动创建任务或风险。"
        limitations="不做合同审批、信用证、收汇核销、财务结算、正式出口单证、自动采购或自动排产。"
      />

      <StatusText error={error} message={message} />

      <section className="module-surface">
        <div className="section-heading-row">
          <h3>筛选</h3>
          <div className="button-row">
            {hasFilters && <button className="ghost-button" onClick={() => setFilters(EMPTY_FILTERS)} type="button">清空筛选</button>}
            <button className="ghost-button" onClick={() => { void loadList(page); void loadOptions(); }} type="button">刷新</button>
            {canCreate ? <button className="primary-button" onClick={openCreateModal} type="button">
              新增销售订单
            </button> : null}
          </div>
        </div>
        {optionError && <div role="alert" className="section-error">{optionError} 可点击刷新重试。</div>}
        <div className="filters-grid">
          <label>
            关键词
            <input value={filters.keyword} onChange={(event) => setFilters({ ...filters, keyword: event.target.value })} placeholder="订单号、客户、买方、目的国" />
          </label>
          <SelectField
            label="客户"
            options={options.customers}
            placeholder="全部客户"
            renderLabel={(item) => optionLabel(item, ["code", "name"])}
            value={filters.customerId}
            onChange={(value) => setFilters({ ...filters, customerId: value })}
          />
          <SelectField
            label="手册"
            options={options.manuals}
            placeholder="全部手册"
            renderLabel={(item) => optionLabel(item, ["manualNo", "unifiedNo"])}
            value={filters.manualId}
            onChange={(value) => setFilters({ ...filters, manualId: value })}
          />
          <SelectField label="订单状态" options={SALES_ORDER_STATUS_OPTIONS} placeholder="全部状态" value={filters.orderStatus} onChange={(value) => setFilters({ ...filters, orderStatus: value })} />
          <SelectField label="优先级" options={SALES_ORDER_PRIORITY_OPTIONS} placeholder="全部优先级" value={filters.priority} onChange={(value) => setFilters({ ...filters, priority: value })} />
        </div>
      </section>

        <section className="module-surface">
          <div className="section-heading-row">
            <h3>销售订单列表</h3>
            {total != null && <span>{total} 条</span>}
          </div>
          {loading ? <div className="section-state">正在加载销售订单</div> : null}
          {listError && <div className="section-error" role="alert">{listError} <button type="button" className="ghost-button compact" onClick={() => loadList(page)}>重试列表</button></div>}
          {total === 0 ? <div className="section-empty">{!hasFilters && !canCreate ? "暂无销售订单。" : getSalesOrderEmptyText(hasFilters)}</div> : null}
          {!loading && items.length ? (
            <ResponsiveRecordTable label="销售订单列表" columns={["订单编号", "客户", "手册", "交期", "状态", "占用风险", "操作"]}>
              {items.map((item) => (
                <tr role="row" className={selected?.id === item.id ? "selected-row" : ""} key={item.id}>
                  <RecordCell label="订单编号">{item.orderNo}</RecordCell>
                  <RecordCell label="客户">{display(item.customer?.name)}</RecordCell>
                  <RecordCell label="手册">{display(item.manual?.manualNo)}</RecordCell>
                  <RecordCell label="交期">{formatDate(item.plannedDeliveryDate)}</RecordCell>
                  <RecordCell label="状态"><span className="status-badge">{item.orderStatus}</span></RecordCell>
                  <RecordCell label="占用风险"><span className={getOccupancyRiskClass(item.occupancyRiskLevel)}>{item.occupancyRiskLevel || "待计算"}</span></RecordCell>
                  <RecordCell actions>
                    <div className="table-actions">
                      <button className="ghost-button compact" onClick={() => loadDetail(item, true)} type="button">查看</button>
                      {canEdit ? <button className="ghost-button compact" onClick={() => openEditModal(item)} type="button">编辑</button> : null}
                      {canDisable ? <button className="danger-button compact" onClick={() => disableOrder(item)} type="button">停用</button> : null}
                    </div>
                  </RecordCell>
                </tr>
              ))}
            </ResponsiveRecordTable>
          ) : null}
          {total > PAGE_SIZE && <div className="pagination-row">
            <button className="ghost-button compact" disabled={page <= 1} onClick={() => loadList(page - 1)} type="button">上一页</button>
            <span>第 {page} / {Math.ceil(total / PAGE_SIZE)} 页</span>
            <button className="ghost-button compact" disabled={page * PAGE_SIZE >= total} onClick={() => loadList(page + 1)} type="button">下一页</button>
          </div>}
        </section>

      <RecordDialog className="sales-order-page" open={detailOpen} title="订单详情" onClose={closeDetail}>
        {(detailState || selected) && <section className="module-surface">
          <div className="section-heading-row">
            <h3>订单详情</h3>
            {selected ? <span className={getOccupancyRiskClass(selected.occupancySummary?.riskLevel)}>占用风险：{selected.occupancySummary?.riskLevel || "无"}</span> : null}
          </div>
          {detailState && (detailState.error
            ? <div role="alert" className="section-error">{detailState.error} <button className="ghost-button compact" type="button" onClick={() => loadDetail(detailState.order, true)}>重试详情</button></div>
            : <p role="status">正在加载订单详情…</p>)}
          {selected ? (
            <div className="detail-grid">
              <div><span>订单编号</span><strong>{selected.orderNo}</strong></div>
              <div><span>客户</span><strong>{display(selected.customer?.name)}</strong></div>
              <div><span>项目</span><strong>{display(selected.project?.name)}</strong></div>
              <div>
                <span>手册</span>
                <strong>
                  {selected.manualId && selected.manual?.manualNo && canViewPage("manual-overview") ? (
                    <a className="link-button" href={`#/${routeWithManualScope("manual-overview", selected.manualId)}`} aria-label={`查看手册 ${selected.manual.manualNo} 的监管记录`}>{selected.manual.manualNo}</a>
                  ) : display(selected.manual?.manualNo)}
                </strong>
              </div>
              <div><span>目的地</span><strong>{display(selected.destinationCountryOrRegion)}</strong></div>
              <div><span>贸易术语</span><strong>{display(selected.tradeTerm)}</strong></div>
              <div><span>计划交期</span><strong>{formatDate(selected.plannedDeliveryDate)}</strong></div>
              <div><span>负责人</span><strong>{display(selected.owner?.name)}</strong></div>
            </div>
          ) : null}
        </section>}

      {selected && <OccupancyPanel order={selected} />}

      {selected ? (
        <section className="module-surface">
          <div className="section-heading-row">
            <div>
              <h3>订单明细</h3>
              <p>预计占用默认等于订单数量，可按手册口径调整。</p>
            </div>
            <button className="primary-button" disabled={!canItemCreate} onClick={() => openItemModal("create")} title={!canItemCreate ? "当前角色无权执行该操作" : ""} type="button">
              新增明细
            </button>
          </div>
          {!selected.items?.length ? <div className="section-empty">暂无订单明细。</div> : null}
          {selected.items?.length ? (
            <ResponsiveRecordTable label="订单明细" columns={["产品", "订单数量", "预计占用", "已出货", "未出货", "状态", "操作"]}>
              {selected.items.map((item) => (
                <tr role="row" key={item.id}>
                  <RecordCell label="产品">{display(item.productItem?.name)}</RecordCell>
                  <RecordCell label="订单数量">{item.orderQuantity} {item.unit}</RecordCell>
                  <RecordCell label="预计占用">{item.occupiedQuantity} {item.unit}</RecordCell>
                  <RecordCell label="已出货">{item.shippedQuantity == null ? "单位待核" : `${item.shippedQuantity} ${item.unit}`}</RecordCell>
                  <RecordCell label="未出货">{item.remainingQuantity == null ? "单位待核" : `${item.remainingQuantity} ${item.unit}`}</RecordCell>
                  <RecordCell label="状态"><span className="status-badge">{item.itemStatus}</span></RecordCell>
                  <RecordCell actions>
                    <div className="table-actions">
                      <button className="ghost-button compact" disabled={!canItemEdit} onClick={() => openItemModal("edit", item)} title={!canItemEdit ? "当前角色无权执行该操作" : ""} type="button">编辑</button>
                      <button className="danger-button compact" disabled={!canItemDisable} onClick={() => disableItem(item)} title={!canItemDisable ? "当前角色无权执行该操作" : ""} type="button">停用</button>
                    </div>
                  </RecordCell>
                </tr>
              ))}
            </ResponsiveRecordTable>
          ) : null}
        </section>
      ) : null}

      {selected ? (
        <section className="module-surface">
          <h3>关联出口批次</h3>
          {!selected.exportBatches?.length ? <div className="section-empty">暂无关联出口批次。</div> : null}
          {selected.exportBatches?.length ? (
            <ResponsiveRecordTable label="关联出口批次" columns={["出口批次", "出库状态", "报关状态", "单证状态", "计划出口"]}>
              {selected.exportBatches.map((batch) => (
                <tr role="row" key={batch.id}>
                  <RecordCell label="出口批次">
                    {canViewPage("p1-export-batches") && batch.id
                      ? <a className="link-button" href={`#/p1-export-batches?exportBatchId=${encodeURIComponent(batch.id)}`}>{batch.exportBatchNo}</a>
                      : batch.exportBatchNo}
                  </RecordCell>
                  <RecordCell label="出库状态">{batch.exportStatus}</RecordCell>
                  <RecordCell label="报关状态">{batch.customsDeclarationStatus}</RecordCell>
                  <RecordCell label="单证状态">{batch.documentStatus}</RecordCell>
                  <RecordCell label="计划出口">{formatDate(batch.plannedExportDate)}</RecordCell>
                </tr>
              ))}
            </ResponsiveRecordTable>
          ) : null}
        </section>
      ) : null}
      </RecordDialog>

      {modal?.type === "order" ? (
        <Modal title={modal.mode === "edit" ? "编辑销售订单" : "新增销售订单"} onClose={() => setModal(null)}>
          <form className="modal-body" onSubmit={submitOrder}>
            <UserOptionsNotice error={userOptionsError} loading={userOptionsLoading} />
            <OrderForm errors={modal.errors || []} form={modal.form} options={{ ...options, users }} setForm={(form) => setModal({ ...modal, form })} />
            <div className="modal-footer">
              <button className="ghost-button" onClick={() => setModal(null)} type="button">取消</button>
              <button className="primary-button" type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal?.type === "item" ? (
        <Modal title={modal.mode === "edit" ? "编辑销售订单明细" : "新增销售订单明细"} onClose={() => setModal(null)}>
          <form className="modal-body" onSubmit={submitItem}>
            <OrderItemForm errors={modal.errors || []} form={modal.form} manuals={options.manuals} productItems={options.productItems} setForm={(form) => setModal({ ...modal, form })} />
            <div className="modal-footer">
              <button className="ghost-button" onClick={() => setModal(null)} type="button">取消</button>
              <button className="primary-button" type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
