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
  createEmptyMaterialForm,
  mapMaterialFormToPayload,
  materialToForm,
  statusOptions,
  validateMaterialForm,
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

function MaterialForm({ existingCodes, form, setForm, errors, typeOptions, sourceOptions }) {
  return (
    <div className="form-grid">
      <AutoCodeInput
        existingCodes={existingCodes}
        hint={formHelpText.internalCode}
        label="料件编号"
        onChange={(code) => setForm({ ...form, code })}
        placeholder={fieldPlaceholders.materialCode}
        prefix="MAT"
        value={form.code}
      />
      <label>
        料件名称
        <input
          placeholder={fieldPlaceholders.materialName}
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
      </label>
      <label>
        料件类型
        <select value={form.materialType} onChange={(event) => setForm({ ...form, materialType: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={typeOptions} />
        </select>
      </label>
      <label>
        料件来源
        <select
          value={form.materialSource}
          onChange={(event) => setForm({ ...form, materialSource: event.target.value })}
        >
          <option value="">请选择</option>
          <OptionList options={sourceOptions} />
        </select>
      </label>
      <label>
        规格型号
        <input
          placeholder="例如 电池级、NCM-D02 前驱体"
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
      <div className="field-help wide-field">{formHelpText.includedInManual}</div>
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

function MaterialTable({ materials, loading, selectedMaterialId, onSelect, onEdit, onDelete }) {
  if (loading) return <div className="section-state">正在加载料件列表</div>;
  if (!materials.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="料件档案列表">
      <table className="data-table">
        <thead>
          <tr>
            <th>料件编号</th>
            <th>料件名称</th>
            <th>料件类型</th>
            <th>料件来源</th>
            <th>规格型号</th>
            <th>HS 编码</th>
            <th>计量单位</th>
            <th>纳入手册</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {materials.map((material) => (
            <tr className={material.id === selectedMaterialId ? "selected-row" : ""} key={material.id}>
              <td>{material.code}</td>
              <td>{material.name}</td>
              <td>{material.materialType}</td>
              <td>{material.materialSource}</td>
              <td>{display(material.specification)}</td>
              <td>{material.hsCode}</td>
              <td>{material.unit}</td>
              <td>
                <span className="status-badge">{yesNo(material.includedInManual)}</span>
              </td>
              <td>{material.status}</td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(material)} type="button">
                    详情
                  </button>
                  <WriteActionButton permission="action.common.edit" className="link-button" onClick={() => onEdit(material)} type="button">
                    编辑
                  </WriteActionButton>
                  <WriteActionButton permission="action.common.disable" className="link-button danger" onClick={() => onDelete(material)} type="button">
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

function MaterialDetail({ material, detail, loading }) {
  if (!material) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一个料件查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载料件详情</div>
      </section>
    );
  }

  const current = detail || material;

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
          <span>料件编号</span>
          <strong>{current.code}</strong>
        </div>
        <div>
          <span>料件类型</span>
          <strong>{current.materialType}</strong>
        </div>
        <div>
          <span>料件来源</span>
          <strong>{current.materialSource}</strong>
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
          <strong>{current.hsCode}</strong>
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

export default function MaterialManagementPage() {
  const [filters, setFilters] = useState({ keyword: "", type: "", source: "", includedInManual: "", status: "" });
  const [page, setPage] = useState(1);
  const [materials, setMaterials] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [typeOptions, setTypeOptions] = useState([]);
  const [sourceOptions, setSourceOptions] = useState([]);
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadOptions() {
    try {
      const [types, sources] = await Promise.all([
        apiRequest("/dictionaries/by-type/料件类型"),
        apiRequest("/dictionaries/by-type/料件来源"),
      ]);
      setTypeOptions(normalizeDictionaryItems(types));
      setSourceOptions(normalizeDictionaryItems(sources));
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadMaterials(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        type: filters.type,
        source: filters.source,
        includedInManual: filters.includedInManual,
        status: filters.status,
      });
      const data = await apiRequest(`/materials${query}`);
      setMaterials(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "料件列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  const inspection = useRecordInspection(loadMaterialDetail);

  async function loadMaterialDetail(material) {
    if (!material) return;
    setSelectedMaterial(material);
    const isCurrent = inspection.startRequest();
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const materialDetail = await apiRequest(`/materials/${material.id}`);
      if (!isCurrent()) return;
      setDetail(materialDetail);
    } catch (error) {
      if (isCurrent()) setDetailError(error.message || "料件详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadMaterials(page);
  }, [page, filters.type, filters.source, filters.includedInManual, filters.status]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function openMaterialModal(material) {
    resetMessage();
    setFormErrors([]);
    setModal({
      mode: material ? "edit" : "create",
      item: material,
      form: material ? materialToForm(material) : createEmptyMaterialForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateMaterialForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const body = mapMaterialFormToPayload(modal.form);
      const path = modal.mode === "edit" ? `/materials/${modal.item.id}` : "/materials";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body,
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadMaterials(page);
      if (selectedMaterial) await loadMaterialDetail(selectedMaterial);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteMaterial(material) {
    if (!window.confirm(`确认停用料件 ${material.name} 吗？停用后列表将不再显示。`)) return;

    resetMessage();
    try {
      await apiRequest(`/materials/${material.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedMaterial?.id === material.id) {
        setSelectedMaterial(null);
        setDetail(null);
      }
      await loadMaterials(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadMaterials(1);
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
          <h2>料件管理</h2>
        </div>
        <WriteActionButton permission="action.common.create" className="primary-button compact" onClick={() => openMaterialModal()} type="button">
          新增料件
        </WriteActionButton>
      </div>

      <PageGuide {...pageGuideContent.materials} />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form item-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="编号、名称、规格、HS 编码"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            料件类型
            <select value={filters.type} onChange={(event) => changeFilter("type", event.target.value)}>
              <option value="">全部类型</option>
              <OptionList options={typeOptions} />
            </select>
          </label>
          <label>
            料件来源
            <select value={filters.source} onChange={(event) => changeFilter("source", event.target.value)}>
              <option value="">全部来源</option>
              <OptionList options={sourceOptions} />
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
            <h3>料件列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <MaterialTable
            loading={listLoading}
            materials={materials}
            onDelete={deleteMaterial}
            onEdit={openMaterialModal}
            onSelect={inspection.inspect}
            selectedMaterialId={selectedMaterial?.id}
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

        <RecordDialog open={inspection.open && Boolean(selectedMaterial)} title="料件详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <MaterialDetail detail={detail} loading={detailLoading} material={selectedMaterial} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal
          onClose={() => {
            if (!saving) setModal(null);
          }}
          title={modal.mode === "edit" ? "编辑料件" : "新增料件"}
        >
          <form className="modal-form" onSubmit={submitModal}>
            <MaterialForm
              errors={formErrors}
              existingCodes={materials.map((material) => material.code)}
              form={modal.form}
              setForm={(form) => setModal({ ...modal, form })}
              sourceOptions={sourceOptions}
              typeOptions={typeOptions}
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
