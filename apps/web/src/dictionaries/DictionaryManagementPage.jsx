import RecordDialog from "../components/RecordDialog.jsx";
import useRecordInspection from "../components/useRecordInspection.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import FieldHint from "../components/FieldHint";
import { fieldPlaceholders, formHelpText } from "../components/form-help-content.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  buildDictionaryCautionTips,
  createEmptyDictionaryForm,
  deriveDictionaryCategoryOptions,
  dictionaryToForm,
  mapDictionaryFormToPayload,
  validateDictionaryForm,
  yesNo,
} from "./dictionary-utils.mjs";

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

function CautionTips({ tips }) {
  if (!tips.length) return null;
  return (
    <div className="risk-panel">
      <strong>谨慎修改提示</strong>
      <ul>
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  );
}

function DictionaryForm({ categoryOptions, errors, form, original, setForm }) {
  const cautionTips = buildDictionaryCautionTips(form, original);

  function updateField(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="form-grid">
      <label>
        字典类别
        <input
          list="dictionary-category-options"
          value={form.category}
          onChange={(event) => updateField("category", event.target.value)}
          placeholder={fieldPlaceholders.dictionaryCategory}
        />
        <datalist id="dictionary-category-options">
          <OptionList options={categoryOptions} />
        </datalist>
        <FieldHint>{formHelpText.dictionaryCategory}</FieldHint>
      </label>
      <label>
        字典名称
        <input
          value={form.label}
          onChange={(event) => updateField("label", event.target.value)}
          placeholder={fieldPlaceholders.dictionaryLabel}
        />
        <FieldHint>{formHelpText.dictionaryLabel}</FieldHint>
      </label>
      <label>
        字典值
        <input
          value={form.value}
          onChange={(event) => updateField("value", event.target.value)}
          placeholder={fieldPlaceholders.dictionaryValue}
        />
        <FieldHint>{formHelpText.dictionaryValue}</FieldHint>
      </label>
      <label>
        排序
        <input
          inputMode="numeric"
          value={form.sortOrder}
          onChange={(event) => updateField("sortOrder", event.target.value)}
          placeholder="数字越小越靠前"
        />
        <FieldHint>{formHelpText.dictionarySort}</FieldHint>
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isEnabled}
          onChange={(event) => updateField("isEnabled", event.target.checked)}
          type="checkbox"
        />
        是否启用
      </label>
      <div className="field-help wide-field">{formHelpText.dictionaryEnabled}</div>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => updateField("remark", event.target.value)} />
      </label>
      <div className="inline-warning wide-field">
        修改字典类别或字典值会影响多个业务页面的下拉选项和筛选结果，请确认后保存。
      </div>
      <div className="wide-field">
        <CautionTips tips={cautionTips} />
      </div>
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

function DictionaryTable({ dictionaries, loading, onDelete, onEdit, onSelect, selectedId }) {
  if (loading) return <div className="section-state">正在加载字典列表</div>;
  if (!dictionaries.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="字典列表">
      <table className="data-table">
        <thead>
          <tr>
            <th>字典类别</th>
            <th>字典名称</th>
            <th>字典值</th>
            <th>是否启用</th>
            <th>排序</th>
            <th>备注</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {dictionaries.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td>{item.category}</td>
              <td>{item.label}</td>
              <td>{item.value}</td>
              <td>
                <span className={item.isEnabled ? "status-badge" : "status-badge warning"}>
                  {item.isEnabled ? "启用" : "停用"}
                </span>
              </td>
              <td>{item.sortOrder}</td>
              <td>{display(item.remark)}</td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  <button className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </button>
                  <button className="link-button danger" onClick={() => onDelete(item)} type="button">
                    停用
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function DictionaryDetail({ dictionary, detail, loading }) {
  if (!dictionary) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条字典项查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载字典详情</div>
      </section>
    );
  }

  const current = detail || dictionary;
  const tips = buildDictionaryCautionTips(current, null);

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3>{current.label}</h3>
        </div>
        <span className={current.isEnabled ? "status-badge" : "status-badge warning"}>
          {current.isEnabled ? "启用" : "停用"}
        </span>
      </div>

      <CautionTips tips={tips} />

      <div className="detail-grid">
        <div>
          <span>字典类别</span>
          <strong>{current.category}</strong>
        </div>
        <div>
          <span>字典名称</span>
          <strong>{current.label}</strong>
        </div>
        <div>
          <span>字典值</span>
          <strong>{current.value}</strong>
        </div>
        <div>
          <span>是否启用</span>
          <strong>{yesNo(current.isEnabled)}</strong>
        </div>
        <div>
          <span>排序</span>
          <strong>{current.sortOrder}</strong>
        </div>
        <div>
          <span>最近更新</span>
          <strong>{display(current.updatedAt)}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>备注</span>
        <p>{display(current.remark)}</p>
      </div>
    </section>
  );
}

export default function DictionaryManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    category: "",
    enabled: "",
  });
  const [page, setPage] = useState(1);
  const [dictionaries, setDictionaries] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [selectedDictionary, setSelectedDictionary] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadCategoryOptions() {
    try {
      const data = await apiRequest("/dictionaries?page=1&pageSize=100&enabled=all");
      setCategoryOptions(deriveDictionaryCategoryOptions(data.items || []));
    } catch (error) {
      setListError(error.message || "字典类别加载失败");
    }
  }

  async function loadDictionaries(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        category: filters.category,
        enabled: filters.enabled,
      });
      const data = await apiRequest(`/dictionaries${query}`);
      setDictionaries(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "字典列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  const inspection = useRecordInspection(loadDictionaryDetail);

  async function loadDictionaryDetail(dictionary) {
    if (!dictionary) return;
    setSelectedDictionary(dictionary);
    const isCurrent = inspection.startRequest();
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const item = await apiRequest(`/dictionaries/${dictionary.id}`);
      if (!isCurrent()) return;
      setDetail(item);
    } catch (error) {
      if (isCurrent()) setDetailError(error.message || "字典详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadCategoryOptions();
  }, []);

  useEffect(() => {
    loadDictionaries(page);
  }, [page, filters.category, filters.enabled]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadDictionaries(1);
  }

  function openDictionaryModal(dictionary) {
    resetMessage();
    setFormErrors([]);
    setModal({
      mode: dictionary ? "edit" : "create",
      item: dictionary,
      form: dictionary ? dictionaryToForm(dictionary) : createEmptyDictionaryForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateDictionaryForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/dictionaries/${modal.item.id}` : "/dictionaries";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapDictionaryFormToPayload(modal.form),
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadCategoryOptions();
      await loadDictionaries(page);
      if (selectedDictionary) await loadDictionaryDetail(selectedDictionary);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteDictionary(dictionary) {
    const confirmed = window.confirm(
      `确认停用字典项 ${dictionary.label} 吗？停用后可能影响相关页面下拉选项和筛选。`,
    );
    if (!confirmed) return;

    resetMessage();
    try {
      await apiRequest(`/dictionaries/${dictionary.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedDictionary?.id === dictionary.id) {
        setSelectedDictionary(null);
        setDetail(null);
      }
      await loadCategoryOptions();
      await loadDictionaries(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P0 基础配置</p>
          <h2>基础字典</h2>
        </div>
        <button className="primary-button compact" onClick={() => openDictionaryModal()} type="button">
          新增字典项
        </button>
      </div>

      <PageGuide {...pageGuideContent.dictionaries} />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form dictionary-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="类别、名称、值、备注"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            字典类别
            <select value={filters.category} onChange={(event) => changeFilter("category", event.target.value)}>
              <option value="">全部类别</option>
              <OptionList options={categoryOptions} />
            </select>
          </label>
          <label>
            是否启用
            <select value={filters.enabled} onChange={(event) => changeFilter("enabled", event.target.value)}>
              <option value="">全部</option>
              <option value="true">启用</option>
              <option value="false">停用</option>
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
            <h3>字典列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <DictionaryTable
            dictionaries={dictionaries}
            loading={listLoading}
            onDelete={deleteDictionary}
            onEdit={openDictionaryModal}
            onSelect={inspection.inspect}
            selectedId={selectedDictionary?.id}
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

        <RecordDialog open={inspection.open && Boolean(selectedDictionary)} title="字典详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <DictionaryDetail dictionary={selectedDictionary} detail={detail} loading={detailLoading} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑字典项" : "新增字典项"}>
          <form className="modal-form" onSubmit={submitModal}>
            <DictionaryForm
              categoryOptions={categoryOptions}
              errors={formErrors}
              form={modal.form}
              original={modal.item}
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
