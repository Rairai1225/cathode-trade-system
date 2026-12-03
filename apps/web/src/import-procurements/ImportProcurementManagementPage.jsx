import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import ProcurementAllocations from "./ProcurementAllocations";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import { buildQueryString } from "../customers/customer-utils.mjs";
import ReferenceOptionsNotice from "../options/ReferenceOptionsNotice";
import { useLazyReferenceOptions } from "../options/useLazyReferenceOptions";
import { usePermissions } from "../permissions/PermissionContext";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import UserOptionsNotice from "../users/UserOptionsNotice";
import {
  IMPORT_PROCUREMENT_CUSTOMS_STATUS_OPTIONS,
  IMPORT_PROCUREMENT_DOCUMENT_STATUS_OPTIONS,
  IMPORT_PROCUREMENT_ITEM_STATUS_OPTIONS,
  IMPORT_PROCUREMENT_PAGE_CONFIG,
  IMPORT_PROCUREMENT_PRIORITY_OPTIONS,
  IMPORT_PROCUREMENT_STATUS_OPTIONS,
  IMPORT_PROCUREMENT_TRANSPORT_STATUS_OPTIONS,
  createImportProcurementForm,
  createImportProcurementItemForm,
  getImportProcurementActionPermission,
  getImportProcurementEmptyText,
  getImportProcurementRiskClass,
  getImportProcurementRiskLabel,
  mapImportProcurementFormToPayload,
  mapImportProcurementItemFormToPayload,
  validateImportProcurementForm,
  validateImportProcurementItemForm,
} from "./import-procurement-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function formatDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}

function dateValue(value) {
  const formatted = formatDate(value);
  return formatted === "-" ? "" : formatted;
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

function ProcurementForm({ errors, form, options, setForm }) {
  function update(field, value) {
    const next = { ...form, [field]: value };
    if (field === "salesOrderId") {
      const order = options.salesOrders.find((item) => item.id === value);
      if (order?.manualId && !next.manualId) next.manualId = order.manualId;
      if (order?.buyerName && !next.buyerName) next.buyerName = order.buyerName;
    }
    if (field === "supplierId") {
      const supplier = options.suppliers.find((item) => item.id === value);
      if (supplier?.supplierName && !next.buyerName) next.buyerName = supplier.supplierName;
    }
    if (field === "carrierId") {
      const carrier = options.carriers.find((item) => item.id === value);
      if (carrier?.transportMode && !next.transportMode) next.transportMode = carrier.transportMode;
    }
    setForm(next);
  }

  return (
    <div className="form-grid">
      <label>
        采购/在途编号 <span className="required-mark">*</span>
        <input value={form.planNo} onChange={(event) => update("planNo", event.target.value)} placeholder="例如 IP-202607-001" />
      </label>
      <SelectField
        label="关联销售订单"
        options={options.salesOrders}
        placeholder="不关联销售订单"
        renderLabel={(item) => optionLabel(item, ["orderNo", "buyerName"])}
        value={form.salesOrderId}
        onChange={(value) => update("salesOrderId", value)}
      />
      <SelectField
        label="关联手册"
        options={options.manuals}
        placeholder="请选择手册"
        renderLabel={(item) => optionLabel(item, ["manualNo", "unifiedNo"])}
        value={form.manualId}
        onChange={(value) => update("manualId", value)}
      />
      <SelectField
        label="供应商"
        options={options.suppliers}
        placeholder="请选择供应商"
        renderLabel={(item) => optionLabel(item, ["supplierCode", "supplierName"])}
        value={form.supplierId}
        onChange={(value) => update("supplierId", value)}
      />
      <SelectField
        label="承运商"
        options={options.carriers}
        placeholder="不指定承运商"
        renderLabel={(item) => optionLabel(item, ["carrierCode", "carrierName"])}
        value={form.carrierId}
        onChange={(value) => update("carrierId", value)}
      />
      <label>
        买方 / 采购说明
        <input value={form.buyerName} onChange={(event) => update("buyerName", event.target.value)} />
      </label>
      <label>
        供应商合同号
        <input value={form.supplierContractNo} onChange={(event) => update("supplierContractNo", event.target.value)} />
      </label>
      <label>
        物流 / 提单号
        <input value={form.logisticsNo} onChange={(event) => update("logisticsNo", event.target.value)} />
      </label>
      <label>
        运输方式
        <input value={form.transportMode} onChange={(event) => update("transportMode", event.target.value)} />
      </label>
      <label>
        起运港 / 地
        <input value={form.departurePort} onChange={(event) => update("departurePort", event.target.value)} />
      </label>
      <label>
        目的港 / 到厂地
        <input value={form.destinationPort} onChange={(event) => update("destinationPort", event.target.value)} />
      </label>
      <label>
        预计发运
        <input type="date" value={form.expectedDepartureDate} onChange={(event) => update("expectedDepartureDate", event.target.value)} />
      </label>
      <label>
        实际发运
        <input type="date" value={form.actualDepartureDate} onChange={(event) => update("actualDepartureDate", event.target.value)} />
      </label>
      <label>
        预计到港
        <input type="date" value={form.expectedArrivalPortDate} onChange={(event) => update("expectedArrivalPortDate", event.target.value)} />
      </label>
      <label>
        实际到港
        <input type="date" value={form.actualArrivalPortDate} onChange={(event) => update("actualArrivalPortDate", event.target.value)} />
      </label>
      <label>
        预计到厂
        <input type="date" value={form.expectedFactoryArrivalDate} onChange={(event) => update("expectedFactoryArrivalDate", event.target.value)} />
      </label>
      <label>
        实际到厂
        <input type="date" value={form.actualFactoryArrivalDate} onChange={(event) => update("actualFactoryArrivalDate", event.target.value)} />
      </label>
      <SelectField label="采购状态" options={IMPORT_PROCUREMENT_STATUS_OPTIONS} value={form.procurementStatus} onChange={(value) => update("procurementStatus", value)} />
      <SelectField label="运输状态" options={IMPORT_PROCUREMENT_TRANSPORT_STATUS_OPTIONS} value={form.transportStatus} onChange={(value) => update("transportStatus", value)} />
      <SelectField label="关务状态" options={IMPORT_PROCUREMENT_CUSTOMS_STATUS_OPTIONS} value={form.customsStatus} onChange={(value) => update("customsStatus", value)} />
      <SelectField label="资料状态" options={IMPORT_PROCUREMENT_DOCUMENT_STATUS_OPTIONS} value={form.documentStatus} onChange={(value) => update("documentStatus", value)} />
      <SelectField
        label="采购负责人"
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
      <SelectField label="优先级" options={IMPORT_PROCUREMENT_PRIORITY_OPTIONS} value={form.priority} onChange={(value) => update("priority", value)} />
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

function ProcurementItemForm({ errors, form, options, selectedProcurement, setForm }) {
  const salesOrder = options.salesOrders.find((item) => item.id === selectedProcurement?.salesOrderId);
  const salesOrderItems = salesOrder?.items || selectedProcurement?.salesOrder?.items || [];

  function update(field, value) {
    const next = { ...form, [field]: value };
    if (field === "materialId") {
      const material = options.materials.find((item) => item.id === value);
      if (material?.unit) next.unit = material.unit;
    }
    setForm(next);
  }

  return (
    <div className="form-grid">
      <SelectField
        label="采购料件"
        options={options.materials}
        placeholder="请选择料件"
        renderLabel={(item) => `${optionLabel(item, ["code", "name"])}${item.includedInManual ? "" : " / 未纳入手册"}`}
        value={form.materialId}
        onChange={(value) => update("materialId", value)}
      />
      <SelectField
        label="销售订单明细"
        options={salesOrderItems}
        placeholder="不关联订单明细"
        renderLabel={(item) => optionLabel(item.productItem || item, ["code", "name"]) || item.id}
        value={form.salesOrderItemId}
        onChange={(value) => update("salesOrderItemId", value)}
      />
      <SelectField
        label="批次号档案"
        options={options.batchCodes}
        placeholder="不关联批次号"
        renderLabel={(item) => optionLabel(item, ["batchCode", "batchName"])}
        value={form.batchCodeId}
        onChange={(value) => update("batchCodeId", value)}
      />
      <label>
        计划采购数量 <span className="required-mark">*</span>
        <input type="number" min="0" step="0.000001" value={form.plannedQuantity} onChange={(event) => update("plannedQuantity", event.target.value)} />
      </label>
      <label>
        已发运数量
        <input type="number" min="0" step="0.000001" value={form.shippedQuantity} onChange={(event) => update("shippedQuantity", event.target.value)} />
      </label>
      <label>
        已到厂数量
        <input type="number" min="0" step="0.000001" value={form.arrivedQuantity} onChange={(event) => update("arrivedQuantity", event.target.value)} />
      </label>
      <label>
        单位 <span className="required-mark">*</span>
        <input value={form.unit} onChange={(event) => update("unit", event.target.value)} />
      </label>
      <label>
        供应商批号
        <input value={form.supplierBatchNo} onChange={(event) => update("supplierBatchNo", event.target.value)} />
      </label>
      <label>
        包装件数
        <input type="number" min="0" step="1" value={form.packageCount} onChange={(event) => update("packageCount", event.target.value)} />
      </label>
      <label>
        包装规格
        <input value={form.packageSpec} onChange={(event) => update("packageSpec", event.target.value)} />
      </label>
      <SelectField label="明细状态" options={IMPORT_PROCUREMENT_ITEM_STATUS_OPTIONS} value={form.itemStatus} onChange={(value) => update("itemStatus", value)} />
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

function RiskPanel({ summary }) {
  if (!summary) return <div className="section-empty">选择记录后查看采购/在途风险提示。</div>;
  return (
    <section className="module-surface">
      <div className="section-heading-row">
        <div>
          <h3>采购 / 在途风险提示</h3>
          <p>{summary.boundaryNote}</p>
        </div>
        <span className={getImportProcurementRiskClass(summary.riskLevel)}>风险：{getImportProcurementRiskLabel(summary)}</span>
      </div>
      <div className="p1-summary-grid compact">
        {[
          ["计划采购", summary.totalPlannedQuantity], ["已发运", summary.totalShippedQuantity],
          ["填报到厂", summary.totalArrivedQuantity], ["已分摊", summary.totalLinkedImportQuantity],
        ].map(([label, value]) => (
          <div className="p1-summary-card" key={label}><span>{label}</span><strong>
            {value == null || !summary.quantityUnit ? "待核" : `${value} ${summary.quantityUnit}`}
          </strong></div>
        ))}
      </div>
      {summary.totalPlannedQuantity === null && <p>单位缺失或无法换算，请按下方采购明细分项核对。</p>}
      {summary.tips?.length ? (
        <div className="status-list">
          {summary.tips.map((tip) => (
            <div className="status-list-item" key={`${tip.level}-${tip.message}`}>
              <span className={getImportProcurementRiskClass(tip.level)}>{tip.level}</span>
              <p>{tip.message}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="section-success">暂未发现采购/在途风险提示。</div>
      )}
    </section>
  );
}

export default function ImportProcurementManagementPage() {
  const { canDo } = usePermissions();
  const canCreate = canDo(getImportProcurementActionPermission("create"));
  const canEdit = canDo(getImportProcurementActionPermission("edit"));
  const canDisable = canDo(getImportProcurementActionPermission("disable"));
  const canItemCreate = canDo(getImportProcurementActionPermission("itemCreate"));
  const canItemEdit = canDo(getImportProcurementActionPermission("itemEdit"));
  const canItemDisable = canDo(getImportProcurementActionPermission("itemDisable"));
  const canLinkImportBatch = canDo(getImportProcurementActionPermission("linkImportBatch"));

  const [filters, setFilters] = useState({ keyword: "", manualId: "", supplierId: "", procurementStatus: "", transportStatus: "", riskLevel: "" });
  const [page, setPage] = useState(1);
  const [detailOpen, setDetailOpen] = useState(false);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const selectedId = useRef(null);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState(null);
  const [options, setOptions] = useState({
    manuals: [],
    salesOrders: [],
    suppliers: [],
    carriers: [],
    materials: [],
    batchCodes: [],
    users: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [modal, setModal] = useState(null);
  const { ensureUserOptions, error: userOptionsError, loading: userOptionsLoading, mergeContextUsers, users } = useLazyUserOptions();
  const supplierOptions = useLazyReferenceOptions({ resourceKey: "供应商", readPermission: "page.suppliers", requestPath: "/suppliers?page=1&pageSize=100" });
  const carrierOptions = useLazyReferenceOptions({ resourceKey: "承运商", readPermission: "page.carriers", requestPath: "/carriers?page=1&pageSize=100" });
  const batchCodeOptions = useLazyReferenceOptions({ resourceKey: "批次号", readPermission: "page.batch-codes", requestPath: "/batch-codes?page=1&pageSize=100" });

  const hasFilters = useMemo(() => Object.values(filters).some(Boolean), [filters]);

  async function loadOptions() {
    const [manuals, salesOrders, materials] = await Promise.all([
      apiRequest("/manuals?page=1&pageSize=100"),
      apiRequest("/sales-orders?page=1&pageSize=100"),
      apiRequest("/materials?page=1&pageSize=200"),
    ]);
    setOptions({
      manuals: manuals.items || [],
      salesOrders: salesOrders.items || [],
      suppliers: [],
      carriers: [],
      materials: materials.items || [],
      batchCodes: [],
      users: [],
    });
  }

  async function loadList(targetPage = page) {
    const request = ++listRequest.current;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`${IMPORT_PROCUREMENT_PAGE_CONFIG.endpoint}${buildQueryString({ ...filters, page: targetPage, pageSize: PAGE_SIZE })}`);
      if (request !== listRequest.current) return;
      const rows = data.items || [];
      setItems(rows);
      supplierOptions.mergeContextOptions((data.items || []).map((item) => item.supplier));
      carrierOptions.mergeContextOptions((data.items || []).map((item) => item.carrier));
      batchCodeOptions.mergeContextOptions((data.items || []).flatMap((item) => (item.items || []).map((row) => row.batchCode)));
      mergeContextUsers((data.items || []).flatMap((item) => [item.owner, item.customsOwner, item.warehouseOwner]));
      setTotal(data.total || 0);
      setPage(data.page || targetPage);
      if (rows.length && !rows.some(row => row.id === selectedId.current)) await loadDetail(rows[0]);
      if (!rows.length) {
        ++detailRequest.current;
        selectedId.current = null;
        setSelected(null);
      }
    } catch (loadError) {
      if (request === listRequest.current) setError(loadError.message || "进口采购与在途加载失败");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }

  async function showDetail(item) {
    setDetailOpen(true);
    setError("");
    try {
      await loadDetail(item);
    } catch (detailError) {
      setError(detailError.message || "采购详情加载失败");
    }
  }

  async function loadDetail(item) {
    const request = ++detailRequest.current;
    if (selectedId.current !== item.id) setSelected(null);
    selectedId.current = item.id;
    let detail;
    try {
      detail = await apiRequest(`${IMPORT_PROCUREMENT_PAGE_CONFIG.endpoint}/${item.id}`);
    } catch (failure) {
      if (request !== detailRequest.current) return;
      selectedId.current = null;
      throw failure;
    }
    if (request !== detailRequest.current) return;
    setSelected(detail);
    supplierOptions.mergeContextOptions(detail.supplier);
    carrierOptions.mergeContextOptions(detail.carrier);
    batchCodeOptions.mergeContextOptions((detail.items || []).map((row) => row.batchCode));
    mergeContextUsers(detail.owner, detail.customsOwner, detail.warehouseOwner);
  }

  useEffect(() => {
    loadOptions().catch((loadError) => setError(loadError.message || "基础选项加载失败"));
  }, []);

  useEffect(() => {
    loadList(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  function openCreateModal() {
    void ensureUserOptions({ allowed: canCreate });
    void supplierOptions.ensureOptions({ allowed: canCreate });
    void carrierOptions.ensureOptions({ allowed: canCreate });
    setModal({ type: "procurement", mode: "create", form: createImportProcurementForm(), errors: [] });
  }

  function openEditModal(item) {
    void ensureUserOptions({ allowed: canEdit, preservedUsers: [item.owner, item.customsOwner, item.warehouseOwner] });
    void supplierOptions.ensureOptions({ allowed: canEdit, preservedOptions: [item.supplier] });
    void carrierOptions.ensureOptions({ allowed: canEdit, preservedOptions: [item.carrier] });
    setModal({
      type: "procurement",
      mode: "edit",
      item,
      form: createImportProcurementForm({
        ...item,
        expectedDepartureDate: dateValue(item.expectedDepartureDate),
        actualDepartureDate: dateValue(item.actualDepartureDate),
        expectedArrivalPortDate: dateValue(item.expectedArrivalPortDate),
        actualArrivalPortDate: dateValue(item.actualArrivalPortDate),
        expectedFactoryArrivalDate: dateValue(item.expectedFactoryArrivalDate),
        actualFactoryArrivalDate: dateValue(item.actualFactoryArrivalDate),
      }),
      errors: [],
    });
  }

  function openItemModal(mode, item = null) {
    if (!selected) return;
    void batchCodeOptions.ensureOptions({ allowed: mode === "edit" ? canItemEdit : canItemCreate, preservedOptions: [item?.batchCode] });
    setModal({
      type: "item",
      mode,
      item,
      form: createImportProcurementItemForm(item || {}),
      errors: [],
    });
  }

  async function submitProcurement(event) {
    event.preventDefault();
    const errors = validateImportProcurementForm(modal.form);
    if (errors.length) return setModal({ ...modal, errors });
    const payload = mapImportProcurementFormToPayload(modal.form);
    const path = modal.mode === "edit" ? `${IMPORT_PROCUREMENT_PAGE_CONFIG.endpoint}/${modal.item.id}` : IMPORT_PROCUREMENT_PAGE_CONFIG.endpoint;
    try {
      const data = await apiRequest(path, { method: modal.mode === "edit" ? "PATCH" : "POST", body: payload });
      setMessage(modal.mode === "edit" ? "进口采购与在途已更新" : "进口采购与在途已创建");
      setModal(null);
      await loadList(page);
      await loadDetail(data);
    } catch (submitError) {
      setModal({ ...modal, errors: [submitError.message || "保存失败"] });
    }
  }

  async function submitItem(event) {
    event.preventDefault();
    const errors = validateImportProcurementItemForm(modal.form);
    if (errors.length) return setModal({ ...modal, errors });
    const payload = mapImportProcurementItemFormToPayload(modal.form);
    const path = modal.mode === "edit" ? `/import-procurement-items/${modal.item.id}` : `${IMPORT_PROCUREMENT_PAGE_CONFIG.endpoint}/${selected.id}/items`;
    try {
      await apiRequest(path, { method: modal.mode === "edit" ? "PATCH" : "POST", body: payload });
      setMessage(modal.mode === "edit" ? "进口采购明细已更新" : "进口采购明细已创建");
      setModal(null);
      await loadDetail(selected);
      await loadList(page);
    } catch (submitError) {
      setModal({ ...modal, errors: [submitError.message || "保存明细失败"] });
    }
  }

  async function disableProcurement(item) {
    if (!window.confirm(`确认停用进口采购与在途 ${item.planNo}？不会删除已关联进口批次。`)) return;
    await apiRequest(`${IMPORT_PROCUREMENT_PAGE_CONFIG.endpoint}/${item.id}`, { method: "DELETE" });
    setMessage("进口采购与在途已停用");
    setSelected(null);
    await loadList(page);
  }

  async function disableItem(item) {
    if (!window.confirm("确认停用该进口采购明细？")) return;
    await apiRequest(`/import-procurement-items/${item.id}`, { method: "DELETE" });
    setMessage("进口采购明细已停用");
    await loadDetail(selected);
    await loadList(page);
  }

  return (
    <section className="page-stack">
      <div className="page-heading">
        <p className="eyebrow">业务主线 / 进口采购与在途</p>
        <h2>进口采购与在途基础台账</h2>
        <p>用于跟踪进口采购、运输、资料和到厂状态，并关联已有进口批次；不生成进口批次草稿，不自动报关，不触发库存流水。</p>
      </div>

      <PageGuide
        tag="进口采购与在途 / 内部过程跟踪"
        purpose="记录采购需求、供应商、承运商、预计到港到厂、资料状态和关联进口批次，帮助采购、关务和仓库提前看见在途风险。"
        owner="采购维护采购和运输信息；关务维护报关/资料状态并关联已有进口批次；仓库维护到厂状态。"
        impact="只做台账、状态、风险提示和来源关联，不改变进口确认报关、确认入库、库存流水或手册余额规则。"
        limitations="不做付款、信用证、采购合同审批、自动报关、危化运输合规自动判断、采购订单、自动采购、财务结算或 PDA/标签新能力。"
      />

      <StatusText error={error} message={message} />

      <section className="module-surface">
        <div className="section-heading-row">
          <h3>筛选</h3>
          <div className="button-row">
            <button className="ghost-button" onClick={() => loadList(page)} type="button">刷新</button>
            {canCreate ? <button className="primary-button" onClick={openCreateModal} type="button">
              新增进口采购与在途
            </button> : null}
          </div>
        </div>
        <div className="filters-grid">
          <label>
            关键词
            <input value={filters.keyword} onChange={(event) => setFilters({ ...filters, keyword: event.target.value })} placeholder="编号、供应商、物流单号、进口批次" />
          </label>
          <SelectField
            label="手册"
            options={options.manuals}
            placeholder="全部手册"
            renderLabel={(item) => optionLabel(item, ["manualNo", "unifiedNo"])}
            value={filters.manualId}
            onChange={(value) => setFilters({ ...filters, manualId: value })}
          />
          <SelectField
            label="供应商"
            options={supplierOptions.options}
            placeholder="全部供应商"
            renderLabel={(item) => optionLabel(item, ["supplierCode", "supplierName"])}
            value={filters.supplierId}
            onChange={(value) => setFilters({ ...filters, supplierId: value })}
          />
          <SelectField label="采购状态" options={IMPORT_PROCUREMENT_STATUS_OPTIONS} placeholder="全部状态" value={filters.procurementStatus} onChange={(value) => setFilters({ ...filters, procurementStatus: value })} />
          <SelectField label="运输状态" options={IMPORT_PROCUREMENT_TRANSPORT_STATUS_OPTIONS} placeholder="全部状态" value={filters.transportStatus} onChange={(value) => setFilters({ ...filters, transportStatus: value })} />
          <SelectField label="风险等级" options={["高", "中", "低", "无"]} placeholder="全部风险" value={filters.riskLevel} onChange={(value) => setFilters({ ...filters, riskLevel: value })} />
        </div>
      </section>

        <section className="module-surface">
          <div className="section-heading-row">
            <h3>采购 / 在途列表</h3>
            <span>{total} 条</span>
          </div>
          {loading ? <div className="section-state">正在加载进口采购与在途记录</div> : null}
          {!loading && !items.length ? <div className="section-empty">{getImportProcurementEmptyText(hasFilters)}</div> : null}
          {!loading && items.length ? (
            <ResponsiveRecordTable
              label="进口采购与在途列表"
              columns={["编号", "供应商", "手册", "预计到港", "采购/运输", "风险", "操作"]}
            >
              {items.map((item) => (
                <tr role="row" className={selected?.id === item.id ? "selected-row" : ""} key={item.id}>
                  <RecordCell label="编号">{item.planNo}</RecordCell>
                  <RecordCell label="供应商">{display(item.supplier?.supplierName)}</RecordCell>
                  <RecordCell label="手册">{display(item.manual?.manualNo)}</RecordCell>
                  <RecordCell label="预计到港">{formatDate(item.expectedArrivalPortDate)}</RecordCell>
                  <RecordCell label="采购/运输">{item.procurementStatus} / {item.transportStatus}</RecordCell>
                  <RecordCell label="风险"><span className={getImportProcurementRiskClass(item.riskLevel)}>{item.riskLevel || "待计算"}</span></RecordCell>
                  <RecordCell actions>
                    <div className="table-actions">
                      <button className="ghost-button" onClick={() => showDetail(item)} type="button">查看</button>
                      <button className="ghost-button" disabled={!canEdit} onClick={() => openEditModal(item)} title={!canEdit ? "当前角色无权执行该操作" : ""} type="button">编辑</button>
                    </div>
                  </RecordCell>
                </tr>
              ))}
            </ResponsiveRecordTable>
          ) : null}
          {total > PAGE_SIZE ? (
            <div className="pagination-row">
              <button disabled={page <= 1} onClick={() => loadList(page - 1)} type="button">上一页</button>
              <span>第 {page} 页</span>
              <button disabled={page * PAGE_SIZE >= total} onClick={() => loadList(page + 1)} type="button">下一页</button>
            </div>
          ) : null}
        </section>

      <RecordDialog open={detailOpen} title="采购详情" onClose={() => setDetailOpen(false)}>
        <section className="module-surface">
          <div className="section-heading-row">
            <h3>采购详情</h3>
            {selected ? (
              <div className="button-row">
                <button className="ghost-button" disabled={!canEdit} onClick={() => openEditModal(selected)} title={!canEdit ? "当前角色无权执行该操作" : ""} type="button">编辑</button>
                <button className="danger-button" disabled={!canDisable} onClick={() => disableProcurement(selected)} title={!canDisable ? "当前角色无权执行该操作" : ""} type="button">停用</button>
              </div>
            ) : null}
          </div>
          {error ? <p role="alert" className="section-error">{error}</p> : !selected ? <p role="status">读取中…</p> : null}
          {selected ? (
            <div className="detail-grid">
              <div><span>编号</span><strong>{selected.planNo}</strong></div>
              <div><span>销售订单</span><strong>{display(selected.salesOrder?.orderNo)}</strong></div>
              <div><span>手册</span><strong>{display(selected.manual?.manualNo)}</strong></div>
              <div><span>供应商</span><strong>{display(selected.supplier?.supplierName)}</strong></div>
              <div><span>承运商</span><strong>{display(selected.carrier?.carrierName)}</strong></div>
              <div><span>物流单号</span><strong>{display(selected.logisticsNo)}</strong></div>
              <div><span>预计到港</span><strong>{formatDate(selected.expectedArrivalPortDate)}</strong></div>
              <div><span>预计到厂</span><strong>{formatDate(selected.expectedFactoryArrivalDate)}</strong></div>
              <div><span>资料状态</span><strong>{selected.documentStatus}</strong></div>
              <div className="wide-field"><span>备注</span><p>{display(selected.remark)}</p></div>
            </div>
          ) : null}
        </section>

      {selected ? (
        <>
          <RiskPanel summary={selected.riskSummary} />

          <ProcurementAllocations
            key={selected.id}
            procurement={selected}
            canAllocate={canLinkImportBatch}
            onSaved={async () => {
              if (selectedId.current === selected.id) await loadDetail(selected);
              await loadList(page);
            }}
          />

          <section className="module-surface">
            <div className="section-heading-row">
              <h3>采购明细</h3>
              <button className="primary-button" disabled={!canItemCreate} onClick={() => openItemModal("create")} title={!canItemCreate ? "当前角色无权执行该操作" : ""} type="button">
                新增明细
              </button>
            </div>
            {!selected.items?.length ? <div className="section-empty">暂无采购明细。</div> : null}
            {selected.items?.length ? (
              <ResponsiveRecordTable
                label="采购明细"
                columns={["料件", "计划采购", "已发运", "已到厂", "批次号", "状态", "操作"]}
              >
                {selected.items.map((item) => (
                  <tr role="row" key={item.id}>
                    <RecordCell label="料件">{display(item.material?.name)}</RecordCell>
                    <RecordCell label="计划采购">{item.plannedQuantity} {item.unit}</RecordCell>
                    <RecordCell label="已发运">{item.shippedQuantity} {item.unit}</RecordCell>
                    <RecordCell label="已到厂">{item.arrivedQuantity} {item.unit}</RecordCell>
                    <RecordCell label="批次号">{display(item.batchCode?.batchCode || item.supplierBatchNo)}</RecordCell>
                    <RecordCell label="状态">{item.itemStatus}</RecordCell>
                    <RecordCell actions>
                      <div className="table-actions">
                        <button className="ghost-button" disabled={!canItemEdit} onClick={() => openItemModal("edit", item)} title={!canItemEdit ? "当前角色无权执行该操作" : ""} type="button">编辑</button>
                        <button className="danger-button" disabled={!canItemDisable} onClick={() => disableItem(item)} title={!canItemDisable ? "当前角色无权执行该操作" : ""} type="button">停用</button>
                      </div>
                    </RecordCell>
                  </tr>
                ))}
              </ResponsiveRecordTable>
            ) : null}
          </section>
        </>
      ) : null}
      </RecordDialog>

      {modal?.type === "procurement" ? (
        <Modal title={modal.mode === "edit" ? "编辑进口采购与在途" : "新增进口采购与在途"} onClose={() => setModal(null)}>
          <form className="modal-body" onSubmit={submitProcurement}>
            <UserOptionsNotice error={userOptionsError} loading={userOptionsLoading} />
            <ReferenceOptionsNotice canLoadDirectory={supplierOptions.canLoadDirectory} error={supplierOptions.error} label="供应商" loading={supplierOptions.loading} onRetry={() => supplierOptions.ensureOptions({ allowed: modal.mode === "edit" ? canEdit : canCreate, preservedOptions: [modal.item?.supplier] })} />
            <ReferenceOptionsNotice canLoadDirectory={carrierOptions.canLoadDirectory} error={carrierOptions.error} label="承运商" loading={carrierOptions.loading} onRetry={() => carrierOptions.ensureOptions({ allowed: modal.mode === "edit" ? canEdit : canCreate, preservedOptions: [modal.item?.carrier] })} />
            <ProcurementForm errors={modal.errors} form={modal.form} options={{ ...options, suppliers: supplierOptions.options, carriers: carrierOptions.options, users }} setForm={(form) => setModal({ ...modal, form })} />
            <div className="modal-actions">
              <button className="ghost-button" onClick={() => setModal(null)} type="button">取消</button>
              <button className="primary-button" type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {modal?.type === "item" ? (
        <Modal title={modal.mode === "edit" ? "编辑进口采购明细" : "新增进口采购明细"} onClose={() => setModal(null)}>
          <form className="modal-body" onSubmit={submitItem}>
            <ReferenceOptionsNotice canLoadDirectory={batchCodeOptions.canLoadDirectory} error={batchCodeOptions.error} label="批次号" loading={batchCodeOptions.loading} onRetry={() => batchCodeOptions.ensureOptions({ allowed: modal.mode === "edit" ? canItemEdit : canItemCreate, preservedOptions: [modal.item?.batchCode] })} />
            <ProcurementItemForm
              errors={modal.errors}
              form={modal.form}
              options={{ ...options, batchCodes: batchCodeOptions.options }}
              selectedProcurement={selected}
              setForm={(form) => setModal({ ...modal, form })}
            />
            <div className="modal-actions">
              <button className="ghost-button" onClick={() => setModal(null)} type="button">取消</button>
              <button className="primary-button" type="submit">保存</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
