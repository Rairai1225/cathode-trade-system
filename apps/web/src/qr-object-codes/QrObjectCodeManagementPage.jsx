import RecordDialog from "../components/RecordDialog.jsx";
import useRecordInspection from "../components/useRecordInspection.mjs";
import "./qr-object-code-layout.css";
import objectCodePresets from "../../../../packages/shared/src/qr-object-code-presets.json";
import { readFilteredCsvPages } from "../export/filtered-csv-pages.mjs";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString } from "../customers/customer-utils.mjs";
import {
  QR_OBJECT_CODE_BOUNDARY_TIPS,
  QR_OBJECT_CODE_CATEGORIES,
  QR_OBJECT_CODE_USAGE_EXAMPLES,
  activeLabel,
  buildQrObjectCodeCsv,
  buildQrObjectCodeCsvFilename,
  createEmptyQrObjectCodeForm,
  mapQrObjectCodeFormToPayload,
  qrObjectCodeToForm,
  validateQrObjectCodeForm,
  yesNo,
} from "./qr-object-code-utils.mjs";

const PAGE_SIZE = 10;
const EXPORT_PAGE_SIZE = 100;

function display(value) {
  return value === undefined || value === null || value === "" ? "-" : value;
}

const presetByCode = new Map(objectCodePresets.map(record => [record.code, record]));

function ObjectCodeText({ record, field }) {
  const value = display(record[field]);
  const preset = presetByCode.get(record.code);
  return <span translate={preset && value === preset[field] ? undefined : "no"}>{value}</span>;
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { hour12: false });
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

function BoundaryCard() {
  return (
    <section className="qr-object-boundary-card">
      <div>
        <p className="eyebrow">编码边界</p>
        <h3>编码不是二维码本身</h3>
        <p>
          这里维护的是后续二维码、标签、PDA 扫码会用到的对象类型编码。编码不是二维码本身，也不会生成标签；它只是告诉系统这个码代表原料、前驱体、成品、外发单、出口单、托盘/吨袋等哪一类对象。
        </p>
      </div>
      <ul className="qr-object-boundary-list">
        {QR_OBJECT_CODE_BOUNDARY_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </section>
  );
}

function UsageCard() {
  return (
    <section className="filter-panel">
      <div className="subsection-header">
        <h3>编码怎么用</h3>
        <span className="record-count">这些只是对象类型编码，不是实际二维码编号</span>
      </div>
      <div className="qr-object-usage-grid">
        {QR_OBJECT_CODE_USAGE_EXAMPLES.map((item) => (
          <div className="qr-object-usage-card" key={item.code}>
            <span className="qr-code-token">{item.code}</span>
            <p>{item.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function QrObjectCodeForm({ errors, form, original, setForm }) {
  function updateField(field, value) {
    setForm({ ...form, [field]: field === "code" ? value.toUpperCase() : value });
  }

  return (
    <div className="form-grid">
      <label>
        编码
        <input
          value={form.code}
          onChange={(event) => updateField("code", event.target.value)}
          placeholder="例如 YL、QQT、CP、WFD、CKD、TP"
        />
      </label>
      <label>
        中文名称
        <input value={form.name} onChange={(event) => updateField("name", event.target.value)} placeholder="例如 原料" />
      </label>
      <label>
        分类
        <select value={form.category} onChange={(event) => updateField("category", event.target.value)}>
          <option value="">请选择分类</option>
          {QR_OBJECT_CODE_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </label>
      <label>
        排序
        <input
          inputMode="numeric"
          value={form.sortOrder}
          onChange={(event) => updateField("sortOrder", event.target.value)}
          placeholder="数字越小越靠前"
        />
      </label>
      <label className="wide-field">
        大白话说明
        <textarea
          value={form.description}
          onChange={(event) => updateField("description", event.target.value)}
          placeholder="说明这个编码代表哪类对象，现场人员能看懂即可"
        />
      </label>
      <label className="wide-field">
        示例
        <textarea
          value={form.examples}
          onChange={(event) => updateField("examples", event.target.value)}
          placeholder="例如 硫酸镍、硫酸钴、NCM-D01前驱体"
        />
      </label>
      <label className="checkbox-field">
        <input
          checked={form.isActive}
          onChange={(event) => updateField("isActive", event.target.checked)}
          type="checkbox"
        />
        是否启用
      </label>
      <div className="inline-warning wide-field">
        编码一旦被后续二维码使用，原则上不建议修改。历史二维码仍应按原编码追溯。
      </div>
      {original?.isActive === false || form.isActive === false ? (
        <div className="action-warning-box action-boundary-note wide-field">
          停用后不建议用于新建二维码，但历史记录仍应保留可查。
        </div>
      ) : null}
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

function QrObjectCodeTable({ items, loading, onSelect, onToggleActive, onEdit, selectedId }) {
  if (loading) return <div className="section-state">正在加载标签扫码编码库</div>;
  if (!items.length) return <div className="section-empty">暂无编码数据</div>;

  return (
    <BusinessRecordList className="qr-object-code-list" label="标签扫码编码列表">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>编码</th>
            <th>对象名称</th>
            <th>分类</th>
            <th>大白话说明</th>
            <th>示例</th>
            <th>排序</th>
            <th>是否启用</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr className={item.id === selectedId ? "selected-row" : ""} key={item.id}>
              <td>
                <span className="qr-code-token">{item.code}</span>
              </td>
              <td><ObjectCodeText record={item} field="name" /></td>
              <td>{item.category}</td>
              <td><ObjectCodeText record={item} field="description" /></td>
              <td translate="no">{display(item.examples)}</td>
              <td>{item.sortOrder}</td>
              <td>
                <span className={item.isActive ? "status-badge success" : "status-badge warning"}>
                  {activeLabel(item.isActive)}
                </span>
              </td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(item)} type="button">
                    详情
                  </button>
                  <button className="link-button" onClick={() => onEdit(item)} type="button">
                    编辑
                  </button>
                  <button
                    className={item.isActive ? "link-button danger" : "link-button"}
                    onClick={() => onToggleActive(item)}
                    type="button"
                  >
                    {item.isActive ? "停用" : "启用"}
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

function QrObjectCodeDetail({ detail, item, loading }) {
  if (!item) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一条编码查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载编码详情</div>
      </section>
    );
  }

  const current = detail || item;
  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3>
            <span className="qr-code-token">{current.code}</span> <ObjectCodeText record={current} field="name" />
          </h3>
        </div>
        <span className={current.isActive ? "status-badge success" : "status-badge warning"}>
          {activeLabel(current.isActive)}
        </span>
      </div>

      <div className="action-warning-box action-boundary-note">
        这是对象类型编码，不是具体二维码。它只说明后续二维码代表哪类对象，不会在本页生成、打印或扫码。
      </div>

      <div className="detail-grid">
        <div>
          <span>编码</span>
          <strong>{current.code}</strong>
        </div>
        <div>
          <span>中文名称</span>
          <strong lang="zh-CN" translate="no">{current.name}</strong>
        </div>
        <div>
          <span>分类</span>
          <strong>{current.category}</strong>
        </div>
        <div>
          <span>是否启用</span>
          <strong>{yesNo(current.isActive)}</strong>
        </div>
        <div>
          <span>排序</span>
          <strong>{current.sortOrder}</strong>
        </div>
        <div>
          <span>创建时间</span>
          <strong>{formatDateTime(current.createdAt)}</strong>
        </div>
        <div>
          <span>更新时间</span>
          <strong>{formatDateTime(current.updatedAt)}</strong>
        </div>
      </div>
      <div className="detail-note">
        <span>大白话说明</span>
        <p><ObjectCodeText record={current} field="description" /></p>
      </div>
      <div className="detail-note">
        <span>示例</span>
        <p translate="no">{display(current.examples)}</p>
      </div>
    </section>
  );
}

function normalizeApiError(error) {
  if (error?.code === "DUPLICATE_QR_OBJECT_CODE" || /编码已存在/.test(error?.message || "")) {
    return "编码已存在，请换一个编码";
  }
  return error?.message || "操作失败";
}

function triggerCsvDownload(csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildQrObjectCodeCsvFilename();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function QrObjectCodeManagementPage() {
  const [filters, setFilters] = useState({
    keyword: "",
    category: "",
    active: "",
  });
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadCodes(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        category: filters.category,
        active: filters.active,
      });
      const data = await apiRequest(`/qr-object-codes${query}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(normalizeApiError(error));
    } finally {
      setListLoading(false);
    }
  }

  const inspection = useRecordInspection(loadDetail);

  async function loadDetail(item) {
    if (!item) return;
    setSelectedItem(item);
    const isCurrent = inspection.startRequest();
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const data = await apiRequest(`/qr-object-codes/${item.id}`);
      if (!isCurrent()) return;
      setDetail(data);
    } catch (error) {
      if (isCurrent()) setDetailError(normalizeApiError(error));
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadCodes(page);
  }, [page, filters.category, filters.active]);

  function resetMessages() {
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
    loadCodes(1);
  }

  function openModal(item) {
    resetMessages();
    setFormErrors([]);
    setModal({
      mode: item ? "edit" : "create",
      item,
      form: item ? qrObjectCodeToForm(item) : createEmptyQrObjectCodeForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateQrObjectCodeForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const path = modal.mode === "edit" ? `/qr-object-codes/${modal.item.id}` : "/qr-object-codes";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body: mapQrObjectCodeFormToPayload(modal.form),
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadCodes(page);
      if (selectedItem) await loadDetail(selectedItem);
    } catch (error) {
      setFormErrors([normalizeApiError(error)]);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item) {
    const confirmed = window.confirm(
      item.isActive
        ? `确认停用编码 ${item.code} - ${item.name} 吗？停用后不建议用于新建二维码，但历史记录仍应保留可查。`
        : `确认启用编码 ${item.code} - ${item.name} 吗？启用后，该编码可重新作为后续二维码对象类型使用。`,
    );
    if (!confirmed) return;

    resetMessages();
    try {
      if (item.isActive) {
        await apiRequest(`/qr-object-codes/${item.id}`, { method: "DELETE" });
        setMessage("停用成功");
      } else {
        await apiRequest(`/qr-object-codes/${item.id}`, {
          method: "PATCH",
          body: { isActive: true },
        });
        setMessage("启用成功");
      }
      await loadCodes(page);
      if (selectedItem?.id === item.id) await loadDetail(item);
    } catch (error) {
      setListError(normalizeApiError(error));
    }
  }

  async function loadFilteredCodesForExport() {
    return readFilteredCsvPages(page => {
      const query = buildQueryString({ keyword: filters.keyword, category: filters.category, active: filters.active, page, pageSize: EXPORT_PAGE_SIZE });
      return apiRequest(`/qr-object-codes${query}`);
    });
  }

  async function exportCsv() {
    setExporting(true);
    resetMessages();
    try {
      const exportItems = await loadFilteredCodesForExport();
      triggerCsvDownload(buildQrObjectCodeCsv(exportItems));
      setMessage(`已导出 ${exportItems.length} 条编码对照表`);
    } catch (error) {
      setListError(normalizeApiError(error));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">基础档案</p>
          <h2>标签扫码编码库</h2>
        </div>
        <div className="detail-actions">
          <button className="ghost-button compact" disabled={exporting} onClick={exportCsv} type="button">
            {exporting ? "导出中" : "导出对照表"}
          </button>
          <button className="primary-button compact" onClick={() => openModal()} type="button">
            新增编码
          </button>
        </div>
      </div>

      <PageGuide {...pageGuideContent.qrObjectCodes} />
      <BoundaryCard />
      <UsageCard />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form dictionary-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="编码、中文名称、分类、说明、示例"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            分类
            <select value={filters.category} onChange={(event) => changeFilter("category", event.target.value)}>
              <option value="">全部分类</option>
              {QR_OBJECT_CODE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label>
            是否启用
            <select value={filters.active} onChange={(event) => changeFilter("active", event.target.value)}>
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
            <h3>编码列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <QrObjectCodeTable
            items={items}
            loading={listLoading}
            onEdit={openModal}
            onSelect={inspection.inspect}
            onToggleActive={toggleActive}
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

        <RecordDialog open={inspection.open && Boolean(selectedItem)} title="编码详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <QrObjectCodeDetail detail={detail} item={selectedItem} loading={detailLoading} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal onClose={() => !saving && setModal(null)} title={modal.mode === "edit" ? "编辑编码" : "新增编码"}>
          <form className="modal-form" onSubmit={submitModal}>
            <QrObjectCodeForm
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
