import RecordDialog from "../components/RecordDialog.jsx";
import BusinessRecordList from "../components/BusinessRecordList";
import { LedgerOptionsNotice, useLedgerOptions } from "../options/useLedgerOptions";
import { useEffect, useRef, useState } from "react";
import { usePermissions } from "../permissions/PermissionContext";
import { apiRequest } from "../api";
import { getActionButtonClassName, getActionConfirmText } from "../actions/action-style-utils.mjs";
import PageGuide from "../components/PageGuide";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  balanceDirectionOptions,
  balanceItemName,
  createEmptyManualBalanceForm,
  formatDateTime,
  formatQuantity,
  getBalanceDirectionLabel,
  getBalanceStatusClass,
  getItemKindLabel,
  getManualLabel,
  itemKindOptions,
  manualBalanceRecalculateHint,
  manualBalanceToForm,
  mapManualBalanceFormToPayload,
  validateManualBalanceForm,
} from "./manual-balance-utils.mjs";

const PAGE_SIZE = 10;

const pageGuide = {
  tag: "结果汇总",
  purpose: "用于查看某本手册下料件和成品的备案数量、已进口、已入库、库存结存和剩余数量。",
  owner: "主要由关务维护余额口径，业务、仓库、财务和管理人员查看。",
  impact: "进口批次确认报关、确认入库和库存流水调整会影响本页汇总结果。",
  limitations: "当前余额重算仍以进口批次和库存流水为基础；外发加工、生产投入产出、出口批次和业务异常提醒页面已开放，预警结论由独立看板实时计算。",
};

function display(value) {
  return value || "-";
}

function OptionList({ options }) {
  return options.map((option) => (
    <option key={option.value} value={option.value}>
      {option.label}
    </option>
  ));
}

function StatusText({ error, message }) {
  if (error) return <div className="section-error">{error}</div>;
  if (message) return <div className="section-success">{message}</div>;
  return null;
}

function Modal({ title, children, onClose }) {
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

function ManualSelect({ manuals, value, onChange }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">请选择手册</option>
      {manuals.map((manual) => (
        <option key={manual.id} value={manual.id}>
          {getManualLabel(manual)}
        </option>
      ))}
    </select>
  );
}

function MaterialSelect({ materials, value, onChange }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">请选择料件</option>
      {materials.map((material) => (
        <option key={material.id} value={material.id}>
          {material.code} / {material.name}
        </option>
      ))}
    </select>
  );
}

function ProductItemSelect({ productItems, value, onChange }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">请选择成品/中间品</option>
      {productItems.map((item) => (
        <option key={item.id} value={item.id}>
          {item.code} / {item.name}
        </option>
      ))}
    </select>
  );
}

function ManualBalanceForm({
  existing,
  errors,
  form,
  manuals,
  materials,
  productItems,
  setForm,
  statusOptions,
}) {
  const selectedUnit = form.itemKind === "material"
    ? materials.find((row) => row.id === form.materialId)?.unit
    : productItems.find((row) => row.id === form.productItemId)?.unit;
  const registeredUnit = existing ? existing.registeredUnit : selectedUnit;
  function update(field, value) {
    if (field === "itemKind") {
      setForm({
        ...form,
        itemKind: value,
        materialId: value === "material" ? form.materialId : "",
        productItemId: value === "product_item" ? form.productItemId : "",
        balanceDirection: value === "product_item" ? "export_product" : "import_material",
      });
      return;
    }
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        所属手册
        <ManualSelect manuals={manuals} value={form.manualId} onChange={(value) => update("manualId", value)} />
      </label>
      <label>
        物料类型
        <select value={form.itemKind} onChange={(event) => update("itemKind", event.target.value)}>
          <OptionList options={itemKindOptions} />
        </select>
      </label>
      {form.itemKind === "material" ? (
        <label>
          料件
          <MaterialSelect materials={materials} value={form.materialId} onChange={(value) => update("materialId", value)} />
        </label>
      ) : (
        <label>
          成品/中间品
          <ProductItemSelect
            productItems={productItems}
            value={form.productItemId}
            onChange={(value) => update("productItemId", value)}
          />
        </label>
      )}
      <label>
        余额方向
        <select value={form.balanceDirection} onChange={(event) => update("balanceDirection", event.target.value)}>
          <OptionList options={balanceDirectionOptions} />
        </select>
      </label>
      <label>
        备案数量{registeredUnit ? `（${registeredUnit}）` : ""}
        <input
          min="0"
          placeholder="例如 10000"
          type="number"
          value={form.registeredQuantity}
          onChange={(event) => update("registeredQuantity", event.target.value)}
        />
      </label>
      <label>
        登记单位
        <input readOnly value={registeredUnit || (existing ? "单位待核" : "选择物料后带入单位")} />
      </label>
      <label>
        余额状态
        <select value={form.balanceStatus} onChange={(event) => update("balanceStatus", event.target.value)}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <div className="field-help wide-field">
        汇总字段主要由进口批次和库存流水重算生成；如需说明差异，请填写核对说明。
      </div>
      <label className="wide-field">
        核对说明
        <textarea
          placeholder="例如 初始备案数量已核对，待后续入库后重算。"
          value={form.reconciliationNote}
          onChange={(event) => update("reconciliationNote", event.target.value)}
        />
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

function quantityWithUnit(quantity, item) {
  if (quantity == null || quantity === "" || !Number.isFinite(Number(quantity))) return "待核";
  return `${formatQuantity(quantity)} ${item.registeredUnit || "单位待核"}`;
}

function ManualBalanceTable({ canManage, items, loading, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载手册余额列表</div>;
  if (!items.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="手册余额列表">
      <table className="data-table">
        <thead>
          <tr>
            <th>手册编号</th>
            <th>物料类型</th>
            <th>料件/成品名称</th>
            <th>余额方向</th>
            <th>备案数量</th>
            <th>已进口</th>
            <th>已入库</th>
            <th>当前库存</th>
            <th>剩余数量</th>
            <th>余额状态</th>
            <th>最近汇总</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td>{item.manual?.manualNo || "-"}</td>
              <td>{getItemKindLabel(item.itemKind)}</td>
              <td>{balanceItemName(item)}</td>
              <td>{getBalanceDirectionLabel(item.balanceDirection)}</td>
              <td>{quantityWithUnit(item.registeredQuantity, item)}</td>
              <td>{quantityWithUnit(item.importedQuantity, item)}</td>
              <td>{quantityWithUnit(item.inboundQuantity, item)}</td>
              <td>{quantityWithUnit(item.currentStockQuantity, item)}</td>
              <td>{quantityWithUnit(item.remainingQuantity, item)}</td>
              <td>
                <span className={getBalanceStatusClass(item.balanceStatus)}>{item.balanceStatus}</span>
              </td>
              <td>{formatDateTime(item.lastCalculatedAt)}</td>
              <td>
                <div className="action-row">
                  <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  {canManage && <button className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(item)} type="button">
                    编辑
                  </button>}
                  {canManage && <button className={`link-button danger ${getActionButtonClassName("disableRecord")}`} onClick={() => onDelete(item)} type="button">
                    停用
                  </button>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function ManualBalanceDetail({ item, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一个手册余额项查看详情</div>
      </section>
    );
  }
  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载手册余额详情</div>
      </section>
    );
  }

  const fields = [
    ["所属手册", getManualLabel(item.manual)],
    ["物料对象", balanceItemName(item)],
    ["物料类型", getItemKindLabel(item.itemKind)],
    ["余额方向", getBalanceDirectionLabel(item.balanceDirection)],
    ["登记单位", item.registeredUnit || "单位待核"],
    ["备案数量", quantityWithUnit(item.registeredQuantity, item)],
    ["已进口数量", quantityWithUnit(item.importedQuantity, item)],
    ["已入库数量", quantityWithUnit(item.inboundQuantity, item)],
    ["已外发数量", quantityWithUnit(item.outsourcedQuantity, item)],
    ["外发未返还数量", quantityWithUnit(item.outsourcingPendingQuantity, item)],
    ["已生产领用数量", quantityWithUnit(item.productionInputQuantity, item)],
    ["已生产产出数量", quantityWithUnit(item.productionOutputQuantity, item)],
    ["已出库数量", quantityWithUnit(item.outboundQuantity, item)],
    ["已报关/已出口数量", quantityWithUnit(item.declaredExportQuantity, item)],
    ["当前库存", quantityWithUnit(item.currentStockQuantity, item)],
    ["剩余数量", quantityWithUnit(item.remainingQuantity, item)],
    ["最近汇总时间", formatDateTime(item.lastCalculatedAt)],
  ];

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <p className="eyebrow">手册余额详情</p>
          <h3>{balanceItemName(item)}</h3>
        </div>
        <span className={getBalanceStatusClass(item.balanceStatus)}>{item.balanceStatus}</span>
      </div>
      <div className="detail-grid">
        {fields.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="detail-note">
        <span>核对说明</span>
        <p>{display(item.reconciliationNote)}</p>
      </div>
    </section>
  );
}

const optionSources = {
  manuals: { label: "手册", path: "/manuals?pageSize=100" },
  materials: { label: "料件", path: "/materials?pageSize=100" },
  productItems: { label: "成品", path: "/product-items?pageSize=100" },
  statusOptions: "手册余额状态",
};

export default function ManualBalancePage() {
  const { options, optionError, reloadOptions } = useLedgerOptions(optionSources);
  const { manuals, materials, productItems, statusOptions } = options;
  const { canWriteBusiness: canManage } = usePermissions();
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    itemKind: "",
    materialId: "",
    productItemId: "",
    balanceDirection: "",
    balanceStatus: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);


  async function loadItems(nextPage = page) {
    setListLoading(true);
    setError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...filters });
      const data = await apiRequest(`/p1/manual-balances${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (loadError) {
      setError(loadError.message || "手册余额列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  async function loadDetail(item) {
    if (!item) return;
    const request = ++detailRequest.current;
    setSelectedItem(item);
    setDetailLoading(true);
    try {
      const detail = await apiRequest(`/p1/manual-balances/${item.id}`);
      if (request === detailRequest.current) setSelectedItem(detail);
    } catch (loadError) {
      if (request === detailRequest.current) setError(loadError.message || "手册余额详情加载失败");
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }


  useEffect(() => {
    loadItems(page);
  }, [
    page,
    filters.manualId,
    filters.itemKind,
    filters.materialId,
    filters.productItemId,
    filters.balanceDirection,
    filters.balanceStatus,
  ]);

  function changeFilter(field, value) {
    setFilters((current) => {
      const next = { ...current, [field]: value };
      if (field === "itemKind") {
        next.materialId = value === "product_item" ? "" : next.materialId;
        next.productItemId = value === "material" ? "" : next.productItemId;
      }
      return next;
    });
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadItems(1);
  }

  function openModal(item) {
    setFormErrors([]);
    setError("");
    setMessage("");
    setModal({
      mode: item ? "edit" : "create",
      item,
      form: item ? manualBalanceToForm(item) : createEmptyManualBalanceForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;
    const errors = validateManualBalanceForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const payload = mapManualBalanceFormToPayload(modal.form);
      const path = modal.mode === "edit" ? `/p1/manual-balances/${modal.item.id}` : "/p1/manual-balances";
      await apiRequest(path, { method: modal.mode === "edit" ? "PATCH" : "POST", body: payload });
      await apiRequest("/p1/manual-balances/recalculate", { method: "POST", body: { manualId: payload.manualId } });
      setMessage(modal.mode === "edit" ? "保存成功，已重算手册余额" : "新增成功，已重算手册余额");
      setModal(null);
      await loadItems(page);
    } catch (saveError) {
      setFormErrors([saveError.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`确认停用 ${balanceItemName(item)} 的手册余额项吗？${getActionConfirmText("disableRecord")}`)) return;
    setError("");
    setMessage("");
    try {
      await apiRequest(`/p1/manual-balances/${item.id}`, { method: "DELETE" });
      setMessage("手册余额项已停用");
      if (selectedItem?.id === item.id) setSelectedItem(null);
      await loadItems(page);
    } catch (deleteError) {
      setError(deleteError.message || "停用失败");
    }
  }

  async function recalculateCurrentManual() {
    if (!filters.manualId) return;
    setError("");
    setMessage("");
    try {
      const result = await apiRequest("/p1/manual-balances/recalculate", {
        method: "POST",
        body: { manualId: filters.manualId },
      });
      setMessage(`手册余额已重算，共更新 ${result.total || 0} 项。${manualBalanceRecalculateHint}`);
      await loadItems(page);
      if (selectedItem) await loadDetail(selectedItem);
    } catch (recalculateError) {
      setError(recalculateError.message || "手册余额重算失败");
    }
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">关务 / 额度与结存</p>
          <h2>手册余额</h2>
        </div>
        {canManage && <div className="action-row">
          <button className={`ghost-button compact ${getActionButtonClassName("manualBalanceRecalculate")}`} disabled={!filters.manualId} onClick={recalculateCurrentManual} type="button">
            重算当前手册
          </button>
          <button className={`primary-button compact ${getActionButtonClassName("createRecord")}`} onClick={() => openModal()} type="button">
            新增余额项
          </button>
        </div>}
      </div>

      <StatusText error={error} message={message} />
      <LedgerOptionsNotice error={optionError} onRetry={reloadOptions} />

      <section className="filter-panel">
        <form className="filter-form p1-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="对象类型、方向、状态、核对说明"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            所属手册
            <ManualSelect manuals={manuals} value={filters.manualId} onChange={(value) => changeFilter("manualId", value)} />
          </label>
          <label>
            物料类型
            <select value={filters.itemKind} onChange={(event) => changeFilter("itemKind", event.target.value)}>
              <option value="">全部类型</option>
              <OptionList options={itemKindOptions} />
            </select>
          </label>
          <label>
            料件
            <MaterialSelect materials={materials} value={filters.materialId} onChange={(value) => changeFilter("materialId", value)} />
          </label>
          <label>
            成品/中间品
            <ProductItemSelect
              productItems={productItems}
              value={filters.productItemId}
              onChange={(value) => changeFilter("productItemId", value)}
            />
          </label>
          <label>
            余额方向
            <select
              value={filters.balanceDirection}
              onChange={(event) => changeFilter("balanceDirection", event.target.value)}
            >
              <option value="">全部方向</option>
              <OptionList options={balanceDirectionOptions} />
            </select>
          </label>
          <label>
            余额状态
            <select value={filters.balanceStatus} onChange={(event) => changeFilter("balanceStatus", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">
            搜索
          </button>
        </form>
      </section>

      <section>
        <div className="list-panel">
          <div className="subsection-header">
            <h3>手册余额列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <ManualBalanceTable
            canManage={canManage}
            items={items}
            loading={listLoading}
            onDelete={deleteItem}
            onEdit={openModal}
            onSelect={(item) => { setDetailOpen(true); void loadDetail(item); }}
            selectedId={selectedItem?.id}
          />
          <div className="pagination-bar">
            <button className="ghost-button compact" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">
              上一页
            </button>
            <span>
              第 {page} / {totalPages} 页
            </span>
            <button
              className="ghost-button compact"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              type="button"
            >
              下一页
            </button>
          </div>
        </div>
        <RecordDialog open={detailOpen} title="手册余额详情" onClose={() => setDetailOpen(false)}>
          <ManualBalanceDetail item={selectedItem} loading={detailLoading} />
        </RecordDialog>
      </section>

      <PageGuide {...pageGuide} limitations={manualBalanceRecalculateHint} title="余额的单位和重算范围" />

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑余额项" : "新增余额项"}>
          <form className="modal-form" onSubmit={submitModal}>
            <div className="action-warning-box action-boundary-note">{getActionConfirmText("manualBalanceRecalculate")}</div>
            <ManualBalanceForm
              existing={modal.item}
              errors={formErrors}
              form={modal.form}
              manuals={manuals}
              materials={materials}
              productItems={productItems}
              setForm={(form) => setModal({ ...modal, form })}
              statusOptions={statusOptions}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className={`primary-button ${getActionButtonClassName("manualBalanceRecalculate")}`} disabled={saving} type="submit">
                {saving ? "保存中" : "保存并重算手册余额"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
