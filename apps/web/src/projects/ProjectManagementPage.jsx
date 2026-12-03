import RecordDialog from "../components/RecordDialog.jsx";
import { originalValue } from "../i18n/localized-host.mjs";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import ResponsiveRecordTable, { RecordCell } from "../components/ResponsiveRecordTable";
import AutoCodeInput from "../components/AutoCodeInput";
import FieldHint from "../components/FieldHint";
import { fieldPlaceholders, formHelpText } from "../components/form-help-content.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import UserOptionsNotice from "../users/UserOptionsNotice";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import { buildQueryString, normalizeDictionaryItems } from "../customers/customer-utils.mjs";
import {
  createEmptyProjectForm,
  formatCustomerOption,
  formatManualSummary,
  getManualLabel,
  mapProjectFormToPayload,
  projectToForm,
  validateProjectForm,
  yesNo,
} from "./project-utils.mjs";

const PAGE_SIZE = 10;

function display(value) {
  return value || "-";
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toISOString().slice(0, 10);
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

function ProjectForm({ existingCodes, form, setForm, errors, customers, statusOptions, users }) {
  return (
    <div className="form-grid">
      <AutoCodeInput
        existingCodes={existingCodes}
        hint={formHelpText.internalCode}
        label="项目编号"
        onChange={(code) => setForm({ ...form, code })}
        placeholder={fieldPlaceholders.projectCode}
        prefix="PRJ"
        value={form.code}
      />
      <label>
        项目名称
        <input
          placeholder={fieldPlaceholders.projectName}
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
        <FieldHint>{formHelpText.projectConnection}</FieldHint>
      </label>
      <label>
        关联客户
        <select value={form.customerId} onChange={(event) => setForm({ ...form, customerId: event.target.value })}>
          <option value="">请选择</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {formatCustomerOption(customer)}
            </option>
          ))}
        </select>
      </label>
      <label>
        项目负责人
        <select value={form.ownerId} onChange={(event) => setForm({ ...form, ownerId: event.target.value })}>
          <option value="">未指定</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}（{user.role}）
            </option>
          ))}
        </select>
      </label>
      <label>
        项目状态
        <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label className="checkbox-field project-checkbox">
        <input
          checked={form.futureExportOrderExpected}
          onChange={(event) => setForm({ ...form, futureExportOrderExpected: event.target.checked })}
          type="checkbox"
        />
        是否未来关联出口订单
      </label>
      <label className="wide-field">
        涉及产品
        <textarea
          value={form.involvedProductNote}
          onChange={(event) => setForm({ ...form, involvedProductNote: event.target.value })}
          placeholder="例如：最终出口成品 NCM-D02，大颗粒/小颗粒烧结成品"
        />
      </label>
      <label className="wide-field">
        未来出口订单说明
        <textarea
          placeholder="例如 预计后续按季度分批出口，P0 阶段仅记录说明"
          value={form.futureExportOrderNote}
          onChange={(event) => setForm({ ...form, futureExportOrderNote: event.target.value })}
        />
        <FieldHint>{formHelpText.futureExportOrder}</FieldHint>
      </label>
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

function ProjectTable({ projects, loading, selectedProjectId, onSelect, onEdit, onDelete }) {
  if (loading) return <div className="section-state">正在加载项目列表</div>;
  if (!projects.length) return <div className="section-empty">暂无数据</div>;

  return (
    <ResponsiveRecordTable
      label="项目列表"
      columns={["项目编号", "项目名称", "关联客户", "项目负责人", "项目状态", "涉及产品", "关联手册", "未来出口订单", "操作"]}
    >
      {projects.map((project) => (
        <tr role="row" className={project.id === selectedProjectId ? "selected-row" : ""} key={project.id}>
          <RecordCell label="项目编号">{originalValue(project.code)}</RecordCell>
          <RecordCell label="项目名称">{originalValue(project.name)}</RecordCell>
          <RecordCell label="关联客户">{originalValue(display(project.customer?.name))}</RecordCell>
          <RecordCell label="项目负责人">{originalValue(display(project.owner?.name))}</RecordCell>
          <RecordCell label="项目状态">{project.status}</RecordCell>
          <RecordCell label="涉及产品">{originalValue(display(project.involvedProductNote))}</RecordCell>
          <RecordCell label="关联手册">{formatManualSummary(project.manuals)}</RecordCell>
          <RecordCell label="未来出口订单">{yesNo(project.futureExportOrderExpected)}</RecordCell>
          <RecordCell actions>
            <div className="table-actions">
              <button className="ghost-button compact" onClick={() => onSelect(project)} type="button">
                详情
              </button>
              {onEdit ? <button className="link-button" onClick={() => onEdit(project)} type="button">
                编辑
              </button> : null}
              {onDelete ? <button className="link-button danger" onClick={() => onDelete(project)} type="button">
                停用
              </button> : null}
            </div>
          </RecordCell>
        </tr>
      ))}
    </ResponsiveRecordTable>
  );
}

function ProjectDetail({ project, detail, loading }) {
  if (!project) {
    return (
      <section className="detail-panel" aria-label="项目详情">
        <div className="section-empty">请选择一个项目查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel" aria-label="项目详情">
        <div className="section-state">正在加载项目详情</div>
      </section>
    );
  }

  const current = detail || project;
  const manuals = current.manuals || [];

  return (
    <section className="detail-panel" aria-label="项目详情">
      <div className="detail-header">
        <div>
          <p className="eyebrow">项目详情</p>
          <h3>{originalValue(current.name)}</h3>
        </div>
        <span className="status-badge">{current.status}</span>
      </div>

      <div className="detail-grid">
        <div>
          <span>项目编号</span>
          <strong>{originalValue(current.code)}</strong>
        </div>
        <div>
          <span>项目负责人</span>
          <strong>{originalValue(display(current.owner?.name))}</strong>
        </div>
        <div>
          <span>关联客户</span>
          <strong>{originalValue(display(current.customer?.name))}</strong>
        </div>
        <div>
          <span>客户国家/地区</span>
          <strong>{originalValue(display(current.customer?.countryOrRegion))}</strong>
        </div>
      </div>

      <div className="subsection-card">
        <h4>关联客户摘要</h4>
        <div className="detail-grid compact-detail-grid">
          <div>
            <span>客户编号</span>
            <strong>{originalValue(display(current.customer?.code))}</strong>
          </div>
          <div>
            <span>客户类型</span>
            <strong>{display(current.customer?.customerType)}</strong>
          </div>
          <div>
            <span>客户状态</span>
            <strong>{display(current.customer?.status)}</strong>
          </div>
        </div>
      </div>

      <div className="subsection-card">
        <h4>关联手册摘要</h4>
        {manuals.length ? (
          <div className="compact-list">
            {manuals.map((manual) => (
              <div className="compact-item" key={manual.id}>
                <strong>{originalValue(getManualLabel(manual))}</strong>
                <span>
                  {manual.status} · {manual.dataStatus} · 有效期至 {formatDate(manual.validTo)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="section-empty compact-empty">暂未关联进料加工手册</div>
        )}
      </div>

      <div className="detail-note">
        <span>涉及产品</span>
        <p>{originalValue(display(current.involvedProductNote))}</p>
      </div>

      <div className="detail-grid">
        <div>
          <span>是否未来关联出口订单</span>
          <strong>{yesNo(current.futureExportOrderExpected)}</strong>
        </div>
        <div>
          <span>未来出口订单说明</span>
          <strong>{originalValue(display(current.futureExportOrderNote))}</strong>
        </div>
      </div>

      <div className="detail-note">
        <span>备注</span>
        <p>{originalValue(display(current.remark))}</p>
      </div>
    </section>
  );
}

export default function ProjectManagementPage() {
  const { canDo } = usePermissions();
  const canCreate = canDo("action.common.create");
  const canEdit = canDo("action.common.edit");
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRequest = useRef(0);
  const [filters, setFilters] = useState({ keyword: "", customerId: "", status: "", ownerId: "" });
  const [page, setPage] = useState(1);
  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [projectStatusOptions, setProjectStatusOptions] = useState([]);
  const [customers, setCustomers] = useState([]);
  const { ensureUserOptions, error: userOptionsError, loading: userOptionsLoading, mergeContextUsers, users } = useLazyUserOptions();
  const [selectedProject, setSelectedProject] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  async function loadOptions() {
    try {
      const [statuses, customerData] = await Promise.all([
        apiRequest("/dictionaries/by-type/项目状态"),
        apiRequest("/customers?page=1&pageSize=100"),
      ]);
      setProjectStatusOptions(normalizeDictionaryItems(statuses));
      setCustomers(customerData.items || []);
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadProjects(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        customerId: filters.customerId,
        status: filters.status,
        ownerId: filters.ownerId,
      });
      const data = await apiRequest(`/projects${query}`);
      setProjects(data.items || []);
      mergeContextUsers((data.items || []).map((item) => item.owner));
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "项目列表加载失败");
    } finally {
      setListLoading(false);
    }
  }

  async function loadProjectDetail(project) {
    if (!project) return;
    const request = ++detailRequest.current;
    setDetail(null);
    setSelectedProject(project);
    setDetailLoading(true);
    setDetailError("");
    try {
      const projectDetail = await apiRequest(`/projects/${project.id}`);
      if (request !== detailRequest.current) return;
      setDetail(projectDetail);
      mergeContextUsers(projectDetail.owner);
    } catch (error) {
      if (request === detailRequest.current) setDetailError(error.message || "项目详情加载失败");
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadProjects(page);
  }, [page, filters.customerId, filters.status, filters.ownerId]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function openProjectModal(project) {
    if (project ? !canEdit : !canCreate) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [project?.owner] });
    setModal({
      mode: project ? "edit" : "create",
      item: project,
      form: project ? projectToForm(project) : createEmptyProjectForm(),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateProjectForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const body = mapProjectFormToPayload(modal.form);
      const path = modal.mode === "edit" ? `/projects/${modal.item.id}` : "/projects";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body,
      });
      setMessage(modal.mode === "edit" ? "保存成功" : "新增成功");
      setModal(null);
      await loadProjects(page);
      if (selectedProject) await loadProjectDetail(selectedProject);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteProject(project) {
    if (!window.confirm(`确认停用项目 ${originalValue(project.name)} 吗？停用后列表将不再显示。`)) return;

    resetMessage();
    try {
      await apiRequest(`/projects/${project.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedProject?.id === project.id) {
        setSelectedProject(null);
        setDetail(null);
      }
      await loadProjects(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadProjects(1);
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  return (
    <div className="customer-page">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P0 进料加工备案归口</p>
          <h2>项目管理</h2>
        </div>
        {canCreate ? <button className="primary-button compact" onClick={() => openProjectModal()} type="button">
          新增项目
        </button> : null}
      </div>

      <PageGuide {...pageGuideContent.projects} />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form project-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="项目编号、名称、涉及产品"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            关联客户
            <select value={filters.customerId} onChange={(event) => changeFilter("customerId", event.target.value)}>
              <option value="">全部客户</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {formatCustomerOption(customer)}
                </option>
              ))}
            </select>
          </label>
          <label>
            项目状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={projectStatusOptions} />
            </select>
          </label>
          <label>
            项目负责人
            <select value={filters.ownerId} onChange={(event) => changeFilter("ownerId", event.target.value)}>
              <option value="">全部负责人</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}（{user.role}）
                </option>
              ))}
            </select>
          </label>
          <button className="ghost-button" type="submit">
            搜索
          </button>
        </form>
      </section>

      <section>
        <div className="list-panel">
          <div className="subsection-header">
            <h3>项目列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <ProjectTable
            loading={listLoading}
            onDelete={canDo("action.common.disable") ? deleteProject : null}
            onEdit={canEdit ? openProjectModal : null}
            onSelect={(project) => {
              setDetailOpen(true);
              loadProjectDetail(project);
            }}
            projects={projects}
            selectedProjectId={selectedProject?.id}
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

        <RecordDialog open={detailOpen} title="项目详情" onClose={() => setDetailOpen(false)}>
          {detailError ? <div className="section-error" role="alert">{detailError} <button className="ghost-button compact" type="button" onClick={() => loadProjectDetail(selectedProject)}>重试</button></div> : (
            <ProjectDetail detail={detail} loading={detailLoading} project={selectedProject} />
          )}
        </RecordDialog>
      </section>

      {modal ? (
        <Modal
          onClose={() => {
            if (!saving) setModal(null);
          }}
          title={modal.mode === "edit" ? "编辑项目" : "新增项目"}
        >
          <form className="modal-form" onSubmit={submitModal}>
            <UserOptionsNotice error={userOptionsError} loading={userOptionsLoading} />
            <ProjectForm
              customers={customers}
              errors={formErrors}
              existingCodes={projects.map((project) => project.code)}
              form={modal.form}
              setForm={(form) => setModal({ ...modal, form })}
              statusOptions={projectStatusOptions}
              users={users}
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
