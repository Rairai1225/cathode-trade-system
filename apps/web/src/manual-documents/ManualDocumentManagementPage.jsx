import RecordDialog from "../components/RecordDialog.jsx";
import useRecordInspection from "../components/useRecordInspection.mjs";
import "../attachments/attachment-layout.css";
import BusinessRecordList from "../components/BusinessRecordList";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";
import { getActionButtonClassName, getActionConfirmText } from "../actions/action-style-utils.mjs";
import FieldHint from "../components/FieldHint";
import { formHelpText } from "../components/form-help-content.mjs";
import PageGuide from "../components/PageGuide";
import { pageGuideContent } from "../components/page-guide-content.mjs";
import { buildQueryString, normalizeDictionaryItems } from "../customers/customer-utils.mjs";
import { usePermissions } from "../permissions/PermissionContext";
import { useLazyUserOptions } from "../users/useLazyUserOptions";
import {
  applyBusinessTemplate,
  buildTemplateConfirmText,
  buildTemplateDraftMessage,
  copyManualDocumentAsDraft,
  getBusinessTemplates,
  TEMPLATE_DRAFT_NOTICE,
} from "../templates/template-utils.mjs";
import {
  buildManualDocumentRiskTips,
  createEmptyManualDocumentForm,
  documentToForm,
  formatAttachmentOption,
  formatDate,
  formatManualOption,
  formatUserOption,
  getPreparationTone,
  isDocumentOverdue,
  mapManualDocumentFormToPayload,
  validateManualDocumentForm,
  yesNo,
} from "./manual-document-utils.mjs";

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

function ManualDocumentForm({
  form,
  setForm,
  errors,
  manuals,
  users,
  attachments,
  categoryOptions,
  statusOptions,
}) {
  const selectedAttachment = attachments.find((attachment) => attachment.id === form.attachmentId);
  const riskTips = buildManualDocumentRiskTips(form, { selectedAttachment });
  return (
    <div className="form-grid">
      <label>
        所属手册
        <select value={form.manualId} onChange={(event) => setForm({ ...form, manualId: event.target.value })}>
          <option value="">请选择</option>
          {manuals.map((manual) => (
            <option key={manual.id} value={manual.id}>
              {formatManualOption(manual)}
            </option>
          ))}
        </select>
      </label>
      <label>
        资料名称
        <input
          placeholder="例如 单耗测算表、工艺流程说明、外发加工备案资料"
          value={form.documentName}
          onChange={(event) => setForm({ ...form, documentName: event.target.value })}
        />
      </label>
      <label>
        资料类别
        <select
          value={form.documentCategory}
          onChange={(event) => setForm({ ...form, documentCategory: event.target.value })}
        >
          <option value="">请选择</option>
          <OptionList options={categoryOptions} />
        </select>
      </label>
      <label>
        准备状态
        <select
          value={form.preparationStatus}
          onChange={(event) => setForm({ ...form, preparationStatus: event.target.value })}
        >
          <option value="">请选择</option>
          <OptionList options={statusOptions} />
        </select>
      </label>
      <label>
        责任部门
        <input
          placeholder="例如 关务部、工艺部、业务部"
          value={form.responsibleDepartment}
          onChange={(event) => setForm({ ...form, responsibleDepartment: event.target.value })}
        />
      </label>
      <label>
        责任人
        <select
          value={form.responsibleUserId}
          onChange={(event) => setForm({ ...form, responsibleUserId: event.target.value })}
        >
          <option value="">请选择</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {formatUserOption(user)}
            </option>
          ))}
        </select>
      </label>
      <label>
        截止日期
        <input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} />
        <FieldHint>{formHelpText.documentDeadline}</FieldHint>
      </label>
      <label className="checkbox-field project-checkbox">
        <input
          checked={form.isRequired}
          onChange={(event) => setForm({ ...form, isRequired: event.target.checked })}
          type="checkbox"
        />
        是否必需
      </label>
      <label className="wide-field">
        关联附件
        <select
          value={form.attachmentId}
          onChange={(event) => {
            const attachment = attachments.find((item) => item.id === event.target.value);
            setForm({
              ...form,
              attachmentId: event.target.value,
              relatedAttachmentNote: attachment ? formatAttachmentOption(attachment) : form.relatedAttachmentNote,
            });
          }}
        >
          <option value="">不选择附件</option>
          {attachments.map((attachment) => (
            <option key={attachment.id} value={attachment.id}>
              {formatAttachmentOption(attachment)}
            </option>
          ))}
        </select>
        <FieldHint>{formHelpText.relatedAttachment}</FieldHint>
      </label>
      <label className="wide-field">
        关联附件说明
        <input
          value={form.relatedAttachmentNote}
          onChange={(event) => setForm({ ...form, relatedAttachmentNote: event.target.value, attachmentId: "" })}
          placeholder="可填写附件名称、版本或存放说明"
        />
        <FieldHint>{formHelpText.relatedAttachment}</FieldHint>
      </label>
      <label className="wide-field">
        备注
        <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
      </label>
      {riskTips.length ? (
        <div className="field-help wide-field">
          {riskTips.map((tip) => (
            <div key={tip}>{tip}</div>
          ))}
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

function ManualDocumentTable({ documents, loading, selectedDocumentId, onCopy, onSelect, onEdit, onDelete }) {
  if (loading) return <div className="section-state">正在加载资料清单</div>;
  if (!documents.length) return <div className="section-empty">暂无数据</div>;

  return (
    <BusinessRecordList label="手册资料清单">
      <table className="data-table wide-table">
        <thead>
          <tr>
            <th>资料名称</th>
            <th>所属手册</th>
            <th>资料类别</th>
            <th>责任部门</th>
            <th>责任人</th>
            <th>截止日期</th>
            <th>准备状态</th>
            <th>是否必需</th>
            <th>关联附件</th>
            <th>备注</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {documents.map((document) => (
            <tr className={document.id === selectedDocumentId ? "selected-row" : ""} key={document.id}>
              <td translate="no">{document.documentName}</td>
              <td translate="no">{display(document.manual?.manualNo)}</td>
              <td>{document.documentCategory}</td>
              <td translate="no">{document.responsibleDepartment}</td>
              <td translate="no">{display(document.responsibleUser?.name)}</td>
              <td>{formatDate(document.deadline)}</td>
              <td>
                <span className={`status-badge ${getPreparationTone(document)}`}>{document.preparationStatus}</span>
                {isDocumentOverdue(document) ? <span className="inline-alert">逾期</span> : null}
              </td>
              <td>{yesNo(document.isRequired)}</td>
              <td translate="no">{display(document.relatedAttachmentNote || document.attachments?.[0]?.fileName)}</td>
              <td translate="no">{display(document.remark)}</td>
              <td>
                <div className="action-row">
                  <button className={`link-button ${getActionButtonClassName("viewDetail")}`} onClick={() => onSelect(document)} type="button">
                    详情
                  </button>
                  {onEdit ? <button className={`link-button ${getActionButtonClassName("editRecord")}`} onClick={() => onEdit(document)} type="button">
                    编辑
                  </button> : null}
                  {onCopy ? <button className={`link-button ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(document)} type="button">
                    复制
                  </button> : null}
                  {onDelete ? <button className={`link-button danger ${getActionButtonClassName("disableRecord")}`} onClick={() => onDelete(document)} type="button">
                    停用
                  </button> : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BusinessRecordList>
  );
}

function ManualDocumentDetail({ document, detail, loading, onCopy }) {
  if (!document) {
    return (
      <section className="detail-panel">
        <div className="section-empty">请选择一个资料项查看详情</div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="detail-panel">
        <div className="section-state">正在加载资料项详情</div>
      </section>
    );
  }

  const current = detail || document;

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <h3 translate="no">{current.documentName}</h3>
        </div>
        <div className="detail-actions">
          {onCopy ? <button className={`ghost-button compact ${getActionButtonClassName("copyPreviousBatch")}`} onClick={() => onCopy(current)} type="button">
            复制为新资料项
          </button> : null}
          <span className={`status-badge ${getPreparationTone(current)}`}>{current.preparationStatus}</span>
        </div>
      </div>

      <div className="detail-grid">
        <div>
          <span>资料类别</span>
          <strong>{current.documentCategory}</strong>
        </div>
        <div>
          <span>是否必需</span>
          <strong>{yesNo(current.isRequired)}</strong>
        </div>
        <div>
          <span>截止日期</span>
          <strong>{formatDate(current.deadline)}</strong>
        </div>
        <div>
          <span>逾期状态</span>
          <strong>{isDocumentOverdue(current) ? "逾期未完成" : "正常"}</strong>
        </div>
      </div>

      <div className="subsection-card">
        <h4>所属手册摘要</h4>
        {current.manual ? (
          <div className="detail-grid compact-detail-grid">
            <div>
              <span>手册编号</span>
              <strong translate="no">{current.manual.manualNo}</strong>
            </div>
            <div>
              <span>手册统一编号</span>
              <strong translate="no">{current.manual.unifiedNo}</strong>
            </div>
            <div>
              <span>手册状态</span>
              <strong>{current.manual.status}</strong>
            </div>
            <div>
              <span>主管海关</span>
              <strong translate="no">{current.manual.supervisingCustoms}</strong>
            </div>
          </div>
        ) : (
          <div className="section-empty compact-empty">未关联手册</div>
        )}
      </div>

      <div className="detail-grid">
        <div>
          <span>责任部门</span>
          <strong translate="no">{current.responsibleDepartment}</strong>
        </div>
        <div>
          <span>责任人</span>
          <strong translate="no">{display(current.responsibleUser?.name)}</strong>
        </div>
      </div>

      <div className="subsection-card">
        <h4>关联附件摘要</h4>
        {current.attachments?.length ? (
          <div className="compact-list">
            {current.attachments.map((attachment) => (
              <div className="compact-item" key={attachment.id}>
                <strong>{formatAttachmentOption(attachment)}</strong>
                <span>
                  {attachment.fileCategory} · {attachment.isOfficial ? "正式版" : "草稿版"} ·{" "}
                  {attachment.submittedToCustoms ? "已提交海关" : "未提交海关"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="detail-note inner-note">
            <span>附件说明</span>
            <p translate="no">{display(current.relatedAttachmentNote)}</p>
          </div>
        )}
      </div>

      <div className="detail-note">
        <span>备注</span>
        <p translate="no">{display(current.remark)}</p>
      </div>
    </section>
  );
}

export default function ManualDocumentManagementPage() {
  const { canDo } = usePermissions();
  const canCreate = canDo("action.common.create");
  const canEdit = canDo("action.common.edit");
  const canCopy = canDo("action.common.copyDraft");
  const canDisable = canDo("action.common.disable");
  const [filters, setFilters] = useState({
    keyword: "",
    manualId: "",
    category: "",
    department: "",
    ownerId: "",
    status: "",
    required: "",
  });
  const [page, setPage] = useState(1);
  const [documents, setDocuments] = useState([]);
  const [total, setTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [manuals, setManuals] = useState([]);
  const { ensureUserOptions, mergeContextUsers, users } = useLazyUserOptions();
  const [attachments, setAttachments] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [modal, setModal] = useState(null);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const departments = useMemo(() => {
    const names = users.map((user) => user.department).filter(Boolean);
    return Array.from(new Set(names));
  }, [users]);

  async function loadOptions() {
    try {
      const [categories, statuses, manualData, attachmentData] = await Promise.all([
        apiRequest("/dictionaries/by-type/资料类别"),
        apiRequest("/dictionaries/by-type/资料准备状态"),
        apiRequest("/manuals?page=1&pageSize=100"),
        apiRequest("/attachments?page=1&pageSize=100"),
      ]);
      setCategoryOptions(normalizeDictionaryItems(categories));
      setStatusOptions(normalizeDictionaryItems(statuses));
      setManuals(manualData.items || []);
      setAttachments(attachmentData.items || []);
    } catch (error) {
      setListError(error.message || "基础选项加载失败");
    }
  }

  async function loadDocuments(nextPage = page) {
    setListLoading(true);
    setListError("");
    try {
      const query = buildQueryString({
        page: nextPage,
        pageSize: PAGE_SIZE,
        keyword: filters.keyword,
        manualId: filters.manualId,
        category: filters.category,
        department: filters.department,
        ownerId: filters.ownerId,
        status: filters.status,
        required: filters.required,
      });
      const data = await apiRequest(`/manual-documents${query}`);
      setDocuments(data.items || []);
      mergeContextUsers((data.items || []).flatMap((item) => [item.owner, item.responsibleUser, item.createdBy, item.updatedBy]));
      setTotal(data.total || 0);
    } catch (error) {
      setListError(error.message || "资料清单加载失败");
    } finally {
      setListLoading(false);
    }
  }

  const inspection = useRecordInspection(loadDocumentDetail);

  async function loadDocumentDetail(document) {
    if (!document) return;
    setSelectedDocument(document);
    const isCurrent = inspection.startRequest();
    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    try {
      const documentDetail = await apiRequest(`/manual-documents/${document.id}`);
      if (!isCurrent()) return;
      setDetail(documentDetail);
      mergeContextUsers(documentDetail.owner, documentDetail.responsibleUser, documentDetail.createdBy, documentDetail.updatedBy);
    } catch (error) {
      if (isCurrent()) setDetailError(error.message || "资料项详情加载失败");
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadDocuments(page);
  }, [page, filters.manualId, filters.category, filters.department, filters.ownerId, filters.status, filters.required]);

  function resetMessage() {
    setMessage("");
    setListError("");
    setDetailError("");
  }

  function openDocumentModal(document) {
    if (document ? !canEdit : !canCreate) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [document?.owner, document?.responsibleUser] });
    setModal({
      mode: document ? "edit" : "create",
      item: document,
      form: document ? documentToForm(document) : createEmptyManualDocumentForm(),
    });
  }

  function openDocumentTemplate(templateKey) {
    if (!canCreate) return;
    if (!templateKey) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true });
    setModal({
      mode: "create",
      item: null,
      form: { ...createEmptyManualDocumentForm(), ...applyBusinessTemplate("manualDocument", templateKey) },
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("manualDocument"),
    });
  }

  function openCopyDocumentModal(document) {
    if (!canCopy) return;
    if (!document) return;
    if (!window.confirm(buildTemplateConfirmText("manualDocument"))) return;
    resetMessage();
    setFormErrors([]);
    void ensureUserOptions({ allowed: true, preservedUsers: [document.owner, document.responsibleUser] });
    setModal({
      mode: "create",
      item: null,
      form: copyManualDocumentAsDraft(document),
      templateNotice: TEMPLATE_DRAFT_NOTICE,
      draftMessage: buildTemplateDraftMessage("manualDocument"),
    });
  }

  async function submitModal(event) {
    event.preventDefault();
    if (!modal) return;

    const errors = validateManualDocumentForm(modal.form);
    setFormErrors(errors);
    if (errors.length) return;

    setSaving(true);
    try {
      const body = mapManualDocumentFormToPayload(modal.form, attachments);
      const path = modal.mode === "edit" ? `/manual-documents/${modal.item.id}` : "/manual-documents";
      await apiRequest(path, {
        method: modal.mode === "edit" ? "PATCH" : "POST",
        body,
      });
      setMessage(modal.draftMessage || (modal.mode === "edit" ? "保存成功" : "新增成功"));
      setModal(null);
      await loadDocuments(page);
      if (selectedDocument) await loadDocumentDetail(selectedDocument);
    } catch (error) {
      setFormErrors([error.message || "保存失败"]);
    } finally {
      setSaving(false);
    }
  }

  async function deleteDocument(document) {
    if (!window.confirm(`确认停用资料项 ${document.documentName} 吗？停用后列表将不再显示。${getActionConfirmText("disableRecord")}`)) return;

    resetMessage();
    try {
      await apiRequest(`/manual-documents/${document.id}`, { method: "DELETE" });
      setMessage("停用成功");
      if (selectedDocument?.id === document.id) {
        setSelectedDocument(null);
        setDetail(null);
      }
      await loadDocuments(page);
    } catch (error) {
      setListError(error.message || "停用失败");
    }
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    loadDocuments(1);
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  return (
    <div className="customer-page document-template-workbench">
      <div className="page-heading with-actions">
        <div>
          <p className="eyebrow">P0 手册备案协同</p>
          <h2>手册资料清单</h2>
        </div>
        {canCreate ? <div className="action-row">
          <select
            aria-label="使用资料清单模板"
            className="template-select"
            defaultValue=""
            onChange={(event) => {
              openDocumentTemplate(event.target.value);
              event.target.value = "";
            }}
          >
            <option value="">使用资料清单模板</option>
            {getBusinessTemplates("manualDocument").map((template) => (
              <option key={template.key} value={template.key}>
                {template.label}
              </option>
            ))}
          </select>
          <button className={`primary-button compact ${getActionButtonClassName("createRecord")}`} onClick={() => openDocumentModal()} type="button">
            新增资料项
          </button>
        </div> : null}
      </div>

      <PageGuide {...pageGuideContent.manualDocuments} />

      <StatusText error={listError} message={message} />

      <section className="filter-panel">
        <form className="filter-form manual-document-filter-form" onSubmit={applySearch}>
          <label>
            关键词
            <input
              placeholder="资料名称、类别、部门、备注"
              value={filters.keyword}
              onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
            />
          </label>
          <label>
            所属手册
            <select value={filters.manualId} onChange={(event) => changeFilter("manualId", event.target.value)}>
              <option value="">全部手册</option>
              {manuals.map((manual) => (
                <option key={manual.id} value={manual.id}>
                  {formatManualOption(manual)}
                </option>
              ))}
            </select>
          </label>
          <label>
            资料类别
            <select value={filters.category} onChange={(event) => changeFilter("category", event.target.value)}>
              <option value="">全部类别</option>
              <OptionList options={categoryOptions} />
            </select>
          </label>
          <label>
            责任部门
            <select value={filters.department} onChange={(event) => changeFilter("department", event.target.value)}>
              <option value="">全部部门</option>
              {departments.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
          </label>
          <label>
            责任人
            <select value={filters.ownerId} onChange={(event) => changeFilter("ownerId", event.target.value)}>
              <option value="">全部责任人</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {formatUserOption(user)}
                </option>
              ))}
            </select>
          </label>
          <label>
            准备状态
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}>
              <option value="">全部状态</option>
              <OptionList options={statusOptions} />
            </select>
          </label>
          <label>
            是否必需
            <select value={filters.required} onChange={(event) => changeFilter("required", event.target.value)}>
              <option value="">全部</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
          <button className={`ghost-button ${getActionButtonClassName("filter")}`} type="submit">
            搜索
          </button>
        </form>
      </section>

      <section className="customer-layout manual-layout record-list-only">
        <div className="list-panel">
          <div className="subsection-header">
            <h3>资料清单列表</h3>
            <span className="record-count">共 {total} 条</span>
          </div>
          <ManualDocumentTable
            documents={documents}
            loading={listLoading}
            onCopy={canCopy ? openCopyDocumentModal : null}
            onDelete={canDisable ? deleteDocument : null}
            onEdit={canEdit ? openDocumentModal : null}
            onSelect={inspection.inspect}
            selectedDocumentId={selectedDocument?.id}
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

        <RecordDialog open={inspection.open && Boolean(selectedDocument)} title="资料项详情" onClose={inspection.close}>
          <StatusText error={detailError} />
          <ManualDocumentDetail detail={detail} document={selectedDocument} loading={detailLoading} onCopy={canCopy ? openCopyDocumentModal : null} />
        </RecordDialog>
      </section>

      {modal ? (
        <Modal
          onClose={() => {
            if (!saving) setModal(null);
          }}
          title={modal.mode === "edit" ? "编辑资料项" : "新增资料项"}
        >
          <form className="modal-form" onSubmit={submitModal}>
            {modal.templateNotice ? <div className="template-draft-note action-warning-box action-boundary-note">{modal.templateNotice}</div> : null}
            <ManualDocumentForm
              attachments={attachments}
              categoryOptions={categoryOptions}
              errors={formErrors}
              form={modal.form}
              manuals={manuals}
              setForm={(form) => setModal({ ...modal, form })}
              statusOptions={statusOptions}
              users={users}
            />
            <div className="modal-actions">
              <button className="ghost-button" disabled={saving} onClick={() => setModal(null)} type="button">
                取消
              </button>
              <button className={`primary-button ${getActionButtonClassName("saveManualDocument")}`} disabled={saving} type="submit">
                {saving ? "保存中" : "保存"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
