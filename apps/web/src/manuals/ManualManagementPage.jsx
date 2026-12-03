import RecordDialog from "../components/RecordDialog.jsx";
import { useEffect, useRef, useState } from "react";
import { usePermissions } from "../permissions/PermissionContext";
import "./manual-detail.css";
import { apiRequest } from "../api";
import AutoCodeInput from "../components/AutoCodeInput";
import FieldHint from "../components/FieldHint";
import { fieldPlaceholders, formHelpText } from "../components/form-help-content.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString, normalizeDictionaryItems } from "../customers/customer-utils.mjs";
import {
  createEmptyManualForm,
  formatDate,
  formatProjectOption,
  getProjectLabel,
  manualToForm,
  mapManualFormToPayload,
  validateManualForm,
  yesNo,
} from "./manual-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function OptionList({ options, currentValue }) {
  const listed = currentValue && !options.some(option => option.value === currentValue)
    ? [{ value: currentValue, label: currentValue }, ...options]
    : options;
  return listed.map((option) => (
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

function ManualForm({
  form,
  original,
  setForm,
  errors,
  projects,
  manualStatusOptions,
  dataStatusOptions,
  outsourcedFilingStatusOptions,
  consumptionStatusOptions,
  existingCodes,
}) {
  function updateField(field, value) {
    if (field === "involvesOutsourcedProcessing" && !value) {
      setForm({ ...form, involvesOutsourcedProcessing: false, outsourcedFilingStatus: "不涉及" });
      return;
    }
    setForm({ ...form, [field]: value });
  }

  return (
    <div className="manual-form-sections">
      <fieldset className="form-grid manual-form-group">
        <legend>手册与项目</legend>
        <AutoCodeInput
          existingCodes={existingCodes}
          hint={formHelpText.manualNo}
          label="手册编号"
          onChange={(manualNo) => updateField("manualNo", manualNo)}
          placeholder={fieldPlaceholders.manualNo}
          prefix="MAN"
          value={form.manualNo}
        />
        <label>
          手册统一编号
          <input
            placeholder={fieldPlaceholders.unifiedManualNo}
            value={form.unifiedNo}
            onChange={(event) => updateField("unifiedNo", event.target.value)}
          />
          <FieldHint>{formHelpText.unifiedManualNo}</FieldHint>
        </label>
        <label>
          关联项目
          <select value={form.projectId} onChange={(event) => updateField("projectId", event.target.value)}>
            <option value="">暂不关联</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {formatProjectOption(project)}
              </option>
            ))}
          </select>
        </label>
        <label>
          主管海关
          <input
            placeholder={fieldPlaceholders.customsOffice}
            value={form.supervisingCustoms}
            onChange={(event) => updateField("supervisingCustoms", event.target.value)}
          />
        </label>
        <label>
          手册状态
          <select value={form.status} onChange={(event) => updateField("status", event.target.value)}>
            <option value="">请选择</option>
            <OptionList options={manualStatusOptions} currentValue={original?.status} />
          </select>
        </label>
        <label>
          数据状态
          <select value={form.dataStatus} onChange={(event) => updateField("dataStatus", event.target.value)}>
            <option value="">请选择</option>
            <OptionList options={dataStatusOptions} currentValue={original?.dataStatus} />
          </select>
        </label>
      </fieldset>
      <fieldset className="form-grid manual-form-group">
        <legend>经营与加工企业</legend>
        <label>
          经营企业
          <input
            placeholder={fieldPlaceholders.enterprise}
            value={form.operatingEnterprise}
            onChange={(event) => updateField("operatingEnterprise", event.target.value)}
          />
          <FieldHint>{formHelpText.operatingEnterprise}</FieldHint>
        </label>
        <label>
          经营企业海关编码
          <input
            placeholder={fieldPlaceholders.customsCode}
            value={form.operatingEnterpriseCustomsCode}
            onChange={(event) => updateField("operatingEnterpriseCustomsCode", event.target.value)}
          />
        </label>
        <label>
          加工企业
          <input
            placeholder={fieldPlaceholders.enterprise}
            value={form.processingEnterprise}
            onChange={(event) => updateField("processingEnterprise", event.target.value)}
          />
          <FieldHint>{formHelpText.processingEnterprise}</FieldHint>
        </label>
        <label>
          加工企业海关编码
          <input
            placeholder={fieldPlaceholders.customsCode}
            value={form.processingEnterpriseCustomsCode}
            onChange={(event) => updateField("processingEnterpriseCustomsCode", event.target.value)}
          />
        </label>
        <div className="inline-warning wide-field">
          如涉及委外工厂等外发加工，请在外发加工字段和加工路径中体现，不要把外发单位误填为加工企业。
        </div>
      </fieldset>
      <fieldset className="form-grid manual-form-group">
        <legend>有效期与核销</legend>
        <label>
          有效期起
          <input type="date" value={form.validFrom} onChange={(event) => updateField("validFrom", event.target.value)} />
        </label>
        <label>
          有效期止
          <input type="date" value={form.validTo} onChange={(event) => updateField("validTo", event.target.value)} />
        </label>
        <label>
          核销截止日期
          <input
            type="date"
            value={form.verificationDeadline}
            onChange={(event) => updateField("verificationDeadline", event.target.value)}
          />
          <FieldHint>{formHelpText.verificationDeadline}</FieldHint>
        </label>
        <label>
          手册变更次数
          <input
            min="0"
            type="number"
            value={form.changeCount}
            onChange={(event) => updateField("changeCount", event.target.value)}
          />
        </label>
      </fieldset>
      <fieldset className="form-grid manual-form-group">
        <legend>外发、单耗与补正</legend>
        <label>
          外发加工备案状态
          <select
            value={form.outsourcedFilingStatus}
            onChange={(event) => updateField("outsourcedFilingStatus", event.target.value)}
          >
            <option value="">请选择</option>
            <OptionList options={outsourcedFilingStatusOptions} currentValue={original?.outsourcedFilingStatus} />
          </select>
          <FieldHint>{formHelpText.outsourcedProcessing}</FieldHint>
        </label>
        <label>
          单耗申报状态
          <select
            value={form.consumptionDeclarationStatus}
            onChange={(event) => updateField("consumptionDeclarationStatus", event.target.value)}
          >
            <option value="">请选择</option>
            <OptionList options={consumptionStatusOptions} currentValue={original?.consumptionDeclarationStatus} />
          </select>
        </label>
        <label className="checkbox-field">
          <input
            checked={form.involvesDomesticMaterials}
            onChange={(event) => updateField("involvesDomesticMaterials", event.target.checked)}
            type="checkbox"
          />
          是否涉及国产料件
        </label>
        <label className="checkbox-field">
          <input
            checked={form.involvesOutsourcedProcessing}
            onChange={(event) => updateField("involvesOutsourcedProcessing", event.target.checked)}
            type="checkbox"
          />
          是否涉及外发加工
        </label>
        <label className="checkbox-field">
          <input
            checked={form.futureExportOrderExpected}
            onChange={(event) => updateField("futureExportOrderExpected", event.target.checked)}
            type="checkbox"
          />
          是否未来关联出口订单
        </label>
        <label className="wide-field">
          退单/补正意见记录
          <textarea
            placeholder="例如 海关要求补充单耗测算依据或工艺流程说明"
            value={form.returnOrCorrectionNotes}
            onChange={(event) => updateField("returnOrCorrectionNotes", event.target.value)}
          />
        </label>
        <label className="wide-field">
          备注
          <textarea value={form.remark} onChange={(event) => updateField("remark", event.target.value)} />
        </label>
      </fieldset>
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

function ManualTable({ canManage, manuals, loading, selectedManualId, onSelect, onEdit, onDelete }) {
  if (loading) return <div className="section-state">正在加载手册列表</div>;
  if (!manuals.length) return <div className="section-empty">暂无数据</div>;

  return (
    <div className="table-wrap">
      <table className="data-table manual-register" aria-label="手册登记册">
        <thead>
          <tr>
            <th>手册 / 项目</th>
            <th>核销截止</th>
            <th>手册状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {manuals.map((manual) => (
            <tr className={manual.id === selectedManualId ? "selected-row" : ""} key={manual.id}>
              <td><strong translate="no">{manual.manualNo}</strong><small translate="no">{display(manual.project?.name)}</small></td>
              <td>
                <span className="manual-register-deadline-label" aria-hidden="true">核销截止</span>
                <time>{formatDate(manual.verificationDeadline)}</time>
                <small><span>有效期至</span> <time>{formatDate(manual.validTo)}</time></small>
              </td>
              <td><span className="status-badge">{display(manual.status)}</span></td>
              <td>
                <div className="action-row">
                  <button className="link-button" onClick={() => onSelect(manual)} type="button">
                    详情
                  </button>
                  {canManage && <button className="link-button" onClick={() => onEdit(manual)} type="button">
                    编辑
                  </button>}
                  {canManage && <button className="link-button danger" onClick={() => onDelete(manual)} type="button">
                    停用
                  </button>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ManualDetail({ manual, detail, loading }) {
  const { canViewPage } = usePermissions();
  if (!manual) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一本手册查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载手册详情</div>
      </section>
    );
  }

  const current = detail || manual;

  return (
    <section className="detail-panel manual-record" aria-label="手册详情">
      <div className="detail-header">
        <div>
          <h3 translate="no">{current.manualNo}</h3>
        </div>
        <span className="status-badge">{current.status}</span>
      </div>

      <div className="manual-deadline">
        <div><span>有效期</span><strong>{formatDate(current.validFrom)} 至 {formatDate(current.validTo)}</strong></div>
        <div><span>核销截止</span><strong>{formatDate(current.verificationDeadline)}</strong></div>
        <div><span>单耗申报</span><strong>{display(current.consumptionDeclarationStatus)}</strong></div>
      </div>
      {canViewPage("manual-overview") && (
        <a className="link-button manual-overview-link" href={`#/manual-overview?manualId=${encodeURIComponent(current.id)}`}>查看本手册监管记录</a>
      )}
      <div className="detail-grid">
        <div>
          <span>手册统一编号</span>
          <strong translate="no">{current.unifiedNo}</strong>
        </div>
        <div>
          <span>数据状态</span>
          <strong>{current.dataStatus}</strong>
        </div>
        <div>
          <span>主管海关</span>
          <strong translate="no">{current.supervisingCustoms}</strong>
        </div>
        <div>
          <span>手册变更次数</span>
          <strong>{current.changeCount}</strong>
        </div>
      </div>

      <div className="subsection-card">
        <h4>关联项目摘要</h4>
        {current.project ? (
          <div className="detail-grid compact-detail-grid">
            <div>
              <span>项目</span>
              <strong translate="no">{getProjectLabel(current.project)}</strong>
            </div>
            <div>
              <span>项目状态</span>
              <strong>{current.project.status}</strong>
            </div>
            <div>
              <span>关联客户</span>
              <strong translate="no">{display(current.project.customer?.name)}</strong>
            </div>
            <div>
              <span>涉及产品</span>
              <strong translate="no">{display(current.project.involvedProductNote)}</strong>
            </div>
          </div>
        ) : (
          <div className="section-empty compact-empty">暂未关联项目</div>
        )}
      </div>

      <details className="subsection-card manual-record-details">
        <summary>经营、加工企业及海关编码</summary>
        <div className="detail-grid compact-detail-grid">
          <div>
            <span>经营企业</span>
            <strong translate="no">{current.operatingEnterprise}</strong>
          </div>
          <div>
            <span>经营企业海关编码</span>
            <strong translate="no">{current.operatingEnterpriseCustomsCode}</strong>
          </div>
          <div>
            <span>加工企业</span>
            <strong translate="no">{current.processingEnterprise}</strong>
          </div>
          <div>
            <span>加工企业海关编码</span>
            <strong translate="no">{current.processingEnterpriseCustomsCode}</strong>
          </div>
        </div>
      </details>
      <details className="subsection-card manual-record-details">
        <summary>交易、外发与申报资料</summary>
        <div className="detail-grid">
          <div>
            <span>是否未来关联出口订单</span>
            <strong>{yesNo(current.futureExportOrderExpected)}</strong>
          </div>
          <div>
            <span>是否涉及国产料件</span>
            <strong>{yesNo(current.involvesDomesticMaterials)}</strong>
          </div>
          <div>
            <span>是否涉及外发加工</span>
            <strong>{yesNo(current.involvesOutsourcedProcessing)}</strong>
          </div>
          <div>
            <span>外发加工备案状态</span>
            <strong>{current.outsourcedFilingStatus}</strong>
          </div>
          <div>
            <span>单耗申报状态</span>
            <strong>{current.consumptionDeclarationStatus}</strong>
          </div>
        </div>

        <div className="detail-note">
          <span>退单/补正意见记录</span>
          <p translate="no">{display(current.returnOrCorrectionNotes)}</p>
        </div>

        <div className="detail-note">
          <span>备注</span>
          <p translate="no">{display(current.remark)}</p>
        </div>

      </details>
    </section>
  );
}

export default function ManualManagementPage() {
  const { canWriteBusiness: canManage } = usePermissions();
  const [advancedDraft, setAdvancedDraft] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [filters, setFilters] = useState({
    keyword: "",
    projectId: "",
    status: "",
    dataStatus: "",
    customsOffice: "",
    hasOutsourcedProcessing: "",
    outsourcedFilingStatus: "",
    consumptionDeclarationStatus: "",
  });
  const [appliedFilters, setAppliedFilters] = useState(filters);
  const [page, setPage] = useState(1);
  const [manuals, setManuals] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [projects, setProjects] = useState([]);
  const [manualStatusOptions, setManualStatusOptions] = useState([]);
  const [dataStatusOptions, setDataStatusOptions] = useState([]);
  const [outsourcedFilingStatusOptions, setOutsourcedFilingStatusOptions] = useState([]);
  const [consumptionStatusOptions, setConsumptionStatusOptions] = useState([]);
  const [selectedManual, setSelectedManual] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const detailRequest = useRef(0);
  const listRequest = useRef(0);
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadOptions() {
    try {
      const [manualStatuses, dataStatuses, outsourcedStatuses, consumptionStatuses, projectData] = await Promise.all([
        apiRequest("/dictionaries/by-type/手册状态"),
        apiRequest("/dictionaries/by-type/手册数据状态"),
        apiRequest("/dictionaries/by-type/外发加工备案状态"),
        apiRequest("/dictionaries/by-type/单耗状态"),
        apiRequest("/projects?page=1&pageSize=100"),
      ]);
      setManualStatusOptions(normalizeDictionaryItems(manualStatuses));
      setDataStatusOptions(normalizeDictionaryItems(dataStatuses));
      setOutsourcedFilingStatusOptions(normalizeDictionaryItems(outsourcedStatuses));
      setConsumptionStatusOptions(normalizeDictionaryItems(consumptionStatuses));
      setProjects(projectData.items || []);
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadManuals(nextPage = page) {
    const request = ++listRequest.current;
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({ page: nextPage, pageSize: PAGE_SIZE, ...appliedFilters });
      const data = await apiRequest(`/manuals${query}`);
      if (request !== listRequest.current) return;
      setManuals(data.items || []);
      setTotal(data.total || 0);
    } catch (error) {
      if (request !== listRequest.current) return;
      setManuals([]);
      setTotal(0);
      setListError(error.message || "手册列表加载失败");
    } finally {
      if (request === listRequest.current) setListLoading(false);
    }
  }

  async function loadManualDetail(manual) {
    if (!manual) return;
    const request = ++detailRequest.current;
    setSelectedManual(manual);
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const manualDetail = await apiRequest(`/manuals/${manual.id}`);
      if (request === detailRequest.current) setDetail(manualDetail);
    } catch (error) {
      if (request === detailRequest.current) setDetailError(error.message || "手册详情加载失败");
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    ++detailRequest.current;
    setSelectedManual(null);
    setDetail(null);
    setDetailError("");
    loadManuals(page);
  }, [page, appliedFilters]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function openManualModal(manual) {
    resetMessage();
    setFormErrors([]);
    setModal({
      mode: manual ? "edit" : "create",
      item: manual,
      form: manual ? manualToForm(manual) : createEmptyManualForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateManualForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const body = mapManualFormToPayload(modal.form);
      const path = modal.mode === "edit" ? `/manuals/${modal.item.id}` : "/manuals";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body,
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadManuals(page);
      if (selectedManual) await loadManualDetail(selectedManual);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteManual(manual) {
    if (!window.confirm(`确认停用手册 ${manual.manualNo} 吗？停用后列表将不再显示。`)) return;

    resetMessage();
    try {
      await apiRequest(`/manuals/${manual.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedManual?.id === manual.id) {
        setSelectedManual(null);
        setDetail(null);
      }
      await loadManuals(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  function applySearch(event, values = filters) {
    event.preventDefault();
    setPage(1);
    setFilters(values);
    setAppliedFilters({ ...values });
    setAdvancedDraft(null);
  }

  function changeAdvanced(field, value) {
    setAdvancedDraft((current) => ({ ...current, [field]: value }));
  }

  return (
    <div className="customer-page manual-workbench">
      <div className="page-heading with-actions">
        <div>
          <h2>进料加工手册</h2>
        </div>
        {canManage && <button className="primary-button compact" onClick={() => openManualModal()} type="button">
          新增手册
        </button>}
      </div>

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form manual-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="搜编号、企业或海关"
              title="手册编号、统一编号、企业、海关"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <button className="ghost-button" type="button" aria-haspopup="dialog" aria-expanded={Boolean(advancedDraft)} onClick={() => setAdvancedDraft({ ...filters })}>
            更多筛选
          </button>
          <button className="ghost-button" type="submit">
            搜索
          </button>
        </form>
      </section>

      <RecordDialog open={Boolean(advancedDraft)} title="更多筛选" onClose={() => setAdvancedDraft(null)}>
        {advancedDraft && <form className="manual-dialog-filter-form" onSubmit={(event) => applySearch(event, advancedDraft)}>
          <div className="manual-advanced-filters" id="manual-advanced-filters">
            <label>
              关联项目
              <select value={advancedDraft.projectId} onChange={(event) => changeAdvanced("projectId", event.target.value)}>
                <option value="">全部项目</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {formatProjectOption(project)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              手册状态
              <select value={advancedDraft.status} onChange={(event) => changeAdvanced("status", event.target.value)}>
                <option value="">全部状态</option>
                <OptionList options={manualStatusOptions} />
              </select>
            </label>
            <label>
              数据状态
              <select value={advancedDraft.dataStatus} onChange={(event) => changeAdvanced("dataStatus", event.target.value)}>
                <option value="">全部数据状态</option>
                <OptionList options={dataStatusOptions} />
              </select>
            </label>
            <label>
              主管海关
              <input
                placeholder="输入主管海关名称"
                value={advancedDraft.customsOffice}
                onChange={(event) => changeAdvanced("customsOffice", event.target.value)}
              />
            </label>
            <label>
              是否外发加工
              <select
                value={advancedDraft.hasOutsourcedProcessing}
                onChange={(event) => changeAdvanced("hasOutsourcedProcessing", event.target.value)}
              >
                <option value="">全部</option>
                <option value="true">是</option>
                <option value="false">否</option>
              </select>
            </label>
            <label>
              外发备案状态
              <select
                value={advancedDraft.outsourcedFilingStatus}
                onChange={(event) => changeAdvanced("outsourcedFilingStatus", event.target.value)}
              >
                <option value="">全部</option>
                <OptionList options={outsourcedFilingStatusOptions} />
              </select>
            </label>
            <label>
              单耗申报状态
              <select
                value={advancedDraft.consumptionDeclarationStatus}
                onChange={(event) => changeAdvanced("consumptionDeclarationStatus", event.target.value)}
              >
                <option value="">全部</option>
                <OptionList options={consumptionStatusOptions} />
              </select>
            </label>
          </div>
          <div className="modal-actions">
            <button type="submit" className="primary-button">搜索</button>
          </div>
        </form>}
      </RecordDialog>

      <section className="customer-layout manual-layout record-list-only">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>手册列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <ManualTable
            canManage={canManage}
            loading={listLoading}
            manuals={manuals}
            onDelete={deleteManual}
            onEdit={openManualModal}
            onSelect={(manual) => {
              loadManualDetail(manual);
              setDetailOpen(true);
            }}
            selectedManualId={selectedManual?.id}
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

        <RecordDialog open={detailOpen && Boolean(selectedManual)} title="手册详情" onClose={() => setDetailOpen(false)}>
          <StatusText error={detailError} />
          <ManualDetail detail={detail} loading={detailLoading} manual={selectedManual} />
        </RecordDialog>
      </section>

      <PageGuide {...pageGuideContent.manuals} title="手册填写与复核说明" />

      {modal ? (
        <Modal
          onClose={() => {
            if (!saving) setModal(null);
          }}
          title={modal.mode === "edit" ? "编辑手册" : "新增手册"}
        >
          <form className="modal-form" onSubmit={submitModal}>
            <ManualForm
              consumptionStatusOptions={consumptionStatusOptions}
              dataStatusOptions={dataStatusOptions}
              errors={formErrors}
              existingCodes={manuals.map((manual) => manual.manualNo)}
              form={modal.form}
              original={modal.item}
              manualStatusOptions={manualStatusOptions}
              outsourcedFilingStatusOptions={outsourcedFilingStatusOptions}
              projects={projects}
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
