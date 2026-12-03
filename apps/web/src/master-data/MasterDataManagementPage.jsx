import RecordDialog from "../components/RecordDialog.jsx";
import useRecordInspection from "../components/useRecordInspection.mjs";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import { getActionButtonClassName } from "../actions/action-style-utils.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import ExceptionCaseSummaryPanel from "../exception-cases/ExceptionCaseSummaryPanel";
import ReferenceOptionsNotice from "../options/ReferenceOptionsNotice";
import { useLazyReferenceOptions } from "../options/useLazyReferenceOptions";
import { getManualLabel } from "../p1/manual-balance-utils.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import { formatQualitySummary, getQualityReleaseWarning } from "../quality-inspections/quality-inspection-utils.mjs";
import {
  createMasterDataForm,
  filterStorageLocationsByWarehouse,
  formatMasterDataFieldValue,
  getMasterDataActionPermission,
  getMasterDataConfig,
  getMasterDataEndpoint,
  getMasterDataPageTitle,
  getMasterDataStatusClass,
  mapMasterDataFormToPayload,
  validateMasterDataForm,
} from "./master-data-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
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

function OptionList({ options = [] }) {
  return options.map((option) => (
    <option key={option.value || option} value={option.value || option}>
      {option.label || option}
    </option>
  ));
}

function FieldSelect({ form, field, setForm, required, options }) {
  const value = form[field] || "";
  return (
    <select aria-required={required || undefined} value={value} onChange={(event) => setForm({ ...form, [field]: event.target.value })}>
      <option value="">请选择</option>
      <OptionList options={options || []} />
    </select>
  );
}

function RelatedSelect({ form, field, options, renderLabel, setForm, required, placeholder = "请选择" }) {
  return (
    <select aria-required={required || undefined} value={form[field] || ""} onChange={(event) => setForm({ ...form, [field]: event.target.value })}>
      <option value="">{placeholder}</option>
      {options.map((item) => (
        <option key={item.id} value={item.id} translate="no">
          {renderLabel(item)}
        </option>
      ))}
    </select>
  );
}

function MasterDataForm({ errors, form, options, routeKey, setForm }) {
  const config = getMasterDataConfig(routeKey);
  const filteredLocations = filterStorageLocationsByWarehouse(options.storageLocations, form.warehouseId);

  function update(field, value) {
    const next = { ...form, [field]: value };
    if (field === "warehouseId") next.storageLocationId = "";
    setForm(next);
  }

  function renderField(field, label, type, required, choices) {
    if (type === "textarea") {
      return (
        <textarea value={form[field] || ""} onChange={(event) => update(field, event.target.value)} />
      );
    }
    if (type === "checkbox") {
      return (
        <span className="checkbox-row">
          <input checked={Boolean(form[field])} type="checkbox" onChange={(event) => update(field, event.target.checked)} />
          <span>是</span>
        </span>
      );
    }
    if (type === "select") {
      return <FieldSelect form={form} field={field} options={choices} setForm={setForm} required={required} />;
    }
    if (type === "warehouse-select") {
      return (
        <RelatedSelect
          required={required}
          field={field}
          form={form}
          options={options.warehouses}
          placeholder="请选择仓库"
          renderLabel={(item) => `${item.warehouseCode} / ${item.warehouseName}`}
          setForm={(nextForm) => update(field, nextForm[field])}
        />
      );
    }
    if (type === "manual-select") {
      return (
        <RelatedSelect
          required={required}
          field={field}
          form={form}
          options={options.manuals}
          placeholder="不关联手册"
          renderLabel={getManualLabel}
          setForm={setForm}
        />
      );
    }
    if (type === "material-select") {
      return (
        <RelatedSelect
          required={required}
          field={field}
          form={form}
          options={options.materials}
          placeholder="不关联料件"
          renderLabel={(item) => `${item.code} / ${item.name}`}
          setForm={setForm}
        />
      );
    }
    if (type === "product-select") {
      return (
        <RelatedSelect
          required={required}
          field={field}
          form={form}
          options={options.productItems}
          placeholder="不关联成品 / 中间品"
          renderLabel={(item) => `${item.code} / ${item.name}`}
          setForm={setForm}
        />
      );
    }
    if (type === "supplier-select") {
      return (
        <RelatedSelect
          required={required}
          field={field}
          form={form}
          options={options.suppliers}
          placeholder="不关联供应商"
          renderLabel={(item) => `${item.supplierCode} / ${item.supplierName}`}
          setForm={setForm}
        />
      );
    }
    if (type === "storage-location-select") {
      return (
        <RelatedSelect
          required={required}
          field={field}
          form={form}
          options={filteredLocations}
          placeholder="请选择货位"
          renderLabel={(item) => `${item.locationCode} / ${item.locationName}`}
          setForm={setForm}
        />
      );
    }
    return (
      <input
        aria-required={required || undefined}
        type={type === "date" ? "date" : "text"}
        value={form[field] || ""}
        onChange={(event) => update(field, event.target.value)}
      />
    );
  }

  return (
    <div className="form-grid">
      {config.fields.map(([field, label, type, required, choices]) => (
        <label className={type === "textarea" ? "wide-field" : ""} key={field}>
          <span>{label}{required ? <span className="required-mark" aria-hidden="true"> *</span> : null}</span>
          {renderField(field, label, type, required, choices)}
        </label>
      ))}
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

function MasterDataValue({ config, field, item }) {
  const kind = config.fields.find(([name]) => name === field)?.[2];
  const value = formatMasterDataFieldValue(item, field);
  // Only configured enums and boolean labels belong to the interface language.
  return <span translate={kind === "select" || kind === "checkbox" ? undefined : "no"}>{value}</span>;
}

function MasterDataTable({ canDisable, canEdit, config, items, loading, onDisable, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载列表</div>;
  if (!items.length) return <div className="section-empty">暂无基础档案数据</div>;

  return (
    <ResponsiveRecordTable
      label={`${config.title}列表`}
      columns={[...config.columns.map(([, label]) => label), "操作"]}
    >
      {items.map((item) => (
        <tr role="row" className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
          {config.columns.map(([field, label]) => (
            <RecordCell key={field} label={label}>
              {field === "status" ? (
                <span className={getMasterDataStatusClass(item.status)}>{display(item.status)}</span>
              ) : (
                <MasterDataValue config={config} field={field} item={item} />
              )}
            </RecordCell>
          ))}
          <RecordCell actions>
            <div className="table-actions">
              <button className={`ghost-button compact ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(item)} type="button">
                详情
              </button>
              <button
                className={`link-button ${getActionButtonClassName("editRecord")}`}
                disabled={!canEdit}
                onClick={() => onEdit(item)}
                title={!canEdit ? "当前角色无权执行该操作" : ""}
                type="button"
              >
                编辑
              </button>
              <button
                className={`link-button danger ${getActionButtonClassName("disableRecord")}`}
                disabled={!canDisable}
                onClick={() => onDisable(item)}
                title={!canDisable ? "当前角色无权执行该操作" : ""}
                type="button"
              >
                停用
              </button>
            </div>
          </RecordCell>
        </tr>
      ))}
    </ResponsiveRecordTable>
  );
}

function DetailPanel({ config, exceptionSummaryParams, item, loading, qualitySummary }) {
  if (!item) {
    return (
      <section className="detail-panel" aria-label={`${config.title}详情`}>
        <div className="section-empty">请选择一条记录查看详情</div>
      </section>
    );
  }
  if (loading) {
    return (
      <section className="detail-panel" aria-label={`${config.title}详情`}>
        <div className="section-state">正在加载详情</div>
      </section>
    );
  }

  const code = item[config.codeField];
  const name = item[config.nameField];
  return (
    <section className="detail-panel" aria-label={`${config.title}详情`}>
      <div className="detail-header">
        <div>
          <h3 translate="no">{code}</h3>
          <p translate="no">{name}</p>
        </div>
        <span className={getMasterDataStatusClass(item.status)}>{item.status}</span>
      </div>
      <div className="detail-grid">
        {config.fields.map(([field, label]) => (
          <div key={field}>
            <span>{label}</span>
            <strong><MasterDataValue config={config} field={field} item={item} /></strong>
          </div>
        ))}
      </div>
      <div className="detail-note">
        <span>边界说明</span>
        <p>本页只维护企业级基础档案；不会自动生成库存流水，不会触发 IQC、盘点、转库、采购订单或 PDA 新能力。</p>
      </div>
      {qualitySummary ? (
        <div className="detail-note">
          <span>最近质检摘要</span>
          <p>
            <strong className={formatQualitySummary(qualitySummary).className}>{formatQualitySummary(qualitySummary).label}</strong>
          </p>
          {getQualityReleaseWarning(qualitySummary) ? <p>{getQualityReleaseWarning(qualitySummary)}</p> : null}
          <p>该摘要来自质检报告，不自动反写批次号质量状态，也不冻结库存或阻断出入库。</p>
        </div>
      ) : null}
      {exceptionSummaryParams ? <ExceptionCaseSummaryPanel params={exceptionSummaryParams} /> : null}
    </section>
  );
}

export default function MasterDataManagementPage({ routeKey }) {
  const config = useMemo(() => getMasterDataConfig(routeKey), [routeKey]);
  const endpoint = getMasterDataEndpoint(routeKey);
  const { canDo } = usePermissions();
  const supplierOptions = useLazyReferenceOptions({ readPermission: "page.suppliers", requestPath: "/suppliers?pageSize=100", resourceKey: "供应商" });
  const warehouseOptions = useLazyReferenceOptions({ readPermission: "page.warehouses", requestPath: "/warehouses?pageSize=100", resourceKey: "仓库" });
  const inspection = useRecordInspection(loadDetail);
  const [filters, setFilters] = useState({ keyword: "", status: "" });
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [selectedItem, setSelectedItem] = useState(null);
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [qualitySummary, setQualitySummary] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [options, setOptions] = useState({
    manuals: [],
    materials: [],
    productItems: [],
    storageLocations: [],
  });

  const canCreate = canDo(getMasterDataActionPermission(routeKey, "create"));
  const canEdit = canDo(getMasterDataActionPermission(routeKey, "edit"));
  const canDisable = canDo(getMasterDataActionPermission(routeKey, "disable"));
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadOptions() {
    async function safeOptionRequest(path) {
      try {
        return await apiRequest(path);
      } catch {
        return { items: [] };
      }
    }
    try {
      const [manuals, materials, productItems] = await Promise.all([
        safeOptionRequest("/manuals?pageSize=100"),
        safeOptionRequest("/materials?pageSize=100"),
        safeOptionRequest("/product-items?pageSize=100"),
      ]);
      setOptions({
        manuals: manuals.items || [],
        materials: materials.items || [],
        productItems: productItems.items || [],
        storageLocations: [],
      });
    } catch (loadError) {
      setError(loadError.message || "基础选项加载失败");
    }
  }

  async function loadItems(nextPage = page) {
    setListLoading(true);
    setError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...filters });
      const data = await apiRequest(`${endpoint}${query}`);
      if (routeKey === "batch-codes") supplierOptions.mergeContextOptions((data.items || []).map((item) => item.supplier));
      if (routeKey === "storage-locations") warehouseOptions.mergeContextOptions((data.items || []).map((item) => item.warehouse));
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (loadError) {
      setError(loadError.message || `${config.title}列表加载失败`);
    } finally {
      setListLoading(false);
    }
  }

  async function loadDetail(item) {
    if (!item) return;
    const isCurrent = inspection.startRequest();
    setSelectedItem(item);
    setDetailLoading(true);
    setDetailError("");
    setQualitySummary(null);
    try {
      const detail = await apiRequest(`${endpoint}/${item.id}`);
      if (!isCurrent()) return;
      if (routeKey === "batch-codes") supplierOptions.mergeContextOptions(detail.supplier);
      if (routeKey === "storage-locations") warehouseOptions.mergeContextOptions(detail.warehouse);
      setSelectedItem(detail);
      if (routeKey === "batch-codes") {
        const summary = await apiRequest(`/quality-inspections/summary?batchCodeId=${encodeURIComponent(item.id)}`).catch(() => null);
        if (isCurrent()) setQualitySummary(summary);
      }
    } catch (loadError) {
      if (isCurrent()) setDetailError(loadError.message || "详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    setFilters({ keyword: "", status: "" });
    setSelectedItem(null);
    setPage(1);
    setMessage("");
    setError("");
  }, [routeKey]);

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadItems(page);
  }, [page, routeKey, filters.status]);

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadItems(1);
  }

  function openCreateModal() {
    if (!canCreate) return;
    setFormErrors([]);
    setModal({ mode: "create", item: null, form: createMasterDataForm(routeKey) });
    if (routeKey === "batch-codes") void supplierOptions.ensureOptions({ allowed: canCreate });
    if (routeKey === "storage-locations") void warehouseOptions.ensureOptions({ allowed: canCreate });
  }

  function openEditModal(item) {
    if (!canEdit) return;
    setFormErrors([]);
    setModal({ mode: "edit", item, form: createMasterDataForm(routeKey, item) });
    if (routeKey === "batch-codes") void supplierOptions.ensureOptions({ allowed: canEdit, preservedOptions: [item.supplier] });
    if (routeKey === "storage-locations") void warehouseOptions.ensureOptions({ allowed: canEdit, preservedOptions: [item.warehouse] });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;
    const errors = validateMasterDataForm(routeKey, modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const path = modal.mode === "edit" ? `${endpoint}/${modal.item.id}` : endpoint;
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapMasterDataFormToPayload(routeKey, modal.form),
      });
      setMessage(modal.mode === "edit" ? `${config.title}已更新` : `${config.title}已创建`);
      const itemId = modal.item?.id;
      setModal(null);
      await loadItems(page);
      if (itemId && selectedItem?.id === itemId) await loadDetail(selectedItem);
    } catch (saveError) {
      setFormErrors([saveError.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function disableItem(item) {
    if (!canDisable) return;
    if (!window.confirm(`确认停用 ${item[config.codeField]} 吗？停用不会影响历史业务记录显示。`)) return;
    setError("");
    setMessage("");
    try {
      await apiRequest(`${endpoint}/${item.id}`, { method: "DELETE" });
      setMessage(`${config.title}已停用`);
      if (selectedItem?.id === item.id) setSelectedItem(null);
      await loadItems(page);
    } catch (disableError) {
      setError(disableError.message || "停用失败");
    }
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">{config.eyebrow}</p>
          <h2>{getMasterDataPageTitle(routeKey)}</h2>
        </div>
        <button
          className={`primary-button compact ${getActionButtonClassName("createRecord")}`}
          disabled={!canCreate}
          onClick={openCreateModal}
          title={!canCreate ? "当前角色无权执行该操作" : ""}
          type="button"
        >
          新增
        </button>
      </div>

      <div className="module-surface info-surface">
        {config.description} 本任务只做基础档案和轻量引用，不做完整 ERP、WMS、MES、QMS、盘点、转库、IQC 或采购订单。
      </div>
      <StatusText error={error} message={message} />

      <section className="filter-panel">
        <form className="filter-form p1-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="编码、名称、联系人、备注"
              value={filters.keyword || ""}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            状态
            <select value={filters.status || ""} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
              <option value="">全部状态</option>
              <option value="启用">启用</option>
              <option value="停用">停用</option>
            </select>
          </label>
          <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">
            搜索
          </button>
        </form>
      </section>

      <section className="customer-layout record-list-only">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>{config.title}列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <MasterDataTable
            canDisable={canDisable}
            canEdit={canEdit}
            config={config}
            items={items}
            loading={listLoading}
            onDisable={disableItem}
            onEdit={openEditModal}
            onSelect={inspection.inspect}
            selectedId={selectedItem?.id}
          />
          <div className="pagination-bar">
            <button className="ghost-button compact" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">
              上一页
            </button>
            <span>
              第 {page} / {totalPages} 页
            </span>
            <button className="ghost-button compact" disabled={page >= totalPages} onClick={() => setPage(page + 1)} type="button">
              下一页
            </button>
          </div>
        </div>
        <RecordDialog open={inspection.open && Boolean(selectedItem)} title={`${config.title}详情`} onClose={inspection.close}>
          {detailError && <p role="alert" className="section-error">{detailError}</p>}
          <DetailPanel
            config={config}
            exceptionSummaryParams={routeKey === "batch-codes" && selectedItem ? { batchCodeId: selectedItem.id } : null}
            item={selectedItem}
            loading={detailLoading}
            qualitySummary={qualitySummary}
          />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? `编辑${config.title}` : `新增${config.title}`}>
          <form className="modal-form" onSubmit={submitModal}>
            <MasterDataForm
              errors={formErrors}
              form={modal.form}
              options={{ ...options, suppliers: supplierOptions.options, warehouses: warehouseOptions.options }}
              routeKey={routeKey}
              setForm={(form) => setModal({ ...modal, form })}
            />
            {routeKey === "batch-codes" ? <ReferenceOptionsNotice
              canLoadDirectory={supplierOptions.canLoadDirectory}
              error={supplierOptions.error}
              label="供应商"
              loading={supplierOptions.loading}
              onRetry={() => supplierOptions.ensureOptions({ allowed: modal.mode === "edit" ? canEdit : canCreate, preservedOptions: [modal.item?.supplier] })}
            /> : null}
            {routeKey === "storage-locations" ? <ReferenceOptionsNotice
              canLoadDirectory={warehouseOptions.canLoadDirectory}
              error={warehouseOptions.error}
              label="仓库"
              loading={warehouseOptions.loading}
              onRetry={() => warehouseOptions.ensureOptions({ allowed: modal.mode === "edit" ? canEdit : canCreate, preservedOptions: [modal.item?.warehouse] })}
            /> : null}
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className={`primary-button ${getActionButtonClassName("saveRecord")}`} disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
