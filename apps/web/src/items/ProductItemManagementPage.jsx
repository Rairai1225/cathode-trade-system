import RecordDialog from "../components/RecordDialog.jsx";
import useRecordInspection from "../components/useRecordInspection.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import WriteActionButton from "../permissions/WriteActionButton";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import AutoCodeInput from "../components/AutoCodeInput";
import FieldHint from "../components/FieldHint";
import { fieldPlaceholders, formHelpText } from "../components/form-help-content.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString, normalizeDictionaryItems } from "../customers/customer-utils.mjs";
import {
  createEmptyProductItemForm,
  mapProductItemFormToPayload,
  productItemToForm,
  statusOptions,
  validateProductItemForm,
  yesNo,
} from "./item-utils.mjs";

const PAGE_SIZE = 10;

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
      <section className="modal-panel" role="dialog" aria-modal="true" aria-label={title}>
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

function ProductItemForm({ existingCodes, form, setForm, errors, itemTypeOptions, particleTypeOptions }) {
  return (
    <div className="form-grid">
      <AutoCodeInput
        existingCodes={existingCodes}
        hint={formHelpText.internalCode}
        label="物料编号"
        onChange={(code) => setForm({ ...form, code })}
        placeholder={fieldPlaceholders.productItemCode}
        prefix="ITEM"
        value={form.code}
      />
      <label>
        物料名称
        <input
          placeholder={fieldPlaceholders.productItemName}
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
      </label>
      <label>
        物料类型
        <select value={form.itemType} onChange={(event) => setForm({ ...form, itemType: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={itemTypeOptions} />
        </select>
        <FieldHint>{formHelpText.productItemType}</FieldHint>
      </label>
      <label>
        大小颗粒类型
        <select value={form.particleType} onChange={(event) => setForm({ ...form, particleType: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={particleTypeOptions} />
        </select>
        <FieldHint>{formHelpText.particleType}</FieldHint>
      </label>
      <label>
        规格型号
        <input
          placeholder="例如 大颗粒、NCM-D02、混合比例说明"
          value={form.specification}
          onChange={(event) => setForm({ ...form, specification: event.target.value })}
        />
      </label>
      <label>
        HS 编码
        <input
          placeholder={fieldPlaceholders.hsCode}
          value={form.hsCode}
          onChange={(event) => setForm({ ...form, hsCode: event.target.value })}
        />
        <FieldHint>{formHelpText.hsCode}</FieldHint>
      </label>
      <label>
        计量单位
        <input
          placeholder={fieldPlaceholders.unit}
          value={form.unit}
          onChange={(event) => setForm({ ...form, unit: event.target.value })}
        />
      </label>
      <label>
        状态
        <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label className="checkbox-field">
        <input
          checked={form.includedInManual}
          onChange={(event) => setForm({ ...form, includedInManual: event.target.checked })}
          type="checkbox"
        />
        是否纳入手册
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isExportFinishedProduct}
          onChange={(event) => setForm({ ...form, isExportFinishedProduct: event.target.checked })}
          type="checkbox"
        />
        是否出口成品
      </label>
      <div className="field-help wide-field">
        {formHelpText.includedInManual} {formHelpText.exportProduct}
      </div>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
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

function ProductItemTable({ items, loading, selectedItemId, onSelect, onEdit, onDelete }) {
  if (loading) return <div className="section-state">正在加载成品/中间品列表</div>;
  if (!items.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="成品与中间品列表">
      <table className="data-table">
        <thead>
          <tr>
            <th>物料编号</th>
            <th>物料名称</th>
            <th>物料类型</th>
            <th>大小颗粒类型</th>
            <th>规格型号</th>
            <th>HS 编码</th>
            <th>计量单位</th>
            <th>纳入手册</th>
            <th>出口成品</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedItemId ? "selected-row" : ""} key={item.id}>
              <td>{item.code}</td>
              <td>{item.name}</td>
              <td>{item.itemType}</td>
              <td>{item.particleType}</td>
              <td>{display(item.specification)}</td>
              <td>{display(item.hsCode)}</td>
              <td>{item.unit}</td>
              <td>
                <span className="status-badge">{yesNo(item.includedInManual)}</span>
              </td>
              <td>
                <span className={item.isExportFinishedProduct ? "status-badge warning" : "status-badge"}>
                  {yesNo(item.isExportFinishedProduct)}
                </span>
              </td>
              <td>{item.status}</td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  <WriteActionButton permission="action.common.edit" className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </WriteActionButton>
                  <WriteActionButton permission="action.common.disable" className="link-button danger" onClick={() => onDelete(item)} type="button">
                    停用
                  </WriteActionButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function ProductItemDetail({ item, detail, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一个成品/中间品查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载成品/中间品详情</div>
      </section>
    );
  }

  const current = detail || item;

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3>{current.name}</h3>
        </div>
        <span className="status-badge">{current.status}</span>
      </div>

      <div className="detail-grid">
        <div>
          <span>物料编号</span>
          <strong>{current.code}</strong>
        </div>
        <div>
          <span>物料类型</span>
          <strong>{current.itemType}</strong>
        </div>
        <div>
          <span>大小颗粒类型</span>
          <strong>{current.particleType}</strong>
        </div>
        <div>
          <span>是否出口成品</span>
          <strong>{yesNo(current.isExportFinishedProduct)}</strong>
        </div>
        <div>
          <span>是否纳入手册</span>
          <strong>{yesNo(current.includedInManual)}</strong>
        </div>
        <div>
          <span>规格型号</span>
          <strong>{display(current.specification)}</strong>
        </div>
        <div>
          <span>HS 编码</span>
          <strong>{display(current.hsCode)}</strong>
        </div>
        <div>
          <span>计量单位</span>
          <strong>{current.unit}</strong>
        </div>
      </div>

      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
    </section>
  );
}

export default function ProductItemManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    type: "",
    particleType: "",
    includedInManual: "",
    isExportProduct: "",
    status: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [itemTypeOptions, setItemTypeOptions] = useState([]);
  const [particleTypeOptions, setParticleTypeOptions] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadOptions() {
    try {
      const [itemTypes, particleTypes] = await Promise.all([
        apiRequest("/dictionaries/by-type/物料类型"),
        apiRequest("/dictionaries/by-type/大小颗粒类型"),
      ]);
      setItemTypeOptions(normalizeDictionaryItems(itemTypes));
      setParticleTypeOptions(normalizeDictionaryItems(particleTypes));
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadItems(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        type: filters.type,
        particleType: filters.particleType,
        includedInManual: filters.includedInManual,
        isExportProduct: filters.isExportProduct,
        status: filters.status,
      });
      const data = await apiRequest(`/product-items${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "成品/中间品列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  const inspection = useRecordInspection(loadItemDetail);

  async function loadItemDetail(item) {
    if (!item) return;
    setSelectedItem(item);
    const isCurrent = inspection.startRequest();
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const itemDetail = await apiRequest(`/product-items/${item.id}`);
      if (!isCurrent()) return;
      setDetail(itemDetail);
    } catch (error) {
      if (isCurrent()) setDetailError(error.message || "成品/中间品详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadItems(page);
  }, [page, filters.type, filters.particleType, filters.includedInManual, filters.isExportProduct, filters.status]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function openItemModal(item) {
    resetMessage();
    setFormErrors([]);
    setModal({
      mode: item ? "edit" : "create",
      item,
      form: item ? productItemToForm(item) : createEmptyProductItemForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateProductItemForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const body = mapProductItemFormToPayload(modal.form);
      const path = modal.mode === "edit" ? `/product-items/${modal.item.id}` : "/product-items";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body,
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadItems(page);
      if (selectedItem) await loadItemDetail(selectedItem);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`确认停用成品/中间品 ${item.name} 吗？停用后列表将不再显示。`)) return;

    resetMessage();
    try {
      await apiRequest(`/product-items/${item.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedItem?.id === item.id) {
        setSelectedItem(null);
        setDetail(null);
      }
      await loadItems(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadItems(1);
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P0 基础资料</p>
          <h2>成品/中间品</h2>
        </div>
        <WriteActionButton permission="action.common.create" className="primary-button compact" onClick={() => openItemModal()} type="button">
          新增成品/中间品
        </WriteActionButton>
      </div>

      <PageGuide {...pageGuideContent.productItems} />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form product-item-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="编号、名称、规格、HS 编码"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            物料类型
            <select value={filters.type} onChange={(event) => changeFilter("type", event.target.value)}>
              <option value="">全部类型</option>
              <OptionList options={itemTypeOptions} />
            </select>
          </label>
          <label>
            大小颗粒
            <select
              value={filters.particleType}
              onChange={(event) => changeFilter("particleType", event.target.value)}
            >
              <option value="">全部</option>
              <OptionList options={particleTypeOptions} />
            </select>
          </label>
          <label>
            纳入手册
            <select
              value={filters.includedInManual}
              onChange={(event) => changeFilter("includedInManual", event.target.value)}
            >
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label>
            出口成品
            <select value={filters.isExportProduct} onChange={(event) => changeFilter("isExportProduct", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <label>
            状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <button className="ghost-button" type="submit">
            搜索
          </button>
        </form>
      </section>

      <section className="customer-layout record-list-only">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>成品/中间品列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <ProductItemTable
            items={items}
            loading={listLoading}
            onDelete={deleteItem}
            onEdit={openItemModal}
            onSelect={inspection.inspect}
            selectedItemId={selectedItem?.id}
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

        <RecordDialog open={inspection.open && Boolean(selectedItem)} title="成品/中间品详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <ProductItemDetail detail={detail} item={selectedItem} loading={detailLoading} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal
          onClose={() => {
            if (!saving) setModal(null);
          }}
          title={modal.mode === "edit" ? "编辑成品/中间品" : "新增成品/中间品"}
        >
          <form className="modal-form" onSubmit={submitModal}>
            <ProductItemForm
              errors={formErrors}
              existingCodes={items.map((item) => item.code)}
              form={modal.form}
              itemTypeOptions={itemTypeOptions}
              particleTypeOptions={particleTypeOptions}
              setForm={(form) => setModal({ ...modal, form })}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className="primary-button" disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
